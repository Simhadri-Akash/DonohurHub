const express = require('express');
const { verifyToken, authorizeRoles } = require('../../middleware/auth');
const { catchAsync, NotFoundError, ValidationError } = require('../../middleware/errorHandler');
const PayoutRequest = require('../../models/PayoutRequest');
const Campaign = require('../../models/Campaign');
const Ledger = require('../../models/Ledger');
const { createPayout } = require('../../services/payouts');

const router = express.Router();

// GET pending requests
router.get('/requests', verifyToken, authorizeRoles('admin'), catchAsync(async (req, res) => {
  const requests = await PayoutRequest.find({ status: 'pending' }).populate('campaignId creatorId');
  res.json({ success: true, data: requests });
}));

// Approve & process payout
router.post('/requests/:id/approve', verifyToken, authorizeRoles('admin'), catchAsync(async (req, res) => {
  const { id } = req.params;
  const adminId = req.user._id;

  const reqDoc = await PayoutRequest.findById(id);
  if (!reqDoc) throw new NotFoundError('PayoutRequest');

  if (reqDoc.status !== 'pending') throw new ValidationError('PayoutRequest is not pending');

  // Check campaign escrow
  const campaign = await Campaign.findById(reqDoc.campaignId);
  if (!campaign) throw new NotFoundError('Campaign');

  if ((campaign.escrowBalance || 0) < reqDoc.amount) {
    throw new ValidationError('Insufficient escrow balance for payout');
  }

  // mark processing
  reqDoc.status = 'processing';
  await reqDoc.save();

  // call payout provider
  try {
    const payoutRes = await createPayout({
      account: {
        // include bank account details of creator (must be stored securely)
      },
      amount: reqDoc.amount,
      currency: reqDoc.currency,
      notes: { campaignId: campaign._id.toString(), payoutRequestId: reqDoc._id.toString() }
    });

    reqDoc.status = payoutRes.status === 'processing' ? 'processing' : (payoutRes.status || 'completed');
    reqDoc.payoutProviderId = payoutRes.id;
    reqDoc.processedAt = new Date();
    await reqDoc.save();

    // On success (or processing) deduct escrow and create ledger entry
    campaign.escrowBalance = Number(campaign.escrowBalance || 0) - Number(reqDoc.amount);
    await campaign.save();

    await Ledger.create({
      type: 'payout',
      source: 'payout-provider',
      campaignId: campaign._id,
      donationId: null,
      donorId: null,
      grossAmount: reqDoc.amount,
      gatewayFee: 0,
      platformFee: 0,
      netAmount: -Number(reqDoc.amount),
      currency: reqDoc.currency,
      metadata: { payoutProviderId: payoutRes.id, payoutRequestId: reqDoc._id.toString() },
    });

    res.json({ success: true, message: 'Payout initiated', data: payoutRes });
  } catch (err) {
    reqDoc.status = 'failed';
    reqDoc.errorMessage = err?.message || 'Payout failed';
    reqDoc.processedAt = new Date();
    await reqDoc.save();
    throw err;
  }
}));

module.exports = router;
