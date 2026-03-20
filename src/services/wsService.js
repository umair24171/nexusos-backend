const logger = require('../utils/logger');

const initializeWebSocket = (io) => {
  io.on('connection', (socket) => {
    logger.debug('Client connected', { socketId: socket.id });

    socket.on('authenticate', (data) => {
      const { userId } = data;
      if (userId) {
        socket.join(`user_${userId}`);
        logger.debug('User room joined', { socketId: socket.id, userId });
      }
    });

    socket.on('join_agent', (data) => {
      const { agentId } = data;
      if (agentId) {
        socket.join(`agent_${agentId}`);
        logger.debug('Agent room joined', { socketId: socket.id, agentId });
      }
    });

    socket.on('leave_agent', (data) => {
      const { agentId } = data;
      if (agentId) {
        socket.leave(`agent_${agentId}`);
        logger.debug('Agent room left', { socketId: socket.id, agentId });
      }
    });

    socket.on('disconnect', () => {
      logger.debug('Client disconnected', { socketId: socket.id });
    });

    socket.on('error', (error) => {
      logger.error('WebSocket error', {
        socketId: socket.id,
        error: error.message
      });
    });
  });

  return io;
};

const emitNewLog = (io, userId, agentId, log) => {
  io.to(`user_${userId}`).emit('new_log', {
    agentId,
    log,
    timestamp: new Date()
  });

  io.to(`agent_${agentId}`).emit('new_log', {
    log,
    timestamp: new Date()
  });
};

const emitNewAlert = (io, userId, agentId, alert) => {
  io.to(`user_${userId}`).emit('new_alert', {
    agentId,
    alert,
    timestamp: new Date()
  });
};

const emitAgentStatusChange = (io, userId, agentId, status) => {
  io.to(`user_${userId}`).emit('agent_status', {
    agentId,
    status,
    timestamp: new Date()
  });

  io.to(`agent_${agentId}`).emit('agent_status', {
    status,
    timestamp: new Date()
  });
};

module.exports = {
  initializeWebSocket,
  emitNewLog,
  emitNewAlert,
  emitAgentStatusChange
};
