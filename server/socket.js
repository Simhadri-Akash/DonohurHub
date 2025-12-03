const jwt = require('jsonwebtoken');

// Socket.io connection handler
const initializeSocket = (io) => {
  // Authentication middleware for socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Authentication token required'));
      }

      // Verify JWT token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Get user from database
      const User = require('./models/User');
      const user = await User.findById(decoded.userId);

      if (!user || !user.isActive) {
        return next(new Error('Invalid user or account deactivated'));
      }

      // Attach user to socket
      socket.userId = user._id.toString();
      socket.userRole = user.role;
      socket.userInfo = {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: user.fullName,
        role: user.role,
        avatar: user.avatar
      };

      next();
    } catch (error) {
      console.error('Socket authentication error:', error);
      next(new Error('Authentication failed'));
    }
  });

  // Handle new connections
  io.on('connection', (socket) => {
    console.log(`User ${socket.userInfo.fullName} (${socket.userId}) connected via WebSocket`);

    // Join user to their personal room
    socket.join(`user:${socket.userId}`);

    // Join role-based rooms for notifications
    socket.join(`role:${socket.userRole}`);

    // Track user presence
    updateUserPresence(socket.userId, true);

    // Handle joining campaign rooms
    socket.on('join-campaign', (campaignId) => {
      if (campaignId && typeof campaignId === 'string') {
        socket.join(`campaign:${campaignId}`);
        console.log(`User ${socket.userInfo.fullName} joined campaign room: ${campaignId}`);

        // Notify others in the campaign room (optional)
        socket.to(`campaign:${campaignId}`).emit('user-joined-campaign', {
          userId: socket.userId,
          userInfo: socket.userInfo,
          campaignId,
          timestamp: new Date()
        });
      }
    });

    // Handle leaving campaign rooms
    socket.on('leave-campaign', (campaignId) => {
      if (campaignId && typeof campaignId === 'string') {
        socket.leave(`campaign:${campaignId}`);
        console.log(`User ${socket.userInfo.fullName} left campaign room: ${campaignId}`);

        // Notify others in the campaign room (optional)
        socket.to(`campaign:${campaignId}`).emit('user-left-campaign', {
          userId: socket.userId,
          userInfo: socket.userInfo,
          campaignId,
          timestamp: new Date()
        });
      }
    });

    // Handle dashboard room for real-time updates
    socket.on('join-dashboard', () => {
      socket.join('dashboard');
      console.log(`User ${socket.userInfo.fullName} joined dashboard room`);
    });

    // Handle leaving dashboard room
    socket.on('leave-dashboard', () => {
      socket.leave('dashboard');
      console.log(`User ${socket.userInfo.fullName} left dashboard room`);
    });

    // Handle real-time notifications
    socket.on('mark-notification-read', (notificationId) => {
      // This would typically update the database
      // For now, just acknowledge the action
      socket.emit('notification-marked-read', { notificationId, timestamp: new Date() });
    });

    // Handle typing indicators (for comments/chat)
    socket.on('typing-start', (data) => {
      const { campaignId, location } = data;

      if (campaignId) {
        socket.to(`campaign:${campaignId}`).emit('user-typing', {
          userId: socket.userId,
          userInfo: socket.userInfo,
          location,
          timestamp: new Date()
        });
      }
    });

    socket.on('typing-stop', (data) => {
      const { campaignId, location } = data;

      if (campaignId) {
        socket.to(`campaign:${campaignId}`).emit('user-stopped-typing', {
          userId: socket.userId,
          location,
          timestamp: new Date()
        });
      }
    });

    // Handle custom events for different features
    socket.on('campaign-update', async (data) => {
      const { campaignId, updateType, updateData } = data;

      // Verify user has permission to update this campaign
      try {
        const Campaign = require('./models/Campaign');
        const campaign = await Campaign.findById(campaignId);

        if (!campaign) {
          socket.emit('error', { message: 'Campaign not found' });
          return;
        }

        const isOwner = campaign.creatorId.toString() === socket.userId;
        const isAdmin = socket.userRole === 'admin';

        if (!isOwner && !isAdmin) {
          socket.emit('error', { message: 'Permission denied' });
          return;
        }

        // Broadcast campaign update to relevant rooms
        io.to(`campaign:${campaignId}`).emit('campaign-updated', {
          campaignId,
          updateType,
          updateData,
          updatedBy: socket.userInfo,
          timestamp: new Date()
        });

        // Also notify dashboard rooms
        io.to('dashboard').emit('dashboard-campaign-update', {
          campaignId,
          updateType,
          updateData,
          updatedBy: socket.userInfo,
          timestamp: new Date()
        });

      } catch (error) {
        console.error('Campaign update error:', error);
        socket.emit('error', { message: 'Failed to update campaign' });
      }
    });

    // Handle real-time donation updates
    socket.on('donation-update', (data) => {
      const { campaignId, donationId, updateType } = data;

      // Broadcast to campaign room
      io.to(`campaign:${campaignId}`).emit('donation-updated', {
        campaignId,
        donationId,
        updateType,
        timestamp: new Date()
      });

      // Also update dashboard
      io.to('dashboard').emit('dashboard-donation-update', {
        campaignId,
        donationId,
        updateType,
        timestamp: new Date()
      });
    });

    // Handle real-time blog updates
    socket.on('blog-update', (data) => {
      const { blogId, updateType } = data;

      if (socket.userRole === 'admin') {
        // Broadcast blog updates to everyone
        io.emit('blog-updated', {
          blogId,
          updateType,
          updatedBy: socket.userInfo,
          timestamp: new Date()
        });
      }
    });

    // Handle admin notifications
    socket.on('admin-notification', (data) => {
      if (socket.userRole === 'admin') {
        // Broadcast to all admin users
        io.to('role:admin').emit('admin-alert', {
          ...data,
          sentBy: socket.userInfo,
          timestamp: new Date()
        });
      }
    });

    // Handle system health checks
    socket.on('health-check', () => {
      socket.emit('health-response', {
        status: 'healthy',
        timestamp: new Date(),
        socketId: socket.id,
        userId: socket.userId
      });
    });

    // Handle disconnection
    socket.on('disconnect', (reason) => {
      console.log(`User ${socket.userInfo.fullName} (${socket.userId}) disconnected: ${reason}`);
      updateUserPresence(socket.userId, false);

      // Notify relevant rooms about user disconnection
      socket.rooms.forEach(room => {
        if (room !== socket.id) {
          socket.to(room).emit('user-disconnected', {
            userId: socket.userId,
            userInfo: socket.userInfo,
            room,
            timestamp: new Date()
          });
        }
      });
    });

    // Handle errors
    socket.on('error', (error) => {
      console.error(`Socket error for user ${socket.userInfo.fullName}:`, error);
    });

    // Welcome message
    socket.emit('connected', {
      message: 'Connected to DonorHub real-time updates',
      userInfo: socket.userInfo,
      timestamp: new Date()
    });
  });

  console.log('🔌 Socket.io server initialized');
};

