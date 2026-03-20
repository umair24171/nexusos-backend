const mongoose = require('mongoose');

const apiKeySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  name: String,
  keyHash: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  keyPrefix: {
    type: String,
    index: true
  },
  lastUsedAt: Date,
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

module.exports = mongoose.model('ApiKey', apiKeySchema);
