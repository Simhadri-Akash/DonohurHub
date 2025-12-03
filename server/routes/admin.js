const express = require('express');
const mongoose = require('mongoose');

const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Donation = require('../models/Donation');
const BlogPost = require('../models/BlogPost');
const { verifyToken, authorizeRoles } = require('../middleware/auth');
const { validateInput } = require('../middleware/security');
const { body } = require('express-validator');
const { catchAsync, NotFoundError, ValidationError } = require('../middleware/errorHandler');

const router = express.Router();

// All admin routes require admin role
router.use(verifyToken, authorizeRoles('admin'));

// @route   GET /api/admin/dashboard
// @desc    Get admin dashboard statistics
// @access  Private (admin only)
router.get('/dashboard', catchAsync(async (req, res) => {
  const { startDate, endDate } = req.query;

  // Build date filters
  const dateFilter = {};
  if (startDate || endDate) {
    dateFilter.createdAt = {};
    if (startDate) {
      dateFilter.createdAt.$gte = new Date(startDate);
    }
    if (endDate) {
      dateFilter.createdAt.$lte = new Date(endDate);
    }
  }

  // Get all statistics in parallel
  const [
    totalUsers,
    totalCampaigns,
    totalDonations,
    totalRevenue,
    pendingCampaigns,
    activeCampaigns,
    completedCampaigns,
    recentUsers,
    recentCampaigns,
    recentDonations,
    userStats,
    campaignStats,
    revenueStats
  ] = await Promise.all([
    // User statistics
    User.countDocuments(),
    User.countDocuments({ isActive: true }),
    User.countDocuments({ role: 'creator' }),
    User.countDocuments({ role: 'donor' }),

    // Campaign statistics
    Campaign.countDocuments(),
    Campaign.countDocuments({ status: 'pending' }),
    Campaign.countDocuments({ status: 'active' }),
    Campaign.countDocuments({ status: 'completed' }),

    // Donation statistics
    Donation.countDocuments({ status: 'completed' }),
    Donation.aggregate([
      { $match: { status: 'completed', ...dateFilter } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]),

    // Recent data
    User.find().sort({ createdAt: -1 }).limit(5).select('firstName lastName email role createdAt'),
    Campaign.find().sort({ createdAt: -1 }).limit(5).select('title status creatorId createdAt').populate('creatorId', 'firstName lastName'),
    Donation.find({ status: 'completed' }).sort({ createdAt: -1 }).limit(5).populate('campaignId', 'title').populate('donorId', 'firstName lastName'),

    // Detailed statistics
    User.aggregate([
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 },
          active: {
            $sum: { $cond: ['$isActive', 1, 0] }
          }
        }
      }
    ]),

    Campaign.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$currentAmount' },
          targetAmount: { $sum: '$targetAmount' }
        }
      }
    ]),

    Donation.aggregate([
      { $match: { status: 'completed', ...dateFilter } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 12 }
    ])
  ]);

  const revenue = totalRevenue[0]?.total || 0;

  // Calculate growth metrics
  const currentMonth = new Date();
  currentMonth.setMonth(currentMonth.getMonth() - 1);

  const [
    lastMonthUsers,
    lastMonthCampaigns,
    lastMonthDonations,
    lastMonthRevenue
  ] = await Promise.all([
    User.countDocuments({ createdAt: { $gte: currentMonth } }),
    Campaign.countDocuments({ createdAt: { $gte: currentMonth } }),
    Donation.countDocuments({ status: 'completed', createdAt: { $gte: currentMonth } }),
    Donation.aggregate([
      { $match: { status: 'completed', createdAt: { $gte: currentMonth } } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ])
  ]);

  res.status(200).json({
    success: true,
    data: {
      overview: {
        totalUsers,
        totalCampaigns,
        totalDonations,
        totalRevenue: revenue,
        pendingCampaigns,
        activeCampaigns,
        completedCampaigns
      },
      growth: {
        newUsersThisMonth: lastMonthUsers,
        newCampaignsThisMonth: lastMonthCampaigns,
        newDonationsThisMonth: lastMonthDonations,
        revenueThisMonth: lastMonthRevenue[0]?.total || 0
      },
      recent: {
        users: recentUsers,
        campaigns: recentCampaigns,
        donations: recentDonations
      },
      analytics: {
        userStats,
        campaignStats,
        revenueStats
      }
    }
  });
}));

