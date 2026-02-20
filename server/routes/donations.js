// server/routes/donations.js
const express = require('express');
const mongoose = require('mongoose');
const { body } = require('express-validator');

const {
  authRateLimiter,
  statsRateLimiter,
  validateInput
} = require('../middleware/security');

const {
  verifyToken,
  authorizeRoles
} = require('../middleware/auth');

const {
  catchAsync,
  NotFoundError,
  ValidationError,
  ForbiddenError
} = require('../middleware/errorHandler');

const Donation = require('../models/Donation');
const Campaign = require('../models/Campaign');
const User = require('../models/User');

const {
  createDonationOrder,
  verifyPaymentSignature
} = require('../services/razorpay');

const { sendDonationReceipt } = require('../services/email');

const router = express.Router();

/* =========================================================
   POST /api/donations
   Create donation intent (Razorpay order)
========================================================= */
router.post(
  '/',
  verifyToken,
  authRateLimiter,
  validateInput([
    body('campaignId').notEmpty().withMessage('Campaign ID is required'),
    body('amount').isFloat({ min: 1 }).withMessage('Donation amount must be at least 1'),
    body('isAnonymous').optional().isBoolean(),
    body('message').optional().isLength({ max: 500 })
  ]),
  catchAsync(async (req, res) => {
    const { campaignId, amount, isAnonymous, message } = req.body;

    const campaign = await Campaign.findById(campaignId);
    if (!campaign) throw new NotFoundError('Campaign');

    if (!['active', 'verified'].includes(campaign.status)) {
      throw new ValidationError('Campaign is not active for donations');
    }

    if (campaign.endDate && new Date(campaign.endDate) <= new Date()) {
      throw new ValidationError('Campaign has ended');
    }

    const donorInfo = {
      fullName:
        req.user.fullName ||
        `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim(),
      email: req.user.email,
      userId: req.user._id.toString()
    };

    const order = await createDonationOrder(campaignId, amount, donorInfo);

    const donation = new Donation({
      campaignId,
      donorId: req.user._id,
      amount,
      razorpayOrderId: order.id,
      isAnonymous: !!isAnonymous,
      message: message || null,
      status: 'pending',
      ipAddress: req.ip || null,
      userAgent: req.headers['user-agent'] || null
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
  })
);

/* =========================================================
   GET /api/donations/stats   (SINGLE SOURCE OF TRUTH)
========================================================= */
router.get(
  '/stats',
  verifyToken,
  statsRateLimiter,
  catchAsync(async (req, res) => {
    const { campaignId, startDate, endDate } = req.query;

    let matchStage = { status: 'completed' };

    if (req.user.role === 'donor') {
      matchStage.donorId = req.user._id;
    }

    if (req.user.role === 'creator') {
      const campaigns = await Campaign.find({ creatorId: req.user._id }).select('_id');
      matchStage.campaignId = { $in: campaigns.map(c => c._id) };
    }

    if (campaignId) {
      if (!mongoose.Types.ObjectId.isValid(campaignId)) {
        throw new ValidationError('Invalid campaignId');
      }
      matchStage.campaignId = new mongoose.Types.ObjectId(campaignId);
    }

    if (startDate || endDate) {
      matchStage.createdAt = {};
      if (startDate) matchStage.createdAt.$gte = new Date(startDate);
      if (endDate) matchStage.createdAt.$lte = new Date(endDate);
    }

    const stats = await Donation.aggregate([
      { $match: matchStage },
      {
        $facet: {
          totals: [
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
          monthly: [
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
          ]
        }
      }
    ]);

    res.json({
      success: true,
      data: {
        total: stats[0]?.totals[0] || {
          totalAmount: 0,
          totalDonations: 0,
          averageDonation: 0,
          maxDonation: 0,
          minDonation: 0
        },
        monthly: stats[0]?.monthly || []
      }
    });
  })
);

/* =========================================================
   POST /api/donations/verify
========================================================= */
router.post(
  '/verify',
  catchAsync(async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        throw new ValidationError('Missing payment verification parameters');
      }

      if (!verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
        throw new ValidationError('Invalid payment signature');
      }

      const donation = await Donation.findOne({ razorpayOrderId })
        .populate('campaignId')
        .populate('donorId')
        .session(session);

      if (!donation) throw new NotFoundError('Donation');

      if (donation.status === 'completed') {
        await session.abortTransaction();
        session.endSession();
        return res.json({ success: true, message: 'Already verified' });
      }

      const platformFeePercent = Number(process.env.PLATFORM_FEE_PERCENT || 0);
      const platformFee = (donation.amount * platformFeePercent) / 100;
      const netAmount = donation.amount - platformFee;

      donation.status = 'completed';
      donation.razorpayPaymentId = razorpayPaymentId;
      donation.razorpaySignature = razorpaySignature;
      donation.platformFee = platformFee;
      donation.netAmount = netAmount;

      await donation.save({ session });

      const campaign = await Campaign.findById(donation.campaignId._id).session(session);
      campaign.escrowBalance += netAmount;
      await campaign.save({ session });

      const creator = await User.findById(campaign.creatorId).session(session);
      creator.creatorWallet.balance += netAmount;
      await creator.save({ session });

      await session.commitTransaction();
      session.endSession();

      sendDonationReceipt(
        donation.donorId.email,
        donation.donorId.firstName || donation.donorId.fullName || '',
        donation,
        campaign
      ).catch(console.error);

      res.json({
        success: true,
        message: 'Payment verified successfully',
        data: {
          donationId: donation._id,
          netAmount
        }
      });
    } catch (err) {
      await session.abortTransaction();
      session.endSession();
      throw err;
    }
  })
);

/* =========================================================
   GET /api/donations/stats/creator
========================================================= */
router.get(
  '/stats/creator',
  verifyToken,
  statsRateLimiter,
  catchAsync(async (req, res) => {
    const creatorId = req.user._id;

    const stats = await Donation.aggregate([
      {
        $lookup: {
          from: 'campaigns',
          localField: 'campaignId',
          foreignField: '_id',
          as: 'campaign'
        }
      },
      { $unwind: '$campaign' },
      { $match: { 'campaign.creatorId': creatorId, status: 'completed' } },
      {
        $group: {
          _id: { month: { $month: '$createdAt' } },
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.month': 1 } }
    ]);

    res.json({ success: true, data: stats });
  })
);

module.exports = router;
