const express = require('express');
const mongoose = require('mongoose');
const { body } = require('express-validator');

const Campaign = require('../models/Campaign');
const Donation = require('../models/Donation');
const { verifyToken, authorizeRoles, authorizeCreatorOrAdmin } = require('../middleware/auth');
const { validateInput, campaignValidation, campaignRateLimiter } = require('../middleware/security');
const { catchAsync, NotFoundError, ForbiddenError, ValidationError } = require('../middleware/errorHandler');
const { uploadImages } = require('../services/upload');

const router = express.Router();

// @route   GET /api/campaigns
// @desc    Get all campaigns (public)
// @access  Public
router.get('/', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 12,
    category,
    status = 'verified',
    search,
    sortBy = 'createdAt',
    sortOrder = 'desc',
    featured,
    urgent
  } = req.query;

  // Build query
  const query = { status: { $in: ['verified', 'active', 'completed'] } };

  // Filter by status
  if (status && status !== 'all') {
    if (status === 'active') {
      query.status = 'active';
      query.endDate = { $gt: new Date() };
    } else if (status === 'completed') {
      query.status = 'completed';
    } else if (status === 'verified') {
      query.status = { $in: ['verified', 'active'] };
    }
  }

  // Filter by category
  if (category) {
    query.category = category;
  }

  // Filter by featured
  if (featured === 'true') {
    query.isFeatured = true;
  }

  // Filter by urgent
  if (urgent === 'true') {
    query.urgent = true;
  }

  // Search functionality
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { tags: { $in: [new RegExp(search, 'i')] } }
    ];
  }

  // Sort options
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  // Execute query with pagination
  const [campaigns, total] = await Promise.all([
    Campaign.find(query)
      .populate('creatorId', 'firstName lastName avatar')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit)),
    Campaign.countDocuments(query)
  ]);

  // Add pagination info
  const pagination = {
    current: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    total,
    hasNext: parseInt(page) < Math.ceil(total / parseInt(limit)),
    hasPrev: parseInt(page) > 1
  };

  res.status(200).json({
    success: true,
    data: {
      campaigns,
      pagination
    }
  });
}));

// @route   GET /api/campaigns/featured
// @desc    Get featured campaigns
// @access  Public
router.get('/featured', catchAsync(async (req, res) => {
  const campaigns = await Campaign.findFeatured();

  res.status(200).json({
    success: true,
    data: {
      campaigns
    }
  });
}));

// @route   GET /api/campaigns/categories
// @desc    Get campaign categories with counts
// @access  Public
router.get('/categories', catchAsync(async (req, res) => {
  const categories = await Campaign.aggregate([
    {
      $match: {
        status: { $in: ['verified', 'active', 'completed'] }
      }
    },
    {
      $group: {
        _id: '$category',
        count: { $sum: 1 },
        totalAmount: { $sum: '$currentAmount' },
        averageProgress: { $avg: { $multiply: [{ $divide: ['$currentAmount', '$targetAmount'] }, 100] } }
      }
    },
    {
      $sort: { count: -1 }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      categories
    }
  });
}));

// @route   GET /api/campaigns/stats
// @desc    Get campaign statistics
// @access  Public
router.get('/stats', catchAsync(async (req, res) => {
  const stats = await Promise.all([
    // Total campaigns
    Campaign.countDocuments({ status: { $in: ['verified', 'active', 'completed'] } }),
    // Active campaigns
    Campaign.countDocuments({ status: 'active' }),
    // Completed campaigns
    Campaign.countDocuments({ status: 'completed' }),
    // Total amount raised
    Campaign.aggregate([
      { $match: { status: { $in: ['active', 'completed'] } } },
      { $group: { _id: null, total: { $sum: '$currentAmount' } } }
    ]),
    // Campaigns by category
    Campaign.aggregate([
      { $match: { status: { $in: ['verified', 'active', 'completed'] } } },
      { $group: { _id: '$category', count: { $sum: 1 } } }
    ])
  ]);

  const [totalCampaigns, activeCampaigns, completedCampaigns, totalRaisedResult, campaignsByCategory] = stats;

  res.status(200).json({
    success: true,
    data: {
      totalCampaigns,
      activeCampaigns,
      completedCampaigns,
      totalRaised: totalRaisedResult[0]?.total || 0,
      campaignsByCategory
    }
  });
}));

