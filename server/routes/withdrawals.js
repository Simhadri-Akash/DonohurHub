// server/routes/withdrawals.js
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();

const Withdrawal = require('../models/Withdrawal');
const User = require('../models/User');
const Campaign = require('../models/Campaign');
const { verifyToken, adminMiddleware } = require('../middleware/auth');

// Helper: validate ObjectId
const isValidId = (id) => mongoose.Types.ObjectId.isValid(String(id));
// Add near top of server/routes/withdrawals.js (after imports and helpers)



/**
 * GET /api/withdrawals/my  (creator's withdrawals)
 * or GET /api/withdrawals/history
 */
// list the current user's withdrawals (explicit routes only)
router.get(['/my', '/history'], verifyToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id || req.user.userId;
    if (!userId) return res.status(401).json({ success: false, error: 'Unauthorized' });

    // If admin, allow query param ?creatorId=... to fetch for a creator
    const qCreatorId = req.query.creatorId;
    const matchId = req.user.role === 'admin' && qCreatorId ? qCreatorId : userId;

    const withdrawals = await Withdrawal.find({ creatorId: matchId })
      .sort({ requestedAt: -1, createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: withdrawals
    });
  } catch (err) {
    console.error('Get my withdrawals error:', err);
    return res.status(500).json({ success: false, error: 'Server error' });
  }
});

/**
 * Admin approves withdrawal
 * POST /api/withdrawals/approve/:id
 */
router.post('/approve/:id', verifyToken, adminMiddleware, async (req, res) => {
  const withdrawalId = req.params.id;

  if (!isValidId(withdrawalId)) {
    return res.status(400).json({ success: false, error: 'Invalid withdrawal id' });
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const withdrawal = await Withdrawal.findById(withdrawalId).session(session);
    if (!withdrawal) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ success: false, error: 'Withdrawal not found' });
    }

    if (withdrawal.status !== 'pending') {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ success: false, error: 'Withdrawal already processed' });
    }

    // If withdrawal is linked to a campaign, prefer deducting from campaign escrow
    if (withdrawal.campaignId && isValidId(withdrawal.campaignId)) {
      const campaign = await Campaign.findById(withdrawal.campaignId).session(session);
      if (!campaign) {
        await session.abortTransaction();
        session.endSession();
        return res.status(404).json({ success: false, error: 'Associated campaign not found' });
      }

      if ((campaign.escrowBalance || 0) < withdrawal.amount) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ success: false, error: 'Insufficient campaign escrow balance' });
      }

      campaign.escrowBalance = Number(campaign.escrowBalance) - Number(withdrawal.amount);
      await campaign.save({ session });

    } else {
      // Fallback: deduct from creator wallet
      if (!isValidId(withdrawal.creatorId)) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ success: false, error: 'Invalid creator id on withdrawal' });
      }

      const creator = await User.findById(withdrawal.creatorId).session(session);
      if (!creator) {
        await session.abortTransaction();
        session.endSession();
        return res.status(404).json({ success: false, error: 'Creator not found' });
      }

      // ensure creator has creatorWallet object
      creator.creatorWallet = creator.creatorWallet || { balance: 0, totalWithdrawn: 0 };

      if ((creator.creatorWallet.balance || 0) < withdrawal.amount) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ success: false, error: 'Insufficient creator wallet balance' });
      }

      creator.creatorWallet.balance = Number(creator.creatorWallet.balance) - Number(withdrawal.amount);
      creator.creatorWallet.totalWithdrawn = (creator.creatorWallet.totalWithdrawn || 0) + Number(withdrawal.amount);
      creator.creatorWallet.lastWithdrawalAt = new Date();

      await creator.save({ session });
    }

    // mark withdrawal approved
    withdrawal.status = 'approved';
    withdrawal.approvedAt = new Date();
    withdrawal.adminMessage = req.body.message || `Approved by admin ${req.user && req.user._id ? req.user._id.toString() : 'system'}`;
    // optionally store payout provider id / reference if you trigger payout here
    if (req.body.payoutReference) withdrawal.payoutReference = req.body.payoutReference;

    await withdrawal.save({ session });

    await session.commitTransaction();
    session.endSession();

    return res.status(200).json({
      success: true,
      message: 'Withdrawal approved successfully',
      data: withdrawal
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Withdraw approval error:', err);
    return res.status(500).json({ success: false, error: 'Server error while approving withdrawal' });
  }
});

/**
 * Creator requests withdrawal
 * POST /api/withdrawals/request
 */
