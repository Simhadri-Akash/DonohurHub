// server/routes/admin.js
const express = require('express');
const mongoose = require('mongoose');
const { body } = require('express-validator');

const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Donation = require('../models/Donation');
const BlogPost = require('../models/BlogPost'); // kept if you later use it

const FraudLog = require('../models/FraudLog');
const AdminLog = require('../models/AdminLog');
const FraudEvent = require('../models/FraudEvent');
const AdminActivityLog = require('../models/AdminActivityLog');

const {
  verifyToken,
  authorizeRoles,
} = require('../middleware/auth');

const {
  validateInput,
} = require('../middleware/security');

const {
  catchAsync,
  NotFoundError,
  ValidationError,
} = require('../middleware/errorHandler');

const router = express.Router();

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

// Socket.io admin alerts
const emitAdminAlert = (req, payload) => {
  try {
    const io = req.app.get('io');
    if (!io) return;
    io.to('dashboard').emit('admin-alert', {
      type: payload.type || 'alert',
      message: payload.message || '',
      ...payload,
    });
  } catch (err) {
    console.error('Failed to emit admin alert:', err);
  }
};

// store simple admin activity logs (separate collection)
const logAdminAction = async (req, { action, targetType, targetId, notes, meta = {} }) => {
  try {
    await AdminActivityLog.create({
      admin: req.user?._id,
      action,
      targetType,
      targetId,
      notes,
      meta,
    });
  } catch (err) {
    console.error('Failed to log admin action:', err);
  }
};

// store fraud events for later analysis
const recordFraudEvent = async (req, {
  entityType,
  entityId,
  eventType,
  reason,
  riskScore,
  metadata = {},
}) => {
  try {
    await FraudEvent.create({
      entityType,
      entityId,
      eventType,
      reason,
      riskScore,
      metadata,
      createdBy: req.user?._id,
    });
  } catch (err) {
    console.error('Failed to record fraud event:', err);
  }
};

/* ------------------------------------------------------------------ */
/* Global admin guard                                                 */
/* ------------------------------------------------------------------ */

// All admin routes require authentication + admin role
router.use(verifyToken, authorizeRoles('admin'));

/* ------------------------------------------------------------------ */
/* DASHBOARD: GET /api/admin/dashboard                                */
/* ------------------------------------------------------------------ */

