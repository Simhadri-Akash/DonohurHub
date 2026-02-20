// server/models/Campaign.js
const mongoose = require('mongoose');

/**
 * Helper: slugify string
 * Produces short, safe slug (max 60 chars)
 */
function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[\s\_]+/g, '-')            // spaces/underscores -> dash
    .replace(/[^\w\-]+/g, '')            // remove non-word except dash
    .replace(/\-\-+/g, '-')              // collapse multiple dashes
    .replace(/^-+|-+$/g, '')             // trim leading/trailing dashes
    .slice(0, 60);
}

const campaignSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Campaign title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },

    slug: {
      type: String,
      unique: true,
      required: true,
      lowercase: true,
      trim: true,
    },

    description: {
      type: String,
      required: [true, 'Campaign description is required'],
      minlength: [50, 'Description must be at least 50 characters'],
      maxlength: [5000, 'Description cannot exceed 5000 characters'],
    },

    story: {
      type: String,
      maxlength: [10000, 'Story cannot exceed 10000 characters'],
    },

    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: [
        'Education',
        'Healthcare',
        'Clean Water',
        'Environment',
        'Disaster Relief',
        'Community Development',
        'Animal Welfare',
        'Arts & Culture',
        'Technology',
        'Other',
      ],
    },
    escrowBalance: {
      type: Number,
      default: 0, // net funds available for payout
    },
    ledgerSummary: {
      totalDonations: { type: Number, default: 0 },
      totalPayouts: { type: Number, default: 0 }
    },
    payoutBlocked: {
      type: Boolean,
      default: false, // block payouts during disputes/fraud review
    },
    payouts: [
        {
          requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          requestedAt: { type: Date, default: Date.now },
          amount: { type: Number },
          status: { type: String, enum: ['requested','approved','processing','paid','failed','cancelled'], default: 'requested' },
          approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          approvedAt: { type: Date },
          providerPayoutId: { type: String }, // external provider id (Razorpay payout id, etc.)
          note: { type: String, default: null }
        }
    ],
    totalPaidOut: {
      type: Number,
      default: 0, // track total money transferred to creator
    },

    // Audit & Fraud / Verification metadata
    auditTrail: [
      {
        action: {
          type: String,
          enum: [
            'CREATED',
            'UPDATED',
            'VERIFIED',
            'REJECTED',
            'MARKED_FRAUD',
            'CLEARED_FRAUD',
            'COMPLETED',
          ],
        },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        notes: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],

    verification: {
      status: {
        type: String,
        enum: ['pending', 'approved', 'rejected'],
        default: 'pending',
      },
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      verifiedAt: { type: Date, default: null },
      notes: { type: String, default: null },
    },

    fraud: {
      isFraud: { type: Boolean, default: false },
      reason: { type: String, default: null },
      riskScore: { type: Number, default: 0 },
      flaggedAt: { type: Date, default: null },
      flaggedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    },

    // Core campaign fields
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator is required'],
    },

    targetAmount: {
      type: Number,
      required: [true, 'Target amount is required'],
      min: [100, 'Target amount must be at least 100'],
    },

    currentAmount: {
      type: Number,
      default: 0,
      min: [0, 'Current amount cannot be negative'],
    },

    donorCount: {
      type: Number,
      default: 0,
      min: [0, 'Donor count cannot be negative'],
    },

    endDate: {
      type: Date,
      required: [true, 'End date is required'],
      validate: {
        validator: function (value) {
          return value > new Date();
        },
        message: 'End date must be in the future',
      },
    },

    images: [
      {
        type: String,
        validate: {
          validator: function (value) {
            if (!value) return true;
            return /^https?:\/\/.+\.(jpg|jpeg|png|gif|webp)$/i.test(value);
          },
          message: 'Please provide valid image URLs',
        },
      },
    ],

    mainImage: {
      type: String,
      validate: {
        validator: function (value) {
          if (!value) return true;
          return /^https?:\/\/.+\.(jpg|jpeg|png|gif|webp)$/i.test(value);
        },
        message: 'Please provide a valid main image URL',
      },
    },

    videoUrl: {
      type: String,
      validate: {
        validator: function (value) {
          if (!value) return true;
          return /^https?:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|vimeo\.com\/).+/.test(
            value
          );
        },
        message: 'Please provide a valid YouTube or Vimeo URL',
      },
    },

    tags: [
      {
        type: String,
        trim: true,
        lowercase: true,
      },
    ],

    location: {
      address: String,
      city: String,
      state: String,
      country: String,
      zipCode: String,
      coordinates: {
        latitude: Number,
        longitude: Number,
      },
    },

    status: {
      type: String,
      enum: ['pending','verified', 'active', 'paused', 'completed', 'rejected', 'cancelled'],
      default: 'pending',
    },

    isFeatured: {
      type: Boolean,
      default: false,
    },

    isUrgent: {
      type: Boolean,
      default: false,
    },

    urgency: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },

    updates: [
      {
        title: {
          type: String,
          required: true,
          maxlength: [200, 'Update title cannot exceed 200 characters'],
        },
        content: {
          type: String,
          required: true,
          maxlength: [2000, 'Update content cannot exceed 2000 characters'],
        },
        images: [String],
        author: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    faq: [
      {
        question: {
          type: String,
          required: true,
          maxlength: [500, 'Question cannot exceed 500 characters'],
        },
        answer: {
          type: String,
          required: true,
          maxlength: [1000, 'Answer cannot exceed 1000 characters'],
        },
      },
    ],

    milestones: [
      {
        title: {
          type: String,
          required: true,
          maxlength: [100, 'Milestone title cannot exceed 100 characters'],
        },
        description: String,
        amount: {
          type: Number,
          required: true,
          min: [0, 'Milestone amount must be positive'],
        },
        completed: {
          type: Boolean,
          default: false,
        },
        completedAt: Date,
      },
    ],

    rewards: [
      {
        title: {
          type: String,
          required: true,
          maxlength: [100, 'Reward title cannot exceed 100 characters'],
        },
        description: String,
        minDonation: {
          type: Number,
          required: true,
          min: [1, 'Minimum donation must be at least 1'],
        },
        quantity: {
          type: Number,
          min: [0, 'Quantity cannot be negative'],
          default: null, // null = unlimited
        },
        claimed: {
          type: Number,
          default: 0,
          min: [0, 'Claimed cannot be negative'],
        },
        deliveryDate: Date,
        image: String,
      },
    ],

    socialLinks: {
      website: String,
      facebook: String,
      twitter: String,
      instagram: String,
      linkedin: String,
    },

    seo: {
      metaTitle: String,
      metaDescription: String,
      keywords: [String],
    },

    visibility: {
      type: String,
      enum: ['public', 'private'],
      default: 'public',
    },

    notes: {
      type: String,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },

    adminNotes: {
      type: String,
      maxlength: [1000, 'Admin notes cannot exceed 1000 characters'],
    },

    rejectionReason: {
      type: String,
      maxlength: [500, 'Rejection reason cannot exceed 500 characters'],
    },

    featuredAt: {
      type: Date,
      default: null,
    },

    publishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtuals
campaignSchema.virtual('progressPercentage').get(function () {
  if (this.targetAmount === 0) return 0;
  return Math.min((this.currentAmount / this.targetAmount) * 100, 100);
});

campaignSchema.virtual('daysRemaining').get(function () {
  const now = new Date();
  const end = new Date(this.endDate);
  const diffTime = end - now;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
});

campaignSchema.virtual('fundingStatus').get(function () {
  if (this.status === 'completed') return 'completed';
  if (this.currentAmount >= this.targetAmount) return 'funded';
  if (this.daysRemaining === 0) return 'expired';
  if (this.status === 'cancelled') return 'cancelled';
  if (this.status === 'rejected') return 'rejected';
  return 'active';
});

// Indexes
campaignSchema.index({ creatorId: 1 });
campaignSchema.index({ category: 1 });
campaignSchema.index({ status: 1 });
campaignSchema.index({ createdAt: -1 });
campaignSchema.index({ isFeatured: 1 });
campaignSchema.index({ endDate: 1 });
//campaignSchema.index({ slug: 1 }, { unique: true });
campaignSchema.index({ targetAmount: 1 });
campaignSchema.index({ currentAmount: 1 });

// Text index for search
campaignSchema.index({
  title: 'text',
  description: 'text',
  tags: 'text',
  'location.city': 'text',
  'location.country': 'text',
});

// Pre-save or pre-validate hooks
campaignSchema.pre('save', async function (next) {
  // If title changed and slug empty, generate a slug
  if (this.isModified('title') && !this.slug) {
    const baseSlug = slugify(this.title);
    let slugCandidate = baseSlug;
    let exists = await mongoose.models.Campaign.findOne({ slug: slugCandidate });
    let counter = 0;
    while (exists && counter < 10) {
      slugCandidate = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
      exists = await mongoose.models.Campaign.findOne({ slug: slugCandidate });
      counter++;
    }
    this.slug = slugCandidate;
  }
  next();
});

// Single validate hook to ensure slug + endDate even if empty fields sent
campaignSchema.pre('validate', async function (next) {
  // ensure slug (if missing) - try creating from title
  if (!this.slug && this.title) {
    let base = slugify(this.title);
    let slug = base;
    let exists = await mongoose.models.Campaign.findOne({ slug });
    let counter = 0;

    while (exists && counter < 10) {
      slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
      exists = await mongoose.models.Campaign.findOne({ slug });
      counter++;
    }

    this.slug = slug;
  }

  // default endDate to +30 days if not provided or null
  if (!this.endDate) {
    this.endDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  }

  next();
});

// --- Static helpers
campaignSchema.statics.findActive = function (filter = {}) {
  return this.find({
    ...filter,
    status: 'active',
    endDate: { $gt: new Date() },
  });
};

campaignSchema.statics.findFeatured = function (limit = 6) {
  return this.find({
    status: 'active',
    isFeatured: true,
    endDate: { $gt: new Date() },
  })
    .sort({ featuredAt: -1, createdAt: -1 })
    .limit(limit);
};

campaignSchema.statics.search = function (query, options = {}) {
  const {
    category,
    minAmount,
    maxAmount,
    urgency,
    sortBy = 'createdAt',
    sortOrder = -1,
    page = 1,
    limit = 12,
  } = options;

  const filter = {
    status: 'active',
    endDate: { $gt: new Date() },
  };

  if (query) {
    filter.$text = { $search: query };
  }

  if (category) filter.category = category;

  if (minAmount || maxAmount) {
    filter.targetAmount = {};
    if (minAmount) filter.targetAmount.$gte = minAmount;
    if (maxAmount) filter.targetAmount.$lte = maxAmount;
  }

  if (urgency) filter.urgency = urgency;

  const skip = (page - 1) * limit;

  return this.find(filter)
    .sort({ [sortBy]: sortOrder })
    .skip(skip)
    .limit(limit)
    .populate('creatorId', 'firstName lastName avatar');
};

// --- Instance helpers
campaignSchema.methods.addDonation = function (amount, donorId) {
  this.currentAmount += amount;
  this.donorCount += 1;

  if (this.currentAmount >= this.targetAmount && this.status === 'active') {
    this.status = 'completed';

    this.auditTrail.push({
      action: 'COMPLETED',
      by: null,
      notes: 'Campaign completed via donations',
    });
  }

  return this.save();
};

campaignSchema.methods.canBeEdited = function () {
  return !['completed', 'cancelled', 'rejected'].includes(this.status);
};

campaignSchema.methods.addAuditEntry = function (action, by, notes) {
  this.auditTrail.push({
    action,
    by,
    notes,
    createdAt: new Date(),
  });
};

campaignSchema.methods.verify = async function (adminId, notes) {
  this.verification.status = 'approved';
  this.verification.verifiedBy = adminId;
  this.verification.verifiedAt = new Date();
  this.verification.notes = notes || null;

  // optionally change top-level status
  // this.status = 'active';
  this.addAuditEntry('VERIFIED', adminId, notes);

  return this.save();
};

campaignSchema.methods.reject = async function (adminId, notes) {
  this.verification.status = 'rejected';
  this.verification.verifiedBy = adminId;
  this.verification.verifiedAt = new Date();
  this.verification.notes = notes || null;

  this.status = 'rejected';
  this.rejectionReason = notes || null;

  this.addAuditEntry('REJECTED', adminId, notes);

  return this.save();
};

campaignSchema.methods.markFraud = async function (adminId, reason, riskScore = 0) {
  this.fraud.isFraud = true;
  this.fraud.reason = reason || null;
  this.fraud.riskScore = riskScore;
  this.fraud.flaggedAt = new Date();
  this.fraud.flaggedBy = adminId;

  this.addAuditEntry('MARKED_FRAUD', adminId, reason);

  return this.save();
};

campaignSchema.methods.clearFraud = async function (adminId, notes) {
  this.fraud.isFraud = false;
  this.fraud.reason = null;
  this.fraud.riskScore = 0;
  this.fraud.flaggedAt = null;
  this.fraud.flaggedBy = null;

  this.addAuditEntry('CLEARED_FRAUD', adminId, notes);

  return this.save();
};

module.exports = mongoose.model('Campaign', campaignSchema);
