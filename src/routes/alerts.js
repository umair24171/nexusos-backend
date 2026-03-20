const express = require('express');
const Alert = require('../models/Alert');
const authMiddleware = require('../middleware/auth');
const { sendSuccess, sendError } = require('../utils/response');
const { getPaginationParams, getPaginationMeta } = require('../utils/pagination');
const alertService = require('../services/alertService');
const { paginationValidator } = require('../middleware/validator');
const logger = require('../utils/logger');

const router = express.Router();

const alertRules = {
  rate_exceeded: { enabled: true, severity: 'warning' },
  unknown_tool: { enabled: true, severity: 'info' },
  blocked_domain: { enabled: true, severity: 'critical' },
  anomaly_detected: { enabled: true, severity: 'warning' },
  agent_down: { enabled: true, severity: 'critical' },
  token_limit: { enabled: true, severity: 'warning' }
};

router.get('/', authMiddleware, paginationValidator, async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaginationParams(req.query);

    const filters = {
      agentId: req.query.agentId,
      type: req.query.type,
      severity: req.query.severity,
      resolved: req.query.resolved
    };

    const { alerts, total } = await alertService.getAlerts(req.userId, filters, {
      skip,
      limit
    });

    sendSuccess(res, alerts, 'Alerts retrieved', getPaginationMeta(page, limit, total));
  } catch (error) {
    next(error);
  }
});

router.patch('/:alertId/resolve', authMiddleware, async (req, res, next) => {
  try {
    const alert = await alertService.resolveAlert(req.userId, req.params.alertId);

    logger.info('Alert resolved', {
      userId: req.userId,
      alertId: alert._id,
      agentId: alert.agentId
    });

    sendSuccess(res, alert);
  } catch (error) {
    if (error.message === 'Alert not found') {
      return sendError(res, error.message, 404, 'NOT_FOUND');
    }
    next(error);
  }
});

router.get('/rules', authMiddleware, (req, res) => {
  sendSuccess(res, alertRules);
});

router.put('/rules', authMiddleware, (req, res, next) => {
  try {
    const { rules } = req.body;

    if (!rules || typeof rules !== 'object') {
      return sendError(res, 'Invalid rules format', 400, 'INVALID_RULES');
    }

    for (const [key, value] of Object.entries(rules)) {
      if (alertRules.hasOwnProperty(key)) {
        alertRules[key] = {
          enabled: value.enabled !== false,
          severity: value.severity || alertRules[key].severity
        };
      }
    }

    logger.info('Alert rules updated', {
      userId: req.userId,
      rules
    });

    sendSuccess(res, alertRules, 'Alert rules updated');
  } catch (error) {
    next(error);
  }
});

module.exports = router;
