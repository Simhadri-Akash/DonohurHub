// server/middleware/auth.js
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Campaign = require('../models/Campaign');

// Generate JWT token
const generateToken = (userId, role) => {
  return jwt.sign(
    { userId, role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
};

// Verify JWT token and attach user to req
const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.header('Authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: 'Access denied. No token provided.',
      });
    }

    const token = authHeader.replace('Bearer ', '').trim();

    // Decode token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log('✅ Decoded JWT in verifyToken:', decoded);

    // Try to load user from DB
    let user = await User.findById(decoded.userId).select(
      '+emailVerificationToken passwordResetToken passwordResetExpires'
    );

    console.log(
      '✅ User loaded in verifyToken (raw):',
      user
        ? {
            _id: user._id?.toString?.(),
            role: user.role,
            isActive: user.isActive,
            isVerified: user.isVerified,
          }
        : null
    );

    // If user not found at all -> fallback to token payload
        // If user not found at all -> fallback to token payload
    if (!user) {
      console.warn(
        '⚠ verifyToken: User not found in DB, falling back to token payload.'
      );

      user = {
        _id: decoded.userId ? String(decoded.userId) : undefined,
        role: decoded.role || 'creator', // safer default than 'admin'
        isActive: true,
        isVerified: true,
        _isFallback: true,
      };

      console.warn('⚠ verifyToken: using token fallback user:', {
        _id: user._id,
        role: user.role
      });
    } else {
      // User exists, but some fields are missing in schema (like role)
      if (!user.role && decoded.role) {
        console.warn(
          '⚠ verifyToken: user.role is missing in DB doc, using role from token:',
          decoded.role
        );
        // attach role from token so authorizeRoles works
        user.role = decoded.role;
      }

      // if isActive / isVerified are undefined, treat as true
      if (typeof user.isActive === 'undefined') {
        user.isActive = true;
      }
      if (typeof user.isVerified === 'undefined') {
        user.isVerified = true;
      }

      // normalize _id to string to avoid occasional toString() errors elsewhere
      if (user._id && typeof user._id !== 'string') {
        try { user._id = String(user._id); } catch (e) {}
      }
    }


    // Block only if explicitly inactive
    if (user.isActive === false) {
      return res.status(401).json({
        success: false,
        error: 'Account has been deactivated.',
      });
    }

    req.user = user;
    req.token = token;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        error: 'Invalid token.',
      });
    }

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        error: 'Token expired.',
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Server error during authentication.',
    });
  }
};

// Role-based access control
const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Access denied. Authentication required.',
      });
    }

    console.log('🔎 authorizeRoles check:', {
      requiredRoles: roles,
      userRole: req.user.role,
      userId: req.user._id?.toString?.(),
    });

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Access denied. Required role: ${roles.join(' or ')}`,
      });
    }

    next();
  };
};

// Check if user owns the resource or is admin
const authorizeOwnerOrAdmin = (resourceField = 'userId') => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Access denied. Authentication required.',
      });
    }

    const resourceUserId =
      req.params.id || req.body[resourceField] || req.query[resourceField];

    const isOwner =
      resourceUserId && resourceUserId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Access denied. You can only access your own resources.',
      });
    }

    next();
  };
};

// Check if user is campaign creator or admin
const authorizeCreatorOrAdmin = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Access denied. Authentication required.',
      });
    }

    const campaignId =
      req.params.id || req.params.campaignId || req.body.campaignId;

    if (!campaignId) {
      return res.status(400).json({
        success: false,
        error: 'Campaign ID is required.',
      });
    }

    const campaign = await Campaign.findById(campaignId);

    if (!campaign) {
      return res.status(404).json({
        success: false,
        error: 'Campaign not found.',
      });
    }

    const isCreator =
      campaign.creatorId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isCreator && !isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Access denied. You can only access your own campaigns.',
      });
    }

    req.campaign = campaign;
    next();
  } catch (error) {
    console.error('Creator authorization error:', error);
    return res.status(500).json({
      success: false,
      error: 'Server error during authorization.',
    });
  }
};

// Optional authentication (no error if no token)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.header('Authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.replace('Bearer ', '').trim();
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId);

    if (user && user.isActive) {
      req.user = user;
      req.token = token;
    }

    next();
  } catch (error) {
    // ignore & continue as unauthenticated
    next();
  }
};

// Require verified email
const requireEmailVerification = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Access denied. Authentication required.',
    });
  }

  if (!req.user.isVerified) {
    return res.status(403).json({
      success: false,
      error: 'Email verification required. Please verify your email address.',
    });
  }

  next();
};
// at end of server/middleware/auth.js
const adminMiddleware = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};
// create an alias so code using `authMiddleware` continues to work
const authMiddleware = verifyToken;

module.exports = {
  generateToken,
  verifyToken,
  authMiddleware,            // <-- exported for backward compatibility
  authorizeRoles,
  authorizeOwnerOrAdmin,
  authorizeCreatorOrAdmin,
  optionalAuth,
  requireEmailVerification,
  adminMiddleware,
};