router.get('/dashboard', catchAsync(async (req, res) => {
  const { startDate, endDate } = req.query;

  const dateFilter = {};
  if (startDate || endDate) {
    dateFilter.createdAt = {};
    if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
    if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
  }

  const [
    totalUsers,
    totalCampaigns,
    totalDonations,
    totalRevenueAgg,
    pendingCampaigns,
    activeCampaigns,
    completedCampaigns,
    fraudCampaigns,
    recentUsers,
    recentCampaigns,
    recentDonations,
    userStats,
    campaignStats,
    revenueStats,
  ] = await Promise.all([
    // Users
    User.countDocuments(),
    Campaign.countDocuments(),
    Donation.countDocuments({ status: 'completed' }),
    Donation.aggregate([
      { $match: { status: 'completed', ...dateFilter } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),

    // Campaign status breakdown
    Campaign.countDocuments({ status: 'pending' }),
    Campaign.countDocuments({ status: 'active' }),
    Campaign.countDocuments({ status: 'completed' }),
    Campaign.countDocuments({ 'fraud.isFraud': true }),

    // Recent
    User.find().sort({ createdAt: -1 }).limit(5)
      .select('firstName lastName email role createdAt'),
    Campaign.find().sort({ createdAt: -1 }).limit(5)
      .select('title status creatorId createdAt')
      .populate('creatorId', 'firstName lastName'),
    Donation.find({ status: 'completed' })
      .sort({ createdAt: -1 }).limit(5)
      .populate('campaignId', 'title')
      .populate('donorId', 'firstName lastName'),

    // Detailed stats
    User.aggregate([
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 },
          active: { $sum: { $cond: ['$isActive', 1, 0] } },
        },
      },
    ]),
    Campaign.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$currentAmount' },
          targetAmount: { $sum: '$targetAmount' },
        },
      },
    ]),
    Donation.aggregate([
      { $match: { status: 'completed', ...dateFilter } },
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
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 12 },
    ]),
  ]);

  const totalRevenue = totalRevenueAgg[0]?.total || 0;

  const currentMonth = new Date();
  currentMonth.setMonth(currentMonth.getMonth() - 1);

  const [
    lastMonthUsers,
    lastMonthCampaigns,
    lastMonthDonations,
    lastMonthRevenueAgg,
  ] = await Promise.all([
    User.countDocuments({ createdAt: { $gte: currentMonth } }),
    Campaign.countDocuments({ createdAt: { $gte: currentMonth } }),
    Donation.countDocuments({ status: 'completed', createdAt: { $gte: currentMonth } }),
    Donation.aggregate([
      { $match: { status: 'completed', createdAt: { $gte: currentMonth } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
  ]);

  const revenueThisMonth = lastMonthRevenueAgg[0]?.total || 0;

  res.status(200).json({
    success: true,
    data: {
      overview: {
        totalUsers,
        totalCampaigns,
        totalDonations,
        totalRevenue,
        pendingCampaigns,
        activeCampaigns,
        completedCampaigns,
        fraudCampaigns,
      },
      growth: {
        newUsersThisMonth: lastMonthUsers,
        newCampaignsThisMonth: lastMonthCampaigns,
        newDonationsThisMonth: lastMonthDonations,
        revenueThisMonth,
      },
      recent: {
        users: recentUsers,
        campaigns: recentCampaigns,
        donations: recentDonations,
      },
      analytics: {
        userStats,
        campaignStats,
        revenueStats,
      },
    },
  });
}));

/* ------------------------------------------------------------------ */
/* USERS: list / status / role / fraud                                */
/* ------------------------------------------------------------------ */

// GET /api/admin/users
router.get('/users', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    role,
    status,
    search,
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = req.query;

  const query = {};
  if (role) query.role = role;
  if (status) query.isActive = status === 'active';
  if (search) {
    query.$or = [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

  const [users, total] = await Promise.all([
    User.find(query)
      .select('-password -emailVerificationToken -passwordResetToken -passwordResetExpires')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit, 10)),
    User.countDocuments(query),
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
      users,
      pagination,
    },
  });
}));

// PUT /api/admin/users/:id/status
router.put(
  '/users/:id/status',
  validateInput([
    body('isActive').isBoolean().withMessage('isActive must be a boolean'),
  ]),
  catchAsync(async (req, res) => {
    const { id } = req.params;
    const { isActive } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid user ID');
    }

    const user = await User.findByIdAndUpdate(
      id,
      { isActive },
      { new: true, runValidators: true }
    ).select('-password -emailVerificationToken -passwordResetToken -passwordResetExpires');

    if (!user) throw new NotFoundError('User');

    await logAdminAction(req, {
      action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      targetType: 'user',
      targetId: user._id,
      notes: `User ${isActive ? 'activated' : 'deactivated'} by admin`,
    });

    res.status(200).json({
      success: true,
      message: `User ${isActive ? 'activated' : 'deactivated'} successfully`,
      data: { user },
    });
  })
);

// PUT /api/admin/users/:id/role
router.put(
  '/users/:id/role',
  validateInput([
    body('role')
      .isIn(['donor', 'creator', 'admin'])
      .withMessage('Role must be donor, creator, or admin'),
  ]),
  catchAsync(async (req, res) => {
    const { id } = req.params;
    const { role } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid user ID');
    }

    if (id === req.user._id.toString()) {
      throw new ValidationError('You cannot change your own role');
    }

    const user = await User.findByIdAndUpdate(
      id,
      { role },
      { new: true, runValidators: true }
    ).select('-password -emailVerificationToken -passwordResetToken -passwordResetExpires');

    if (!user) throw new NotFoundError('User');

    await logAdminAction(req, {
      action: 'USER_ROLE_UPDATED',
      targetType: 'user',
      targetId: user._id,
      notes: `Role changed to ${role}`,
    });

    res.status(200).json({
      success: true,
      message: `User role updated to ${role} successfully`,
      data: { user },
    });
  })
);