// Track user presence (in-memory, could be replaced with Redis)
const userPresence = new Map();

const updateUserPresence = (userId, isOnline) => {
  if (isOnline) {
    userPresence.set(userId, {
      isOnline: true,
      lastSeen: new Date()
    });
  } else {
    userPresence.set(userId, {
      isOnline: false,
      lastSeen: new Date()
    });

    // Remove from map after 5 minutes offline
    setTimeout(() => {
      const presence = userPresence.get(userId);
      if (presence && !presence.isOnline) {
        userPresence.delete(userId);
      }
    }, 5 * 60 * 1000);
  }
};

// Get online users count
const getOnlineUsersCount = () => {
  return Array.from(userPresence.values()).filter(user => user.isOnline).length;
};

// Get online users list
const getOnlineUsers = () => {
  return Array.from(userPresence.entries())
    .filter(([userId, presence]) => presence.isOnline)
    .map(([userId, presence]) => ({
      userId,
      lastSeen: presence.lastSeen
    }));
};

// Emit real-time updates helper functions
const emitCampaignUpdate = (io, campaignId, updateType, data) => {
  io.to(`campaign:${campaignId}`).emit('campaign-updated', {
    campaignId,
    updateType,
    data,
    timestamp: new Date()
  });
};

const emitDonationUpdate = (io, campaignId, donationData) => {
  io.to(`campaign:${campaignId}`).emit('donation-received', {
    ...donationData,
    timestamp: new Date()
  });

  // Also update dashboard
  io.to('dashboard').emit('dashboard-donation-update', {
    ...donationData,
    timestamp: new Date()
  });
};

const emitNotification = (io, userId, notification) => {
  io.to(`user:${userId}`).emit('notification', {
    ...notification,
    id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    timestamp: new Date()
  });
};

const emitAdminAlert = (io, alertData) => {
  io.to('role:admin').emit('admin-alert', {
    ...alertData,
    timestamp: new Date()
  });
};

const emitBlogUpdate = (io, blogId, updateType, data) => {
  io.emit('blog-updated', {
    blogId,
    updateType,
    data,
    timestamp: new Date()
  });
};

const emitSystemNotification = (io, notification) => {
  io.emit('system-notification', {
    ...notification,
    timestamp: new Date()
  });
};

// Broadcast statistics updates
const emitStatsUpdate = (io) => {
  io.to('dashboard').emit('stats-update', {
    onlineUsers: getOnlineUsersCount(),
    timestamp: new Date()
  });
};

// Periodic stats update (every 30 seconds)
setInterval(() => {
  const io = require('./server').get('io');
  if (io) {
    emitStatsUpdate(io);
  }
}, 30000);

module.exports = {
  initializeSocket,
  updateUserPresence,
  getOnlineUsersCount,
  getOnlineUsers,
  emitCampaignUpdate,
  emitDonationUpdate,
  emitNotification,
  emitAdminAlert,
  emitBlogUpdate,
  emitSystemNotification,
  emitStatsUpdate
};