// @route   GET /api/campaigns/:id
// @desc    Get campaign by ID
// @access  Public
router.get('/:id', catchAsync(async (req, res) => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ValidationError('Invalid campaign ID');
  }

  const campaign = await Campaign.findById(id)
    .populate('creatorId', 'firstName lastName avatar email')
    .populate({
      path: 'donorCount',
      match: { status: 'completed' }
    });

  if (!campaign) {
    throw new NotFoundError('Campaign');
  }

  // Only show verified/active/completed campaigns to public
  if (!['verified', 'active', 'completed'].includes(campaign.status)) {
    throw new NotFoundError('Campaign');
  }

  // Get recent donations for this campaign
  const recentDonations = await Donation.findByCampaign(id, {
    status: 'completed',
    limit: 10
  }).populate('donorId', 'firstName lastName avatar');

  // Get campaign statistics
  const donationStats = await Donation.getStats(id);

  res.status(200).json({
    success: true,
    data: {
      campaign,
      recentDonations: recentDonations.map(donation => ({
        ...donation.toObject(),
        displayName: donation.isAnonymous ? 'Anonymous Donor' : donation.donorId?.fullName || 'Anonymous'
      })),
      stats: donationStats
    }
  });
}));

// @route   POST /api/campaigns
// @desc    Create new campaign
// @access  Private (creator, admin)
router.post('/', verifyToken, authorizeRoles('creator', 'admin'), campaignRateLimiter, validateInput(campaignValidation), catchAsync(async (req, res) => {
  const campaignData = {
    ...req.body,
    creatorId: req.user._id
  };

  const campaign = new Campaign(campaignData);
  await campaign.save();

  const populatedCampaign = await Campaign.findById(campaign._id)
    .populate('creatorId', 'firstName lastName avatar');

  res.status(201).json({
    success: true,
    message: 'Campaign created successfully. It will be reviewed by our team.',
    data: {
      campaign: populatedCampaign
    }
  });
}));

// @route   PUT /api/campaigns/:id
// @desc    Update campaign
// @access  Private (creator of campaign, admin)
router.put('/:id', verifyToken, authorizeCreatorOrAdmin, validateInput([
  // Same validation as create but all optional
  body('title')
    .optional()
    .trim()
    .isLength({ min: 10, max: 200 })
    .withMessage('Title must be between 10 and 200 characters'),

  body('description')
    .optional()
    .trim()
    .isLength({ min: 50, max: 5000 })
    .withMessage('Description must be between 50 and 5000 characters'),

  body('category')
    .optional()
    .isIn(['education', 'healthcare', 'disaster_relief', 'environment', 'animal_welfare', 'other'])
    .withMessage('Please select a valid category'),

  body('targetAmount')
    .optional()
    .isNumeric()
    .withMessage('Target amount must be a number')
    .isFloat({ min: 1000, max: 10000000 })
    .withMessage('Target amount must be between ₹1000 and ₹1,00,00,000'),

  body('endDate')
    .optional()
    .isISO8601()
    .withMessage('Please provide a valid end date')
]), catchAsync(async (req, res) => {
  const { id } = req.params;
  const updateData = { ...req.body };

  // Check if campaign has donations and trying to change target amount
  if (updateData.targetAmount && req.campaign.currentAmount > 0) {
    const donationCount = await Donation.countDocuments({ campaignId: id, status: 'completed' });
    if (donationCount > 0) {
      throw new ValidationError('Cannot change target amount after donations have been received');
    }
  }

  const campaign = await Campaign.findByIdAndUpdate(
    id,
    updateData,
    { new: true, runValidators: true }
  ).populate('creatorId', 'firstName lastName avatar');

  res.status(200).json({
    success: true,
    message: 'Campaign updated successfully',
    data: {
      campaign
    }
  });
}));

// @route   DELETE /api/campaigns/:id
// @desc    Delete/cancel campaign
// @access  Private (creator of campaign, admin)
router.delete('/:id', verifyToken, authorizeCreatorOrAdmin, catchAsync(async (req, res) => {
  const { id } = req.params;

  // Check if campaign has donations
  const donationCount = await Donation.countDocuments({ campaignId: id, status: 'completed' });
  if (donationCount > 0) {
    throw new ValidationError('Cannot delete campaign that has received donations');
  }

  // Soft delete by setting status to cancelled
  const campaign = await Campaign.findByIdAndUpdate(
    id,
    { status: 'cancelled' },
    { new: true }
  );

  res.status(200).json({
    success: true,
    message: 'Campaign cancelled successfully'
  });
}));

