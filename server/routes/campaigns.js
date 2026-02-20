// server/routes/campaigns.js
const express = require('express');
const mongoose = require('mongoose');
const { body } = require('express-validator');
const { logAdminAction, logFraudEvent } = require('../utils/adminLogger');
const { broadcastAdminAlert } = require('../utils/adminAlerts');
const { computeCampaignRiskScore } = require('../utils/fraudScoring');
const Campaign = require('../models/Campaign');
const Donation = require('../models/Donation');
const {
  verifyToken,
  authorizeRoles,
  authorizeCreatorOrAdmin,
} = require('../middleware/auth');
const {
  validateInput,
  campaignValidation,
  campaignRateLimiter,
} = require('../middleware/security');
const {
  catchAsync,
  NotFoundError,
  ForbiddenError,
  ValidationError,
} = require('../middleware/errorHandler');

// multer middleware (to accept files into req.files) and cloudinary helpers
const {
  uploadImages, // multer configured memory-storage instance
  uploadMultipleToCloudinary, // helper that uploads buffers -> cloudinary
} = require('../services/upload');
const { statsRateLimiter } = require('../middleware/security');
// 🔔 admin notification + email
const {
  sendAdminEmail,
  sendAdminNotification,
} = require('../utils/notificationService');
const { sendCampaignVerificationEmail } = require('../services/email');
const router = express.Router();

/**
 * @route   GET /api/campaigns
 * @desc    Get all campaigns (public)
 * @access  Public
 */
router.get(
  '/',
  catchAsync(async (req, res) => {
    const {
      page = 1,
      limit = 12,
      category,
      status = 'active',
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      featured,
      urgent,
    } = req.query;

    // Base: only show verified / active / completed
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

    // Featured
    if (featured === 'true') {
      query.isFeatured = true;
    }

    // Urgent
    if (urgent === 'true') {
      query.urgent = true;
    }

    // Search
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { tags: { $in: [new RegExp(search, 'i')] } },
      ];
    }

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Pagination
    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

    const [campaigns, total] = await Promise.all([
      Campaign.find(query)
        .populate('creatorId', 'firstName lastName avatar')
        .sort(sortOptions)
        .skip(skip)
        .limit(parseInt(limit, 10)),
      Campaign.countDocuments(query),
    ]);

    const pagination = {
      current: parseInt(page, 10),
      pages: Math.ceil(total / parseInt(limit, 10)),
      total,
      hasNext: parseInt(page, 10) < Math.ceil(total / parseInt(limit, 10)),
      hasPrev: parseInt(page, 10) > 1,
    };

    res.status(200).json({
      success: true,
      data: {
        campaigns,
        pagination,
      },
    });
  })
);

/**
 * @route   GET /api/campaigns/featured
 * @desc    Get featured campaigns
 * @access  Public
 */
router.get(
  '/featured',
  catchAsync(async (req, res) => {
    const campaigns = await Campaign.findFeatured();

    res.status(200).json({
      success: true,
      data: {
        campaigns,
      },
    });
  })
);

/**
 * @route   GET /api/campaigns/categories
 * @desc    Get campaign categories with counts
 * @access  Public
 */
router.get(
  '/categories',
  catchAsync(async (req, res) => {
    const categories = await Campaign.aggregate([
      {
        $match: {
          status: { $in: ['verified', 'active', 'completed'] },
        },
      },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          totalAmount: { $sum: '$currentAmount' },
          averageProgress: {
            $avg: {
              $multiply: [
                { $divide: ['$currentAmount', '$targetAmount'] },
                100,
              ],
            },
          },
        },
      },
      {
        $sort: { count: -1 },
      },
    ]);

    res.status(200).json({
      success: true,
      data: {
        categories,
      },
    });
  })
);

/**
 * @route   GET /api/campaigns/stats/creator-monthly
 * @desc    Get monthly total donations for the logged-in creator
 * @access  Private (creator, admin)
 */