// POST /api/admin/users/:id/mark-fraud
router.post(
  '/users/:id/mark-fraud',
  validateInput([
    body('reason').isString().isLength({ min: 5 }).withMessage('Reason is required'),
    body('riskScore').optional().isNumeric().isFloat({ min: 0, max: 100 }),
  ]),
  catchAsync(async (req, res) => {
    const { id } = req.params;
    const { reason, riskScore = 90 } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid user ID');
    }

    const user = await User.findById(id);
    if (!user) throw new NotFoundError('User');

    user.fraud = user.fraud || {};
    user.fraud.isFraud = true;
    user.fraud.reason = reason;
    user.fraud.flaggedAt = new Date();
    user.fraud.flaggedBy = req.user._id;
    user.riskScore = riskScore;

    await user.save();

    await recordFraudEvent(req, {
      entityType: 'user',
      entityId: user._id,
      eventType: 'MARKED_FRAUD',
      reason,
      riskScore,
    });

    await logAdminAction(req, {
      action: 'MARK_USER_FRAUD',
      targetType: 'user',
      targetId: user._id,
      notes: reason,
    });

    emitAdminAlert(req, {
      type: 'fraud-user',
      message: `User ${user.email} marked as fraud (${riskScore} risk)`,
      userId: user._id,
      riskScore,
    });

    res.status(200).json({
      success: true,
      message: 'User marked as fraud',
      data: { user },
    });
  })
);

// POST /api/admin/users/:id/clear-fraud
router.post(
  '/users/:id/clear-fraud',
  validateInput([
    body('reason').optional().isString(),
  ]),
  catchAsync(async (req, res) => {
    const { id } = req.params;
    const { reason = 'Fraud cleared by admin' } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid user ID');
    }

    const user = await User.findById(id);
    if (!user) throw new NotFoundError('User');

    user.fraud = user.fraud || {};
    user.fraud.isFraud = false;
    user.fraud.clearedAt = new Date();
    user.fraud.clearedBy = req.user._id;
    user.riskScore = 0;

    await user.save();

    await recordFraudEvent(req, {
      entityType: 'user',
      entityId: user._id,
      eventType: 'CLEARED_FRAUD',
      reason,
      riskScore: 0,
    });

    await logAdminAction(req, {
      action: 'CLEAR_USER_FRAUD',
      targetType: 'user',
      targetId: user._id,
      notes: reason,
    });

    res.status(200).json({
      success: true,
      message: 'User fraud cleared',
      data: { user },
    });
  })
);

/* ------------------------------------------------------------------ */
/* CAMPAIGNS (pending / all / fraud mark+clear)                       */
/* ------------------------------------------------------------------ */

// GET /api/admin/campaigns/pending
router.get('/campaigns/pending', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    search,
    category,
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = req.query;

  const query = { status: 'pending' };

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  if (category) query.category = category;

  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  const [campaigns, total] = await Promise.all([
    Campaign.find(query)
      .populate('creatorId', 'firstName lastName email avatar')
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
}));

// GET /api/admin/campaigns
router.get('/campaigns', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    status,
    category,
    search,
    startDate,
    endDate,
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = req.query;

  const query = {};

  if (status) query.status = status;
  if (category) query.category = category;
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) query.createdAt.$lte = new Date(endDate);
  }

  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

  const [campaigns, total] = await Promise.all([
    Campaign.find(query)
      .populate('creatorId', 'firstName lastName email')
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
}));

