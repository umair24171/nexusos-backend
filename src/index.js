require('dotenv').config();
const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const helmet = require('helmet');
const cors = require('cors');
const cron = require('node-cron');

const env = require('./config/env');
const { connectDB } = require('./config/db');
const logger = require('./utils/logger');

const authRoutes = require('./routes/auth');
const { router: agentRoutes, setIO: setAgentIO } = require('./routes/agents');
const { router: logRoutes, setIO: setLogIO } = require('./routes/logs');
const alertRoutes = require('./routes/alerts');
const apiKeyRoutes = require('./routes/apikeys');
const webhookRoutes = require('./routes/webhooks');
const billingRoutes = require('./routes/billing');

const { generalLimiter, apiLimiter } = require('./middleware/rateLimiter');
const errorHandler = require('./middleware/errorHandler');
const { initializeWebSocket, emitAgentStatusChange } = require('./services/wsService');
const { startAgentDownChecker } = require('./services/anomalyService');
const AuditLog = require('./models/AuditLog');
const User = require('./models/User');
const constants = require('./config/constants');

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: env.ALLOWED_ORIGINS,
    credentials: true
  }
});

app.use(helmet());
app.use(cors({ origin: env.ALLOWED_ORIGINS, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

app.use(generalLimiter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/agents', apiLimiter, agentRoutes);
app.use('/api/v1/logs', apiLimiter, logRoutes);
app.use('/api/v1/alerts', apiLimiter, alertRoutes);
app.use('/api/v1/keys', apiLimiter, apiKeyRoutes);
app.use('/api/v1/webhooks', webhookRoutes);
app.use('/api/v1/billing', apiLimiter, billingRoutes);

app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found',
    code: 'NOT_FOUND'
  });
});

app.use(errorHandler);

setAgentIO(io);
setLogIO(io);

initializeWebSocket(io);

const deleteOldLogs = async () => {
  try {
    const users = await User.find({});

    for (const user of users) {
      const retentionDays = user.planLimits.logRetentionDays;
      const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

      const result = await AuditLog.deleteMany({
        userId: user._id,
        timestamp: { $lt: cutoffDate }
      });

      if (result.deletedCount > 0) {
        logger.info('Old logs deleted', {
          userId: user._id,
          plan: user.plan,
          deletedCount: result.deletedCount,
          retentionDays
        });
      }
    }
  } catch (error) {
    logger.error('Error in log retention cleanup', {
      error: error.message
    });
  }
};

const startServer = async () => {
  try {
    await connectDB();
    logger.info('Database connected');

    startAgentDownChecker(io);
    logger.info('Agent down checker started');

    cron.schedule('0 2 * * *', () => {
      logger.info('Running log retention cleanup');
      deleteOldLogs();
    });

    httpServer.listen(env.PORT, () => {
      logger.info('Server started', {
        port: env.PORT,
        nodeEnv: env.NODE_ENV
      });
    });
  } catch (error) {
    logger.error('Failed to start server', {
      error: error.message,
      stack: error.stack
    });
    process.exit(1);
  }
};

process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  httpServer.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  httpServer.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection', {
    reason: reason?.message || reason,
    promise
  });
});

startServer();

module.exports = app;
