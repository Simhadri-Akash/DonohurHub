const express = require('express');
const mongoose = require('mongoose');
const { body } = require('express-validator');

const Donation = require('../models/Donation');
const Campaign = require('../models/Campaign');
const User = require('../models/User');
const { verifyToken, authorizeRoles, authorizeOwnerOrAdmin } = require('../middleware/auth');
const { validateInput, donationValidation, donationRateLimiter } = require('../middleware/security');
const { catchAsync, NotFoundError, ValidationError, ForbiddenError } = require('../middleware/errorHandler');
const { createDonationOrder, verifyPaymentSignature, handlePaymentCaptured } = require('../services/razorpay');
const { sendDonationReceipt } = require('../services/email');

const router = express.Router();

// @route   GET /api/donations
// @desc    Get donations (filtered by user role)
// @access  Private
router.get('/', verifyToken, catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    campaignId,
    status,
    startDate,
    endDate
  } = req.query;

  // Build base query based on user role
  let baseQuery = {};

  if (req.user.role === 'donor') {
    // Donors can only see their own donations
    baseQuery.donorId = req.user._id;
  } else if (req.user.role === 'creator') {
    // Creators can see donations to their campaigns
    const userCampaigns = await Campaign.find({ creatorId: req.user._id }).select('_id');
    baseQuery.campaignId = { $in: userCampaigns.map(c => c._id) };
  }
  // Admins can see all donations (no additional filter needed)

  // Add optional filters
  if (campaignId) {
    baseQuery.campaignId = campaignId;
  }

  if (status) {
    baseQuery.status = status;
  }

  if (startDate || endDate) {
    baseQuery.createdAt = {};
    if (startDate) {
      baseQuery.createdAt.$gte = new Date(startDate);
    }
    if (endDate) {
      baseQuery.createdAt.$lte = new Date(endDate);
    }
  }

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  // Execute query with pagination
  const [donations, total] = await Promise.all([
    Donation.find(baseQuery)
      .populate('campaignId', 'title category featuredImage')
      .populate('donorId', 'firstName lastName avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    Donation.countDocuments(baseQuery)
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
      donations,
      pagination
    }
  });
}));

// @route   GET /api/donations/stats
// @desc    Get donation statistics
// @access  Private
router.get('/stats', verifyToken, catchAsync(async (req, res) => {
  const { campaignId, startDate, endDate } = req.query;

  // Build match stage based on user role and filters
  let matchStage = { status: 'completed' };

  if (req.user.role === 'donor') {
    matchStage.donorId = req.user._id;
  } else if (req.user.role === 'creator') {
    const userCampaigns = await Campaign.find({ creatorId: req.user._id }).select('_id');
    matchStage.campaignId = { $in: userCampaigns.map(c => c._id) };
  }

  if (campaignId) {
    matchStage.campaignId = mongoose.Types.ObjectId(campaignId);
  }

  if (startDate || endDate) {
    matchStage.createdAt = {};
    if (startDate) {
      matchStage.createdAt.$gte = new Date(startDate);
    }
    if (endDate) {
      matchStage.createdAt.$lte = new Date(endDate);
    }
  }

  // Get comprehensive statistics
  const stats = await Donation.aggregate([
    { $match: matchStage },
    {
      $facet: {
        totalStats: [
          {
            $group: {
              _id: null,
              totalAmount: { $sum: '$amount' },
              totalDonations: { $sum: 1 },
              averageDonation: { $avg: '$amount' },
              maxDonation: { $max: '$amount' },
              minDonation: { $min: '$amount' }
            }
          }
        ],
        monthlyStats: [
          {
            $group: {
              _id: {
                year: { $year: '$createdAt' },
                month: { $month: '$createdAt' }
              },
              totalAmount: { $sum: '$amount' },
              totalDonations: { $sum: 1 },
              averageDonation: { $avg: '$amount' }
            }
          },
          { $sort: { '_id.year': -1, '_id.month': -1 } },
          { $limit: 12 }
        ],
        categoryStats: [
          {
            $lookup: {
              from: 'campaigns',
              localField: 'campaignId',
              foreignField: '_id',
              as: 'campaign'
            }
          },
          { $unwind: '$campaign' },
          {
            $group: {
              _id: '$campaign.category',
              totalAmount: { $sum: '$amount' },
              totalDonations: { $sum: 1 }
            }
          },
          { $sort: { totalAmount: -1 } }
        ],
        recentDonations: [
          { $sort: { createdAt: -1 } },
          { $limit: 10 },
          {
            $lookup: {
              from: 'campaigns',
              localField: 'campaignId',
              foreignField: '_id',
              as: 'campaign'
            }
          },
          { $unwind: '$campaign' },
          {
            $lookup: {
              from: 'users',
              localField: 'donorId',
              foreignField: '_id',
              as: 'donor'
            }
          },
          { $unwind: '$donor' },
          {
            $project: {
              amount: 1,
              message: 1,
              createdAt: 1,
              'campaign.title': 1,
              'campaign.category': 1,
              'donor.firstName': 1,
              'donor.lastName': 1,
              isAnonymous: 1
            }
          }
        ]
      }
    }
  ]);

  const result = stats[0];
  const totalStats = result.totalStats[0] || {
    totalAmount: 0,
    totalDonations: 0,
    averageDonation: 0,
    maxDonation: 0,
    minDonation: 0
  };

  res.status(200).json({
    success: true,
    data: {
      total: totalStats,
      monthly: result.monthlyStats,
      byCategory: result.categoryStats,
      recent: result.recentDonations
    }
  });
}));

