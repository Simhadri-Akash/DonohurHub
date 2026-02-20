// server/routes/auth.js
const express = require('express');
const crypto = require('crypto');
const { body } = require('express-validator');

const User = require('../models/User');
const {
  generateToken,
  verifyToken,
} = require('../middleware/auth');

const {
  validateInput,
  userRegistrationValidation,
  userLoginValidation,
  authRateLimiter,
} = require('../middleware/security');

const {
  catchAsync,
  ConflictError,
  UnauthorizedError,
  ValidationError,
} = require('../middleware/errorHandler');

const {
  sendWelcomeEmail,
  sendPasswordResetEmail,
} = require('../services/email');

const router = express.Router();

// Register
router.post(
  '/register',
  authRateLimiter,
  validateInput(userRegistrationValidation),
  catchAsync(async (req, res) => {
    const { firstName, lastName, email, password, role = 'donor' } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new ConflictError('Email is already registered');
    }

    const user = new User({
      firstName,
      lastName,
      email,
      password,
      role,
    });

    await user.save();

    const token = generateToken(user._id, user.role);

    const verificationToken = user.generateEmailVerificationToken();
    await user.save({ validateBeforeSave: false });

    sendWelcomeEmail(
      user.email,
      user.firstName,
      verificationToken
    ).catch((err) => {
      console.error('Failed to send welcome email:', err);
    });

    const userResponse = {
      id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      isVerified: user.isVerified,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    res.status(201).json({
      success: true,
      message:
        'User registered successfully. Please check your email for verification.',
      data: {
        user: userResponse,
        token,
      },
    });
  })
);

// Login
router.post(
  '/login',
  authRateLimiter,
  validateInput(userLoginValidation),
  catchAsync(async (req, res) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+password');

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedError(
        'Your account has been deactivated. Please contact support.'
      );
    }

    const isPasswordValid = await user.matchPassword(password);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = generateToken(user._id, user.role);

    const userResponse = {
      id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      isVerified: user.isVerified,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: userResponse,
        token,
      },
    });
  })
);
router.post('/logout', (req, res) => {
  // If you used cookies, you can clear it:
  // res.clearCookie('token', { httpOnly: true, sameSite: 'lax' });

  return res.status(200).json({
    success: true,
    message: 'Logged out'
  });
});
// logout, profile, change-password, forgot/reset email routes follow (kept same as your version)

module.exports = router;
