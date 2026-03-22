const express = require('express');
const Agent = require('../models/Agent');
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const apiKeyAuthMiddleware = require('../middleware/apiKeyAuth');
const { sendSuccess, sendError } = require('../utils/response');
const { getPaginationParams, getPaginationMeta } = require('../utils/pagination');
const cryptoService = require('../services/cryptoService');
const { createAgentValidator, updateAgentValidator, paginationValidator } = require('../middleware/validator');
const { wsService, emitAgentStatusChange } = require('../services/wsService');
const logger = require('../utils/logger');

const router = express.Router();

let io;

const setIO = (ioInstance) => {
  io = ioInstance;
};

router.get('/', authMiddleware, paginationValidator, async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaginationParams(req.query);

    const agents = await Agent.find({ userId: req.userId })
      .select('-secretKeyHash')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await Agent.countDocuments({ userId: req.userId });

    sendSuccess(res, agents, 'Agents retrieved', getPaginationMeta(page, limit, total));
  } catch (error) {
    next(error);
  }
});

router.post('/', authMiddleware, createAgentValidator, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    const agentCount = await Agent.countDocuments({ userId: req.userId });

    if (agentCount >= user.planLimits.maxAgents) {
      return sendError(
        res,
        `Agent limit reached (${user.planLimits.maxAgents})`,
        403,
        'AGENT_LIMIT_REACHED'
      );
    }

    const { name, description, permissions, metadata } = req.body;

    const agentId = cryptoService.generateAgentId();
    const agentSecret = cryptoService.generateAgentSecret();
    const secretKeyHash = await cryptoService.hashPassword(agentSecret);

    const agent = new Agent({
      userId: req.userId,
      name,
      description,
      agentId,
      secretKeyHash,
      permissions: permissions || {
        maxActionsPerMinute: 60,
        maxTokensPerCall: 4000
      },
      metadata: metadata || {}
    });

    await agent.save();

    logger.info('Agent created', {
      userId: req.userId,
      agentId: agent.agentId
    });

    sendSuccess(
      res,
      {
        agent: {
          id: agent._id,
          agentId: agent.agentId,
          name: agent.name,
          description: agent.description,
          status: agent.status,
          createdAt: agent.createdAt
        },
        agentSecret: `${agentSecret} (Save this - shown only once!)`
      },
      'Agent created successfully',
      null,
      201
    );
  } catch (error) {
    next(error);
  }
});

router.get('/:agentId', authMiddleware, async (req, res, next) => {
  try {
    const agent = await Agent.findOne({
      agentId: req.params.agentId,
      userId: req.userId
    }).select('-secretKeyHash');

    if (!agent) {
      return sendError(res, 'Agent not found', 404, 'NOT_FOUND');
    }

    const logCount = await AuditLog.countDocuments({
      agentId: req.params.agentId
    });

    sendSuccess(res, {
      ...agent.toObject(),
      stats: {
        ...agent.stats,
        totalLogs: logCount
      }
    });
  } catch (error) {
    next(error);
  }
});

router.patch('/:agentId', authMiddleware, updateAgentValidator, async (req, res, next) => {
  try {
    const { name, description, permissions } = req.body;

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (permissions !== undefined) updateData.permissions = permissions;

    const agent = await Agent.findOneAndUpdate(
      { agentId: req.params.agentId, userId: req.userId },
      updateData,
      { new: true }
    ).select('-secretKeyHash');

    if (!agent) {
      return sendError(res, 'Agent not found', 404, 'NOT_FOUND');
    }

    logger.info('Agent updated', {
      userId: req.userId,
      agentId: agent.agentId
    });

    sendSuccess(res, agent);
  } catch (error) {
    next(error);
  }
});

router.delete('/:agentId', authMiddleware, async (req, res, next) => {
  try {
    const agent = await Agent.findOneAndDelete({
      agentId: req.params.agentId,
      userId: req.userId
    });

    if (!agent) {
      return sendError(res, 'Agent not found', 404, 'NOT_FOUND');
    }

    await AuditLog.deleteMany({ agentId: req.params.agentId });

    logger.info('Agent deleted', {
      userId: req.userId,
      agentId: req.params.agentId
    });

    sendSuccess(res, null, 'Agent deleted');
  } catch (error) {
    next(error);
  }
});

