// server/models/Ledger.js
const mongoose = require('mongoose');

const ledgerSchema = new mongoose.Schema({
  type: { type: String, enum: ['donation', 'refund', 'payout', 'adjustment'], required: true },
  source: { type: String, default: 'system' }, // e.g., 'razorpay' or 'manual'
  campaignId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', index: true },
  donationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Donation', index: true },
  donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // who approved/admin
  grossAmount: { type: Number, default: 0 },
  gatewayFee: { type: Number, default: 0 },
  platformFee: { type: Number, default: 0 },
  netAmount: { type: Number, default: 0 },
  currency: { type: String, default: 'INR' },
  metadata: { type: Object, default: {} }, // provider ids, notes
  createdAt: { type: Date, default: Date.now }
}, {
  timestamps: true
});

module.exports = mongoose.model('Ledger', ledgerSchema);