// @route   GET /api/donations/:id
// @desc    Get donation by ID
// @access  Private
router.get('/:id', verifyToken, catchAsync(async (req, res) => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ValidationError('Invalid donation ID');
  }

  const donation = await Donation.findById(id)
    .populate('campaignId', 'title description category creatorId')
    .populate('donorId', 'firstName lastName email avatar');

  if (!donation) {
    throw new NotFoundError('Donation');
  }

  // Check access permissions
  if (req.user.role === 'donor' && donation.donorId._id.toString() !== req.user._id.toString()) {
    throw new ForbiddenError('You can only view your own donations');
  } else if (req.user.role === 'creator' && donation.campaignId.creatorId.toString() !== req.user._id.toString()) {
    throw new ForbiddenError('You can only view donations to your campaigns');
  }

  res.status(200).json({
    success: true,
    data: {
      donation
    }
  });
}));

// @route   POST /api/donations
// @desc    Create donation intent (create Razorpay order)
// @access  Private
router.post('/', verifyToken, donationRateLimiter, validateInput(donationValidation), catchAsync(async (req, res) => {
  const { campaignId, amount, isAnonymous, message } = req.body;

  // Validate campaign
  const campaign = await Campaign.findById(campaignId);
  if (!campaign) {
    throw new NotFoundError('Campaign');
  }

  // Check if campaign is active and verified
  if (!['active', 'verified'].includes(campaign.status)) {
    throw new ValidationError('Campaign is not active for donations');
  }

  // Check if campaign has ended
  if (campaign.endDate <= new Date()) {
    throw new ValidationError('Campaign has ended');
  }

  // Create Razorpay order
  const donorInfo = {
    fullName: req.user.fullName,
    email: req.user.email,
    userId: req.user._id.toString()
  };

  const order = await createDonationOrder(campaignId, amount, donorInfo);

  // Create donation record with pending status
  const donation = new Donation({
    campaignId,
    donorId: req.user._id,
    amount,
    razorpayOrderId: order.id,
    isAnonymous: isAnonymous || false,
    message: message || null,
    status: 'pending'
  });

  await donation.save();

  res.status(201).json({
    success: true,
    message: 'Donation order created successfully',
    data: {
      order,
      donationId: donation._id,
      amount,
      currency: 'INR'
    }
  });
}));

// @route   POST /api/donations/verify
// @desc    Verify payment and update donation status
// @access  Private (and webhook endpoint)
router.post('/verify', catchAsync(async (req, res) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature, donationId } = req.body;

  // Verify payment signature
  const isValidSignature = verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature);
  if (!isValidSignature) {
    throw new ValidationError('Invalid payment signature');
  }

  // Find donation
  const donation = await Donation.findOne({ razorpayOrderId })
    .populate('campaignId')
    .populate('donorId');

  if (!donation) {
    throw new NotFoundError('Donation');
  }

  // Update donation record
  donation.razorpayPaymentId = razorpayPaymentId;
  donation.razorpaySignature = razorpaySignature;
  donation.status = 'completed';
  await donation.save();

  // Send receipt email
  if (donation.donorId && donation.campaignId) {
    sendDonationReceipt(
      donation.donorId.email,
      donation.donorId.firstName,
      donation,
      donation.campaignId
    ).catch(err => {
      console.error('Failed to send donation receipt:', err);
    });
  }

  res.status(200).json({
    success: true,
    message: 'Payment verified successfully',
    data: {
      donation: {
        id: donation._id,
        amount: donation.amount,
        status: donation.status,
        campaignTitle: donation.campaignId.title,
        createdAt: donation.createdAt
      }
    }
  });
}));