router.post('/:agentId/kill', authMiddleware, async (req, res, next) => {
  try {
    const agent = await Agent.findOneAndUpdate(
      { agentId: req.params.agentId, userId: req.userId },
      { status: 'killed' },
      { new: true }
    ).select('-secretKeyHash');

    if (!agent) {
      return sendError(res, 'Agent not found', 404, 'NOT_FOUND');
    }

    if (io) {
      io.to(`user_${req.userId}`).emit('agent_status', {
        agentId: agent.agentId,
        status: 'killed'
      });
    }

    logger.info('Agent killed', {
      userId: req.userId,
      agentId: agent.agentId
    });

    sendSuccess(res, agent);
  } catch (error) {
    next(error);
  }
});

router.post('/:agentId/pause', authMiddleware, async (req, res, next) => {
  try {
    const agent = await Agent.findOneAndUpdate(
      { agentId: req.params.agentId, userId: req.userId },
      { status: 'paused' },
      { new: true }
    ).select('-secretKeyHash');

    if (!agent) {
      return sendError(res, 'Agent not found', 404, 'NOT_FOUND');
    }

    if (io) {
      io.to(`user_${req.userId}`).emit('agent_status', {
        agentId: agent.agentId,
        status: 'paused'
      });
    }

    logger.info('Agent paused', {
      userId: req.userId,
      agentId: agent.agentId
    });

    sendSuccess(res, agent);
  } catch (error) {
    next(error);
  }
});

router.post('/:agentId/resume', authMiddleware, async (req, res, next) => {
  try {
    const agent = await Agent.findOneAndUpdate(
      { agentId: req.params.agentId, userId: req.userId },
      { status: 'active' },
      { new: true }
    ).select('-secretKeyHash');

    if (!agent) {
      return sendError(res, 'Agent not found', 404, 'NOT_FOUND');
    }

    if (io) {
      io.to(`user_${req.userId}`).emit('agent_status', {
        agentId: agent.agentId,
        status: 'active'
      });
    }

    logger.info('Agent resumed', {
      userId: req.userId,
      agentId: agent.agentId
    });

    sendSuccess(res, agent);
  } catch (error) {
    next(error);
  }
});

router.get('/:agentId/logs', authMiddleware, paginationValidator, async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaginationParams(req.query);

    const agent = await Agent.findOne({
      agentId: req.params.agentId,
      userId: req.userId
    });

    if (!agent) {
      return sendError(res, 'Agent not found', 404, 'NOT_FOUND');
    }

    const query = { agentId: req.params.agentId };

    if (req.query.event) {
      query.event = req.query.event;
    }

    const logs = await AuditLog.find(query)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await AuditLog.countDocuments(query);

    sendSuccess(res, logs, 'Agent logs retrieved', getPaginationMeta(page, limit, total));
  } catch (error) {
    next(error);
  }
});

router.get('/:agentId/stats', apiKeyAuthMiddleware, async (req, res, next) => {
  try {
    const agent = await Agent.findOne({
      agentId: req.params.agentId,
      userId: req.userId
    });

    if (!agent) {
      return sendError(res, 'Agent not found', 404, 'NOT_FOUND');
    }

    const logCount = await AuditLog.countDocuments({
      agentId: req.params.agentId
    });

    const stats = {
      agentId: agent.agentId,
      status: agent.status,
      totalActions: agent.stats.totalActions,
      totalTokensUsed: agent.stats.totalTokensUsed,
      totalLogs: logCount,
      lastSeenAt: agent.stats.lastSeenAt,
      firstSeenAt: agent.stats.firstSeenAt,
      createdAt: agent.createdAt
    };

    sendSuccess(res, stats);
  } catch (error) {
    next(error);
  }
});

module.exports = {
  router,
  setIO
};
