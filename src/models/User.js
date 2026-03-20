const mongoose = require('mongoose');
const constants = require('../config/constants');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: /.+\@.+\..+/
  },
  passwordHash: {
    type: String,
    required: true
  },
  name: {
    type: String,
    required: true
  },
  orgName: String,
  plan: {
    type: String,
    enum: constants.USER_PLANS,
    default: 'free'
  },
  lemonSqueezyCustomerId: String,
  lemonSqueezySubscriptionId: String,
  planLimits: {
    maxAgents: { type: Number, default: 3 },
    logRetentionDays: { type: Number, default: 7 },
    logsPerMonth: { type: Number, default: 10000 },
    alertsEnabled: { type: Boolean, default: false },
    webhooksEnabled: { type: Boolean, default: false }
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

userSchema.pre('save', function (next) {
  const planLimits = constants.PLANS[this.plan];
  if (planLimits) {
    this.planLimits = {
      maxAgents: planLimits.maxAgents,
      logRetentionDays: planLimits.logRetentionDays,
      logsPerMonth: planLimits.logsPerMonth,
      alertsEnabled: planLimits.alertsEnabled,
      webhooksEnabled: planLimits.webhooksEnabled
    };
  }
  next();
});

module.exports = mongoose.model('User', userSchema);
