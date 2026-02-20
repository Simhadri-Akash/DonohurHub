// server/utils/suspiciousActivity.js
const mongoose = require('mongoose');

const suspiciousActivitySchema = new mongoose.Schema(
  {
    type: { type: String, required: true },          // e.g. 'many-failed-logins'
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    ip: { type: String, default: null },
    meta: { type: Object, default: {} },
  },
  { timestamps: true }
);

const SuspiciousActivity = mongoose.model('SuspiciousActivity', suspiciousActivitySchema);

const logSuspiciousActivity = async (req, type, meta = {}) => {
  const io = req.app.get('io');

  const entry = await SuspiciousActivity.create({
    type,
    userId: req.user?._id || null,
    ip: req.ip,
    meta,
  });

  io.to('dashboard').emit('admin-notification', {
    type: 'suspicious-activity',
    title: `Suspicious: ${type}`,
    message: meta.message || '',
    activityId: entry._id,
  });
};

module.exports = {
  SuspiciousActivity,
  logSuspiciousActivity,
};
