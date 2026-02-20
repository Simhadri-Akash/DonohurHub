const mongoose = require('mongoose');

const payoutSchema = new mongoose.Schema(
  {
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: true,
    },

    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    grossAmount: { type: Number, required: true },     // full collected amount
    platformFee: { type: Number, default: 0 },         // platform earnings
    gatewayFee: { type: Number, default: 0 },          // Razorpay charges
    taxWithheld: { type: Number, default: 0 },         // TDS if needed

    amount: { type: Number, required: true },          // net payout to creator

    providerPayoutId: { type: String },                // Razorpay payout ID

    payoutMethod: {
      type: String,
      enum: ['razorpay_payout', 'bank_transfer', 'manual'],
      default: 'razorpay_payout',
    },

    status: {
      type: String,
      enum: ['pending', 'processing', 'paid', 'failed', 'cancelled'],
      default: 'pending',
    },

    failureReason: { type: String, default: null },

    requestedAt: { type: Date, default: Date.now },
    processedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payout', payoutSchema);
