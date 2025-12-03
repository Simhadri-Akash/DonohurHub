const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const { body, validationResult } = require('express-validator');

// General rate limiter
const createRateLimiter = (options = {}) => {
  return rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: {
      success: false,
      error: 'Too many requests from this IP, please try again later.'
    },
    standardHeaders: true,
    legacyHeaders: false,
    ...options
  });
};

// Strict rate limiter for authentication routes
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 auth requests per windowMs
  message: {
    success: false,
    error: 'Too many authentication attempts, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true
});

// Donation rate limiter
const donationRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 3, // limit each IP to 3 donation attempts per minute
  message: {
    success: false,
    error: 'Too many donation attempts, please wait before trying again.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Campaign creation rate limiter
const campaignRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // limit each user to 3 campaign creations per hour
  keyGenerator: (req) => req.user ? req.user._id.toString() : req.ip,
  message: {
    success: false,
    error: 'Too many campaign creations, please wait before trying again.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Contact form rate limiter
const contactRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 2, // limit each IP to 2 contact form submissions per hour
  message: {
    success: false,
    error: 'Too many contact form submissions, please wait before trying again.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Input validation middleware
const validateInput = (validations) => {
  return async (req, res, next) => {
    await Promise.all(validations.map(validation => validation.run(req)));

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors.array().map(error => ({
          field: error.param,
          message: error.msg,
          value: error.value
        }))
      });
    }

    next();
  };
};

// Common validation schemas
const userRegistrationValidation = [
  body('firstName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('First name must be between 2 and 50 characters')
    .matches(/^[a-zA-Z\s]+$/)
    .withMessage('First name can only contain letters and spaces'),

  body('lastName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Last name must be between 2 and 50 characters')
    .matches(/^[a-zA-Z\s]+$/)
    .withMessage('Last name can only contain letters and spaces'),

  body('email')
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number'),

  body('role')
    .optional()
    .isIn(['donor', 'creator'])
    .withMessage('Role must be either donor or creator')
];

const userLoginValidation = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .notEmpty()
    .withMessage('Password is required')
];

const campaignValidation = [
  body('title')
    .trim()
    .isLength({ min: 10, max: 200 })
    .withMessage('Title must be between 10 and 200 characters'),

  body('description')
    .trim()
    .isLength({ min: 50, max: 5000 })
    .withMessage('Description must be between 50 and 5000 characters'),

  body('category')
    .isIn(['education', 'healthcare', 'disaster_relief', 'environment', 'animal_welfare', 'other'])
    .withMessage('Please select a valid category'),

  body('targetAmount')
    .isNumeric()
    .withMessage('Target amount must be a number')
    .isFloat({ min: 1000, max: 10000000 })
    .withMessage('Target amount must be between ₹1000 and ₹1,00,00,000'),

  body('endDate')
    .isISO8601()
    .withMessage('Please provide a valid end date')
    .custom((value) => {
      const endDate = new Date(value);
      const now = new Date();
      const minEndDate = new Date(now.getTime() + 24 * 60 * 60 * 1000); // At least 24 hours from now

      if (endDate <= minEndDate) {
        throw new Error('Campaign must run for at least 24 hours');
      }

      const maxEndDate = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000); // Maximum 1 year from now
      if (endDate > maxEndDate) {
        throw new Error('Campaign duration cannot exceed 1 year');
      }

      return true;
    }),

  body('images')
    .optional()
    .isArray({ max: 5 })
    .withMessage('You can upload up to 5 images'),

  body('images.*')
    .optional()
    .isURL()
    .withMessage('Each image must be a valid URL'),

  body('tags')
    .optional()
    .isArray({ max: 10 })
    .withMessage('You can add up to 10 tags'),

  body('tags.*')
    .optional()
    .trim()
    .isLength({ max: 30 })
    .withMessage('Each tag cannot exceed 30 characters')
];

const donationValidation = [
  body('campaignId')
    .isMongoId()
    .withMessage('Invalid campaign ID'),

  body('amount')
    .isNumeric()
    .withMessage('Donation amount must be a number')
    .isFloat({ min: 1, max: 1000000 })
    .withMessage('Donation amount must be between ₹1 and ₹10,00,000'),

  body('isAnonymous')
    .optional()
    .isBoolean()
    .withMessage('isAnonymous must be a boolean'),

  body('message')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Message cannot exceed 500 characters')
];

const blogValidation = [
  body('title')
    .trim()
    .isLength({ min: 10, max: 200 })
    .withMessage('Title must be between 10 and 200 characters'),

  body('content')
    .trim()
    .isLength({ min: 100 })
    .withMessage('Content must be at least 100 characters'),

  body('excerpt')
    .trim()
    .isLength({ min: 50, max: 300 })
    .withMessage('Excerpt must be between 50 and 300 characters'),

  body('tags')
    .optional()
    .isArray({ max: 10 })
    .withMessage('You can add up to 10 tags'),

  body('tags.*')
    .optional()
    .trim()
    .isLength({ max: 30 })
    .withMessage('Each tag cannot exceed 30 characters'),

  body('featuredImage')
    .optional()
    .isURL()
    .withMessage('Featured image must be a valid URL')
];

// XSS protection middleware
const xssProtection = (req, res, next) => {
  // Remove potential XSS characters from string inputs
  const sanitizeString = (str) => {
    if (typeof str !== 'string') return str;
    return str
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+\s*=/gi, '');
  };

  const sanitizeObj = (obj) => {
    if (typeof obj !== 'object' || obj === null) return obj;

    for (const key in obj) {
      if (typeof obj[key] === 'string') {
        obj[key] = sanitizeString(obj[key]);
      } else if (typeof obj[key] === 'object') {
        obj[key] = sanitizeObj(obj[key]);
      }
    }
    return obj;
  };

  req.body = sanitizeObj(req.body);
  req.query = sanitizeObj(req.query);
  req.params = sanitizeObj(req.params);

  next();
};

// CORS middleware for specific origins
const corsOptions = {
  origin: function (origin, callback) {
    const allowedOrigins = process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(',')
      : ['http://localhost:3000', 'http://localhost:5173'];

    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);

    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200
};

module.exports = {
  createRateLimiter,
  authRateLimiter,
  donationRateLimiter,
  campaignRateLimiter,
  contactRateLimiter,
  validateInput,
  userRegistrationValidation,
  userLoginValidation,
  campaignValidation,
  donationValidation,
  blogValidation,
  xssProtection,
  corsOptions
};