// server/models/Donation.js
const mongoose = require('mongoose');

const donationSchema = new mongoose.Schema({
  campaignId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Campaign',
    required: [true, 'Campaign ID is required']
  },
  donorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Donor ID is required']
  },
  amount: {
    type: Number,
    required: [true, 'Donation amount is required'],
    min: [1, 'Donation amount must be at least ₹1'],
    max: [1000000, 'Donation amount cannot exceed ₹10,00,000']
  },
  // Order is created at "intent" time and must exist
  razorpayOrderId: {
    type: String,
    required: [true, 'Razorpay order ID is required'],
    trim: true
  },
  // Payment fields are NOT required at creation time for pending orders
  razorpayPaymentId: {
    type: String,
    trim: true,
    default: undefined, // keep undefined until payment succeeds
  },
  razorpaySignature: {
    type: String,
    trim: true,
    default: undefined,
  },
  gatewayFee: { type: Number, default: 0 },
  platformFee: { type: Number, default: 0 },
  netAmount: { type: Number, default: 0 },

  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'refunded'],
    default: 'pending'
  },
  isAnonymous: {
    type: Boolean,
    default: false
  },
  message: {
    type: String,
    trim: true,
    maxlength: [500, 'Message cannot exceed 500 characters'],
    default: null
  },
  receiptUrl: {
    type: String,
    default: null
  },
  refundId: {
    type: String,
    default: null
  },
  refundAmount: {
    type: Number,
    default: null
  },
  refundReason: {
    type: String,
    maxlength: [500, 'Refund reason cannot exceed 500 characters'],
    default: null
  },
  refundedAt: {
    type: Date,
    default: null
  },
  ipAddress: {
    type: String,
    default: null
  },
  userAgent: {
    type: String,
    default: null
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for donor information (populated conditionally)
donationSchema.virtual('donor', {
  ref: 'User',
  localField: 'donorId',
  foreignField: '_id',
  justOne: true
});

// Virtual for campaign information
donationSchema.virtual('campaign', {
  ref: 'Campaign',
  localField: 'campaignId',
  foreignField: '_id',
  justOne: true
});

// Virtual for display name (handles anonymous donations)
donationSchema.virtual('displayName').get(function() {
  if (this.isAnonymous || !this.donor) {
    return 'Anonymous Donor';
  }
  return this.donor.fullName || 'Anonymous Donor';
});

// Indexes
donationSchema.index({ campaignId: 1 });
donationSchema.index({ donorId: 1 });
donationSchema.index({ createdAt: -1 });
donationSchema.index({ status: 1 });
donationSchema.index({ amount: 1 });
// Make payment id unique when present but allow many docs without it
donationSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });
donationSchema.index({ razorpayOrderId: 1 });

// Compound indexes
donationSchema.index({ campaignId: 1, status: 1 });
donationSchema.index({ donorId: 1, status: 1 });
donationSchema.index({ campaignId: 1, createdAt: -1 });

// Pre-save middleware
donationSchema.pre('save', function(next) {
  // Auto-update refundedAt when refund is processed
  if (this.refundId && !this.refundedAt) {
    this.refundedAt = new Date();
  }
  next();
});

// Post-save middleware to update campaign current amount
donationSchema.post('save', async function(doc) {
  try {
    if (doc.status === 'completed' && !doc.isModified('refundId')) {
      // Add donation amount to campaign
      const Campaign = mongoose.model('Campaign');
      await Campaign.findByIdAndUpdate(
        doc.campaignId,
        { $inc: { currentAmount: doc.amount } }
      );
    }
  } catch (error) {
    console.error('Error updating campaign amount:', error);
  }
});

// Post-remove middleware to update campaign current amount
donationSchema.post('remove', async function(doc) {
  try {
    if (doc.status === 'completed') {
      // Subtract donation amount from campaign
      const Campaign = mongoose.model('Campaign');
      await Campaign.findByIdAndUpdate(
        doc.campaignId,
        { $inc: { currentAmount: -doc.amount } }
      );
    }
  } catch (error) {
    console.error('Error updating campaign amount after donation removal:', error);
  }
});