// @route   POST /api/campaigns/:id/verify
// @desc    Verify or reject campaign (admin only)
// @access  Private (admin only)
router.post('/:id/verify', verifyToken, authorizeRoles('admin'), validateInput([
  body('status')
    .isIn(['verified', 'rejected'])
    .withMessage('Status must be either verified or rejected'),

  body('verificationNotes')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Verification notes cannot exceed 1000 characters')
]), catchAsync(async (req, res) => {
  const { id } = req.params;
  const { status, verificationNotes } = req.body;

  const campaign = await Campaign.findById(id).populate('creatorId', 'firstName lastName email');
  if (!campaign) {
    throw new NotFoundError('Campaign');
  }

  // Update campaign verification status
  if (status === 'verified') {
    await campaign.verify(req.user._id, verificationNotes);
  } else {
    await campaign.reject(req.user._id, verificationNotes);
  }

  // Send email notification to creator
  const { sendCampaignVerificationEmail } = require('../services/email');
  sendCampaignVerificationEmail(
    campaign.creatorId.email,
    campaign.title,
    status === 'verified',
    verificationNotes
  ).catch(err => {
    console.error('Failed to send campaign verification email:', err);
  });

  const updatedCampaign = await Campaign.findById(id)
    .populate('creatorId', 'firstName lastName avatar')
    .populate('verifiedBy', 'firstName lastName');

  res.status(200).json({
    success: true,
    message: `Campaign ${status} successfully`,
    data: {
      campaign: updatedCampaign
    }
  });
}));

// @route   POST /api/campaigns/:id/feature
// @desc    Feature or un-feature campaign (admin only)
// @access  Private (admin only)
router.post('/:id/feature', verifyToken, authorizeRoles('admin'), validateInput([
  body('featured')
    .isBoolean()
    .withMessage('Featured must be a boolean')
]), catchAsync(async (req, res) => {
  const { id } = req.params;
  const { featured } = req.body;

  const campaign = await Campaign.findByIdAndUpdate(
    id,
    { isFeatured: featured },
    { new: true }
  ).populate('creatorId', 'firstName lastName avatar');

  if (!campaign) {
    throw new NotFoundError('Campaign');
  }

  res.status(200).json({
    success: true,
    message: `Campaign ${featured ? 'featured' : 'unfeatured'} successfully`,
    data: {
      campaign
    }
  });
}));

// @route   POST /api/campaigns/:id/upload-images
// @desc    Upload campaign images
// @access  Private (creator of campaign, admin)
router.post('/:id/upload-images', verifyToken, authorizeCreatorOrAdmin, uploadImages.array('images', 5), catchAsync(async (req, res) => {
  const { id } = req.params;

  if (!req.files || req.files.length === 0) {
    throw new ValidationError('No images uploaded');
  }

  // Get uploaded image URLs from Cloudinary
  const imageUrls = req.files.map(file => file.path);

  // Update campaign with new images
  const campaign = await Campaign.findById(id);
  if (!campaign) {
    throw new NotFoundError('Campaign');
  }

  // Add new images (max 5 total)
  campaign.images = [...campaign.images, ...imageUrls].slice(0, 5);
  await campaign.save();

  res.status(200).json({
    success: true,
    message: 'Images uploaded successfully',
    data: {
      images: imageUrls,
      totalImages: campaign.images.length
    }
  });
}));

// @route   DELETE /api/campaigns/:id/images/:imageIndex
// @desc    Remove campaign image
// @access  Private (creator of campaign, admin)
router.delete('/:id/images/:imageIndex', verifyToken, authorizeCreatorOrAdmin, catchAsync(async (req, res) => {
  const { id, imageIndex } = req.params;

  const campaign = await Campaign.findById(id);
  if (!campaign) {
    throw new NotFoundError('Campaign');
  }

  const index = parseInt(imageIndex);
  if (index < 0 || index >= campaign.images.length) {
    throw new ValidationError('Invalid image index');
  }

  // Remove image from array
  campaign.images.splice(index, 1);
  await campaign.save();

  res.status(200).json({
    success: true,
    message: 'Image removed successfully',
    data: {
      remainingImages: campaign.images.length
    }
  });
}));

module.exports = router;