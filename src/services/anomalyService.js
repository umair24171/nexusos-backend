const AuditLog = require('../models/AuditLog');
const Alert = require('../models/Alert');
const Agent = require('../models/Agent');
const constants = require('../config/constants');
const logger = require('../utils/logger');

const checkRateExceeded = async (agentId, agent) => {
  const oneMinuteAgo = new Date(Date.now() - constants.RATE_LIMIT_WINDOW_MS);
  const recentLogs = await AuditLog.countDocuments({
    agentId,
    event: 'agent.action',
    timestamp: { $gte: oneMinuteAgo }
  });

  if (recentLogs > agent.permissions.maxActionsPerMinute) {
    return {
      type: 'rate_exceeded',
      severity: 'warning',
      message: `Agent exceeded rate limit: ${recentLogs} actions in 1 minute`,
      details: {
        limit: agent.permissions.maxActionsPerMinute,
        actual: recentLogs
      }
    };
  }

  return null;
};

const checkUnknownTool = (agentId, agent, tool) => {
  const allowedTools = agent.permissions.allowedTools;
  if (allowedTools && allowedTools.length > 0 && !allowedTools.includes(tool)) {
    return {
      type: 'unknown_tool',
      severity: 'warning',
      message: `Unknown tool used: ${tool}`,
      details: { tool, allowedTools }
    };
  }

  return null;
};

const checkBlockedTool = (agentId, agent, tool) => {
  const blockedTools = agent.permissions.blockedTools || [];
  if (blockedTools.includes(tool)) {
    return {
      type: 'blocked_domain',
      severity: 'critical',
      message: `Blocked tool used: ${tool}`,
      details: { tool }
    };
  }

  return null;
};

const checkBlockedDomain = (agentId, agent, url) => {
  if (!url) return null;

  const allowedDomains = agent.permissions.allowedDomains || [];
  if (allowedDomains.length === 0) return null;

  try {
    const urlObj = new URL(url);
    const domain = urlObj.hostname;

    if (!allowedDomains.includes(domain)) {
      return {
        type: 'blocked_domain',
        severity: 'critical',
        message: `Request to blocked domain: ${domain}`,
        details: { domain, url, allowedDomains }
      };
    }
  } catch (error) {
    logger.warn('Invalid URL in anomaly check', { url, error: error.message });
  }

  return null;
};

const checkAgentDown = async (agent) => {
  const tenMinutesAgo = new Date(Date.now() - constants.AGENT_DOWN_THRESHOLD_MS);

  if (agent.stats.lastSeenAt && agent.stats.lastSeenAt < tenMinutesAgo) {
    return {
      type: 'agent_down',
      severity: 'critical',
      message: `Agent has not reported activity for over 10 minutes`,
      details: {
        agentId: agent.agentId,
        lastSeenAt: agent.stats.lastSeenAt
      }
    };
  }

  return null;
};

const checkTokenLimit = (agentId, agent, tokensUsed) => {
  if (tokensUsed > agent.permissions.maxTokensPerCall) {
    return {
      type: 'token_limit',
      severity: 'warning',
      message: `Token usage exceeded limit: ${tokensUsed} > ${agent.permissions.maxTokensPerCall}`,
      details: {
        limit: agent.permissions.maxTokensPerCall,
        actual: tokensUsed
      }
    };
  }

  return null;
};

const detectAnomalies = async (agentId, agent, logData) => {
  const anomalies = [];

  const rateCheck = await checkRateExceeded(agentId, agent);
  if (rateCheck) anomalies.push(rateCheck);

  if (logData.action?.tool) {
    const unknownCheck = checkUnknownTool(agentId, agent, logData.action.tool);
    if (unknownCheck) anomalies.push(unknownCheck);

    const blockedCheck = checkBlockedTool(agentId, agent, logData.action.tool);
    if (blockedCheck) anomalies.push(blockedCheck);
  }

  if (logData.action?.httpUrl) {
    const domainCheck = checkBlockedDomain(agentId, agent, logData.action.httpUrl);
    if (domainCheck) anomalies.push(domainCheck);
  }

  if (logData.action?.tokensUsed) {
    const tokenCheck = checkTokenLimit(agentId, agent, logData.action.tokensUsed);
    if (tokenCheck) anomalies.push(tokenCheck);
  }

  return anomalies;
};

const createAlerts = async (userId, agentId, anomalies) => {
  const alerts = anomalies.map((anomaly) => ({
    userId,
    agentId,
    ...anomaly
  }));

  if (alerts.length > 0) {
    await Alert.insertMany(alerts);
  }

  return alerts;
};

const startAgentDownChecker = (io) => {
  setInterval(async () => {
    try {
      const agents = await Agent.find({ status: 'active' });

      for (const agent of agents) {
        const downAlert = await checkAgentDown(agent);
        if (downAlert) {
          const existingAlert = await Alert.findOne({
            agentId: agent.agentId,
            type: 'agent_down',
            resolved: false
          });

          if (!existingAlert) {
            const alert = new Alert({
              userId: agent.userId,
              agentId: agent.agentId,
              ...downAlert
            });
            await alert.save();

            if (io) {
              io.to(`user_${agent.userId}`).emit('new_alert', alert);
            }
          }
        }
      }
    } catch (error) {
      logger.error('Agent down checker error', { error: error.message });
    }
  }, constants.AGENT_DOWN_CHECK_INTERVAL_MS);
};

module.exports = {
  checkRateExceeded,
  checkUnknownTool,
  checkBlockedTool,
  checkBlockedDomain,
  checkAgentDown,
  checkTokenLimit,
  detectAnomalies,
  createAlerts,
  startAgentDownChecker
};
