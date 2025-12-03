const mongoose = require('mongoose');

const campaignSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Campaign title is required'],
    trim: true,
    minlength: [10, 'Title must be at least 10 characters'],
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Campaign description is required'],
    trim: true,
    minlength: [50, 'Description must be at least 50 characters'],
    maxlength: [5000, 'Description cannot exceed 5000 characters']
  },
  category: {
    type: String,
    required: [true, 'Campaign category is required'],
    enum: {
      values: ['education', 'healthcare', 'disaster_relief', 'environment', 'animal_welfare', 'other'],
      message: 'Please select a valid category'
    }
  },
  targetAmount: {
    type: Number,
    required: [true, 'Target amount is required'],
    min: [1000, 'Target amount must be at least ₹1000'],
    max: [10000000, 'Target amount cannot exceed ₹1,00,00,000']
  },
  currentAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  creatorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Campaign creator is required']
  },
  images: [{
    type: String,
    validate: {
      validator: function(url) {
        // Basic URL validation
        try {
          new URL(url);
          return true;
        } catch {
          return false;
        }
      },
      message: 'Invalid image URL format'
    }
  }],
  endDate: {
    type: Date,
    required: [true, 'End date is required'],
    validate: {
      validator: function(date) {
        return date > new Date();
      },
      message: 'End date must be in the future'
    }
  },
  status: {
    type: String,
    enum: ['pending', 'verified', 'active', 'completed', 'rejected', 'cancelled'],
    default: 'pending'
  },
  isFeatured: {
    type: Boolean,
    default: false
  },
  verificationNotes: {
    type: String,
    maxlength: [1000, 'Verification notes cannot exceed 1000 characters'],
    default: null
  },
  verifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  verifiedAt: {
    type: Date,
    default: null
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: [30, 'Tag cannot exceed 30 characters']
  }],
  location: {
    type: String,
    trim: true,
    maxlength: [200, 'Location cannot exceed 200 characters'],
    default: null
  },
  urgent: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for progress percentage
campaignSchema.virtual('progressPercentage').get(function() {
  if (this.targetAmount === 0) return 0;
  const percentage = (this.currentAmount / this.targetAmount) * 100;
  return Math.min(Math.round(percentage * 100) / 100, 100); // Round to 2 decimal places
});

// Virtual for days remaining
campaignSchema.virtual('daysRemaining').get(function() {
  const now = new Date();
  const endDate = new Date(this.endDate);
  const diffTime = endDate - now;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(diffDays, 0);
});

// Virtual for donor count (will be populated by aggregation)
campaignSchema.virtual('donorCount', {
  ref: 'Donation',
  localField: '_id',
  foreignField: 'campaignId',
  count: true,
  match: { status: 'completed' }
});

// Virtual for average donation amount
campaignSchema.virtual('averageDonation', {
  ref: 'Donation',
  localField: '_id',
  foreignField: 'campaignId',
  match: { status: 'completed' },
  aggregate: [
    { $match: { status: 'completed' } },
    { $group: { _id: '$campaignId', avgAmount: { $avg: '$amount' } } }
  ]
});

// Indexes
campaignSchema.index({ creatorId: 1 });
campaignSchema.index({ category: 1 });
campaignSchema.index({ status: 1 });
campaignSchema.index({ createdAt: -1 });
campaignSchema.index({ isFeatured: 1 });
campaignSchema.index({ endDate: 1 });
campaignSchema.index({ targetAmount: 1 });
campaignSchema.index({ urgent: 1 });
campaignSchema.index({ tags: 1 });

// Compound indexes
campaignSchema.index({ status: 'verified', isFeatured: -1, createdAt: -1 });
campaignSchema.index({ status: 'active', endDate: 1 });

// Pre-save middleware
campaignSchema.pre('save', function(next) {
  // Auto-set status to active if verified and end date is in the future
  if (this.status === 'verified' && this.endDate > new Date()) {
    this.status = 'active';
  }

  // Auto-set status to completed if current amount reaches or exceeds target
  if (this.currentAmount >= this.targetAmount && this.status === 'active') {
    this.status = 'completed';
  }

  next();
});

// Pre-remove middleware to clean up related donations
campaignSchema.pre('remove', async function(next) {
  try {
    // Delete all donations associated with this campaign
    await mongoose.model('Donation').deleteMany({ campaignId: this._id });
    next();
  } catch (error) {
    next(error);
  }
});

// Static methods
campaignSchema.statics.findActive = function() {
  return this.find({
    status: 'active',
    endDate: { $gt: new Date() }
  }).populate('creatorId', 'firstName lastName avatar');
};

campaignSchema.statics.findVerified = function() {
  return this.find({
    status: { $in: ['verified', 'active', 'completed'] }
  }).populate('creatorId', 'firstName lastName avatar');
};

campaignSchema.statics.findByCategory = function(category) {
  return this.find({
    category,
    status: { $in: ['verified', 'active', 'completed'] }
  }).populate('creatorId', 'firstName lastName avatar');
};

campaignSchema.statics.findFeatured = function() {
  return this.find({
    isFeatured: true,
    status: { $in: ['active', 'completed'] }
  }).populate('creatorId', 'firstName lastName avatar')
    .sort({ createdAt: -1 })
    .limit(6);
};

campaignSchema.statics.findPending = function() {
  return this.find({
    status: 'pending'
  }).populate('creatorId', 'firstName lastName email');
};

campaignSchema.statics.searchCampaigns = function(searchTerm) {
  return this.find({
    $and: [
      {
        $or: [
          { title: { $regex: searchTerm, $options: 'i' } },
          { description: { $regex: searchTerm, $options: 'i' } },
          { tags: { $in: [new RegExp(searchTerm, 'i')] } }
        ]
      },
      { status: { $in: ['verified', 'active', 'completed'] } }
    ]
  }).populate('creatorId', 'firstName lastName avatar');
};

// Instance methods
campaignSchema.methods.addToCurrentAmount = async function(amount) {
  this.currentAmount += amount;
  return await this.save();
};

campaignSchema.methods.verify = async function(adminId, notes = null) {
  this.status = this.endDate > new Date() ? 'active' : 'completed';
  this.verifiedBy = adminId;
  this.verifiedAt = new Date();
  this.verificationNotes = notes;
  return await this.save();
};

campaignSchema.methods.reject = async function(adminId, notes = null) {
  this.status = 'rejected';
  this.verifiedBy = adminId;
  this.verifiedAt = new Date();
  this.verificationNotes = notes;
  return await this.save();
};

campaignSchema.methods.cancel = async function() {
  this.status = 'cancelled';
  return await this.save();
};

module.exports = mongoose.model('Campaign', campaignSchema);