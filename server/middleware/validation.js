const { body, param, query, validationResult } = require('express-validator');
const { ValidationError } = require('./errorHandler');

// Handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorDetails = errors.array().map(error => ({
      field: error.path,
      message: error.msg,
      value: error.value,
      location: error.location
    }));

    return next(new ValidationError('Validation failed', errorDetails));
  }
  next();
};

// User validation rules
const validateUserRegistration = [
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
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail()
    .matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)
    .withMessage('Please provide a valid email address'),

  body('password')
    .isLength({ min: 6, max: 128 })
    .withMessage('Password must be between 6 and 128 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),

  body('role')
    .optional()
    .isIn(['donor', 'creator'])
    .withMessage('Role must be either donor or creator'),

  body('phone')
    .optional()
    .matches(/^[+]?[\d\s\-()]+$/)
    .withMessage('Please provide a valid phone number'),

  handleValidationErrors
];

const validateUserLogin = [
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .notEmpty()
    .withMessage('Password is required'),

  handleValidationErrors
];

const validateUserUpdate = [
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
    .matches(/^[+]?[\d\s\-()]+$/)
    .withMessage('Please provide a valid phone number'),

  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Bio cannot exceed 500 characters'),

  body('location.address')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Address cannot exceed 200 characters'),

  body('location.city')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('City cannot exceed 100 characters'),

  body('location.state')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('State cannot exceed 100 characters'),

  body('location.country')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Country cannot exceed 100 characters'),

  body('location.zipCode')
    .optional()
    .trim()
    .matches(/^[A-Za-z0-9\s\-]+$/)
    .withMessage('Please provide a valid zip code'),

  handleValidationErrors
];

const validatePasswordChange = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),

  body('newPassword')
    .isLength({ min: 6, max: 128 })
    .withMessage('New password must be between 6 and 128 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('New password must contain at least one lowercase letter, one uppercase letter, and one number'),

  handleValidationErrors
];

const validatePasswordReset = [
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  handleValidationErrors
];

const validatePasswordResetConfirm = [
  body('token')
    .notEmpty()
    .withMessage('Reset token is required'),

  body('password')
    .isLength({ min: 6, max: 128 })
    .withMessage('Password must be between 6 and 128 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),

  handleValidationErrors
];

// Campaign validation rules
const validateCampaignCreation = [
  body('title')
    .trim()
    .isLength({ min: 10, max: 200 })
    .withMessage('Campaign title must be between 10 and 200 characters'),

  body('description')
    .trim()
    .isLength({ min: 50, max: 5000 })
    .withMessage('Campaign description must be between 50 and 5000 characters'),

  body('category')
    .isIn(['Education', 'Healthcare', 'Clean Water', 'Environment', 'Disaster Relief', 'Community Development', 'Animal Welfare', 'Arts & Culture', 'Technology', 'Other'])
    .withMessage('Please select a valid category'),

  body('targetAmount')
    .isFloat({ min: 100, max: 10000000 })
    .withMessage('Target amount must be between $100 and $10,000,000'),

  body('endDate')
    .isISO8601()
    .toDate()
    .custom((value) => {
      if (new Date(value) <= new Date()) {
        throw new Error('End date must be in the future');
      }
      return true;
    })
    .withMessage('End date must be in the future'),

  body('story')
    .optional()
    .trim()
    .isLength({ max: 10000 })
    .withMessage('Campaign story cannot exceed 10,000 characters'),

  body('mainImage')
    .optional()
    .isURL()
    .withMessage('Please provide a valid image URL'),

  body('videoUrl')
    .optional()
    .isURL()
    .withMessage('Please provide a valid video URL')
    .custom((value) => {
      if (value) {
        const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|vimeo\.com\/).+/;
        if (!youtubeRegex.test(value)) {
          throw new Error('Video URL must be from YouTube or Vimeo');
        }
      }
      return true;
    }),

  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),

  body('tags.*')
    .optional()
    .trim()
    .isLength({ min: 2, max: 30 })
    .withMessage('Each tag must be between 2 and 30 characters'),

  body('location.address')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Address cannot exceed 200 characters'),

  body('location.city')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('City cannot exceed 100 characters'),

  body('location.state')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('State cannot exceed 100 characters'),

  body('location.country')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Country cannot exceed 100 characters'),

  body('location.zipCode')
    .optional()
    .trim()
    .matches(/^[A-Za-z0-9\s\-]+$/)
    .withMessage('Please provide a valid zip code'),

  handleValidationErrors
];