// Static methods
donationSchema.statics.findByCampaign = function(campaignId, options = {}) {
  const query = { campaignId };

  if (options.status) {
    query.status = options.status;
  } else {
    query.status = 'completed'; // Default to completed donations
  }

  return this.find(query)
    .populate('donorId', 'firstName lastName avatar')
    .sort(options.sort || { createdAt: -1 })
    .limit(options.limit || 50);
};

donationSchema.statics.findByDonor = function(donorId, options = {}) {
  const query = { donorId };

  if (options.status) {
    query.status = options.status;
  }

  return this.find(query)
    .populate('campaignId', 'title category status')
    .sort(options.sort || { createdAt: -1 })
    .limit(options.limit || 50);
};

donationSchema.statics.findRecent = function(limit = 10) {
  return this.find({ status: 'completed' })
    .populate('campaignId', 'title category featuredImage')
    .populate('donorId', 'firstName lastName avatar')
    .sort({ createdAt: -1 })
    .limit(limit);
};

donationSchema.statics.getStats = async function(campaignId = null) {
  try {
    const matchStage = campaignId ? { campaignId, status: 'completed' } : { status: 'completed' };

    const stats = await this.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: '$amount' },
          totalDonations: { $sum: 1 },
          averageDonation: { $avg: '$amount' },
          maxDonation: { $max: '$amount' },
          minDonation: { $min: '$amount' }
        }
      }
    ]);

    return stats[0] || {
      totalAmount: 0,
      totalDonations: 0,
      averageDonation: 0,
      maxDonation: 0,
      minDonation: 0
    };
  } catch (error) {
    console.error('Error getting donation stats:', error);
    return {
      totalAmount: 0,
      totalDonations: 0,
      averageDonation: 0,
      maxDonation: 0,
      minDonation: 0
    };
  }
};

donationSchema.statics.getDonorStats = async function(donorId) {
  try {
    const stats = await this.aggregate([
      { $match: { donorId, status: 'completed' } },
      {
        $group: {
          _id: '$donorId',
          totalDonated: { $sum: '$amount' },
          totalDonations: { $sum: 1 },
          campaignsSupported: { $addToSet: '$campaignId' }
        }
      },
      {
        $addFields: {
          campaignCount: { $size: '$campaignsSupported' }
        }
      },
      {
        $project: {
          campaignsSupported: 0
        }
      }
    ]);

    return stats[0] || {
      totalDonated: 0,
      totalDonations: 0,
      campaignCount: 0
    };
  } catch (error) {
    console.error('Error getting donor stats:', error);
    return {
      totalDonated: 0,
      totalDonations: 0,
      campaignCount: 0
    };
  }
};

// Instance methods
donationSchema.methods.complete = async function() {
  this.status = 'completed';
  return await this.save();
};

donationSchema.methods.fail = async function(reason = null) {
  this.status = 'failed';
  if (reason) {
    this.message = reason;
  }
  return await this.save();
};

donationSchema.methods.refund = async function(refundId, refundAmount, reason = null) {
  this.status = 'refunded';
  this.refundId = refundId;
  this.refundAmount = refundAmount;
  this.refundReason = reason;
  this.refundedAt = new Date();

  // Update campaign amount
  const Campaign = mongoose.model('Campaign');
  await Campaign.findByIdAndUpdate(
    this.campaignId,
    { $inc: { currentAmount: -refundAmount } }
  );

  return await this.save();
};

donationSchema.methods.generateReceipt = async function() {
  // This would generate a PDF receipt
  // For now, we'll just create a placeholder URL
  const receiptId = this._id.toString();
  this.receiptUrl = `/api/donations/receipt/${receiptId}`;
  return await this.save();
};

module.exports = mongoose.model('Donation', donationSchema);
