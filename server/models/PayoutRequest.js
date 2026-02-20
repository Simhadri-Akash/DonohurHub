const mongoose = require('mongoose');

const payoutRequestSchema = new mongoose.Schema({
  campaignId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true },
  creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, default: 'INR' },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'processing', 'completed', 'failed'], default: 'pending' },
  adminNote: { type: String, default: null },
  payoutProviderId: { type: String, default: null }, // provider payout id
  errorMessage: { type: String, default: null },
  requestedAt: { type: Date, default: Date.now },
  processedAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('PayoutRequest', payoutRequestSchema);