// POST /api/admin/campaigns/:id/mark-fraud
router.post(
  '/campaigns/:id/mark-fraud',
  validateInput([
    body('reason').isString().isLength({ min: 5 }).withMessage('Reason is required'),
    body('riskScore').optional().isNumeric().isFloat({ min: 0, max: 100 }),
  ]),
  catchAsync(async (req, res) => {
    const { id } = req.params;
    const { reason, riskScore = 90 } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid campaign ID');
    }

    const campaign = await Campaign.findById(id).populate('creatorId', 'firstName lastName email');
    if (!campaign) throw new NotFoundError('Campaign');

    campaign.fraud = campaign.fraud || {};
    campaign.fraud.isFraud = true;
    campaign.fraud.reason = reason;
    campaign.fraud.flaggedAt = new Date();
    campaign.fraud.flaggedBy = req.user._id;
    campaign.riskScore = riskScore;

    campaign.auditTrail = campaign.auditTrail || [];
    campaign.auditTrail.push({
      action: 'MARKED_FRAUD',
      by: req.user._id,
      notes: reason,
    });

    await campaign.save();

    await recordFraudEvent(req, {
      entityType: 'campaign',
      entityId: campaign._id,
      eventType: 'MARKED_FRAUD',
      reason,
      riskScore,
      metadata: {
        title: campaign.title,
        creatorEmail: campaign.creatorId?.email,
      },
    });

    await logAdminAction(req, {
      action: 'MARK_CAMPAIGN_FRAUD',
      targetType: 'campaign',
      targetId: campaign._id,
      notes: reason,
    });

    emitAdminAlert(req, {
      type: 'fraud-campaign',
      message: `Campaign "${campaign.title}" flagged as fraud (${riskScore} risk)`,
      campaignId: campaign._id,
      riskScore,
    });

    res.status(200).json({
      success: true,
      message: 'Campaign marked as fraud',
      data: { campaign },
    });
  })
);

// POST /api/admin/campaigns/:id/clear-fraud
router.post(
  '/campaigns/:id/clear-fraud',
  validateInput([
    body('reason').optional().isString(),
  ]),
  catchAsync(async (req, res) => {
    const { id } = req.params;
    const { reason = 'Fraud flag cleared by admin' } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid campaign ID');
    }

    const campaign = await Campaign.findById(id).populate('creatorId', 'firstName lastName email');
    if (!campaign) throw new NotFoundError('Campaign');

    campaign.fraud = campaign.fraud || {};
    campaign.fraud.isFraud = false;
    campaign.fraud.clearedAt = new Date();
    campaign.fraud.clearedBy = req.user._id;
    campaign.riskScore = 0;

    campaign.auditTrail = campaign.auditTrail || [];
    campaign.auditTrail.push({
      action: 'CLEARED_FRAUD',
      by: req.user._id,
      notes: reason,
    });

    await campaign.save();

    await recordFraudEvent(req, {
      entityType: 'campaign',
      entityId: campaign._id,
      eventType: 'CLEARED_FRAUD',
      reason,
      riskScore: 0,
      metadata: { title: campaign.title },
    });

    await logAdminAction(req, {
      action: 'CLEAR_CAMPAIGN_FRAUD',
      targetType: 'campaign',
      targetId: campaign._id,
      notes: reason,
    });

    res.status(200).json({
      success: true,
      message: 'Campaign fraud cleared',
      data: { campaign },
    });
  })
);

/* ------------------------------------------------------------------ */
/* DONATIONS LIST                                                     */
/* ------------------------------------------------------------------ */