// @route   GET /api/admin/users
// @desc    Get all users with pagination and filtering
// @access  Private (admin only)
router.get('/users', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    role,
    status,
    search,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  // Build query
  const query = {};

  if (role) {
    query.role = role;
  }

  if (status) {
    query.isActive = status === 'active';
  }

  if (search) {
    query.$or = [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }

  // Sort options
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [users, total] = await Promise.all([
    User.find(query)
      .select('-password -emailVerificationToken -passwordResetToken -passwordResetExpires')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit)),
    User.countDocuments(query)
  ]);

  // Get additional stats for each user
  const usersWithStats = await Promise.all(
    users.map(async (user) => {
      const [campaignCount, donationStats] = await Promise.all([
        Campaign.countDocuments({ creatorId: user._id }),
        Donation.getDonorStats(user._id)
      ]);

      return {
        ...user.toObject(),
        campaignCount,
        donationStats
      };
    })
  );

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
      users: usersWithStats,
      pagination
    }
  });
}));

// @route   PUT /api/admin/users/:id/status
// @desc    Update user status (activate/deactivate)
// @access  Private (admin only)
router.put('/users/:id/status', validateInput([
  body('isActive')
    .isBoolean()
    .withMessage('isActive must be a boolean')
]), catchAsync(async (req, res) => {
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

  if (!user) {
    throw new NotFoundError('User');
  }

  res.status(200).json({
    success: true,
    message: `User ${isActive ? 'activated' : 'deactivated'} successfully`,
    data: {
      user
    }
  });
}));

// @route   PUT /api/admin/users/:id/role
// @desc    Update user role
// @access  Private (admin only)
router.put('/users/:id/role', validateInput([
  body('role')
    .isIn(['donor', 'creator', 'admin'])
    .withMessage('Role must be donor, creator, or admin')
]), catchAsync(async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ValidationError('Invalid user ID');
  }

  // Prevent admin from changing their own role
  if (id === req.user._id.toString()) {
    throw new ValidationError('You cannot change your own role');
  }

  const user = await User.findByIdAndUpdate(
    id,
    { role },
    { new: true, runValidators: true }
  ).select('-password -emailVerificationToken -passwordResetToken -passwordResetExpires');

  if (!user) {
    throw new NotFoundError('User');
  }

  res.status(200).json({
    success: true,
    message: `User role updated to ${role} successfully`,
    data: {
      user
    }
  });
}));

// @route   GET /api/admin/campaigns/pending
// @desc    Get pending campaigns for review
// @access  Private (admin only)
router.get('/campaigns/pending', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    search,
    category
  } = req.query;

  // Build query
  const query = { status: 'pending' };

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } }
    ];
  }

  if (category) {
    query.category = category;
  }

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [campaigns, total] = await Promise.all([
    Campaign.find(query)
      .populate('creatorId', 'firstName lastName email avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    Campaign.countDocuments(query)
  ]);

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

// @route   GET /api/admin/campaigns
// @desc    Get all campaigns with filtering
// @access  Private (admin only)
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
    sortOrder = 'desc'
  } = req.query;

  // Build query
  const query = {};

  if (status) {
    query.status = status;
  }

  if (category) {
    query.category = category;
  }

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } }
    ];
  }

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) {
      query.createdAt.$gte = new Date(startDate);
    }
    if (endDate) {
      query.createdAt.$lte = new Date(endDate);
    }
  }

  // Sort options
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [campaigns, total] = await Promise.all([
    Campaign.find(query)
      .populate('creatorId', 'firstName lastName email')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit)),
    Campaign.countDocuments(query)
  ]);

  // Add statistics to each campaign
  const campaignsWitStats = await Promise.all(
    campaigns.map(async (campaign) => {
      const donationStats = await Donation.getStats(campaign._id);
      return {
        ...campaign.toObject(),
        donationStats
      };
    })
  );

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
      campaigns: campaignsWitStats,
      pagination
    }
  });
}));

