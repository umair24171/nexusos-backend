const crypto = require('crypto');
const ApiKey = require('../models/ApiKey');
const Agent = require('../models/Agent');
const { sendError } = require('../utils/response');
const logger = require('../utils/logger');

const apiKeyAuthMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const agentId = req.headers['x-agent-id'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return sendError(res, 'Missing or invalid API key', 401, 'UNAUTHORIZED');
    }

    if (!agentId) {
      return sendError(res, 'Missing X-Agent-ID header', 401, 'UNAUTHORIZED');
    }

    const apiKey = authHeader.substring(7);
    const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');

    const apiKeyDoc = await ApiKey.findOne({ keyHash, isActive: true });

    if (!apiKeyDoc) {
      logger.warn('Invalid API key attempt', { agentId });
      return sendError(res, 'Invalid or inactive API key', 401, 'UNAUTHORIZED');
    }

    const agent = await Agent.findOne({ agentId, userId: apiKeyDoc.userId });

    if (!agent) {
      return sendError(res, 'Agent not found or unauthorized', 404, 'NOT_FOUND');
    }

    if (agent.status === 'killed') {
      return sendError(res, 'Agent is killed and cannot perform actions', 403, 'AGENT_KILLED');
    }

    apiKeyDoc.lastUsedAt = new Date();
    await apiKeyDoc.save();

    req.userId = apiKeyDoc.userId;
    req.agentId = agentId;
    req.agent = agent;

    next();
  } catch (error) {
    logger.error('API key authentication error', { error: error.message });
    return sendError(res, 'Authentication failed', 500, 'AUTH_ERROR');
  }
};

module.exports = apiKeyAuthMiddleware;
