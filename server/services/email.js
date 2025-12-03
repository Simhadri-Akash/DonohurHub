const nodemailer = require('nodemailer');

// Create a transporter object using SMTP transport
const createTransporter = () => {
  return nodemailer.createTransporter({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: process.env.EMAIL_PORT || 587,
    secure: false, // true for 465, false for other ports
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
};

// Send email function
const sendEmail = async (options) => {
  try {
    const transporter = createTransporter();

    const mailOptions = {
      from: `${process.env.EMAIL_FROM_NAME || 'DonorHub'} <${process.env.EMAIL_USER}>`,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Email sent successfully:', info.messageId);
    return true;
  } catch (error) {
    console.error('Error sending email:', error);
    return false;
  }
};

// Welcome email template
const getWelcomeEmailTemplate = (firstName, verificationToken) => {
  const verificationUrl = `${process.env.CLIENT_URL || 'http://localhost:3000'}/verify-email/${verificationToken}`;

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Welcome to DonorHub</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
        }
        .header {
          background: #4f46e5;
          color: white;
          padding: 30px;
          text-align: center;
          border-radius: 10px 10px 0 0;
        }
        .content {
          background: #f9fafb;
          padding: 30px;
          border-radius: 0 0 10px 10px;
        }
        .button {
          display: inline-block;
          background: #4f46e5;
          color: white;
          padding: 12px 24px;
          text-decoration: none;
          border-radius: 6px;
          margin: 20px 0;
        }
        .footer {
          text-align: center;
          margin-top: 30px;
          color: #6b7280;
          font-size: 14px;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Welcome to DonorHub!</h1>
      </div>
      <div class="content">
        <h2>Hi ${firstName},</h2>
        <p>Thank you for joining DonorHub! Your account has been created successfully.</p>
        <p>Please click the button below to verify your email address and activate your account:</p>
        <a href="${verificationUrl}" class="button">Verify Email Address</a>
        <p>If the button doesn't work, you can copy and paste this link into your browser:</p>
        <p>${verificationUrl}</p>
        <p>This verification link will expire in 24 hours.</p>
      </div>
      <div class="footer">
        <p>Best regards,<br>The DonorHub Team</p>
      </div>
    </body>
    </html>
  `;
};

// Password reset email template
const getPasswordResetEmailTemplate = (firstName, resetToken) => {
  const resetUrl = `${process.env.CLIENT_URL || 'http://localhost:3000'}/reset-password/${resetToken}`;

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Password Reset - DonorHub</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
        }
        .header {
          background: #dc2626;
          color: white;
          padding: 30px;
          text-align: center;
          border-radius: 10px 10px 0 0;
        }
        .content {
          background: #f9fafb;
          padding: 30px;
          border-radius: 0 0 10px 10px;
        }
        .button {
          display: inline-block;
          background: #dc2626;
          color: white;
          padding: 12px 24px;
          text-decoration: none;
          border-radius: 6px;
          margin: 20px 0;
        }
        .footer {
          text-align: center;
          margin-top: 30px;
          color: #6b7280;
          font-size: 14px;
        }
        .warning {
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #dc2626;
          padding: 15px;
          border-radius: 6px;
          margin: 20px 0;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Password Reset Request</h1>
      </div>
      <div class="content">
        <h2>Hi ${firstName},</h2>
        <p>We received a request to reset your password for your DonorHub account.</p>
        <p>Click the button below to reset your password:</p>
        <a href="${resetUrl}" class="button">Reset Password</a>
        <p>If the button doesn't work, you can copy and paste this link into your browser:</p>
        <p>${resetUrl}</p>
        <div class="warning">
          <strong>Important:</strong> This password reset link will expire in 10 minutes. If you didn't request this password reset, please ignore this email.
        </div>
      </div>
      <div class="footer">
        <p>Best regards,<br>The DonorHub Team</p>
      </div>
    </body>
    </html>
  `;
};

// Donation receipt template
const getDonationReceiptTemplate = (firstName, donation, campaign) => {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Donation Receipt - DonorHub</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
        }
        .header {
          background: #10b981;
          color: white;
          padding: 30px;
          text-align: center;
          border-radius: 10px 10px 0 0;
        }
        .content {
          background: #f9fafb;
          padding: 30px;
          border-radius: 0 0 10px 10px;
        }
        .receipt-details {
          background: white;
          padding: 20px;
          border-radius: 6px;
          margin: 20px 0;
          border: 1px solid #e5e7eb;
        }
        .receipt-details h3 {
          margin-top: 0;
          color: #4f46e5;
        }
        .receipt-details p {
          margin: 8px 0;
        }
        .amount {
          font-size: 24px;
          font-weight: bold;
          color: #10b981;
        }
        .footer {
          text-align: center;
          margin-top: 30px;
          color: #6b7280;
          font-size: 14px;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Thank You for Your Donation!</h1>
      </div>
      <div class="content">
        <h2>Hi ${firstName},</h2>
        <p>Your generous donation has been successfully processed. Thank you for supporting our mission!</p>

        <div class="receipt-details">
          <h3>Donation Receipt</h3>
          <p><strong>Campaign:</strong> ${campaign.title}</p>
          <p><strong>Donation ID:</strong> ${donation._id}</p>
          <p><strong>Date:</strong> ${new Date(donation.createdAt).toLocaleDateString()}</p>
          <p><strong>Amount:</strong> <span class="amount">₹${donation.amount.toLocaleString('en-IN')}</span></p>
          ${donation.message ? `<p><strong>Message:</strong> ${donation.message}</p>` : ''}
          <p><strong>Payment ID:</strong> ${donation.razorpayPaymentId}</p>
        </div>

        <p>Your contribution will make a real difference in the lives of those who need it most.</p>
        <p>You can download your official receipt from your dashboard at any time.</p>
      </div>
      <div class="footer">
        <p>Best regards,<br>The DonorHub Team</p>
      </div>
    </body>
    </html>
  `;
};

// Campaign verification email template
const getCampaignVerificationTemplate = (campaignTitle, isApproved, notes) => {
  const status = isApproved ? 'Approved' : 'Rejected';
  const color = isApproved ? '#10b981' : '#dc2626';
  const message = isApproved
    ? 'Congratulations! Your campaign has been approved and is now live on the platform.'
    : 'We\'re sorry, but your campaign has been rejected. Please review the feedback below.';

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Campaign ${status} - DonorHub</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
        }
        .header {
          background: ${color};
          color: white;
          padding: 30px;
          text-align: center;
          border-radius: 10px 10px 0 0;
        }
        .content {
          background: #f9fafb;
          padding: 30px;
          border-radius: 0 0 10px 10px;
        }
        .campaign-info {
          background: white;
          padding: 20px;
          border-radius: 6px;
          margin: 20px 0;
          border: 1px solid #e5e7eb;
        }
        .footer {
          text-align: center;
          margin-top: 30px;
          color: #6b7280;
          font-size: 14px;
        }
        .notes {
          background: #fef3c7;
          border: 1px solid #fbbf24;
          padding: 15px;
          border-radius: 6px;
          margin: 20px 0;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Campaign ${status}</h1>
      </div>
      <div class="content">
        <p>Hello,</p>
        <p>${message}</p>

        <div class="campaign-info">
          <h3>Campaign Details</h3>
          <p><strong>Title:</strong> ${campaignTitle}</p>
          <p><strong>Status:</strong> ${status}</p>
          ${notes ? `<div class="notes"><strong>Notes:</strong> ${notes}</div>` : ''}
        </div>

        ${isApproved ? '<p>You can now start sharing your campaign and accepting donations. Good luck!</p>' : '<p>You can edit and resubmit your campaign based on the feedback provided.</p>'}
      </div>
      <div class="footer">
        <p>Best regards,<br>The DonorHub Team</p>
      </div>
    </body>
    </html>
  `;
};

// Send welcome email
const sendWelcomeEmail = async (email, firstName, verificationToken) => {
  const subject = 'Welcome to DonorHub - Please Verify Your Email';
  const html = getWelcomeEmailTemplate(firstName, verificationToken);
  const text = `Welcome to DonorHub! Please verify your email by visiting: ${process.env.CLIENT_URL || 'http://localhost:3000'}/verify-email/${verificationToken}`;

  return await sendEmail({
    to: email,
    subject,
    html,
    text
  });
};

// Send password reset email
const sendPasswordResetEmail = async (email, firstName, resetToken) => {
  const subject = 'Password Reset Request - DonorHub';
  const html = getPasswordResetEmailTemplate(firstName, resetToken);
  const text = `Reset your password by visiting: ${process.env.CLIENT_URL || 'http://localhost:3000'}/reset-password/${resetToken}`;

  return await sendEmail({
    to: email,
    subject,
    html,
    text
  });
};

// Send donation receipt
const sendDonationReceipt = async (email, firstName, donation, campaign) => {
  const subject = 'Donation Receipt - DonorHub';
  const html = getDonationReceiptTemplate(firstName, donation, campaign);
  const text = `Thank you for your donation of ₹${donation.amount} to ${campaign.title}. Donation ID: ${donation._id}`;

  return await sendEmail({
    to: email,
    subject,
    html,
    text
  });
};

// Send campaign verification notification
const sendCampaignVerificationEmail = async (email, campaignTitle, isApproved, notes) => {
  const subject = `Campaign ${isApproved ? 'Approved' : 'Rejected'} - DonorHub`;
  const html = getCampaignVerificationTemplate(campaignTitle, isApproved, notes);
  const text = `Your campaign "${campaignTitle}" has been ${isApproved ? 'approved' : 'rejected'}.`;

  return await sendEmail({
    to: email,
    subject,
    html,
    text
  });
};

module.exports = {
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendDonationReceipt,
  sendCampaignVerificationEmail
};