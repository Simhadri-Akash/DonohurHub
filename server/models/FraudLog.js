const mongoose = require('mongoose');

const fraudLogSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['campaign', 'donor'],
      required: true,
    },

    // target references
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign' },
    donor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    // who performed the action
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    // what happened
    action: {
      type: String,
      enum: ['FLAGGED', 'CLEARED'],
      default: 'FLAGGED',
    },

    reason: { type: String },
    notes: { type: String },

    riskScore: { type: Number, default: 0 },

    meta: {
      type: Object,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

fraudLogSchema.index({ type: 1, createdAt: -1 });
fraudLogSchema.index({ 'meta.email': 1 });

module.exports = mongoose.model('FraudLog', fraudLogSchema);
