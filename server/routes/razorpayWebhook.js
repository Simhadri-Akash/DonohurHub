// server/routes/razorpayWebhook.js
const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');

const Donation = require('../models/Donation');
const Campaign = require('../models/Campaign');
const User = require('../models/User');

const { sendDonationReceipt } = require('../services/email');
const { ValidationError } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * IMPORTANT:
 * This route MUST use raw body middleware
 * In app.js:
 *
 * app.use(
 *   '/api/webhooks/razorpay',
 *   express.raw({ type: 'application/json' })
 * );
 */

// =======================================================
// POST /api/webhooks/razorpay
// =======================================================
router.post('/', async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      throw new Error('RAZORPAY_WEBHOOK_SECRET not configured');
    }

    // 1️⃣ Verify Razorpay Signature
    const receivedSignature = req.headers['x-razorpay-signature'];

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(req.body)
      .digest('hex');

    if (receivedSignature !== expectedSignature) {
      throw new ValidationError('Invalid webhook signature');
    }

    const event = JSON.parse(req.body.toString());

    // We only care about successful payments
    if (event.event !== 'payment.captured') {
      await session.abortTransaction();
      session.endSession();
      return res.status(200).json({ success: true });
    }

    const payment = event.payload.payment.entity;
    const razorpayOrderId = payment.order_id;
    const razorpayPaymentId = payment.id;

    // 2️⃣ Find Donation
    const donation = await Donation.findOne({ razorpayOrderId })
      .populate('campaignId')
      .populate('donorId')
      .session(session);

    if (!donation) {
      throw new Error(`Donation not found for order ${razorpayOrderId}`);
    }

    // 3️⃣ Prevent double processing
    if (donation.status === 'completed') {
      await session.abortTransaction();
      session.endSession();
      return res.status(200).json({ success: true });
    }

    // 4️⃣ Fee calculations
    const platformFeePercent = Number(process.env.PLATFORM_FEE_PERCENT || 0);
    const platformFee = (donation.amount * platformFeePercent) / 100;
    const netAmount = donation.amount - platformFee;

    // 5️⃣ Update Donation
    donation.status = 'completed';
    donation.razorpayPaymentId = razorpayPaymentId;
    donation.platformFee = platformFee;
    donation.netAmount = netAmount;
    donation.updatedAt = new Date();

    await donation.save({ session });

    // 6️⃣ Update Campaign Escrow
    const campaign = await Campaign.findById(donation.campaignId._id).session(session);
    campaign.escrowBalance += netAmount;
    await campaign.save({ session });

    // 7️⃣ Credit Creator Wallet
    const creator = await User.findById(campaign.creatorId).session(session);
    creator.creatorWallet.balance += netAmount;
    await creator.save({ session });

    await session.commitTransaction();
    session.endSession();

    // 8️⃣ Send receipt (best-effort)
    sendDonationReceipt(
      donation.donorId.email,
      donation.donorId.firstName || donation.donorId.fullName || '',
      donation,
      campaign
    ).catch(console.error);

    return res.status(200).json({ success: true });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Razorpay webhook error:', err);
    return res.status(400).json({ success: false });
  }
});

module.exports = router;
