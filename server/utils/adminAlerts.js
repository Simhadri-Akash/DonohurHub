// server/utils/adminAlerts.js
const { sendAdminAlertEmail } = require('../services/email'); // you create this
const User = require('../models/User');

async function broadcastAdminAlert(io, { type, title, message, data }) {
  // Real-time via Socket.io
  io.emit('admin-alert', { type, title, message, data, createdAt: new Date() });

  // Email to all admin users
  const admins = await User.find({ role: 'admin', isActive: true }).select('email');
  const emails = admins.map(a => a.email);

  if (emails.length && sendAdminAlertEmail) {
    await sendAdminAlertEmail(emails, { type, title, message, data });
  }
}

module.exports = { broadcastAdminAlert };
