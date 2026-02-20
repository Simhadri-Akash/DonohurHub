// server/services/email.js
// Clean, robust email service for DonorHub
// - Uses nodemailer.createTransport correctly
// - Exposes helper send* functions with full HTML templates
// - Safe in development (Mailtrap-style defaults) and production

const nodemailer = require('nodemailer');

const DEFAULT_FROM_NAME = process.env.EMAIL_FROM_NAME || 'DonorHub';
const DEFAULT_FROM_EMAIL = process.env.EMAIL_USER || `no-reply@${process.env.CLIENT_URL?.replace(/^https?:\/\//, '') || 'donorhub.local'}`;

// Build SMTP transporter using env vars (works with Mailtrap / SMTP providers)
const createTransport = () => {
  const host = process.env.EMAIL_HOST || 'smtp.mailtrap.io';
  const port = parseInt(process.env.EMAIL_PORT, 10) || 2525;
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  const secure = port === 465; // secure true for port 465

  const transportConfig = {
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined,
  };

  // If no credentials and host is gmail default, warn developer
  if ((!user || !pass) && host.includes('gmail')) {
    console.warn('Warning: EMAIL_USER or EMAIL_PASS not set for Gmail SMTP.');
  }

  return nodemailer.createTransport(transportConfig);
};

// Verify transporter connection (useful on startup / error debugging)
const verifyTransporter = async (transporter) => {
  try {
    await transporter.verify();
    return { ok: true };
  } catch (err) {
    console.error('Email transporter verify failed:', err);
    return { ok: false, error: err };
  }
};

// Generic sendEmail wrapper
const sendEmail = async ({ to, subject, html, text, fromName, fromEmail }) => {
  const transporter = createTransport();

  // ensure from fields
  const fromAddr = (fromEmail || process.env.EMAIL_USER || DEFAULT_FROM_EMAIL);
  const from = `${fromName || DEFAULT_FROM_NAME} <${fromAddr}>`;

  const mailOptions = {
    from,
    to,
    subject,
    text: text || '',
    html: html || text || '',
  };

  try {
    // attempt send
    const info = await transporter.sendMail(mailOptions);
    console.log(`Email sent: ${subject} -> ${to} (messageId: ${info.messageId})`);
    return { ok: true, info };
  } catch (err) {
    console.error('Error sending email:', err);
    // include transporter verify result to help debugging
    const verify = await verifyTransporter(transporter).catch(() => ({}));
    return { ok: false, error: err, verify };
  }
};

// ---------------------------
// Templates
// ---------------------------

const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';

const getWelcomeEmailTemplate = (firstName, verificationToken) => {
  const verificationUrl = `${CLIENT_URL}/verify-email/${verificationToken}`;

  return `
  <!doctype html>
  <html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Welcome to DonorHub</title>
    <style>
      body { font-family: Arial, sans-serif; color: #333; margin: 0; padding: 0; background:#f6f8fa; }
      .wrap { max-width: 600px; margin: 24px auto; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 6px 18px rgba(0,0,0,0.06); }
      .header { background:#4f46e5; color:#fff; padding: 32px; text-align:center; }
      .content { padding: 28px; }
      .btn { display:inline-block; background:#4f46e5; color:#fff; padding:12px 18px; border-radius:6px; text-decoration:none; font-weight:600; }
      .muted { color:#6b7280; font-size:14px; }
      .footer { padding:16px 28px 36px; color:#6b7280; font-size:13px; text-align:center; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="header">
        <h1>Welcome to DonorHub</h1>
      </div>
      <div class="content">
        <p style="font-size:16px;">Hi ${firstName || 'there'},</p>
        <p class="muted">Thanks for joining DonorHub. Please verify your email address to complete account setup and start creating or supporting campaigns.</p>
        <div style="text-align:center; margin:20px 0;">
          <a href="${verificationUrl}" class="btn">Verify my email</a>
        </div>
        <p class="muted">If the button doesn't work, copy and paste this link into your browser:</p>
        <p style="word-break:break-all;">${verificationUrl}</p>
        <p class="muted">This link will expire in 24 hours.</p>
      </div>
      <div class="footer">
        <div>Best regards,<br/>The DonorHub Team</div>
      </div>
    </div>
  </body>
  </html>
  `;
};

const getPasswordResetEmailTemplate = (firstName, resetToken) => {
  const resetUrl = `${CLIENT_URL}/reset-password/${resetToken}`;
  return `
  <!doctype html>
  <html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Password Reset</title>
    <style>
      body { font-family: Arial, sans-serif; color: #333; background:#f6f8fa; }
      .wrap { max-width:600px; margin:24px auto; background:#fff; border-radius:8px; padding:24px; box-shadow:0 6px 18px rgba(0,0,0,0.06); }
      .header { background:#dc2626; color:#fff; padding:18px; border-radius:6px; text-align:center; }
      .btn { display:inline-block; background:#dc2626; color:#fff; padding:12px 18px; border-radius:6px; text-decoration:none; font-weight:600; }
      .muted { color:#6b7280; font-size:14px; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="header"><h2>Password Reset Request</h2></div>
      <div style="padding:18px;">
        <p>Hi ${firstName || ''},</p>
        <p class="muted">We received a request to reset your DonorHub password. Click the button below to proceed. If you didn't request a password reset, you can safely ignore this email.</p>
        <div style="text-align:center; margin:18px 0;">
          <a href="${resetUrl}" class="btn">Reset Password</a>
        </div>
        <p class="muted">This link will expire in 10 minutes.</p>
        <p style="word-break:break-all;">${resetUrl}</p>
      </div>
    </div>
  </body>
  </html>
  `;
};

