const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const userSchema = new mongoose.Schema({
  firstName: {
    type: String,
    required: [true, 'First name is required'],
    trim: true,
    maxlength: [50, 'First name cannot exceed 50 characters']
  },
  lastName: {
    type: String,
    required: [true, 'Last name is required'],
    trim: true,
    maxlength: [50, 'Last name cannot exceed 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [
      /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
      'Please provide a valid email'
    ]
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters long'],
    select: false // Don't include password in queries by default
  },
  role: {
    type: String,
    enum: ['donor', 'creator', 'admin'],
    default: 'donor'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  emailVerificationToken: {
    type: String,
    select: false
  },
  emailVerificationExpires: {
    type: Date,
    select: false
  },
  passwordResetToken: {
    type: String,
    select: false
  },
  passwordResetExpires: {
    type: Date,
    select: false
  },
  profilePicture: {
    type: String,
    default: null
  },
  bio: {
    type: String,
    maxlength: [500, 'Bio cannot exceed 500 characters']
  },
  phone: {
    type: String,
    match: [/^[+]?[\d\s-()]+$/, 'Please provide a valid phone number']
  },
  location: {
    address: String,
    city: String,
    state: String,
    country: String,
    zipCode: String
  },
  socialLinks: {
    website: String,
    linkedin: String,
    twitter: String,
    facebook: String
  },
  preferences: {
    emailNotifications: {
      type: Boolean,
      default: true
    },
    smsNotifications: {
      type: Boolean,
      default: false
    },
    monthlyNewsletter: {
      type: Boolean,
      default: true
    },
    // add these fields inside your UserSchema
      // --- Fraud & risk fields ---
  fraud: {
    isFraud: { type: Boolean, default: false },
    reason: { type: String, default: null, maxlength: 1000 },
    flaggedAt: { type: Date, default: null },
    flaggedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    riskScore: { type: Number, default: 0 }, // 0–100, higher = more risky
  },
  creatorWallet: {
    balance: {
      type: Number,
      default: 0   // money available for withdrawal
    },
    totalWithdrawn: {
      type: Number,
      default: 0   // lifetime total withdrawn
    },
    lastWithdrawalAt: {
      type: Date
    },
    bankDetails: {
      accountHolder: { type: String },
      accountNumber: { type: String },
      ifsc: { type: String },
      upiId: { type: String },
      verified: { type: Boolean, default: false }
    }
  },


  fraudHistory: [
    {
      isFraud: { type: Boolean, default: false },
      reason: { type: String, maxlength: 1000 },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // admin
      createdAt: { type: Date, default: Date.now },
    },
  ],

    security: {
      failedLoginCount: { type: Number, default: 0 },
      lastFailedLoginAt: { type: Date, default: null },
    }

  },
  statistics: {
    totalDonations: {
      type: Number,
      default: 0
    },
    totalCampaignsCreated: {
      type: Number,
      default: 0
    },
    totalAmountRaised: {
      type: Number,
      default: 0
    }
  },
  lastLogin: {
    type: Date,
    default: null
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Index for better performance
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });
userSchema.index({ createdAt: -1 });

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  // Only run this function if password was actually modified
  if (!this.isModified('password')) return next();

  try {
    // Hash the password with cost of 12
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Method to check if password matches
userSchema.methods.matchPassword = async function(candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw new Error('Error comparing passwords');
  }
};
// Method to check if password matches
userSchema.methods.matchPassword = async function (candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password)
  } catch (error) {
    throw new Error('Error comparing passwords')
  }
}
// ✅ Alias for controllers that call user.comparePassword(...)
userSchema.methods.comparePassword = userSchema.methods.matchPassword
userSchema.methods.toPublicJSON = function () {
  // include virtuals like fullName
  const obj = this.toObject({ virtuals: true });

  delete obj.password;
  delete obj.emailVerificationToken;
  delete obj.emailVerificationExpires;
  delete obj.passwordResetToken;
  delete obj.passwordResetExpires;
  delete obj.__v;

  return obj;
};
// Method to generate JWT token
userSchema.methods.generateAuthToken = function() {
  return jwt.sign(
    {
      id: this._id,
      email: this.email,
      role: this.role
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRE || '7d'
    }
  );
};

// Method to generate email verification token
userSchema.methods.generateEmailVerificationToken = function() {
  const crypto = require('crypto');
  const verificationToken = crypto.randomBytes(32).toString('hex');

  this.emailVerificationToken = crypto
    .createHash('sha256')
    .update(verificationToken)
    .digest('hex');

  this.emailVerificationExpires = Date.now() + 10 * 60 * 1000; // 10 minutes

  return verificationToken;
};

// Method to generate password reset token
userSchema.methods.generatePasswordResetToken = function() {
  const crypto = require('crypto');
  const resetToken = crypto.randomBytes(32).toString('hex');

  this.passwordResetToken = crypto
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');

  this.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes

  return resetToken;
};

// Static method to find user by email
userSchema.statics.findByEmail = function(email) {
  return this.findOne({ email: email.toLowerCase() });
};

// Static method to find active users
userSchema.statics.findActiveUsers = function(filter = {}) {
  return this.find({ ...filter, isActive: true });
};
// Mark or clear fraud on a user
userSchema.methods.setFraudStatus = function ({ isFraud, reason, adminId, riskScore }) {
  this.fraud = {
    isFraud,
    reason: isFraud ? reason : null,
    flaggedAt: isFraud ? new Date() : null,
    flaggedBy: isFraud ? adminId : null,
    riskScore: typeof riskScore === 'number' ? riskScore : (this.fraud?.riskScore || 0),
  };

  this.fraudHistory = this.fraudHistory || [];
  this.fraudHistory.push({
    isFraud,
    reason,
    by: adminId,
    createdAt: new Date(),
  });

  return this.save();
};

module.exports = mongoose.model('User', userSchema);