const validateCampaignUpdate = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 10, max: 200 })
    .withMessage('Campaign title must be between 10 and 200 characters'),

  body('description')
    .optional()
    .trim()
    .isLength({ min: 50, max: 5000 })
    .withMessage('Campaign description must be between 50 and 5000 characters'),

  body('story')
    .optional()
    .trim()
    .isLength({ max: 10000 })
    .withMessage('Campaign story cannot exceed 10,000 characters'),

  body('mainImage')
    .optional()
    .isURL()
    .withMessage('Please provide a valid image URL'),

  body('videoUrl')
    .optional()
    .isURL()
    .withMessage('Please provide a valid video URL')
    .custom((value) => {
      if (value) {
        const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|vimeo\.com\/).+/;
        if (!youtubeRegex.test(value)) {
          throw new Error('Video URL must be from YouTube or Vimeo');
        }
      }
      return true;
    }),

  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),

  body('tags.*')
    .optional()
    .trim()
    .isLength({ min: 2, max: 30 })
    .withMessage('Each tag must be between 2 and 30 characters'),

  body('location.address')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Address cannot exceed 200 characters'),

  body('location.city')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('City cannot exceed 100 characters'),

  body('location.state')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('State cannot exceed 100 characters'),

  body('location.country')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Country cannot exceed 100 characters'),

  handleValidationErrors
];

// Donation validation rules
const validateDonation = [
  body('campaignId')
    .isMongoId()
    .withMessage('Please provide a valid campaign ID'),

  body('amount')
    .isFloat({ min: 1, max: 100000 })
    .withMessage('Donation amount must be between $1 and $100,000'),

  body('isAnonymous')
    .optional()
    .isBoolean()
    .withMessage('isAnonymous must be a boolean'),

  body('message')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Donation message cannot exceed 500 characters'),

  handleValidationErrors
];

// Blog validation rules
const validateBlogCreation = [
  body('title')
    .trim()
    .isLength({ min: 10, max: 200 })
    .withMessage('Blog title must be between 10 and 200 characters'),

  body('content')
    .trim()
    .isLength({ min: 100, max: 50000 })
    .withMessage('Blog content must be between 100 and 50,000 characters'),

  body('excerpt')
    .trim()
    .isLength({ min: 50, max: 500 })
    .withMessage('Blog excerpt must be between 50 and 500 characters'),

  body('category')
    .isIn(['Success Stories', 'Fundraising Tips', 'Nonprofit Management', 'Community Impact', 'Technology', 'Other'])
    .withMessage('Please select a valid category'),

  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),

  body('tags.*')
    .optional()
    .trim()
    .isLength({ min: 2, max: 30 })
    .withMessage('Each tag must be between 2 and 30 characters'),

  body('featuredImage')
    .optional()
    .isURL()
    .withMessage('Please provide a valid featured image URL'),

  handleValidationErrors
];

const validateBlogUpdate = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 10, max: 200 })
    .withMessage('Blog title must be between 10 and 200 characters'),

  body('content')
    .optional()
    .trim()
    .isLength({ min: 100, max: 50000 })
    .withMessage('Blog content must be between 100 and 50,000 characters'),

  body('excerpt')
    .optional()
    .trim()
    .isLength({ min: 50, max: 500 })
    .withMessage('Blog excerpt must be between 50 and 500 characters'),

  body('category')
    .optional()
    .isIn(['Success Stories', 'Fundraising Tips', 'Nonprofit Management', 'Community Impact', 'Technology', 'Other'])
    .withMessage('Please select a valid category'),

  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),

  body('tags.*')
    .optional()
    .trim()
    .isLength({ min: 2, max: 30 })
    .withMessage('Each tag must be between 2 and 30 characters'),

  body('featuredImage')
    .optional()
    .isURL()
    .withMessage('Please provide a valid featured image URL'),

  handleValidationErrors
];

// Parameter validation
const validateMongoId = (paramName = 'id') => [
  param(paramName)
    .isMongoId()
    .withMessage(`Please provide a valid ${paramName}`),
  handleValidationErrors
];

// Query validation
const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),

  handleValidationErrors
];

const validateCampaignSearch = [
  query('q')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Search query must be between 2 and 100 characters'),

  query('category')
    .optional()
    .isIn(['Education', 'Healthcare', 'Clean Water', 'Environment', 'Disaster Relief', 'Community Development', 'Animal Welfare', 'Arts & Culture', 'Technology', 'Other'])
    .withMessage('Please select a valid category'),

  query('minAmount')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Minimum amount must be a positive number'),

  query('maxAmount')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Maximum amount must be a positive number'),

  query('urgency')
    .optional()
    .isIn(['low', 'medium', 'high', 'critical'])
    .withMessage('Please select a valid urgency level'),

  query('sortBy')
    .optional()
    .isIn(['createdAt', 'endDate', 'targetAmount', 'currentAmount', 'title'])
    .withMessage('Please select a valid sort field'),

  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be either asc or desc'),

  ...validatePagination
];

module.exports = {
  handleValidationErrors,
  validateUserRegistration,
  validateUserLogin,
  validateUserUpdate,
  validatePasswordChange,
  validatePasswordReset,
  validatePasswordResetConfirm,
  validateCampaignCreation,
  validateCampaignUpdate,
  validateDonation,
  validateBlogCreation,
  validateBlogUpdate,
  validateMongoId,
  validatePagination,
  validateCampaignSearch
};