// GET /api/admin/donations
router.get('/donations', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    status,
    campaignId,
    donorId,
    startDate,
    endDate,
    minAmount,
    maxAmount,
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = req.query;

  const query = {};

  if (status) query.status = status;
  if (campaignId) query.campaignId = campaignId;
  if (donorId) query.donorId = donorId;

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) query.createdAt.$lte = new Date(endDate);
  }

  if (minAmount || maxAmount) {
    query.amount = {};
    if (minAmount) query.amount.$gte = parseFloat(minAmount);
    if (maxAmount) query.amount.$lte = parseFloat(maxAmount);
  }

  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

  const [donations, total] = await Promise.all([
    Donation.find(query)
      .populate('campaignId', 'title category')
      .populate('donorId', 'firstName lastName email')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit, 10)),
    Donation.countDocuments(query),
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
      donations,
      pagination,
    },
  });
}));

/* ------------------------------------------------------------------ */
/* ANALYTICS OVERVIEW: GET /api/admin/analytics/overview              */
/* ------------------------------------------------------------------ */

router.get('/analytics/overview', catchAsync(async (req, res) => {
  const { period = '30' } = req.query; // last N days
  const days = parseInt(period, 10) || 30;

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const [
    userGrowth,
    campaignGrowth,
    donationRevenue,
    topCampaigns,
    topDonors,
    categoryPerformance,
    monthlyTrends,
  ] = await Promise.all([
    // User growth
    User.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
            },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // Campaign growth
    Campaign.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
            },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // Daily donation revenue
    Donation.aggregate([
      {
        $match: {
          status: 'completed',
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
            },
          },
          revenue: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // Top performing campaigns
    Campaign.aggregate([
      { $match: { status: { $in: ['active', 'completed'] } } },
      {
        $lookup: {
          from: 'donations',
          localField: '_id',
          foreignField: 'campaignId',
          as: 'donations',
        },
      },
      {
        $addFields: {
          totalDonations: { $size: '$donations' },
          totalAmount: { $sum: '$donations.amount' },
        },
      },
      { $sort: { totalAmount: -1 } },
      { $limit: 10 },
      {
        $project: {
          title: 1,
          category: 1,
          targetAmount: 1,
          currentAmount: 1,
          totalDonations: 1,
          totalAmount: 1,
        },
      },
    ]),

    // Top donors
    Donation.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: '$donorId',
          totalAmount: { $sum: '$amount' },
          totalDonations: { $sum: 1 },
        },
      },
      { $sort: { totalAmount: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'donor',
        },
      },
      { $unwind: '$donor' },
      {
        $project: {
          'donor.firstName': 1,
          'donor.lastName': 1,
          'donor.email': 1,
          totalAmount: 1,
          totalDonations: 1,
        },
      },
    ]),

    // Performance by category
    Campaign.aggregate([
      { $match: { status: { $in: ['active', 'completed'] } } },
      {
        $group: {
          _id: '$category',
          totalCampaigns: { $sum: 1 },
          totalAmount: { $sum: '$currentAmount' },
          targetAmount: { $sum: '$targetAmount' },
        },
      },
      {
        $addFields: {
          successRate: {
            $cond: [
              { $eq: ['$targetAmount', 0] },
              0,
              {
                $multiply: [
                  { $divide: ['$totalAmount', '$targetAmount'] },
                  100,
                ],
              },
            ],
          },
        },
      },
      { $sort: { totalAmount: -1 } },
    ]),

    // Monthly trends
    Donation.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
          },
          totalAmount: { $sum: '$amount' },
          totalDonations: { $sum: 1 },
          uniqueDonors: { $addToSet: '$donorId' },
        },
      },
      {
        $addFields: {
          uniqueDonorCount: { $size: '$uniqueDonors' },
        },
      },
      {
        $project: {
          uniqueDonors: 0,
        },
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 24 },
    ]),
  ]);

  // --- Advanced donor analytics ---

  // Donor retention
  const donorRetentionAgg = await Donation.aggregate([
    { $match: { status: 'completed' } },
    {
      $group: {
        _id: '$donorId',
        totalDonations: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
      },
    },
  ]);

  const totalDonors = donorRetentionAgg.length;
  const returningDonors =
    donorRetentionAgg.filter((d) => d.totalDonations > 1).length;
  const retentionRate = totalDonors
    ? Math.round((returningDonors / totalDonors) * 100)
    : 0;

  // Donation heatmap
  const donationHeatmap = await Donation.aggregate([
    { $match: { status: 'completed' } },
    {
      $project: {
        amount: 1,
        dow: { $dayOfWeek: '$createdAt' }, // 1–7
        hour: { $hour: '$createdAt' },
      },
    },
    {
      $group: {
        _id: { dow: '$dow', hour: '$hour' },
        totalAmount: { $sum: '$amount' },
        count: { $sum: 1 },
      },
    },
    { $sort: { '_id.dow': 1, '_id.hour': 1 } },
  ]);

  // Anomaly detection (simple z-score on daily revenue)
  const dailyRevenueAgg = await Donation.aggregate([
    {
      $match: {
        status: 'completed',
        createdAt: { $gte: startDate },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        revenue: { $sum: '$amount' },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const revenues = dailyRevenueAgg.map((d) => d.revenue);
  let anomalies = [];

  if (revenues.length > 0) {
    const avg = revenues.reduce((s, v) => s + v, 0) / revenues.length;
    const variance =
      revenues.reduce((s, v) => s + Math.pow(v - avg, 2), 0) /
      revenues.length;
    const std = Math.sqrt(variance) || 1;

    anomalies = dailyRevenueAgg
      .map((d) => {
        const score = (d.revenue - avg) / std;
        return {
          date: d._id,
          revenue: d.revenue,
          count: d.count,
          anomalyScore: Number(score.toFixed(2)),
        };
      })
      .filter((d) => d.anomalyScore > 2)
      .sort((a, b) => b.anomalyScore - a.anomalyScore);
  }

  res.status(200).json({
    success: true,
    data: {
      userGrowth,
      campaignGrowth,
      donationRevenue,
      topCampaigns,
      topDonors,
      categoryPerformance,
      monthlyTrends,
      advanced: {
        donorRetention: {
          totalDonors,
          returningDonors,
          retentionRate,
        },
        heatmap: donationHeatmap,
        anomalies,
      },
    },
  });
}));

/* ------------------------------------------------------------------ */
/* FRAUD LISTS / HISTORY                                              */
/* ------------------------------------------------------------------ */

// GET /api/admin/fraud/campaigns
// Used by AdminFraudHistory & AdminDashboard fraud section
router.get('/fraud/campaigns', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    search,
    category,
    sortOrder = 'desc', // 'asc' or 'desc'
  } = req.query;

  const query = { 'fraud.isFraud': true };

  if (category) query.category = category;

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { 'fraud.reason': { $regex: search, $options: 'i' } },
    ];
  }

  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
  const sortDirection = sortOrder === 'asc' ? 1 : -1;

  const [campaigns, total] = await Promise.all([
    Campaign.find(query)
      .populate('creatorId', 'firstName lastName email')
      .sort({ 'fraud.flaggedAt': sortDirection, createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10)),
    Campaign.countDocuments(query),
  ]);

  const campaignIds = campaigns.map((c) => c._id);

  const logs = await FraudLog.find({
    type: 'campaign',
    campaign: { $in: campaignIds },
  })
    .populate('by', 'firstName lastName email')
    .sort({ createdAt: -1 });

  const lastLogByCampaign = {};
  for (const log of logs) {
    const key = String(log.campaign);
    if (!lastLogByCampaign[key]) {
      lastLogByCampaign[key] = log;
    }
  }

  const items = campaigns.map((campaign) => ({
    campaign,
    fraud: campaign.fraud || null,
    riskScore: campaign.riskScore || 0,
    lastLog: lastLogByCampaign[String(campaign._id)] || null,
  }));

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
      items,
      pagination,
    },
  });
}));

