const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { body } = require('express-validator');

const User = require('../models/User');
const { generateToken, verifyToken, authorizeOwnerOrAdmin } = require('../middleware/auth');
const { validateInput, userRegistrationValidation, userLoginValidation, authRateLimiter } = require('../middleware/security');
const { catchAsync, ConflictError, UnauthorizedError, ValidationError } = require('../middleware/errorHandler');
const { sendWelcomeEmail, sendPasswordResetEmail } = require('../services/email');

const router = express.Router();

// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public
router.post('/register', authRateLimiter, validateInput(userRegistrationValidation), catchAsync(async (req, res) => {
  const { firstName, lastName, email, password, role = 'donor' } = req.body;

  // Check if user already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new ConflictError('Email is already registered');
  }

  // Create new user
  const user = new User({
    firstName,
    lastName,
    email,
    password,
    role
  });

  await user.save();

  // Generate JWT token
  const token = generateToken(user._id, user.role);

  // Generate email verification token
  const verificationToken = user.generateEmailVerificationToken();
  await user.save({ validateBeforeSave: false });

  // Send welcome email (async, don't wait for it)
  sendWelcomeEmail(user.email, user.firstName, verificationToken).catch(err => {
    console.error('Failed to send welcome email:', err);
  });

  // Remove sensitive fields from response
  const userResponse = user.toPublicJSON();

  res.status(201).json({
    success: true,
    message: 'User registered successfully. Please check your email for verification.',
    data: {
      user: userResponse,
      token
    }
  });
}));

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
router.post('/login', authRateLimiter, validateInput(userLoginValidation), catchAsync(async (req, res) => {
  const { email, password } = req.body;

  // Find user with password field
  const user = await User.findOne({ email }).select('+password');

  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  // Check if user is active
  if (!user.isActive) {
    throw new UnauthorizedError('Your account has been deactivated. Please contact support.');
  }

  // Verify password
  const isPasswordValid = await user.comparePassword(password);

  if (!isPasswordValid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  // Update last login
  user.lastLogin = new Date();
  await user.save({ validateBeforeSave: false });

  // Generate JWT token
  const token = generateToken(user._id, user.role);

  // Remove sensitive fields from response
  const userResponse = user.toPublicJSON();

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: userResponse,
      token
    }
  });
}));

// @route   POST /api/auth/logout
// @desc    Logout user (client-side token removal)
// @access  Private
router.post('/logout', verifyToken, catchAsync(async (req, res) => {
  // In a real implementation with Redis blacklist:
  // await redis.set(`blacklist_${req.token}`, 'true', 'EX', 7 * 24 * 60 * 60);

  res.status(200).json({
    success: true,
    message: 'Logout successful'
  });
}));

// @route   GET /api/auth/profile
// @desc    Get current user profile
// @access  Private
router.get('/profile', verifyToken, catchAsync(async (req, res) => {
  const userResponse = req.user.toPublicJSON();

  res.status(200).json({
    success: true,
    data: {
      user: userResponse
    }
  });
}));

// @route   PUT /api/auth/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', verifyToken, validateInput([
  body('firstName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('First name must be between 2 and 50 characters')
    .matches(/^[a-zA-Z\s]+$/)
    .withMessage('First name can only contain letters and spaces'),

  body('lastName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Last name must be between 2 and 50 characters')
    .matches(/^[a-zA-Z\s]+$/)
    .withMessage('Last name can only contain letters and spaces'),

  body('phone')
    .optional()
    .trim()
    .matches(/^[+]?[\d\s\-()]+$/)
    .withMessage('Please enter a valid phone number'),

  body('avatar')
    .optional()
    .isURL()
    .withMessage('Avatar must be a valid URL')
]), catchAsync(async (req, res) => {
  const { firstName, lastName, phone, avatar } = req.body;

  // Update user fields
  const updatedFields = {};
  if (firstName !== undefined) updatedFields.firstName = firstName;
  if (lastName !== undefined) updatedFields.lastName = lastName;
  if (phone !== undefined) updatedFields.phone = phone;
  if (avatar !== undefined) updatedFields.avatar = avatar;

  const user = await User.findByIdAndUpdate(
    req.user._id,
    updatedFields,
    { new: true, runValidators: true }
  );

  const userResponse = user.toPublicJSON();

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: {
      user: userResponse
    }
  });
}));

