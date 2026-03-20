const express = require('express');
const AuditLog = require('../models/AuditLog');
const Agent = require('../models/Agent');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const apiKeyAuthMiddleware = require('../middleware/apiKeyAuth');
const { sendSuccess, sendError } = require('../utils/response');
const { getPaginationParams, getPaginationMeta } = require('../utils/pagination');
const cryptoService = require('../services/cryptoService');
const anomalyService = require('../services/anomalyService');
const alertService = require('../services/alertService');
const { paginationValidator } = require('../middleware/validator');
const logger = require('../utils/logger');

const router = express.Router();

let io;
let logSequenceNumbers = {};

const setIO = (ioInstance) => {
  io = ioInstance;
};

router.post('/ingest', apiKeyAuthMiddleware, async (req, res, next) => {
  try {
    const { event, action, context } = req.body;
    const { agentId } = req;
    const { userId } = req;

    if (!event) {
      return sendError(res, 'Event type is required', 400, 'MISSING_EVENT');
    }

    const agent = await Agent.findOne({ agentId, userId });
    if (!agent) {
      return sendError(res, 'Agent not found', 404, 'NOT_FOUND');
    }

    if (!logSequenceNumbers[agentId]) {
      const lastLog = await AuditLog.findOne({ agentId }).sort({ sequenceNumber: -1 });
      logSequenceNumbers[agentId] = lastLog ? lastLog.sequenceNumber + 1 : 1;
    } else {
      logSequenceNumbers[agentId]++;
    }

    const sequenceNumber = logSequenceNumbers[agentId];

    const previousLog = await AuditLog.findOne({ agentId })
      .sort({ sequenceNumber: -1 })
      .limit(1);

    const previousLogHash = previousLog?.hash || null;

    const logData = {
      agentId,
      userId,
      event,
      action: action || {},
      context: context || {
        ipAddress: req.ip
      },
      sequenceNumber,
      previousLogHash
    };

    logData.hash = cryptoService.generateLogHash(logData, sequenceNumber, previousLogHash);

    const auditLog = new AuditLog(logData);
    await auditLog.save();

    agent.stats.lastSeenAt = new Date();
    if (action?.tokensUsed) {
      agent.stats.totalTokensUsed += action.tokensUsed;
    }
    agent.stats.totalActions += 1;
    await agent.save();

    const anomalies = await anomalyService.detectAnomalies(agentId, agent, logData);

    if (anomalies.length > 0) {
      const alerts = await alertService.createAlerts(userId, agentId, anomalies);

      if (io) {
        alerts.forEach((alert) => {
          io.to(`user_${userId}`).emit('new_alert', alert);
        });
      }
    }

    if (io) {
      io.to(`user_${userId}`).emit('new_log', {
        agentId,
        log: auditLog
      });
    }

    logger.debug('Log ingested', {
      agentId,
      event,
      sequenceNumber
    });

    sendSuccess(
      res,
      {
        logId: auditLog._id,
        sequenceNumber: auditLog.sequenceNumber,
        hash: auditLog.hash
      },
      'Log ingested successfully',
      null,
      201
    );
  } catch (error) {
    next(error);
  }
});

router.get('/', authMiddleware, paginationValidator, async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaginationParams(req.query);

    const agents = await Agent.find({ userId: req.userId }).select('agentId');
    const agentIds = agents.map((a) => a.agentId);

    const query = { agentId: { $in: agentIds } };

    if (req.query.agentId) {
      query.agentId = req.query.agentId;
    }

    if (req.query.event) {
      query.event = req.query.event;
    }

    const logs = await AuditLog.find(query)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await AuditLog.countDocuments(query);

    sendSuccess(res, logs, 'Logs retrieved', getPaginationMeta(page, limit, total));
  } catch (error) {
    next(error);
  }
});

router.get('/export', authMiddleware, async (req, res, next) => {
  try {
    const { format = 'json', agentId } = req.query;

    const agent = await Agent.findOne({ agentId, userId: req.userId });
    if (!agent) {
      return sendError(res, 'Agent not found', 404, 'NOT_FOUND');
    }

    const logs = await AuditLog.find({ agentId }).sort({ timestamp: -1 }).lean();

    if (format === 'csv') {
      const csv = convertLogsToCSV(logs);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="logs_${agentId}.csv"`);
      res.send(csv);
    } else {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="logs_${agentId}.json"`);
      res.json(logs);
    }
  } catch (error) {
    next(error);
  }
});

const convertLogsToCSV = (logs) => {
  if (logs.length === 0) return 'No logs found';

  const headers = ['timestamp', 'event', 'agentId', 'tool', 'success', 'durationMs', 'tokensUsed'];
  const rows = logs.map((log) => [
    log.timestamp?.toISOString() || '',
    log.event,
    log.agentId,
    log.action?.tool || '',
    log.action?.success ? 'true' : 'false',
    log.action?.durationMs || '',
    log.action?.tokensUsed || ''
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map((row) => row.map((cell) => `"${cell}"`).join(','))
  ].join('\n');

  return csvContent;
};

module.exports = {
  router,
  setIO
};