// GET /api/admin/fraud/donors
// List donors marked as fraud
router.get('/fraud/donors', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    search,
    minRisk,
    maxRisk,
  } = req.query;

  const query = { 'fraud.isFraud': true };

  if (search) {
    query.$or = [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  if (minRisk || maxRisk) {
    query['fraud.riskScore'] = {};
    if (minRisk) query['fraud.riskScore'].$gte = parseInt(minRisk, 10);
    if (maxRisk) query['fraud.riskScore'].$lte = parseInt(maxRisk, 10);
  }

  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

  const [users, total] = await Promise.all([
    User.find(query)
      .select('firstName lastName email role fraud fraudHistory')
      .populate('fraud.flaggedBy', 'firstName lastName email')
      .populate('fraudHistory.by', 'firstName lastName email')
      .sort({ 'fraud.flaggedAt': -1 })
      .skip(skip)
      .limit(parseInt(limit, 10)),
    User.countDocuments(query),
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
      users,
      pagination,
    },
  });
}));

// GET /api/admin/fraud-history
// Full fraud history timeline (campaigns + donors)
router.get('/fraud-history', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    search,
    type = 'all', // 'campaign' | 'donor' | 'all'
    sortOrder = 'desc',
  } = req.query;

  const query = {};
  if (type !== 'all') {
    query.type = type;
  }

  if (search) {
    query.$or = [
      { reason: { $regex: search, $options: 'i' } },
      { notes: { $regex: search, $options: 'i' } },
      { 'meta.email': { $regex: search, $options: 'i' } },
      { 'meta.title': { $regex: search, $options: 'i' } },
    ];
  }

  const sort = { createdAt: sortOrder === 'asc' ? 1 : -1 };
  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

  const [items, total] = await Promise.all([
    FraudLog.find(query)
      .populate('campaign', 'title fraud riskScore')
      .populate('donor', 'firstName lastName email fraud')
      .populate('by', 'firstName lastName email')
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit, 10)),
    FraudLog.countDocuments(query),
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
    data: { items, pagination },
  });
}));