router.post('/request', verifyToken, async (req, res) => {
  try {
    const creatorId = req.user._id;
    const { amount, campaignId } = req.body;

    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ success: false, error: 'Invalid withdrawal amount' });
    }

    // If campaignId provided, validate and ensure creator owns it
    if (campaignId) {
      if (!isValidId(campaignId)) {
        return res.status(400).json({ success: false, error: 'Invalid campaign id' });
      }
      const campaign = await Campaign.findById(campaignId);
      if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found' });
      if (campaign.creatorId.toString() !== creatorId.toString()) {
        return res.status(403).json({ success: false, error: 'You do not own this campaign' });
      }

      // check escrow balance
      if ((campaign.escrowBalance || 0) < amount) {
        return res.status(400).json({ success: false, error: `Insufficient campaign escrow balance (available ₹${campaign.escrowBalance || 0})` });
      }
    }

    // Also check creator wallet if not using campaign escrow
    const creator = await User.findById(creatorId);
    if (!creator) return res.status(404).json({ success: false, error: 'Creator not found' });

    // ensure creatorWallet exists
    creator.creatorWallet = creator.creatorWallet || { balance: 0 };

    // If no campaignId, check creator wallet balance
    if (!campaignId && (creator.creatorWallet.balance || 0) < amount) {
      return res.status(400).json({ success: false, error: `Insufficient wallet balance (available ₹${creator.creatorWallet.balance || 0})` });
    }

    // Create withdrawal record (pending)
    const withdrawalPayload = {
      creatorId: creatorId,
      amount: Number(amount),
      status: 'pending',
      requestedAt: new Date(),
    };

    if (campaignId) withdrawalPayload.campaignId = campaignId;

    // Optional: store bank details from creator profile
    withdrawalPayload.bankDetails = creator.creatorWallet?.bankDetails || null;

    const withdrawal = await Withdrawal.create(withdrawalPayload);

    return res.status(201).json({
      success: true,
      message: 'Withdrawal request submitted',
      data: withdrawal
    });
  } catch (err) {
    console.error('Withdrawal request error:', err);
    return res.status(500).json({ success: false, error: 'Server error while requesting withdrawal' });
  }
});

/**
 * Admin rejects withdrawal
 * POST /api/withdrawals/reject/:id
 */
router.post('/reject/:id', verifyToken, adminMiddleware, async (req, res) => {
  const withdrawalId = req.params.id;
  const reason = req.body.reason || 'Rejected by admin';

  if (!isValidId(withdrawalId)) {
    return res.status(400).json({ success: false, error: 'Invalid withdrawal id' });
  }

  try {
    const withdrawal = await Withdrawal.findById(withdrawalId);
    if (!withdrawal) {
      return res.status(404).json({ success: false, error: 'Withdrawal not found' });
    }

    if (withdrawal.status !== 'pending') {
      return res.status(400).json({ success: false, error: 'Only pending withdrawals can be rejected' });
    }

    withdrawal.status = 'rejected';
    withdrawal.rejectedAt = new Date();
    withdrawal.rejectionReason = reason;
    withdrawal.adminMessage = req.body.message || withdrawal.adminMessage;

    await withdrawal.save();

    return res.status(200).json({
      success: true,
      message: 'Withdrawal rejected',
      data: withdrawal
    });
  } catch (err) {
    console.error('Reject withdrawal error:', err);
    return res.status(500).json({ success: false, error: 'Server error while rejecting withdrawal' });
  }
});
// GET /api/withdrawals (creator: list own withdrawals)
router.get('/', verifyToken, async (req, res) => {
  try {
    const creatorId = req.user._id;
    // return withdrawals for this creator (most APIs page this; here simple)
    const list = await Withdrawal.find({ creatorId }).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, data: list });
  } catch (err) {
    console.error('GET /withdrawals error:', err);
    return res.status(500).json({ success: false, error: 'Server error' });
  }
});

// GET /api/withdrawals/balance (creator wallet summary)
router.get('/balance', verifyToken, async (req, res) => {
  try {
    const creator = await User.findById(req.user._id).lean();
    if (!creator) return res.status(404).json({ success: false, error: 'Creator not found' });

    const wallet = creator.creatorWallet || { balance: 0, totalWithdrawn: 0, bankDetails: null };
    return res.status(200).json({ success: true, data: wallet });
  } catch (err) {
    console.error('GET /withdrawals/balance error:', err);
    return res.status(500).json({ success: false, error: 'Server error' });
  }
});
module.exports = router;
