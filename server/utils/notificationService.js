// server/utils/notificationService.js
const nodemailer = require('nodemailer');

const adminEmail = process.env.ADMIN_EMAIL;   // set this in .env

// simple mailer (you already have nodemailer config? plug it in)
const transporter = nodemailer.createTransport({
  service: 'gmail',                    // or your provider
  auth: {
    user: process.env.NODEMAILER_EMAIL,
    pass: process.env.NODEMAILER_PASSWORD,
  },
});

const sendAdminEmail = async (subject, html) => {
  if (!adminEmail) return;
  await transporter.sendMail({
    from: `"DonorHub" <${process.env.NODEMAILER_EMAIL}>`,
    to: adminEmail,
    subject,
    html,
  });
};

// socket.io notifications
const sendAdminNotification = (io, payload) => {
  // send to all connected admins in "admin" room or "dashboard"
  io.to('dashboard').emit('admin-notification', {
    id: Date.now().toString(),
    createdAt: new Date().toISOString(),
    ...payload,
  });
};

module.exports = {
  sendAdminEmail,
  sendAdminNotification,
};