// @route   POST /api/auth/change-password
// @desc    Change user password
// @access  Private
router.post('/change-password', verifyToken, authRateLimiter, validateInput([
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),

  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('New password must contain at least one uppercase letter, one lowercase letter, and one number'),

  body('confirmPassword')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('Password confirmation does not match');
      }
      return true;
    })
]), catchAsync(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  // Get user with password
  const user = await User.findById(req.user._id).select('+password');

  // Verify current password
  const isCurrentPasswordValid = await user.comparePassword(currentPassword);

  if (!isCurrentPasswordValid) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  // Update password
  user.password = newPassword;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password changed successfully'
  });
}));

// @route   POST /api/auth/forgot-password
// @desc    Forgot password - send reset email
// @access  Public
router.post('/forgot-password', authRateLimiter, validateInput([
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail()
]), catchAsync(async (req, res) => {
  const { email } = req.body;

  const user = await User.findOne({ email });

  if (!user) {
    // Don't reveal that user doesn't exist
    return res.status(200).json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent.'
    });
  }

  // Generate reset token
  const resetToken = user.generatePasswordResetToken();
  await user.save({ validateBeforeSave: false });

  // Send reset email (async, don't wait for it)
  sendPasswordResetEmail(user.email, user.firstName, resetToken).catch(err => {
    console.error('Failed to send password reset email:', err);
  });

  res.status(200).json({
    success: true,
    message: 'If an account with that email exists, a password reset link has been sent.'
  });
}));

// @route   POST /api/auth/reset-password
// @desc    Reset password with token
// @access  Public
router.post('/reset-password', authRateLimiter, validateInput([
  body('token')
    .notEmpty()
    .withMessage('Reset token is required'),

  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number'),

  body('confirmPassword')
    .custom((value, { req }) => {
      if (value !== req.body.password) {
        throw new Error('Password confirmation does not match');
      }
      return true;
    })
]), catchAsync(async (req, res) => {
  const { token, password } = req.body;

  // Hash token and find user
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: Date.now() }
  }).select('+passwordResetToken passwordResetExpires');

  if (!user) {
    throw new ValidationError('Invalid or expired reset token');
  }

  // Set new password
  user.password = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password reset successful. You can now login with your new password.'
  });
}));

// @route   GET /api/auth/verify-email/:token
// @desc    Verify email address
// @access  Public
router.get('/verify-email/:token', catchAsync(async (req, res) => {
  const { token } = req.params;

  // Hash token and find user
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    emailVerificationToken: hashedToken
  }).select('+emailVerificationToken');

  if (!user) {
    throw new ValidationError('Invalid or expired verification token');
  }

  // Verify email
  user.isVerified = true;
  user.emailVerificationToken = undefined;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Email verified successfully'
  });
}));

// @route   POST /api/auth/resend-verification
// @desc    Resend email verification
// @access  Private
router.post('/resend-verification', verifyToken, authRateLimiter, catchAsync(async (req, res) => {
  if (req.user.isVerified) {
    return res.status(400).json({
      success: false,
      error: 'Email is already verified'
    });
  }

  // Generate new verification token
  const verificationToken = req.user.generateEmailVerificationToken();
  await req.user.save({ validateBeforeSave: false });

  // Send verification email (async, don't wait for it)
  sendWelcomeEmail(req.user.email, req.user.firstName, verificationToken).catch(err => {
    console.error('Failed to send verification email:', err);
  });

  res.status(200).json({
    success: true,
    message: 'Verification email sent successfully'
  });
}));

module.exports = router;