const mongoose = require('mongoose');
const constants = require('../config/constants');

const alertSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true
  },
  agentId: {
    type: String,
    index: true
  },
  type: {
    type: String,
    enum: constants.ALERT_TYPES,
    required: true,
    index: true
  },
  severity: {
    type: String,
    enum: constants.ALERT_SEVERITY,
    default: 'info'
  },
  message: String,
  details: mongoose.Schema.Types.Mixed,
  resolved: {
    type: Boolean,
    default: false,
    index: true
  },
  resolvedAt: Date,
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

module.exports = mongoose.model('Alert', alertSchema);
