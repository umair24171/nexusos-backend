const logger = require('../utils/logger');
const { sendError } = require('../utils/response');

const errorHandler = (err, req, res, next) => {
  logger.error('Unhandled error', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method
  });

  if (err.code === 'IMMUTABLE_LOG') {
    return sendError(res, err.message, 403, 'IMMUTABLE_LOG');
  }

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors)
      .map((e) => e.message)
      .join(', ');
    return sendError(res, `Validation error: ${messages}`, 400, 'VALIDATION_ERROR');
  }

  if (err.name === 'CastError') {
    return sendError(res, 'Invalid ID format', 400, 'INVALID_ID');
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern)[0];
    return sendError(res, `${field} already exists`, 409, 'DUPLICATE_ENTRY');
  }

  if (err.name === 'MongooseError') {
    return sendError(res, 'Database error', 500, 'DB_ERROR');
  }

  res.status(err.statusCode || 500).json({
    success: false,
    error: err.message || 'Internal server error',
    code: err.code || 'INTERNAL_SERVER_ERROR'
  });
};

module.exports = errorHandler;
