// server/routes/adminWithdrawals.js
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Withdrawal = require('../models/Withdrawal');
const User = require('../models/User');
const { verifyToken, adminMiddleware } = require('../middleware/auth');

// Helper: validate ObjectId
const isValidId = (id) => mongoose.Types.ObjectId.isValid(String(id));

/**
 * GET /api/admin/withdrawals
 * Admin: list withdrawal requests
 */
router.get('/', verifyToken, adminMiddleware, async (req, res) => {
  try {
    // you may want to support query filters (status, page) here
    const list = await Withdrawal.find({})
      .sort({ createdAt: -1 })
      .populate('creatorId', 'firstName lastName email')
      .lean();

    return res.status(200).json({ success: true, data: list });
  } catch (err) {
    console.error('GET /api/admin/withdrawals error:', err);
    return res.status(500).json({ success: false, error: 'Server error' });
  }
});

/**
 * ADMIN — Approve withdrawal
 * POST /api/admin/withdrawals/approve/:id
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

    const creator = await User.findById(withdrawal.creatorId).session(session);
    if (!creator) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ success: false, error: 'Creator not found' });
    }

    // ensure creator has creatorWallet object
    creator.creatorWallet = creator.creatorWallet || { balance: 0, totalWithdrawn: 0 };

    // Check wallet balance
    if ((creator.creatorWallet.balance || 0) < (withdrawal.amount || 0)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ success: false, error: 'Insufficient balance' });
    }

    // Deduct
    creator.creatorWallet.balance = Number(creator.creatorWallet.balance) - Number(withdrawal.amount || 0);
    creator.creatorWallet.totalWithdrawn = (creator.creatorWallet.totalWithdrawn || 0) + Number(withdrawal.amount || 0);
    creator.creatorWallet.lastWithdrawalAt = new Date();

    await creator.save({ session });

    withdrawal.status = 'approved';
    withdrawal.approvedAt = new Date();
    withdrawal.adminMessage = req.body?.message || 'Approved by admin';
    await withdrawal.save({ session });

    await session.commitTransaction();
    session.endSession();

    // 🔥 Realtime events (keep payload consistent)
    const io = req.app.get('io');
    if (io) {
      io.to('dashboard').emit('withdrawal:approved', {
        withdrawalId: withdrawal._id.toString(),
        creatorId: withdrawal.creatorId.toString(),
        amount: withdrawal.amount,
        adminMessage: withdrawal.adminMessage,
        newBalance: creator.creatorWallet.balance
      });

      io.to(withdrawal.creatorId.toString()).emit('wallet:update', {
        balance: creator.creatorWallet.balance,
        totalWithdrawn: creator.creatorWallet.totalWithdrawn
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Withdrawal approved',
      data: withdrawal
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Error approving withdrawal:', err);
    return res.status(500).json({ success: false, error: 'Server error' });
  }
});

/**
 * ADMIN — Reject withdrawal
 * POST /api/admin/withdrawals/reject/:id
 */
router.post('/reject/:id', verifyToken, adminMiddleware, async (req, res) => {
  const withdrawalId = req.params.id;
  if (!isValidId(withdrawalId)) {
    return res.status(400).json({ success: false, error: 'Invalid withdrawal id' });
  }

  try {
    const withdrawal = await Withdrawal.findById(withdrawalId);
    if (!withdrawal) return res.status(404).json({ success: false, error: 'Withdrawal not found' });

    if (withdrawal.status !== 'pending') {
      return res.status(400).json({ success: false, error: 'Withdrawal already processed' });
    }

    withdrawal.status = 'rejected';
    withdrawal.adminMessage = req.body?.message || 'Rejected by admin';
    withdrawal.rejectedAt = new Date();
    await withdrawal.save();

    const io = req.app.get('io');
    if (io) {
      io.to('dashboard').emit('withdrawal:rejected', {
        withdrawalId: withdrawal._id.toString(),
        creatorId: withdrawal.creatorId.toString(),
        adminMessage: withdrawal.adminMessage
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Withdrawal rejected',
      data: withdrawal
    });
  } catch (err) {
    console.error('Reject error:', err);
    return res.status(500).json({ success: false, error: 'Server error' });
  }
});

module.exports = router;
