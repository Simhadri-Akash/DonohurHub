// server/utils/adminLogger.js
const AdminActivityLog = require('../models/AdminActivityLog');
const FraudLog = require('../models/FraudLog');

async function logAdminAction({ adminId, action, targetType, targetId, notes, meta }) {
  return AdminActivityLog.create({
    adminId,
    action,
    targetType,
    targetId,
    notes,
    meta,
  });
}

async function logFraudEvent({ type, targetId, reason, riskScore = 0, markedBy, status }) {
  return FraudLog.create({
    type,
    targetId,
    reason,
    riskScore,
    markedBy,
    status: status || 'open',
  });
}

module.exports = {
  logAdminAction,
  logFraudEvent,
};