// @route   GET /api/admin/donations
// @desc    Get all donations with filtering
// @access  Private (admin only)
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
    sortOrder = 'desc'
  } = req.query;

  // Build query
  const query = {};

  if (status) {
    query.status = status;
  }

  if (campaignId) {
    query.campaignId = campaignId;
  }

  if (donorId) {
    query.donorId = donorId;
  }

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) {
      query.createdAt.$gte = new Date(startDate);
    }
    if (endDate) {
      query.createdAt.$lte = new Date(endDate);
    }
  }

  if (minAmount || maxAmount) {
    query.amount = {};
    if (minAmount) {
      query.amount.$gte = parseFloat(minAmount);
    }
    if (maxAmount) {
      query.amount.$lte = parseFloat(maxAmount);
    }
  }

  // Sort options
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [donations, total] = await Promise.all([
    Donation.find(query)
      .populate('campaignId', 'title category')
      .populate('donorId', 'firstName lastName email')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit)),
    Donation.countDocuments(query)
  ]);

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

// @route   GET /api/admin/analytics/overview
// @desc    Get comprehensive analytics overview
// @access  Private (admin only)
router.get('/analytics/overview', catchAsync(async (req, res) => {
  const { period = '30' } = req.query; // Default to last 30 days

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - parseInt(period));

  const [
    userGrowth,
    campaignGrowth,
    donationRevenue,
    topCampaigns,
    topDonors,
    categoryPerformance,
    monthlyTrends
  ] = await Promise.all([
    // User growth over time
    User.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id": 1 } }
    ]),

    // Campaign growth over time
    Campaign.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id": 1 } }
    ]),

    // Daily donation revenue
    Donation.aggregate([
      { $match: { status: 'completed', createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          revenue: { $sum: "$amount" },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id": 1 } }
    ]),

    // Top performing campaigns
    Campaign.aggregate([
      { $match: { status: { $in: ['active', 'completed'] } } },
      {
        $lookup: {
          from: 'donations',
          localField: '_id',
          foreignField: 'campaignId',
          as: 'donations'
        }
      },
      {
        $addFields: {
          totalDonations: { $size: '$donations' },
          totalAmount: { $sum: '$donations.amount' }
        }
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
          totalAmount: 1
        }
      }
    ]),

    // Top donors
    Donation.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: '$donorId',
          totalAmount: { $sum: '$amount' },
          totalDonations: { $sum: 1 }
        }
      },
      { $sort: { totalAmount: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'donor'
        }
      },
      { $unwind: '$donor' },
      {
        $project: {
          'donor.firstName': 1,
          'donor.lastName': 1,
          'donor.email': 1,
          totalAmount: 1,
          totalDonations: 1
        }
      }
    ]),

    // Performance by category
    Campaign.aggregate([
      { $match: { status: { $in: ['active', 'completed'] } } },
      {
        $group: {
          _id: '$category',
          totalCampaigns: { $sum: 1 },
          totalAmount: { $sum: '$currentAmount' },
          targetAmount: { $sum: '$targetAmount' }
        }
      },
      {
        $addFields: {
          successRate: { $multiply: [{ $divide: ['$totalAmount', '$targetAmount'] }, 100] }
        }
      },
      { $sort: { totalAmount: -1 } }
    ]),

    // Monthly trends
    Donation.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          totalAmount: { $sum: '$amount' },
          totalDonations: { $sum: 1 },
          uniqueDonors: { $addToSet: '$donorId' }
        }
      },
      {
        $addFields: {
          uniqueDonorCount: { $size: '$uniqueDonors' }
        }
      },
      {
        $project: {
          uniqueDonors: 0
        }
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 24 } // Last 24 months
    ])
  ]);

  res.status(200).json({
    success: true,
    data: {
      userGrowth,
      campaignGrowth,
      donationRevenue,
      topCampaigns,
      topDonors,
      categoryPerformance,
      monthlyTrends
    }
  });
}));

module.exports = router;