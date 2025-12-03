const mongoose = require('mongoose');

const blogPostSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Blog post title is required'],
    trim: true,
    minlength: [10, 'Title must be at least 10 characters'],
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  content: {
    type: String,
    required: [true, 'Blog post content is required'],
    minlength: [100, 'Content must be at least 100 characters']
  },
  excerpt: {
    type: String,
    required: [true, 'Excerpt is required'],
    trim: true,
    minlength: [50, 'Excerpt must be at least 50 characters'],
    maxlength: [300, 'Excerpt cannot exceed 300 characters']
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Author is required']
  },
  featuredImage: {
    type: String,
    default: null,
    validate: {
      validator: function(url) {
        if (!url) return true; // Allow null/empty
        try {
          new URL(url);
          return true;
        } catch {
          return false;
        }
      },
      message: 'Invalid image URL format'
    }
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true,
    maxlength: [30, 'Tag cannot exceed 30 characters']
  }],
  status: {
    type: String,
    enum: ['draft', 'published', 'archived'],
    default: 'draft'
  },
  publishedAt: {
    type: Date,
    default: null
  },
  readingTime: {
    type: Number,
    default: 0 // Will be calculated based on content length
  },
  views: {
    type: Number,
    default: 0
  },
  likes: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  comments: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: [1, 'Comment cannot be empty'],
      maxlength: [500, 'Comment cannot exceed 500 characters']
    },
    isApproved: {
      type: Boolean,
      default: true
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  seoTitle: {
    type: String,
    maxlength: [60, 'SEO title cannot exceed 60 characters'],
    default: null
  },
  seoDescription: {
    type: String,
    maxlength: [160, 'SEO description cannot exceed 160 characters'],
    default: null
  },
  slug: {
    type: String,
    unique: true,
    required: true
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for formatted reading time
blogPostSchema.virtual('formattedReadingTime').get(function() {
  if (this.readingTime < 1) return '1 min read';
  return `${Math.round(this.readingTime)} min read`;
});

// Virtual for like count
blogPostSchema.virtual('likeCount').get(function() {
  return this.likes.length;
});

// Virtual for approved comment count
blogPostSchema.virtual('commentCount').get(function() {
  return this.comments.filter(comment => comment.isApproved).length;
});

// Virtual for author information
blogPostSchema.virtual('authorInfo', {
  ref: 'User',
  localField: 'author',
  foreignField: '_id',
  justOne: true
});

// Indexes
blogPostSchema.index({ author: 1 });
blogPostSchema.index({ status: 1 });
blogPostSchema.index({ publishedAt: -1 });
blogPostSchema.index({ tags: 1 });
blogPostSchema.index({ slug: 1 }, { unique: true });
blogPostSchema.index({ views: -1 });
blogPostSchema.index({ createdAt: -1 });

// Compound indexes
blogPostSchema.index({ status: 'published', publishedAt: -1 });
blogPostSchema.index({ status: 'published', tags: 1 });

// Pre-save middleware
blogPostSchema.pre('save', async function(next) {
  // Generate slug from title if not provided
  if (!this.slug && this.title) {
    let slug = this.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    // Check for existing slug and append number if needed
    const existingPost = await this.constructor.findOne({ slug });
    if (existingPost) {
      const count = await this.constructor.countDocuments({
        slug: { $regex: `^${slug}-\\d+$` }
      });
      slug = `${slug}-${count + 1}`;
    }

    this.slug = slug;
  }

  // Calculate reading time (average 200 words per minute)
  if (this.isModified('content')) {
    const wordCount = this.content.split(/\s+/).length;
    this.readingTime = Math.ceil(wordCount / 200);
  }

  // Auto-set publishedAt when status changes to published
  if (this.isModified('status') && this.status === 'published' && !this.publishedAt) {
    this.publishedAt = new Date();
  }

  // Auto-set SEO title and description if not provided
  if (this.isModified('title') && !this.seoTitle) {
    this.seoTitle = this.title;
  }

  if (this.isModified('excerpt') && !this.seoDescription) {
    this.seoDescription = this.excerpt;
  }

  next();
});

// Pre-remove middleware to clean up related data
blogPostSchema.pre('remove', async function(next) {
  try {
    // Remove any notifications or other related data if needed
    next();
  } catch (error) {
    next(error);
  }
});

// Static methods
blogPostSchema.statics.findPublished = function() {
  return this.find({ status: 'published' })
    .populate('author', 'firstName lastName avatar')
    .sort({ publishedAt: -1 });
};

blogPostSchema.statics.findPopular = function(limit = 5) {
  return this.find({ status: 'published' })
    .populate('author', 'firstName lastName avatar')
    .sort({ views: -1, likeCount: -1 })
    .limit(limit);
};

blogPostSchema.statics.findByTag = function(tag) {
  return this.find({
    status: 'published',
    tags: { $in: [tag.toLowerCase()] }
  })
    .populate('author', 'firstName lastName avatar')
    .sort({ publishedAt: -1 });
};

blogPostSchema.statics.findByAuthor = function(authorId) {
  return this.find({ author: authorId })
    .populate('author', 'firstName lastName avatar')
    .sort({ createdAt: -1 });
};

blogPostSchema.statics.searchPosts = function(searchTerm) {
  return this.find({
    status: 'published',
    $or: [
      { title: { $regex: searchTerm, $options: 'i' } },
      { content: { $regex: searchTerm, $options: 'i' } },
      { excerpt: { $regex: searchTerm, $options: 'i' } },
      { tags: { $in: [new RegExp(searchTerm, 'i')] } }
    ]
  })
    .populate('author', 'firstName lastName avatar')
    .sort({ publishedAt: -1 });
};

blogPostSchema.statics.getRecentPosts = function(limit = 3) {
  return this.find({ status: 'published' })
    .populate('author', 'firstName lastName avatar')
    .sort({ publishedAt: -1 })
    .limit(limit);
};

// Instance methods
blogPostSchema.methods.publish = async function() {
  this.status = 'published';
  if (!this.publishedAt) {
    this.publishedAt = new Date();
  }
  return await this.save();
};

blogPostSchema.methods.archive = async function() {
  this.status = 'archived';
  return await this.save();
};

blogPostSchema.methods.addLike = async function(userId) {
  // Check if user already liked the post
  const existingLike = this.likes.find(like =>
    like.user.toString() === userId.toString()
  );

  if (!existingLike) {
    this.likes.push({ user: userId });
    return await this.save();
  }
  return this;
};

blogPostSchema.methods.removeLike = async function(userId) {
  this.likes = this.likes.filter(like =>
    like.user.toString() !== userId.toString()
  );
  return await this.save();
};

blogPostSchema.methods.addComment = async function(userId, content) {
  this.comments.push({
    user: userId,
    content,
    isApproved: true,
    createdAt: new Date()
  });
  return await this.save();
};

blogPostSchema.methods.approveComment = async function(commentId) {
  const comment = this.comments.id(commentId);
  if (comment) {
    comment.isApproved = true;
    return await this.save();
  }
  throw new Error('Comment not found');
};

blogPostSchema.methods.removeComment = async function(commentId) {
  this.comments = this.comments.filter(comment =>
    comment._id.toString() !== commentId.toString()
  );
  return await this.save();
};

blogPostSchema.methods.incrementViews = async function() {
  this.views += 1;
  return await this.save();
};

module.exports = mongoose.model('BlogPost', blogPostSchema);