require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { createServer } = require('http');
const { Server } = require('socket.io');

const { connectDB } = require('./config/database');

// route imports
const authRoutes = require('./routes/auth');
const campaignRoutes = require('./routes/campaigns');
const donationRoutes = require('./routes/donations');
const adminRoutes = require('./routes/admin');
const blogRoutes = require('./routes/blogs');
const withdrawalRoutes = require('./routes/withdrawals');
const adminWithdrawals = require('./routes/adminWithdrawals');
const webhooks = require('./routes/webhooks');
const adminPayoutRoutes = require('./routes/admin/payouts');

const app = express();
const server = createServer(app);

// Allowed origins (dev + env)
// --- CORS and middleware setup (replace your current block) ---

// Allowed origins (dev + env)
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(s => s.trim())
  : ['http://localhost:3000', 'http://localhost:5173'];

// CORS options for express
// server.js - update CORS options
const corsOptions = {
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) !== -1) {
      return callback(null, true);
    }
    return callback(new Error('CORS policy: origin not allowed'), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  // Add Cache-Control (and any other custom headers you may need)
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'Accept',
    'X-Requested-With',
    'Cache-Control',
    'X-CSRF-Token',
    'Origin'
  ],
  exposedHeaders: ['Cache-Control', 'Content-Disposition'],
  preflightContinue: false,
  optionsSuccessStatus: 200,
};


// Apply security & helper middleware BEFORE routes
app.use(helmet());
app.use(compression());
app.use(morgan('combined'));

// CORS must be added before your routes so preflight is handled
app.use(cors(corsOptions));
app.options('*', cors(corsOptions)); // ensure preflight responses include CORS headers

// Prevent caching for API responses (DEV-friendly, safe for most APIs)
// NOTE: moved AFTER CORS so OPTIONS (preflight) gets proper CORS headers first
app.use('/api', (req, res, next) => {
  // prevent client/proxy caching and conditional requests with ETag
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});
app.use(
  '/api/webhooks/razorpay',
  express.raw({ type: 'application/json' })
);
// Also disable automatic ETag generation to avoid If-None-Match preflight
app.disable('etag');

// Parse body before routes
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiter: skip admin endpoints (you already wanted that)
const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 min
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || (process.env.NODE_ENV === 'development' ? 1000 : 100),
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // allow local dev host without throttling
    if (process.env.NODE_ENV === 'development') return false; // keep limiter active in dev but above we increased max
    // optionally skip internal health checks, static files, etc:
    if (req.path && req.path.startsWith('/api/health')) return true;
    return false;
  },
  handler: (req, res /*, next */) => {
    return res.status(429).json({
      success: false,
      error: 'Too many requests. Slow down — your IP has sent too many requests.',
    });
  },
});

// Basic health route
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'success', message: 'DonorHub API is running', timestamp: new Date().toISOString() });
});

// Mount API routes (after middleware)
app.use('/api/auth', authRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/donations', donationRoutes);
app.use('/api/admin', adminRoutes); // generic admin routes
app.use('/api/blogs', blogRoutes);
app.use('/api/withdrawals', withdrawalRoutes); // creator withdrawals
app.use('/api/admin/withdrawals', adminWithdrawals); // admin withdrawal management
app.use('/api/admin/payouts', adminPayoutRoutes);
app.use('/api/webhooks', webhooks);

// catch-all for unknown api paths
app.use('/api/*', (req, res) => {
  res.status(404).json({ success: false, error: 'API endpoint not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err?.message || err);
  // If CORS error thrown by corsOptions callback, return 403 with message
  if (err && err.message && err.message.includes('CORS policy')) {
    return res.status(403).json({ success: false, error: err.message });
  }
  res.status(err.statusCode || 500).json({
    success: false,
    error: process.env.NODE_ENV === 'development' ? (err.message || err) : 'Internal server error',
  });
});

// Create socket.io server with CORS matching allowedOrigins
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    credentials: true,
  },
});
app.set('io', io); // make socket available to routes via req.app.get('io')

// Socket handlers
const onlineUsers = new Set();

io.on('connection', (socket) => {
  console.log('🟢 WebSocket connected:', socket.id);
  onlineUsers.add(socket.id);
  io.emit('stats-update', { onlineUsers: onlineUsers.size });

  const token = socket.handshake.auth?.token;
  console.log('Socket auth token:', token ? 'received' : 'none');

  socket.emit('connected', { message: 'Connected to DonorHub real-time server' });

  socket.on('join-dashboard', () => {
    socket.join('dashboard');
    console.log(`Socket ${socket.id} joined dashboard`);
  });

  socket.on('leave-dashboard', () => {
    socket.leave('dashboard');
    console.log(`Socket ${socket.id} left dashboard`);
  });

  socket.on('join-campaign', (campaignId) => {
    if (!campaignId) return;
    socket.join(`campaign-${campaignId}`);
    io.to(`campaign-${campaignId}`).emit('user-joined-campaign', { campaignId, socketId: socket.id });
  });

  socket.on('leave-campaign', (campaignId) => {
    if (!campaignId) return;
    socket.leave(`campaign-${campaignId}`);
    io.to(`campaign-${campaignId}`).emit('user-left-campaign', { campaignId, socketId: socket.id });
  });

  const userId = socket.handshake.auth?.userId;
  if (userId) socket.join(userId.toString());

  socket.on('disconnect', (reason) => {
    console.log('🔴 WebSocket disconnected:', socket.id, 'reason:', reason);
    onlineUsers.delete(socket.id);
    io.emit('stats-update', { onlineUsers: onlineUsers.size });
  });
});

// Start server only after DB is connected
const PORT = process.env.PORT || 5000;
(async function startServer() {
  try {
    await connectDB(); // wait for DB
    server.listen(PORT, () => {
      console.log(`🚀 DonorHub Server running on port ${PORT}`);
      console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
    });
  } catch (err) {
    console.error('Failed to start server, DB connect error:', err);
    process.exit(1);
  }
})();

// graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    io.close();
    require('mongoose').connection.close(false);
  });
});
process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  server.close(() => {
    io.close();
    require('mongoose').connection.close(false);
  });
});

// Export app / server / io in case scripts need them
module.exports = { app, server, io };