const getDonationReceiptTemplate = (firstName, donation, campaign) => {
  const dateStr = donation?.createdAt ? new Date(donation.createdAt).toLocaleString() : new Date().toLocaleString();
  const amount = donation?.amount ? Number(donation.amount).toLocaleString('en-IN') : '0';
  return `
  <!doctype html>
  <html>
  <head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Donation Receipt</title>
    <style>
      body { font-family: Arial, sans-serif; color:#333; background:#f6f8fa; }
      .wrap { max-width:600px; margin:24px auto; background:#fff; border-radius:8px; padding:20px; box-shadow:0 6px 18px rgba(0,0,0,0.06); }
      .header { background:#10b981; color:#fff; padding:16px; border-radius:6px; text-align:center; }
      .receipt { background:#fff; padding:16px; margin-top:12px; border-radius:6px; border:1px solid #e5e7eb; }
      .amount { font-size:22px; font-weight:700; color:#10b981; }
      .muted { color:#6b7280; font-size:14px; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="header"><h2>Thank you for your donation!</h2></div>
      <div style="padding:18px;">
        <p>Hi ${firstName || ''},</p>
        <p class="muted">We have received your donation. Below are the details:</p>
        <div class="receipt">
          <p><strong>Campaign:</strong> ${campaign?.title || '—'}</p>
          <p><strong>Donation ID:</strong> ${donation?._id || '—'}</p>
          <p><strong>Date:</strong> ${dateStr}</p>
          <p><strong>Amount:</strong> <span class="amount">₹${amount}</span></p>
          ${donation?.message ? `<p><strong>Message:</strong> ${donation.message}</p>` : ''}
          ${donation?.razorpayPaymentId ? `<p><strong>Payment ID:</strong> ${donation.razorpayPaymentId}</p>` : ''}
        </div>
        <p class="muted">This is your official receipt. You can also download receipts from your DonorHub dashboard.</p>
      </div>
    </div>
  </body>
  </html>
  `;
};

const getCampaignVerificationTemplate = (campaignTitle, isApproved, notes) => {
  const status = isApproved ? 'Approved' : 'Rejected';
  const color = isApproved ? '#10b981' : '#dc2626';
  return `
  <!doctype html>
  <html>
  <head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Campaign ${status}</title>
    <style>
      body { font-family: Arial, sans-serif; color:#333; background:#f6f8fa; }
      .wrap { max-width:600px; margin:24px auto; background:#fff; border-radius:8px; padding:20px; box-shadow:0 6px 18px rgba(0,0,0,0.06); }
      .header { background:${color}; color:#fff; padding:18px; border-radius:6px; text-align:center; }
      .muted { color:#6b7280; font-size:14px; }
      .notes { background:#fff4; border-radius:6px; padding:12px; margin-top:12px; border:1px solid rgba(0,0,0,0.04); }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="header"><h2>Campaign ${status}</h2></div>
      <div style="padding:18px;">
        <p>Your campaign: <strong>${campaignTitle}</strong></p>
        <p class="muted">${isApproved ? 'Congratulations — your campaign has been approved and will appear on the platform.' : 'Unfortunately, your campaign was rejected. See notes below for details.'}</p>
        ${notes ? `<div class="notes"><strong>Notes:</strong><div style="margin-top:8px">${notes}</div></div>` : ''}
        <p class="muted">If you have questions, reply to this email or contact support.</p>
      </div>
    </div>
  </body>
  </html>
  `;
};

// ---------------------------
// Public send functions
// ---------------------------

const sendWelcomeEmail = async (email, firstName, verificationToken) => {
  const subject = 'Welcome to DonorHub — Verify your email';
  const html = getWelcomeEmailTemplate(firstName, verificationToken);
  const text = `Welcome to DonorHub! Verify at: ${CLIENT_URL}/verify-email/${verificationToken}`;

  return await sendEmail({ to: email, subject, html, text });
};

const sendPasswordResetEmail = async (email, firstName, resetToken) => {
  const subject = 'DonorHub — Password reset';
  const html = getPasswordResetEmailTemplate(firstName, resetToken);
  const text = `Reset your password here: ${CLIENT_URL}/reset-password/${resetToken}`;

  return await sendEmail({ to: email, subject, html, text });
};

const sendDonationReceipt = async (email, firstName, donation, campaign) => {
  const subject = `Donation receipt — ${campaign?.title || ''}`;
  const html = getDonationReceiptTemplate(firstName, donation, campaign);
  const text = `Thanks for donating ₹${donation?.amount || ''} to ${campaign?.title || ''}. Donation ID: ${donation?._id || ''}`;

  return await sendEmail({ to: email, subject, html, text });
};

const sendCampaignVerificationEmail = async (email, campaignTitle, isApproved, notes) => {
  const subject = `Campaign ${isApproved ? 'Approved' : 'Rejected'} — DonorHub`;
  const html = getCampaignVerificationTemplate(campaignTitle, isApproved, notes);
  const text = `Your campaign "${campaignTitle}" has been ${isApproved ? 'approved' : 'rejected'}. ${notes ? 'Notes: ' + notes : ''}`;

  return await sendEmail({ to: email, subject, html, text });
};

// Export
module.exports = {
  createTransport,
  verifyTransporter,
  sendEmail,
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendDonationReceipt,
  sendCampaignVerificationEmail,
};
