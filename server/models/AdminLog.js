const mongoose = require('mongoose');

const adminLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true }, // e.g. CAMPAIGN_VERIFY, CAMPAIGN_FRAUD, DONOR_FRAUD, EXPORT_USERS

    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    targetType: {
      type: String,
      enum: ['campaign', 'user', 'donor', 'donation', 'system', 'other'],
      default: 'other',
    },
    targetId: { type: String }, // store string so we can put ObjectId or something else
    target: { type: String }, // human-readable label (campaign title, email, etc.)

    notes: { type: String },

    meta: {
      type: Object,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

adminLogSchema.index({ createdAt: -1 });
adminLogSchema.index({ action: 1, createdAt: -1 });

module.exports = mongoose.model('AdminLog', adminLogSchema);
