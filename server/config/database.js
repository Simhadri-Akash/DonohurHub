const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/donorhub', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);

    // Create indexes for better performance
    await createIndexes();

  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    process.exit(1);
  }
};

const createIndexes = async () => {
  try {
    // User collection indexes
    await mongoose.connection.collection('users').createIndex({ email: 1 }, { unique: true });
    await mongoose.connection.collection('users').createIndex({ role: 1 });
    await mongoose.connection.collection('users').createIndex({ isActive: 1 });

    // Campaign collection indexes
    await mongoose.connection.collection('campaigns').createIndex({ creatorId: 1 });
    await mongoose.connection.collection('campaigns').createIndex({ category: 1 });
    await mongoose.connection.collection('campaigns').createIndex({ status: 1 });
    await mongoose.connection.collection('campaigns').createIndex({ createdAt: -1 });
    await mongoose.connection.collection('campaigns').createIndex({ isFeatured: 1 });

    // Donation collection indexes
    await mongoose.connection.collection('donations').createIndex({ campaignId: 1 });
    await mongoose.connection.collection('donations').createIndex({ donorId: 1 });
    await mongoose.connection.collection('donations').createIndex({ createdAt: -1 });
    await mongoose.connection.collection('donations').createIndex({ status: 1 });

    // Blog collection indexes
    await mongoose.connection.collection('blogposts').createIndex({ author: 1 });
    await mongoose.connection.collection('blogposts').createIndex({ status: 1 });
    await mongoose.connection.collection('blogposts').createIndex({ publishedAt: -1 });
    await mongoose.connection.collection('blogposts').createIndex({ tags: 1 });

    console.log('✅ Database indexes created successfully');
  } catch (error) {
    console.error('❌ Error creating indexes:', error.message);
  }
};

module.exports = { connectDB };