router.get(
  '/stats/creator-monthly',
  verifyToken,
  authorizeRoles('creator', 'admin'),
  statsRateLimiter,
  catchAsync(async (req, res) => {
    const creatorId = req.user._id;

    // 1) Find all campaigns created by this user
    const campaigns = await Campaign.find({ creatorId }).select('_id');

    if (!campaigns.length) {
      return res.status(200).json({
        success: true,
        data: {
          totals: [],
          totalAmount: 0,
        },
      });
    }

    const campaignIds = campaigns.map((c) => c._id);

    // 2) Aggregate donations by month for those campaigns
    const results = await Donation.aggregate([
      {
        $match: {
          campaignId: { $in: campaignIds },
          status: 'completed',
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
          },
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    const totals = results.map((r) => {
      const { year, month } = r._id;
      const date = new Date(year, month - 1, 1);

      return {
        year,
        month,
        label: date.toLocaleString('en-IN', {
          month: 'short',
          year: '2-digit',
        }), // e.g. "Jan 25"
        totalAmount: r.totalAmount,
        count: r.count,
      };
    });

    const totalAmount = totals.reduce((sum, t) => sum + t.totalAmount, 0);

    res.status(200).json({
      success: true,
      data: {
        totals,
        totalAmount,
      },
    });
  })
);

/**
 * @route   GET /api/campaigns/stats
 * @desc    Get campaign statistics
 * @access  Public
 */
router.get(
  '/stats',
  catchAsync(async (req, res) => {
    const stats = await Promise.all([
      // Total campaigns
      Campaign.countDocuments({
        status: { $in: ['verified', 'active', 'completed'] },
      }),
      // Active campaigns
      Campaign.countDocuments({ status: 'active' }),
      // Completed campaigns
      Campaign.countDocuments({ status: 'completed' }),
      // Total amount raised
      Campaign.aggregate([
        { $match: { status: { $in: ['active', 'completed'] } } },
        { $group: { _id: null, total: { $sum: '$currentAmount' } } },
      ]),
      // Campaigns by category
      Campaign.aggregate([
        { $match: { status: { $in: ['verified', 'active', 'completed'] } } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
    ]);

    const [
      totalCampaigns,
      activeCampaigns,
      completedCampaigns,
      totalRaisedResult,
      campaignsByCategory,
    ] = stats;

    res.status(200).json({
      success: true,
      data: {
        totalCampaigns,
        activeCampaigns,
        completedCampaigns,
        totalRaised: totalRaisedResult[0]?.total || 0,
        campaignsByCategory,
      },
    });
  })
);
router.get(
  '/stats',
  statsRateLimiter,
  catchAsync(async (req, res) => {
    const stats = await Promise.all([
      Campaign.countDocuments({
        status: { $in: ['verified', 'active', 'completed'] },
      }),
      Campaign.countDocuments({ status: 'active' }),
      Campaign.countDocuments({ status: 'completed' }),
      Campaign.aggregate([
        { $match: { status: { $in: ['active', 'completed'] } } },
        { $group: { _id: null, total: { $sum: '$currentAmount' } } },
      ]),
      Campaign.aggregate([
        { $match: { status: { $in: ['verified', 'active', 'completed'] } } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
    ]);

    const [
      totalCampaigns,
      activeCampaigns,
      completedCampaigns,
      totalRaisedResult,
      campaignsByCategory,
    ] = stats;

    res.status(200).json({
      success: true,
      data: {
        totalCampaigns,
        activeCampaigns,
        completedCampaigns,
        totalRaised: totalRaisedResult[0]?.total || 0,
        campaignsByCategory,
      },
    });
  })
);


/**
 * @route   GET /api/campaigns/:id
 * @desc    Get campaign by ID (public)
 * @access  Public
 */
// GET /api/campaigns/:id  (robust: accepts ObjectId or slug)
// GET /api/campaigns/:id  (accepts ObjectId or slug; allows owner/admin to view pending)
const jwt = require('jsonwebtoken');

router.get(
  '/:id',
  catchAsync(async (req, res) => {
    const rawId = req.params.id;
    console.log('[GET /api/campaigns/:id] requested id/slug:', rawId);

    let campaign = null;

    // Try find by ObjectId first (if valid)
    if (mongoose.Types.ObjectId.isValid(rawId)) {
      campaign = await Campaign.findById(rawId).populate(
        'creatorId',
        'firstName lastName avatar email'
      );
    }

    // If not found, try by slug
    if (!campaign) {
      campaign = await Campaign.findOne({ slug: String(rawId) }).populate(
        'creatorId',
        'firstName lastName avatar email'
      );
    }

    // Not found at all
    if (!campaign) {
      return res.status(404).json({ success: false, message: 'Campaign not found' });
    }

    // Determine requester's identity (optional). If Authorization header present and valid, decode it.
    let requester = null;
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
      if (token) {
        // Make sure JWT_SECRET exists in env
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        requester = {
          id: decoded.id || decoded._id || decoded.userId || null,
          role: decoded.role || decoded.roles || null,
        };
      }
    } catch (err) {
      // invalid token -> treat as unauthenticated
      requester = null;
    }

    // PUBLIC visibility rules: only show if verified/active/completed
    const publicStatuses = ['verified', 'active', 'completed'];

    // If campaign is not public, only allow access to:
    // - the campaign creator
    // - admin role
    if (!publicStatuses.includes(campaign.status)) {
      const isOwner = requester && campaign.creatorId && String(campaign.creatorId._id || campaign.creatorId) === String(requester.id);
      const isAdmin = requester && (requester.role === 'admin' || (Array.isArray(requester.role) && requester.role.includes('admin')));

      if (!isOwner && !isAdmin) {
        return res.status(404).json({ success: false, message: 'Campaign not found' });
      }
    }

    // recent donations (simple query)
    const recentDonations = await Donation.find({
      campaignId: campaign._id,
      status: 'completed',
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('donorId', 'firstName lastName avatar');

    // donation stats (try Donation.getStats fallback to aggregate)
    let donationStats = null;
    if (typeof Donation.getStats === 'function') {
      try {
        donationStats = await Donation.getStats(campaign._id);
      } catch (err) {
        donationStats = null;
      }
    }
    if (!donationStats) {
      const agg = await Donation.aggregate([
        { $match: { campaignId: mongoose.Types.ObjectId(campaign._id), status: 'completed' } },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: '$amount' },
            totalDonations: { $sum: 1 },
            uniqueDonors: { $addToSet: '$donorId' },
          },
        },
      ]);
      donationStats = {
        totalAmount: agg[0]?.totalAmount || 0,
        totalDonations: agg[0]?.totalDonations || 0,
        uniqueDonorCount: Array.isArray(agg[0]?.uniqueDonors) ? agg[0].uniqueDonors.length : 0,
      };
    }

    // Build response
    res.status(200).json({
      success: true,
      data: {
        campaign,
        recentDonations: recentDonations.map((donation) => {
          const d = donation.toObject ? donation.toObject() : donation;
          return {
            ...d,
            displayName: donation.isAnonymous
              ? 'Anonymous Donor'
              : donation.donorId
              ? `${donation.donorId.firstName} ${donation.donorId.lastName}`
              : 'Anonymous',
          };
        }),
        stats: donationStats,
      },
    });
  })
);


/**
 * @route   POST /api/campaigns
 * @desc    Create new campaign
 * @access  Private (creator, admin)
 *
 * NOTE: mapped to your wizard fields:
 *  - summary / story → description fallback
 */
router.post(
  '/',
  verifyToken,
  authorizeRoles('creator', 'admin'),
  campaignRateLimiter,
  // keep validation if your middleware is configured; otherwise you can remove this line
  validateInput(campaignValidation),
  catchAsync(async (req, res) => {
    // fields coming from CreateCampaign.jsx
    const {
      title,
      summary,
      story,
      description,
      category,
      targetAmount,
      images = [],
      location,
      tags = [],
      startDate,
      endDate,
      urgent = false,
      isFeatured = false,
    } = req.body;

    if (!title || !category || !targetAmount) {
      throw new ValidationError(
        'Title, category and target amount are required'
      );
    }

    const desc =
      (description && description.trim()) ||
      (story && story.trim()) ||
      (summary && summary.trim());

    if (!desc) {
      throw new ValidationError(
        'Please provide a campaign description / story'
      );
    }
    const isValidImageUrl = (u) =>
    typeof u === 'string' && /^https?:\/\/.+\.(jpg|jpeg|png|gif|webp)(\?.*)?$/i.test(u);

    const normalizeImagesInput = (imagesInput) => {
      if (!imagesInput) return [];
      if (Array.isArray(imagesInput)) return imagesInput.filter(Boolean).map(String);
      return [String(imagesInput)];
    };

    const imagesList = normalizeImagesInput(images);
    const validImages = imagesList.filter(isValidImageUrl);
    const campaignData = {
      title: title.trim(),
      description: desc,
      summary: summary || undefined,
      story: story || undefined,
      category,
      targetAmount: Number(targetAmount),
      currentAmount: 0,
      images: Array.isArray(images) ? images : images ? [images] : [],
      location: location || '',
      tags,
      urgent,
      isFeatured,
      status: 'pending', // new campaigns go to pending/under review
      creatorId: req.user._id,
      verification: {
        status: 'pending',
        notes: null,
        verifiedBy: null,
        verifiedAt: null,
      },
      fraud: {
        isFraud: false,
        reason: null,
        flaggedAt: null,
        flaggedBy: null,
        riskScore: null,
      },
    };

    const campaign = new Campaign(campaignData);
    await campaign.save();

    const populatedCampaign = await Campaign.findById(campaign._id).populate(
      'creatorId',
      'firstName lastName avatar email'
    );

    // 🔔 Real-time admin notification
    const io = req.app.get('io');
    if (io) {
      sendAdminNotification(io, {
        type: 'campaign-pending',
        title: 'New campaign pending approval',
        message: populatedCampaign.title,
        campaignId: populatedCampaign._id,
      });
    }

    // 📧 Email alert to admin about new pending campaign
    try {
      await sendAdminEmail(
        'New campaign pending approval',
        `
        <h2>New Campaign Pending Review</h2>
        <p><strong>Title:</strong> ${populatedCampaign.title}</p>
        <p><strong>Category:</strong> ${populatedCampaign.category}</p>
        <p><strong>Target Amount:</strong> ${populatedCampaign.targetAmount}</p>
        <p><strong>Created By:</strong> ${
          populatedCampaign.creatorId?.firstName
        } ${populatedCampaign.creatorId?.lastName} (${
          populatedCampaign.creatorId?.email
        })</p>
        <p>Login to the admin dashboard to review and approve/reject this campaign.</p>
        `
      );
    } catch (err) {
      console.error('Failed to send admin new-campaign email:', err);
    }

    res.status(201).json({
      success: true,
      message:
        'Campaign created successfully. It will be reviewed by our team.',
      data: {
        campaign: populatedCampaign,
      },
    });
  })
);

/**
 * @route   PUT /api/campaigns/:id
 * @desc    Update campaign
 * @access  Private (creator of campaign, admin)
 */
router.put(
  '/:id',
  verifyToken,
  authorizeCreatorOrAdmin,
  validateInput([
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
      .isIn([
        'education',
        'healthcare',
        'disaster_relief',
        'environment',
        'animal_welfare',
        'other',
      ])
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
      .withMessage('Please provide a valid end date'),
  ]),
  catchAsync(async (req, res) => {
    const { id } = req.params;
    const updateData = { ...req.body };

    // If changing targetAmount after donations exist, block it
    if (updateData.targetAmount && req.campaign?.currentAmount > 0) {
      const donationCount = await Donation.countDocuments({
        campaignId: id,
        status: 'completed',
      });
      if (donationCount > 0) {
        throw new ValidationError(
          'Cannot change target amount after donations have been received'
        );
      }
    }

    const campaign = await Campaign.findByIdAndUpdate(id, updateData, {
      new: true,
      runValidators: true,
    }).populate('creatorId', 'firstName lastName avatar');

    res.status(200).json({
      success: true,
      message: 'Campaign updated successfully',
      data: {
        campaign,
      },
    });
  })
);

/**
 * @route   DELETE /api/campaigns/:id
 * @desc    Delete/cancel campaign
 * @access  Private (creator of campaign, admin)
 */
router.delete(
  '/:id',
  verifyToken,
  authorizeCreatorOrAdmin,
  catchAsync(async (req, res) => {
    const { id } = req.params;

    const donationCount = await Donation.countDocuments({
      campaignId: id,
      status: 'completed',
    });
    if (donationCount > 0) {
      throw new ValidationError(
        'Cannot delete campaign that has received donations'
      );
    }

    await Campaign.findByIdAndUpdate(
      id,
      { status: 'cancelled' },
      { new: true }
    );

    res.status(200).json({
      success: true,
      message: 'Campaign cancelled successfully',
    });
  })
);

// -----------------
// Utility: push audit action to campaign
// -----------------
const addAuditLog = async (campaignId, adminId, action, notes = '') => {
  await Campaign.findByIdAndUpdate(campaignId, {
    $push: {
      auditTrail: {
        action,
        by: adminId,
        notes,
        createdAt: new Date(),
      },
    },
  });
};

/**
 * @route   POST /api/campaigns/:id/verify
 * @desc    Approve / reject campaign (admin only) + audit & socket notify
 * @access  Private (admin)
 */
/// Replace existing POST /api/campaigns/:id/verify with this handler
/// Defensive verify route — replace existing POST /:id/verify handler
// Replace the existing POST /:id/verify handler with this block
router.post(
  '/:id/verify',
  verifyToken,
  authorizeRoles('admin'),
  validateInput([
    body('status')
      .isIn(['approved', 'rejected'])
      .withMessage('Status must be either approved or rejected'),
    body('notes').optional().trim().isLength({ max: 1000 }),
  ]),
  catchAsync(async (req, res) => {
    try {
      const { id } = req.params;
      const { status, notes } = req.body;
      const isApproved = status === 'approved';

      const campaign = await Campaign.findById(id);
      if (!campaign) {
        return res.status(404).json({ success: false, message: 'Campaign not found' });
      }

      campaign.verification = campaign.verification || {};
      campaign.verification.status = isApproved ? 'approved' : 'rejected';
      campaign.verification.verifiedBy = req.user._id;
      campaign.verification.verifiedAt = new Date();
      campaign.verification.notes = notes || null;

      // top-level status must be a valid enum: use 'active' for approved
      campaign.status = isApproved ? 'active' : 'rejected';
      if (!isApproved) campaign.rejectionReason = notes || campaign.rejectionReason || null;

      // push auditTrail entry with enum-compatible action
      campaign.auditTrail = campaign.auditTrail || [];
      campaign.auditTrail.push({
        action: isApproved ? 'VERIFIED' : 'REJECTED',
        by: req.user._id,
        notes: notes || '',
        createdAt: new Date(),
      });

      await campaign.save();

      // re-fetch for response and notify
      const updatedCampaign = await Campaign.findById(id).populate(
        'creatorId',
        'firstName lastName email avatar'
      );

      // send notification email (non-blocking)
      try {
        const { sendCampaignVerificationEmail } = require('../services/email');
        if (updatedCampaign.creatorId?.email) {
          await sendCampaignVerificationEmail(
            updatedCampaign.creatorId.email,
            updatedCampaign.title,
            isApproved,
            notes || ''
          );
        }
      } catch (emailErr) {
        console.error('sendCampaignVerificationEmail error (non-fatal):', emailErr);
      }

      // socket notifications (best-effort)
      try {
        const io = req.app.get('io');
        if (io && updatedCampaign.creatorId?._id) {
          io.to(updatedCampaign.creatorId._id.toString()).emit('notification', {
            type: 'campaign-verification',
            message: `Your campaign "${updatedCampaign.title}" was ${isApproved ? 'approved' : 'rejected'}.`,
          });
          io.emit('admin-alert', {
            type: isApproved ? 'campaign-verified' : 'campaign-rejected',
            message: `${isApproved ? '✔️' : '⚠️'} ${updatedCampaign.title}`,
            campaignId: updatedCampaign._id,
          });
        }
      } catch (ioErr) {
        console.error('Socket emit error (ignored):', ioErr);
      }

      return res.status(200).json({
        success: true,
        message: `Campaign ${isApproved ? 'approved' : 'rejected'} successfully`,
        data: { campaign: updatedCampaign },
      });
    } catch (err) {
      console.error('Error in /api/campaigns/:id/verify ->', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Internal Server Error',
        stack: process.env.NODE_ENV === 'production' ? undefined : err.stack,
      });
    }
  })
);

// -----------------------------------------------------------------------

/**
 * @route   POST /api/campaigns/:id/feature
 * @desc    Feature or un-feature campaign (admin only)
 * @access  Private (admin only)
 */
router.post(
  '/:id/feature',
  verifyToken,
  authorizeRoles('admin'),
  validateInput([
    body('featured').isBoolean().withMessage('Featured must be a boolean'),
  ]),
  catchAsync(async (req, res) => {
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
        campaign,
      },
    });
  })
);

/**
 /**
 * @route   POST /api/campaigns/:id/upload-images
 * @desc    Upload campaign images
 * @access  Private (creator of campaign, admin)
 */
// Accept files into req.files (multer memory storage) then upload them to Cloudinary
router.post(
  '/:id/upload-images',
  verifyToken,
  authorizeCreatorOrAdmin,
  // multer middleware: accept up to 5 files under the form field "images"
  uploadImages.array('images', 5),
  catchAsync(async (req, res) => {
    const { id } = req.params;

    // Multer places files in req.files as buffers
    if (!req.files || req.files.length === 0) {
      throw new ValidationError('No images uploaded');
    }

    // Validate file count (defensive)
    const MAX_IMAGES = 5;
    const campaign = await Campaign.findById(id);
    if (!campaign) {
      throw new NotFoundError('Campaign');
    }

    // Upload buffers to Cloudinary using your helper
    // uploadMultipleToCloudinary expects array of file objects { originalname, mimetype, buffer, ... }
    let uploadResults;
    try {
      uploadResults = await uploadMultipleToCloudinary(req.files, 'donorhub/campaigns', {
        transformation: [
          { width: 1200, height: 800, crop: 'limit' },
          { quality: 'auto:good' },
          { fetch_format: 'auto' }
        ],
      });
    } catch (err) {
      console.error('Cloudinary upload error in route:', err);
      throw new ValidationError('Failed to upload images to storage.');
    }

    // uploadResults is an array of objects returned by your upload helper; pick the secure URLs
    const imageUrls = uploadResults
      .map(r => (r && (r.url || r.secure_url || r.secureUrl || r.secureURL)) || r?.secure_url || null)
      .filter(Boolean);

    if (!imageUrls.length) {
      throw new ValidationError('Uploaded files did not produce valid URLs');
    }

    // Append up to MAX_IMAGES in total
    const existingImages = Array.isArray(campaign.images) ? campaign.images : [];
    const combined = existingImages.concat(imageUrls).slice(0, MAX_IMAGES);
    campaign.images = combined;

    // set mainImage if missing
    if (!campaign.mainImage && campaign.images.length > 0) {
      campaign.mainImage = campaign.images[0];
    }

    await campaign.save();

    return res.status(200).json({
      success: true,
      message: 'Images uploaded successfully',
      data: {
        images: imageUrls,
        totalImages: campaign.images.length,
      },
    });
  })
);


// small helper (define above or inline)
function normalizeUrlForSaving(val) {
  if (!val) return null;
  if (typeof val === 'string') return val;
  return val.secure_url || val.path || val.url || val.location || null;
}



/**
 * @route   DELETE /api/campaigns/:id/images/:imageIndex
 * @desc    Remove campaign image
 * @access  Private (creator of campaign, admin)
 */
router.delete(
  '/:id/images/:imageIndex',
  verifyToken,
  authorizeCreatorOrAdmin,
  catchAsync(async (req, res) => {
    const { id, imageIndex } = req.params;

    const campaign = await Campaign.findById(id);
    if (!campaign) {
      throw new NotFoundError('Campaign');
    }

    const index = parseInt(imageIndex, 10);
    if (index < 0 || index >= campaign.images.length) {
      throw new ValidationError('Invalid image index');
    }

    campaign.images.splice(index, 1);
    await campaign.save();

    res.status(200).json({
      success: true,
      message: 'Image removed successfully',
      data: {
        remainingImages: campaign.images.length,
      },
    });
  })
);

/**
 * @route   GET /api/campaigns/stats/creator-overview
 * @desc    Get creator's overall campaign stats
 * @access  Private (creator, admin)
 */
router.get(
  '/stats/creator-overview',
  verifyToken,
  authorizeRoles('creator', 'admin'),
  statsRateLimiter,
  catchAsync(async (req, res) => {
    const creatorId = req.user._id;

    const [totalCampaigns, activeCampaigns, completedCampaigns] =
      await Promise.all([
        Campaign.countDocuments({
          creatorId,
          status: { $in: ['verified', 'active', 'completed'] },
        }),
        Campaign.countDocuments({
          creatorId,
          status: 'active',
        }),
        Campaign.countDocuments({
          creatorId,
          status: 'completed',
        }),
      ]);

    const totalRaisedAgg = await Campaign.aggregate([
      {
        $match: {
          creatorId,
          status: { $in: ['active', 'completed'] },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$currentAmount' },
        },
      },
    ]);

    const totalRaised = totalRaisedAgg[0]?.total || 0;

    let totalDonors = 0;
    try {
      const donorsAgg = await Campaign.aggregate([
        {
          $match: {
            creatorId,
            status: { $in: ['verified', 'active', 'completed'] },
          },
        },
        {
          $group: {
            _id: null,
            donors: { $sum: '$donorCount' },
          },
        },
      ]);

      totalDonors = donorsAgg[0]?.donors || 0;
    } catch (err) {
      totalDonors = 0;
    }

    res.status(200).json({
      success: true,
      data: {
        totalCampaigns,
        activeCampaigns,
        completedCampaigns,
        totalRaised,
        totalDonors,
      },
    });
  })
);

/**
 * @route   POST /api/campaigns/:id/fraud
 * @desc    Toggle fraud flag on campaign (admin only)
 * @access  Private (admin)
 */
router.post(
  '/:id/fraud',
  verifyToken,
  authorizeRoles('admin'),
  catchAsync(async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;

    const campaign = await Campaign.findById(id);
    if (!campaign) throw new NotFoundError('Campaign');

    campaign.fraud = campaign.fraud || {};

    // Toggle fraud status
    const nowFraud = !campaign.fraud.isFraud;

    campaign.fraud.isFraud = nowFraud;
    campaign.fraud.reason = nowFraud ? reason || 'Marked as fraud' : null;
    campaign.fraud.flaggedAt = nowFraud ? new Date() : null;
    campaign.fraud.flaggedBy = nowFraud ? req.user._id : null;

    await campaign.save();

    await addAuditLog(
      id,
      req.user._id,
      nowFraud ? 'MARKED_FRAUD' : 'CLEARED_FRAUD',
      reason
    );

    const io = req.app.get('io');
    if (io) {
      io.emit('admin-alert', {
        type: 'fraud-flag',
        message: nowFraud
          ? `⚠️ Campaign flagged as fraud: ${campaign.title}`
          : `✔️ Fraud cleared on campaign: ${campaign.title}`,
      });
    }

    res.status(200).json({
      success: true,
      message: nowFraud ? 'Fraud flag applied' : 'Fraud flag removed',
    });
  })
);
// POST /api/campaigns/:id/payout-requests
router.post('/:id/payout-requests', verifyToken, catchAsync(async (req, res) => {
  const campaignId = req.params.id;
  const { amount } = req.body;

  if (!mongoose.Types.ObjectId.isValid(campaignId)) throw new ValidationError('Invalid campaign id');
  const campaign = await Campaign.findById(campaignId);
  if (!campaign) throw new NotFoundError('Campaign');
  if (campaign.creatorId.toString() !== req.user._id.toString()) throw new ForbiddenError('Not campaign owner');

  const amt = Number(amount);
  if (!amt || amt <= 0) throw new ValidationError('Invalid amount');
  if ((campaign.escrowBalance || 0) < amt) throw new ValidationError('Requested amount exceeds escrow');

  const PayoutRequest = require('../models/PayoutRequest');
  const pr = await PayoutRequest.create({
    campaignId: campaign._id,
    creatorId: req.user._id,
    amount: amt
  });

  res.status(201).json({ success: true, data: pr });
}));

/**
 * @route   GET /api/campaigns/:id/audit
 * @desc    Get campaign audit trail (admin only)
 * @access  Private (admin)
 */
router.get(
  '/:id/audit',
  verifyToken,
  authorizeRoles('admin'),
  catchAsync(async (req, res) => {
    const { id } = req.params;
    const campaign = await Campaign.findById(id)
      .select('auditTrail')
      .populate('auditTrail.by', 'firstName lastName email');

    if (!campaign) throw new NotFoundError('Campaign');

    res.status(200).json({ success: true, data: campaign.auditTrail });
  })
);

module.exports = router;
