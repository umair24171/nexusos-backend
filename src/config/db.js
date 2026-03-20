const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(env.MONGODB_URI);

    logger.info('MongoDB connected', {
      host: conn.connection.host,
      database: conn.connection.name
    });

    return conn;
  } catch (error) {
    logger.error('MongoDB connection error', {
      error: error.message,
      stack: error.stack
    });
    process.exit(1);
  }
};

const disconnectDB = async () => {
  try {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected');
  } catch (error) {
    logger.error('MongoDB disconnection error', {
      error: error.message
    });
  }
};

module.exports = {
  connectDB,
  disconnectDB,
  mongoose
};