/* ------------------------------------------------------------------ */
/* DONOR FRAUD (toggle from UI)                                      */
/* ------------------------------------------------------------------ */

// POST /api/admin/donors/:id/fraud
router.post('/donors/:id/fraud', catchAsync(async (req, res) => {
  const { id } = req.params;
  const { isFraud, reason } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ValidationError('Invalid donor ID');
  }

  const donor = await User.findById(id);
  if (!donor) {
    throw new NotFoundError('User');
  }

  donor.fraud = donor.fraud || {};
  donor.fraud.isFraud = !!isFraud;
  donor.fraud.reason = isFraud ? reason || null : null;
  donor.fraud.flaggedAt = isFraud ? new Date() : null;
  donor.fraud.flaggedBy = isFraud ? req.user._id : null;
  donor.fraud.riskScore = isFraud ? 75 : 0;

  await donor.save();

  await FraudLog.create({
    type: 'donor',
    donor: donor._id,
    by: req.user._id,
    action: isFraud ? 'FLAGGED' : 'CLEARED',
    reason: reason || '',
    riskScore: donor.fraud.riskScore,
    meta: {
      email: donor.email,
      role: donor.role,
    },
  });

  await AdminLog.create({
    action: 'DONOR_FRAUD',
    admin: req.user._id,
    targetType: 'donor',
    targetId: String(donor._id),
    target: donor.email,
    notes: isFraud
      ? `Marked donor as fraud: ${reason || ''}`
      : 'Cleared donor fraud flag',
    meta: {
      isFraud: !!isFraud,
    },
  });

  try {
    const io = req.app.get('io');
    if (io) {
      io.to('dashboard').emit('admin-alert', {
        type: 'donor-fraud',
        donorId: donor._id,
        email: donor.email,
        isFraud: !!isFraud,
        reason: reason || null,
      });
    }
  } catch (e) {
    console.error('Socket emit error (donor fraud):', e.message);
  }

  res.status(200).json({
    success: true,
    message: `Donor ${isFraud ? 'marked as fraud' : 'cleared from fraud'}`,
    data: { donor },
  });
}));

