const mongoose = require('mongoose');
const constants = require('../config/constants');

const agentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  name: {
    type: String,
    required: true
  },
  description: String,
  agentId: {
    type: String,
    unique: true,
    sparse: true,
    index: true
  },
  secretKeyHash: String,
  status: {
    type: String,
    enum: constants.AGENT_STATUS,
    default: 'active',
    index: true
  },
  permissions: {
    allowedTools: [String],
    blockedTools: [String],
    maxActionsPerMinute: { type: Number, default: 60 },
    maxTokensPerCall: { type: Number, default: 4000 },
    allowedDomains: [String]
  },
  metadata: {
    framework: String,
    language: String,
    version: String,
    environment: String
  },
  stats: {
    totalActions: { type: Number, default: 0 },
    totalTokensUsed: { type: Number, default: 0 },
    lastSeenAt: Date,
    firstSeenAt: { type: Date, default: Date.now }
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

module.exports = mongoose.model('Agent', agentSchema);