// @route   GET /api/donations/receipt/:id
// @desc    Get donation receipt
// @access  Private
router.get('/receipt/:id', verifyToken, catchAsync(async (req, res) => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ValidationError('Invalid donation ID');
  }

  const donation = await Donation.findById(id)
    .populate('campaignId', 'title description category creatorId')
    .populate('donorId', 'firstName lastName email avatar');

  if (!donation) {
    throw new NotFoundError('Donation');
  }

  // Check if user can access this receipt
  if (req.user.role === 'donor' && donation.donorId._id.toString() !== req.user._id.toString()) {
    throw new ForbiddenError('You can only access your own donation receipts');
  } else if (req.user.role === 'creator' && donation.campaignId.creatorId.toString() !== req.user._id.toString()) {
    throw new ForbiddenError('You can only access receipts for your campaigns');
  }

  if (donation.status !== 'completed') {
    throw new ValidationError('Receipt is only available for completed donations');
  }

  // Generate receipt data (in a real app, this would generate a PDF)
  const receiptData = {
    id: donation._id,
    receiptNumber: `DR-${donation._id.toString().slice(-8).toUpperCase()}`,
    donorName: donation.isAnonymous ? 'Anonymous Donor' : donation.donorId.fullName,
    donorEmail: donation.isAnonymous ? null : donation.donorId.email,
    campaignTitle: donation.campaignId.title,
    campaignCategory: donation.campaignId.category,
    amount: donation.amount,
    currency: 'INR',
    date: donation.createdAt,
    paymentId: donation.razorpayPaymentId,
    orderId: donation.razorpayOrderId,
    message: donation.message,
    isAnonymous: donation.isAnonymous,
    platform: 'DonorHub',
    verified: true
  };

  res.status(200).json({
    success: true,
    data: {
      receipt: receiptData
    }
  });
}));

// @route   POST /api/donations/:id/refund
// @desc    Process refund (admin only)
// @access  Private (admin only)
router.post('/:id/refund', verifyToken, authorizeRoles('admin'), validateInput([
  body('reason')
    .trim()
    .isLength({ min: 10, max: 500 })
    .withMessage('Refund reason must be between 10 and 500 characters')
]), catchAsync(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  const donation = await Donation.findById(id).populate('campaignId');
  if (!donation) {
    throw new NotFoundError('Donation');
  }

  if (donation.status !== 'completed') {
    throw new ValidationError('Can only refund completed donations');
  }

  if (donation.status === 'refunded') {
    throw new ValidationError('Donation has already been refunded');
  }

  // Process refund through Razorpay
  const { processRefund } = require('../services/razorpay');
  const refund = await processRefund(donation.razorpayPaymentId, donation.amount);

  // Update donation record
  await donation.refund(refund.id, donation.amount, reason);

  res.status(200).json({
    success: true,
    message: 'Refund processed successfully',
    data: {
      refundId: refund.id,
      refundAmount: donation.amount,
      refundStatus: refund.status
    }
  });
}));

// @route   GET /api/donations/campaign/:campaignId
// @desc    Get donations for a specific campaign
// @access  Public (for campaign pages)
router.get('/campaign/:campaignId', catchAsync(async (req, res) => {
  const { campaignId } = req.params;
  const { page = 1, limit = 20, sort = 'newest' } = req.query;

  if (!mongoose.Types.ObjectId.isValid(campaignId)) {
    throw new ValidationError('Invalid campaign ID');
  }

  // Build sort options
  let sortOptions = {};
  switch (sort) {
    case 'newest':
      sortOptions = { createdAt: -1 };
      break;
    case 'oldest':
      sortOptions = { createdAt: 1 };
      break;
    case 'highest':
      sortOptions = { amount: -1 };
      break;
    case 'lowest':
      sortOptions = { amount: 1 };
      break;
    default:
      sortOptions = { createdAt: -1 };
  }

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [donations, total] = await Promise.all([
    Donation.find({
      campaignId,
      status: 'completed'
    })
      .populate('donorId', 'firstName lastName avatar')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit)),
    Donation.countDocuments({
      campaignId,
      status: 'completed'
    })
  ]);

  // Process donations for display (handle anonymous donations)
  const processedDonations = donations.map(donation => ({
    ...donation.toObject(),
    displayName: donation.isAnonymous ? 'Anonymous Donor' : donation.donorId?.fullName || 'Anonymous',
    donorAvatar: donation.isAnonymous ? null : donation.donorId?.avatar
  }));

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
      donations: processedDonations,
      pagination
    }
  });
}));

module.exports = router;