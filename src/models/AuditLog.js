const mongoose = require('mongoose');
const constants = require('../config/constants');

const auditLogSchema = new mongoose.Schema({
  agentId: {
    type: String,
    required: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  event: {
    type: String,
    required: true,
    enum: constants.LOG_EVENTS,
    index: true
  },
  action: {
    tool: String,
    input: mongoose.Schema.Types.Mixed,
    output: mongoose.Schema.Types.Mixed,
    durationMs: Number,
    tokensUsed: Number,
    model: String,
    httpUrl: String,
    httpMethod: String,
    httpStatus: Number,
    success: Boolean,
    errorMessage: String
  },
  context: {
    sessionId: String,
    traceId: String,
    ipAddress: String,
    environment: String
  },
  sequenceNumber: {
    type: Number,
    index: true
  },
  previousLogHash: String,
  hash: String,
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Block updates - logs are append-only
auditLogSchema.pre('findOneAndUpdate', function (next) {
  const error = new Error('Audit logs are immutable and cannot be updated');
  error.code = 'IMMUTABLE_LOG';
  next(error);
});

auditLogSchema.pre('updateOne', function (next) {
  const error = new Error('Audit logs are immutable and cannot be updated');
  error.code = 'IMMUTABLE_LOG';
  next(error);
});

auditLogSchema.pre('updateMany', function (next) {
  const error = new Error('Audit logs are immutable and cannot be updated');
  error.code = 'IMMUTABLE_LOG';
  next(error);
});

module.exports = mongoose.model('AuditLog', auditLogSchema);
