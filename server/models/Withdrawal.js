// server/models/Withdrawal.js
const mongoose = require('mongoose');

const WithdrawalSchema = new mongoose.Schema(
  {
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },

    // Optional — if withdrawal is for a specific campaign's escrow
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      default: null,
      index: true
    },

    amount: {
      type: Number,
      required: true,
      min: [1, "Withdrawal amount must be at least 1"]
    },

    // bank details used for payout
    bankDetails: {
      accountHolder: String,
      accountNumber: String,
      ifsc: String,
      bankName: String
    },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true
    },

    requestedAt: {
      type: Date,
      default: Date.now
    },

    approvedAt: {
      type: Date
    },

    rejectedAt: {
      type: Date
    },

    rejectionReason: {
      type: String
    },

    adminMessage: {
      type: String
    },

    // Razorpay payout reference stored after approval
    payoutReference: {
      type: String,
      default: null
    }
  },
  { timestamps: true }
);

// Helpful indexes
WithdrawalSchema.index({ creatorId: 1, status: 1 });
WithdrawalSchema.index({ campaignId: 1, status: 1 });

module.exports = mongoose.model('Withdrawal', WithdrawalSchema);
