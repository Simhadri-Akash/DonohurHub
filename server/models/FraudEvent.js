// server/models/FraudEvent.js
const mongoose = require('mongoose');

const fraudEventSchema = new mongoose.Schema(
  {
    entityType: {
      type: String,
      enum: ['campaign', 'donor', 'payment', 'system'],
      required: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: false, // system-level anomalies may not have a single entity
    },

    // e.g. 'FLAGGED_FRAUD', 'CLEARED_FRAUD', 'ANOMALY_SPIKE', 'FAILED_PAYMENT_ALERT'
    eventType: {
      type: String,
      required: true,
    },

    reason: {
      type: String,
      default: null,
      maxlength: 1000,
    },

    // flexible JSON metadata for extra details (ip, geo, device, counts, etc.)
    metadata: {
      type: Object,
      default: {},
    },

    // anomaly / risk score 0–100
    riskScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User', // usually an admin; can be null for auto-ML/anomaly detection
      default: null,
    },
  },
  {
    timestamps: true, // createdAt = when fraud event logged
  }
);

// Indexes
fraudEventSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
fraudEventSchema.index({ eventType: 1, createdAt: -1 });
fraudEventSchema.index({ riskScore: -1, createdAt: -1 });

// Static helper: log a fraud event
fraudEventSchema.statics.logEvent = async function ({
  entityType,
  entityId = null,
  eventType,
  reason = null,
  metadata = {},
  riskScore = 0,
  createdBy = null,
}) {
  return this.create({
    entityType,
    entityId,
    eventType,
    reason,
    metadata,
    riskScore,
    createdBy,
  });
};

module.exports = mongoose.model('FraudEvent', fraudEventSchema);
