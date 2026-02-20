// server/config/database.js
const mongoose = require('mongoose');

mongoose.set('strictQuery', false); // avoid future warnings

const DEFAULT_LOCAL = 'mongodb://127.0.0.1:27017/donorhub';

const connectDB = async () => {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI || DEFAULT_LOCAL;

  if (!uri) {
    console.error('❌ No MongoDB URI configured (MONGO_URI or MONGODB_URI).');
    throw new Error('Missing MongoDB URI');
  }

  try {
    // connect: modern mongoose doesn't require useNewUrlParser/useUnifiedTopology flags
    const conn = await mongoose.connect(uri, {
      // keep options minimal and compatible
      // you can add poolSize, serverSelectionTimeoutMS etc. here if needed
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);

    // Create helpful indexes (wrap in try/catch so index errors don't crash startup)
    await createIndexes();

    return conn;
  } catch (error) {
    console.error('❌ Database connection failed:', error.message || error);
    // rethrow so calling script/server can decide how to handle it
    throw error;
  }
};

const createIndexes = async () => {
  try {
    const db = mongoose.connection.db;

    // Create indexes only if collection exists; collection creation is idempotent.
    await db.collection('users').createIndex({ email: 1 }, { unique: true }).catch(() => {});
    await db.collection('users').createIndex({ role: 1 }).catch(() => {});
    await db.collection('users').createIndex({ isActive: 1 }).catch(() => {});

    await db.collection('campaigns').createIndex({ creatorId: 1 }).catch(() => {});
    await db.collection('campaigns').createIndex({ category: 1 }).catch(() => {});
    await db.collection('campaigns').createIndex({ status: 1 }).catch(() => {});
    await db.collection('campaigns').createIndex({ createdAt: -1 }).catch(() => {});
    await db.collection('campaigns').createIndex({ isFeatured: 1 }).catch(() => {});

    await db.collection('donations').createIndex({ campaignId: 1 }).catch(() => {});
    await db.collection('donations').createIndex({ donorId: 1 }).catch(() => {});
    await db.collection('donations').createIndex({ createdAt: -1 }).catch(() => {});
    await db.collection('donations').createIndex({ status: 1 }).catch(() => {});
    // sparse unique index for paymentId
    await db.collection('donations').createIndex({ razorpayPaymentId: 1 }, { unique: true, sparse: true }).catch(() => {});
    await db.collection('donations').createIndex({ razorpayOrderId: 1 }).catch(() => {});

    await db.collection('blogposts').createIndex({ author: 1 }).catch(() => {});
    await db.collection('blogposts').createIndex({ status: 1 }).catch(() => {});
    await db.collection('blogposts').createIndex({ publishedAt: -1 }).catch(() => {});
    await db.collection('blogposts').createIndex({ tags: 1 }).catch(() => {});

    console.log('✅ Database indexes created successfully');
  } catch (err) {
    console.error('❌ Error creating indexes:', err.message || err);
  }
};

const disconnectDB = async () => {
  try {
    await mongoose.disconnect();
    console.log('🔌 MongoDB disconnected');
  } catch (err) {
    console.warn('Error during MongoDB disconnect', err);
  }
};

module.exports = { connectDB, disconnectDB };
