// server/middleware/security.js
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const { ValidationError } = require('./errorHandler');

// ---------- Generic validator wrapper ----------
const validateInput = (validators) => {
  return async (req, res, next) => {
    try {
      if (Array.isArray(validators)) {
        await Promise.all(validators.map((v) => v.run(req)));
      }

      const result = validationResult(req);
      if (!result.isEmpty()) {
        const details = result.array().map((err) => ({
          field: err.param,
          message: err.msg,
          value: err.value,
        }));

        return next(new ValidationError('Validation failed', details));
      }

      next();
    } catch (err) {
      next(err);
    }
  };
};

// ---------- Rate limiters ----------
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 mins
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many auth attempts. Please try again later.',
  },
});

const campaignRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 mins
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many campaign actions. Please slow down.',
  },
});
const statsRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 120,               // dashboards poll often
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many dashboard requests. Please slow down.',
  },
});

// ---------- Auth validations ----------
const userRegistrationValidation = [
  body('firstName')
    .trim()
    .notEmpty()
    .withMessage('First name is required')
    .isLength({ min: 2, max: 50 })
    .withMessage('First name must be between 2 and 50 characters'),

  body('lastName')
    .trim()
    .notEmpty()
    .withMessage('Last name is required')
    .isLength({ min: 2, max: 50 })
    .withMessage('Last name must be between 2 and 50 characters'),

  body('email')
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage(
      'Password must contain at least one uppercase letter, one lowercase letter, and one number'
    ),

  body('role')
    .optional()
    .isIn(['donor', 'creator', 'admin'])
    .withMessage('Role must be donor, creator, or admin'),
];

const userLoginValidation = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

// ---------- Campaign validations ----------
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
    .isIn([
      'Education',
      'Healthcare',
      'Disaster Relief',
      'Environment',
      'Children',
      'Women Empowerment',
      'Animal Welfare',
      'Elderly Care',
      'Clean Water',
    ])
    .withMessage('Please select a valid category'),

  body('targetAmount')
    .isNumeric()
    .withMessage('Target amount must be a number')
    .isFloat({ min: 1000, max: 10000000 })
    .withMessage('Target amount must be between ₹1000 and ₹1,00,00,000'),

  body('endDate')
    .isISO8601()
    .withMessage('Please provide a valid end date'),
];

module.exports = {
  validateInput,
  authRateLimiter,
  campaignRateLimiter,
  statsRateLimiter,
  userRegistrationValidation,
  userLoginValidation,
  campaignValidation,
};
