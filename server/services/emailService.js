const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const { AppError } = require('../middleware/errorHandler');

// Create email transporter
const createTransporter = () => {
  return nodemailer.createTransporter({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: process.env.EMAIL_PORT || 587,
    secure: false, // true for 465, false for other ports
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    },
    tls: {
      rejectUnauthorized: false
    }
  });
};

// Email template helper
const getEmailTemplate = (templateName, data = {}) => {
  const templatePath = path.join(__dirname, '../templates', `${templateName}.html`);

  try {
    let template = fs.readFileSync(templatePath, 'utf8');

    // Replace template variables
    Object.keys(data).forEach(key => {
      const regex = new RegExp(`{{${key}}}`, 'g');
      template = template.replace(regex, data[key]);
    });

    return template;
  } catch (error) {
    console.error(`Error loading email template ${templateName}:`, error);
    return null;
  }
};

// Send email helper
const sendEmail = async (options) => {
  try {
    const transporter = createTransporter();

    const mailOptions = {
      from: `${process.env.EMAIL_FROM_NAME || 'DonorHub'} <${process.env.EMAIL_USER}>`,
      to: options.to,
      subject: options.subject,
      html: options.html || options.text,
      text: options.text,
      attachments: options.attachments
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Email sent: ' + info.messageId);
    return info;
  } catch (error) {
    console.error('Email sending failed:', error);
    throw new AppError('Failed to send email', 500);
  }
};

// Send welcome email
const sendWelcomeEmail = async (user, verificationToken) => {
  const verificationUrl = `${process.env.CLIENT_URL}/verify-email/${verificationToken}`;

  const templateData = {
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    verificationUrl,
    companyName: process.env.EMAIL_FROM_NAME || 'DonorHub',
    currentYear: new Date().getFullYear()
  };

  const html = getEmailTemplate('welcome', templateData);

  if (!html) {
    throw new AppError('Failed to load welcome email template', 500);
  }

  return await sendEmail({
    to: user.email,
    subject: `Welcome to ${process.env.EMAIL_FROM_NAME || 'DonorHub'}!`,
    html,
    text: `Welcome to ${process.env.EMAIL_FROM_NAME || 'DonorHub'}!\n\n` +
          `Hello ${user.firstName},\n\n` +
          `Thank you for joining our platform. Please click the link below to verify your email address:\n\n` +
          `${verificationUrl}\n\n` +
          `Best regards,\n` +
          `The ${process.env.EMAIL_FROM_NAME || 'DonorHub'} Team`
  });
};

// Send email verification
const sendEmailVerification = async (user, verificationToken) => {
  const verificationUrl = `${process.env.CLIENT_URL}/verify-email/${verificationToken}`;

  const templateData = {
    firstName: user.firstName,
    lastName: user.lastName,
    verificationUrl,
    companyName: process.env.EMAIL_FROM_NAME || 'DonorHub',
    currentYear: new Date().getFullYear()
  };

  const html = getEmailTemplate('emailVerification', templateData);

  if (!html) {
    throw new AppError('Failed to load email verification template', 500);
  }

  return await sendEmail({
    to: user.email,
    subject: 'Verify Your Email Address',
    html,
    text: `Hello ${user.firstName},\n\n` +
          `Please click the link below to verify your email address:\n\n` +
          `${verificationUrl}\n\n` +
          `This link will expire in 10 minutes.\n\n` +
          `Best regards,\n` +
          `The ${process.env.EMAIL_FROM_NAME || 'DonorHub'} Team`
  });
};

// Send password reset email
const sendPasswordResetEmail = async (user, resetToken) => {
  const resetUrl = `${process.env.CLIENT_URL}/reset-password/${resetToken}`;

  const templateData = {
    firstName: user.firstName,
    lastName: user.lastName,
    resetUrl,
    companyName: process.env.EMAIL_FROM_NAME || 'DonorHub',
    currentYear: new Date().getFullYear()
  };

  const html = getEmailTemplate('passwordReset', templateData);

  if (!html) {
    throw new AppError('Failed to load password reset template', 500);
  }

  return await sendEmail({
    to: user.email,
    subject: 'Reset Your Password',
    html,
    text: `Hello ${user.firstName},\n\n` +
          `You requested to reset your password. Click the link below to proceed:\n\n` +
          `${resetUrl}\n\n` +
          `This link will expire in 10 minutes.\n\n` +
          `If you didn't request this password reset, please ignore this email.\n\n` +
          `Best regards,\n` +
          `The ${process.env.EMAIL_FROM_NAME || 'DonorHub'} Team`
  });
};

// Send donation confirmation
const sendDonationConfirmation = async (donor, campaign, donation) => {
  const campaignUrl = `${process.env.CLIENT_URL}/campaigns/${campaign.slug}`;

  const templateData = {
    donorFirstName: donor.firstName,
    donorLastName: donor.lastName,
    campaignTitle: campaign.title,
    amount: donation.amount,
    transactionId: donation.razorpayOrderId || donation._id,
    campaignUrl,
    companyName: process.env.EMAIL_FROM_NAME || 'DonorHub',
    currentYear: new Date().getFullYear()
  };

  const html = getEmailTemplate('donationConfirmation', templateData);

  if (!html) {
    throw new AppError('Failed to load donation confirmation template', 500);
  }

  return await sendEmail({
    to: donor.email,
    subject: `Thank you for your donation to ${campaign.title}`,
    html,
    text: `Dear ${donor.firstName},\n\n` +
          `Thank you for your generous donation of $${donation.amount} to ${campaign.title}!\n\n` +
          `Transaction ID: ${donation.razorpayOrderId || donation._id}\n\n` +
          `You can view the campaign here: ${campaignUrl}\n\n` +
          `Your support makes a real difference. Thank you for being part of our community!\n\n` +
          `Best regards,\n` +
          `The ${process.env.EMAIL_FROM_NAME || 'DonorHub'} Team`
  });
};

// Send campaign update to creator
const sendCampaignUpdateNotification = async (creator, campaign, update) => {
  const campaignUrl = `${process.env.CLIENT_URL}/campaigns/${campaign.slug}`;

  const templateData = {
    creatorFirstName: creator.firstName,
    creatorLastName: creator.lastName,
    campaignTitle: campaign.title,
    updateTitle: update.title,
    campaignUrl,
    companyName: process.env.EMAIL_FROM_NAME || 'DonorHub',
    currentYear: new Date().getFullYear()
  };

  const html = getEmailTemplate('campaignUpdateNotification', templateData);

  if (!html) {
    throw new AppError('Failed to load campaign update notification template', 500);
  }

  return await sendEmail({
    to: creator.email,
    subject: `New update for your campaign: ${campaign.title}`,
    html,
    text: `Hello ${creator.firstName},\n\n` +
          `A new update has been posted for your campaign "${campaign.title}":\n\n` +
          `Update: ${update.title}\n\n` +
          `View your campaign: ${campaignUrl}\n\n` +
          `Best regards,\n` +
          `The ${process.env.EMAIL_FROM_NAME || 'DonorHub'} Team`
  });
};

// Send donation notification to campaign creator
const sendDonationNotification = async (creator, donor, campaign, donation) => {
  const campaignUrl = `${process.env.CLIENT_URL}/campaigns/${campaign.slug}`;
  const donorName = donation.isAnonymous ? 'Anonymous Donor' : `${donor.firstName} ${donor.lastName}`;

  const templateData = {
    creatorFirstName: creator.firstName,
    creatorLastName: creator.lastName,
    campaignTitle: campaign.title,
    donorName,
    amount: donation.amount,
    message: donation.message || '',
    campaignUrl,
    companyName: process.env.EMAIL_FROM_NAME || 'DonorHub',
    currentYear: new Date().getFullYear()
  };

  const html = getEmailTemplate('donationNotification', templateData);

  if (!html) {
    throw new AppError('Failed to load donation notification template', 500);
  }

  return await sendEmail({
    to: creator.email,
    subject: `New donation received for ${campaign.title}`,
    html,
    text: `Hello ${creator.firstName},\n\n` +
          `Great news! You've received a new donation for your campaign "${campaign.title}":\n\n` +
          `Donor: ${donorName}\n` +
          `Amount: $${donation.amount}\n\n` +
          `${donation.message ? `Message: ${donation.message}\n\n` : ''}` +
          `View your campaign: ${campaignUrl}\n\n` +
          `Congratulations on your progress!\n\n` +
          `Best regards,\n` +
          `The ${process.env.EMAIL_FROM_NAME || 'DonorHub'} Team`
  });
};

// Send campaign approval notification
const sendCampaignApprovalNotification = async (creator, campaign) => {
  const campaignUrl = `${process.env.CLIENT_URL}/campaigns/${campaign.slug}`;

  const templateData = {
    creatorFirstName: creator.firstName,
    creatorLastName: creator.lastName,
    campaignTitle: campaign.title,
    campaignUrl,
    companyName: process.env.EMAIL_FROM_NAME || 'DonorHub',
    currentYear: new Date().getFullYear()
  };

  const html = getEmailTemplate('campaignApproval', templateData);

  if (!html) {
    throw new AppError('Failed to load campaign approval template', 500);
  }

  return await sendEmail({
    to: creator.email,
    subject: `Your campaign "${campaign.title}" has been approved!`,
    html,
    text: `Hello ${creator.firstName},\n\n` +
          `Great news! Your campaign "${campaign.title}" has been approved and is now live.\n\n` +
          `View your campaign: ${campaignUrl}\n\n` +
          `Good luck with your fundraising!\n\n` +
          `Best regards,\n` +
          `The ${process.env.EMAIL_FROM_NAME || 'DonorHub'} Team`
  });
};

// Send campaign rejection notification
const sendCampaignRejectionNotification = async (creator, campaign, rejectionReason) => {
  const templateData = {
    creatorFirstName: creator.firstName,
    creatorLastName: creator.lastName,
    campaignTitle: campaign.title,
    rejectionReason,
    companyName: process.env.EMAIL_FROM_NAME || 'DonorHub',
    currentYear: new Date().getFullYear()
  };

  const html = getEmailTemplate('campaignRejection', templateData);

  if (!html) {
    throw new AppError('Failed to load campaign rejection template', 500);
  }

  return await sendEmail({
    to: creator.email,
    subject: `Your campaign "${campaign.title}" needs revision`,
    html,
    text: `Hello ${creator.firstName},\n\n` +
          `Your campaign "${campaign.title}" requires some revisions before it can be approved.\n\n` +
          `Reason: ${rejectionReason}\n\n` +
          `Please update your campaign and submit it again for review.\n\n` +
          `If you have any questions, please contact our support team.\n\n` +
          `Best regards,\n` +
          `The ${process.env.EMAIL_FROM_NAME || 'DonorHub'} Team`
  });
};

// Send monthly newsletter
const sendMonthlyNewsletter = async (users, newsletterContent) => {
  const results = [];

  for (const user of users) {
    const templateData = {
      firstName: user.firstName,
      lastName: user.lastName,
      ...newsletterContent,
      companyName: process.env.EMAIL_FROM_NAME || 'DonorHub',
      currentYear: new Date().getFullYear()
    };

    const html = getEmailTemplate('newsletter', templateData);

    if (html) {
      try {
        const result = await sendEmail({
          to: user.email,
          subject: newsletterContent.subject || `${process.env.EMAIL_FROM_NAME || 'DonorHub'} Monthly Newsletter`,
          html,
          text: newsletterContent.textContent || 'Check out our latest updates and success stories!'
        });
        results.push({ success: true, email: user.email, messageId: result.messageId });
      } catch (error) {
        results.push({ success: false, email: user.email, error: error.message });
      }
    } else {
      results.push({ success: false, email: user.email, error: 'Failed to load newsletter template' });
    }
  }

  return results;
};

// Verify email configuration
const verifyEmailConfig = async () => {
  try {
    const transporter = createTransporter();
    await transporter.verify();
    console.log('Email configuration verified successfully');
    return true;
  } catch (error) {
    console.error('Email configuration verification failed:', error);
    return false;
  }
};

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendDonationConfirmation,
  sendCampaignUpdateNotification,
  sendDonationNotification,
  sendCampaignApprovalNotification,
  sendCampaignRejectionNotification,
  sendMonthlyNewsletter,
  verifyEmailConfig,
  createTransporter,
  getEmailTemplate
};