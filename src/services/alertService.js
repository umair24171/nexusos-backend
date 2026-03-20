const Alert = require('../models/Alert');
const logger = require('../utils/logger');

const getAlerts = async (userId, filters = {}, pagination) => {
  const query = { userId };

  if (filters.agentId) {
    query.agentId = filters.agentId;
  }

  if (filters.type) {
    query.type = filters.type;
  }

  if (filters.severity) {
    query.severity = filters.severity;
  }

  if (filters.resolved !== undefined) {
    query.resolved = filters.resolved === 'true' || filters.resolved === true;
  }

  const alerts = await Alert.find(query)
    .sort({ createdAt: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .lean();

  const total = await Alert.countDocuments(query);

  return { alerts, total };
};

const resolveAlert = async (userId, alertId) => {
  const alert = await Alert.findOneAndUpdate(
    { _id: alertId, userId },
    {
      resolved: true,
      resolvedAt: new Date()
    },
    { new: true }
  );

  if (!alert) {
    throw new Error('Alert not found');
  }

  return alert;
};

const createAlert = async (userId, agentId, type, severity, message, details = {}) => {
  const alert = new Alert({
    userId,
    agentId,
    type,
    severity,
    message,
    details
  });

  await alert.save();
  return alert;
};

const deleteOldAlerts = async (userId, retentionDays) => {
  const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  try {
    const result = await Alert.deleteMany({
      userId,
      createdAt: { $lt: cutoffDate },
      resolved: true
    });

    logger.info('Old alerts deleted', {
      userId,
      count: result.deletedCount,
      retentionDays
    });

    return result.deletedCount;
  } catch (error) {
    logger.error('Error deleting old alerts', {
      userId,
      error: error.message
    });
    throw error;
  }
};

module.exports = {
  getAlerts,
  resolveAlert,
  createAlert,
  deleteOldAlerts
};
