// server/routes/webhooks.js
const express = require('express');
const router = express.Router();
const Withdrawal = require('../models/Withdrawal');

router.post('/payouts', express.json({ type: '*/*' }), async (req, res) => {
  // NOTE: verify provider signature here! (critical in production)
  const payload = req.body;

  // expected shape depends on provider - adjust accordingly
  const providerPayoutId = payload?.id || payload?.payout_id || payload?.data?.payout_id;
  const status = payload?.status || payload?.event || 'unknown';

  if (!providerPayoutId) {
    return res.status(400).send('missing payout id');
  }

  // Find withdrawal by payoutId
  const withdrawal = await Withdrawal.findOne({ payoutId: providerPayoutId });
  if (!withdrawal) {
    // maybe match by metadata
    console.warn('Webhook: payout not found', providerPayoutId);
    return res.status(200).send('ok');
  }

  // update status mapping
  if (status === 'processed' || status === 'successful' || status === 'paid') {
    withdrawal.status = 'approved';
    withdrawal.approvedAt = new Date();
    withdrawal.error = null;
  } else if (status === 'failed' || status === 'reversed' || status === 'error') {
    withdrawal.status = 'failed';
    withdrawal.error = JSON.stringify(payload);
  } else if (status === 'created' || status === 'processing') {
    withdrawal.status = 'processing';
  }

  await withdrawal.save();
  res.status(200).send('ok');
});

module.exports = router;
