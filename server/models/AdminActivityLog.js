// server/models/AdminActivityLog.js
const mongoose = require('mongoose');

const adminActivityLogSchema = new mongoose.Schema(
  {
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      required: true,
      // examples: 'CAMPAIGN_VERIFIED', 'CAMPAIGN_REJECTED', 'CAMPAIGN_MARKED_FRAUD',
      // 'USER_MARKED_FRAUD', 'USER_CLEARED_FRAUD', 'EXPORT_USERS', 'EXPORT_DONATIONS'
    },
    targetType: {
      type: String,
      enum: ['campaign', 'donation', 'user', 'system', 'other'],
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'targetTypeRef',
      default: null,
    },
    // Helper to know which model targetId belongs to
    targetTypeRef: {
      type: String,
      enum: ['Campaign', 'Donation', 'User', 'System', 'Other'],
      default: 'Other',
    },
    notes: {
      type: String,
      default: null,
      maxlength: 1000,
    },
    ipAddress: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true, // createdAt = log time
  }
);

// Helpful indexes
adminActivityLogSchema.index({ createdAt: -1 });
adminActivityLogSchema.index({ admin: 1, createdAt: -1 });
adminActivityLogSchema.index({ targetType: 1, targetId: 1 });

// Static helper for quick logging
adminActivityLogSchema.statics.logActivity = async function ({
  adminId,
  action,
  targetType,
  targetId = null,
  notes = null,
  ipAddress = null,
  userAgent = null,
}) {
  return this.create({
    admin: adminId,
    action,
    targetType,
    targetId,
    targetTypeRef:
      targetType === 'campaign'
        ? 'Campaign'
        : targetType === 'donation'
        ? 'Donation'
        : targetType === 'user'
        ? 'User'
        : 'Other',
    notes,
    ipAddress,
    userAgent,
  });
};

module.exports = mongoose.model('AdminActivityLog', adminActivityLogSchema);