/* ------------------------------------------------------------------ */
/* FRAUD EVENTS RAW LIST (optional, for deeper debugging)             */
/* ------------------------------------------------------------------ */

// GET /api/admin/fraud-events
router.get('/fraud-events', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    entityType,
    eventType,
  } = req.query;

  const query = {};
  if (entityType) query.entityType = entityType;
  if (eventType) query.eventType = eventType;

  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

  const [events, total] = await Promise.all([
    FraudEvent.find(query)
      .populate('createdBy', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10)),
    FraudEvent.countDocuments(query),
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
      events,
      pagination,
    },
  });
}));

/* ------------------------------------------------------------------ */
/* ADMIN ACTIVITY LOGS FOR UI                                         */
/* ------------------------------------------------------------------ */

// GET /api/admin/activity/logs
// Combines campaign.auditTrail + user.fraudHistory for timeline UI
router.get('/activity/logs', catchAsync(async (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;

  const campaigns = await Campaign.find({ 'auditTrail.0': { $exists: true } })
    .select('title auditTrail createdAt')
    .populate('auditTrail.by', 'firstName lastName email')
    .lean();

  const users = await User.find({ 'fraudHistory.0': { $exists: true } })
    .select('firstName lastName email fraudHistory')
    .populate('fraudHistory.by', 'firstName lastName email')
    .lean();

  const logs = [];

  campaigns.forEach((c) => {
    (c.auditTrail || []).forEach((entry) => {
      logs.push({
        type: 'campaign',
        action: entry.action,
        targetId: c._id,
        targetName: c.title,
        notes: entry.notes || null,
        admin: entry.by || null,
        createdAt: entry.createdAt || c.createdAt,
      });
    });
  });

  users.forEach((u) => {
    (u.fraudHistory || []).forEach((entry) => {
      logs.push({
        type: 'donor',
        action: entry.isFraud ? 'MARKED_FRAUD' : 'CLEARED_FRAUD',
        targetId: u._id,
        targetName:
          `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
        notes: entry.reason || null,
        admin: entry.by || null,
        createdAt: entry.createdAt,
      });
    });
  });

  logs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.status(200).json({
    success: true,
    data: logs.slice(0, limit),
  });
}));

/* ------------------------------------------------------------------ */
/* EXPORTS: users & donations to CSV (Excel)                           */
/* ------------------------------------------------------------------ */

// GET /api/admin/export/users
router.get('/export/users', catchAsync(async (req, res) => {
  const users = await User.find().select('firstName lastName email role isActive createdAt');

  const header = ['firstName', 'lastName', 'email', 'role', 'isActive', 'createdAt'];
  const rows = users.map(u => [
    u.firstName || '',
    u.lastName || '',
    u.email || '',
    u.role || '',
    u.isActive ? 'active' : 'inactive',
    u.createdAt.toISOString(),
  ]);

  const csv = [
    header.join(','),
    ...rows.map(r => r.join(',')),
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="donorhub_users.csv"');
  res.status(200).send(csv);
}));

// GET /api/admin/export/donations
router.get('/export/donations', catchAsync(async (req, res) => {
  const donations = await Donation.find()
    .populate('campaignId', 'title')
    .populate('donorId', 'firstName lastName email');

  const header = [
    'campaignTitle',
    'donorName',
    'donorEmail',
    'amount',
    'status',
    'createdAt',
  ];

  const rows = donations.map(d => [
    d.campaignId?.title || '',
    d.donorId
      ? `${d.donorId.firstName || ''} ${d.donorId.lastName || ''}`.trim()
      : 'Anonymous',
    d.donorId?.email || '',
    d.amount,
    d.status,
    d.createdAt.toISOString(),
  ]);

  const csv = [
    header.join(','),
    ...rows.map(r => r.join(',')),
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="donorhub_donations.csv"');
  res.status(200).send(csv);
}));

module.exports = router;
