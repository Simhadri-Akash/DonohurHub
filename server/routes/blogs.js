const express = require('express');
const mongoose = require('mongoose');

const BlogPost = require('../models/BlogPost');
const { verifyToken, authorizeRoles } = require('../middleware/auth');
const { validateInput } = require('../middleware/security');
const { body } = require('express-validator');
const { catchAsync, NotFoundError, ValidationError } = require('../middleware/errorHandler');
const { uploadSingleImage, uploadBlogImage } = require('../services/upload');

const router = express.Router();

// @route   GET /api/blogs
// @desc    Get published blog posts (public)
// @access  Public
router.get('/', catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    tags,
    author,
    search,
    sortBy = 'publishedAt',
    sortOrder = 'desc'
  } = req.query;

  // Build query for published posts
  const query = { status: 'published' };

  // Filter by tags
  if (tags) {
    const tagArray = Array.isArray(tags) ? tags : [tags];
    query.tags = { $in: tagArray };
  }

  // Filter by author
  if (author) {
    query.author = author;
  }

  // Search functionality
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { content: { $regex: search, $options: 'i' } },
      { excerpt: { $regex: search, $options: 'i' } },
      { tags: { $in: [new RegExp(search, 'i')] } }
    ];
  }

  // Sort options
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [posts, total] = await Promise.all([
    BlogPost.find(query)
      .populate('author', 'firstName lastName avatar')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit)),
    BlogPost.countDocuments(query)
  ]);

  // Get popular posts for sidebar
  const popularPosts = await BlogPost.findPopular(5);

  const pagination = {
    current: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    total,
    hasNext: parseInt(page) < Math.ceil(total / parseInt(limit)),
    hasPrev: parseInt(page) > 1
  };

  res.status(200).json({
    success: true,
    data: {
      posts,
      popularPosts,
      pagination
    }
  });
}));

// @route   GET /api/blogs/tags
// @desc    Get all available tags with counts
// @access  Public
router.get('/tags', catchAsync(async (req, res) => {
  const tags = await BlogPost.aggregate([
    { $match: { status: 'published' } },
    { $unwind: '$tags' },
    {
      $group: {
        _id: '$tags',
        count: { $sum: 1 }
      }
    },
    { $sort: { count: -1 } },
    { $limit: 50 }
  ]);

  res.status(200).json({
    success: true,
    data: {
      tags
    }
  });
}));

// @route   GET /api/blogs/popular
// @desc    Get popular blog posts
// @access  Public
router.get('/popular', catchAsync(async (req, res) => {
  const { limit = 5 } = req.query;

  const posts = await BlogPost.findPopular(parseInt(limit));

  res.status(200).json({
    success: true,
    data: {
      posts
    }
  });
}));

// @route   GET /api/blogs/recent
// @desc    Get recent blog posts
// @access  Public
router.get('/recent', catchAsync(async (req, res) => {
  const { limit = 3 } = req.query;

  const posts = await BlogPost.getRecentPosts(parseInt(limit));

  res.status(200).json({
    success: true,
    data: {
      posts
    }
  });
}));

// @route   GET /api/blogs/search
// @desc    Search blog posts
// @access  Public
router.get('/search', catchAsync(async (req, res) => {
  const { q: searchTerm, page = 1, limit = 10 } = req.query;

  if (!searchTerm) {
    throw new ValidationError('Search term is required');
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [posts, total] = await Promise.all([
    BlogPost.searchPosts(searchTerm)
      .skip(skip)
      .limit(parseInt(limit)),
    BlogPost.countDocuments({
      status: 'published',
      $or: [
        { title: { $regex: searchTerm, $options: 'i' } },
        { content: { $regex: searchTerm, $options: 'i' } },
        { excerpt: { $regex: searchTerm, $options: 'i' } },
        { tags: { $in: [new RegExp(searchTerm, 'i')] } }
      ]
    })
  ]);

  const pagination = {
    current: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    total,
    hasNext: parseInt(page) < Math.ceil(total / parseInt(limit)),
    hasPrev: parseInt(page) > 1
  };

  res.status(200).json({
    success: true,
    data: {
      posts,
      pagination,
      searchTerm
    }
  });
}));

// @route   GET /api/blogs/:id
// @desc    Get blog post by ID
// @access  Public
router.get('/:id', catchAsync(async (req, res) => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ValidationError('Invalid blog post ID');
  }

  const post = await BlogPost.findById(id)
    .populate('author', 'firstName lastName avatar bio')
    .populate('likes.user', 'firstName lastName avatar');

  if (!post) {
    throw new NotFoundError('Blog post');
  }

  // Only show published posts to public
  if (post.status !== 'published') {
    throw new NotFoundError('Blog post');
  }

  // Increment view count
  await post.incrementViews();

  // Get related posts
  const relatedPosts = await BlogPost.find({
    _id: { $ne: post._id },
    status: 'published',
    $or: [
      { tags: { $in: post.tags } },
      { category: post.category }
    ]
  })
    .populate('author', 'firstName lastName avatar')
    .limit(3);

  res.status(200).json({
    success: true,
    data: {
      post,
      relatedPosts
    }
  });
}));

// @route   POST /api/blogs
// @desc    Create new blog post
// @access  Private (admin only)
router.post('/', verifyToken, authorizeRoles('admin'), validateInput([
  body('title')
    .trim()
    .isLength({ min: 10, max: 200 })
    .withMessage('Title must be between 10 and 200 characters'),

  body('content')
    .trim()
    .isLength({ min: 100 })
    .withMessage('Content must be at least 100 characters'),

  body('excerpt')
    .trim()
    .isLength({ min: 50, max: 300 })
    .withMessage('Excerpt must be between 50 and 300 characters'),

  body('tags')
    .optional()
    .isArray({ max: 10 })
    .withMessage('You can add up to 10 tags'),

  body('tags.*')
    .optional()
    .trim()
    .isLength({ max: 30 })
    .withMessage('Each tag cannot exceed 30 characters'),

  body('featuredImage')
    .optional()
    .isURL()
    .withMessage('Featured image must be a valid URL'),

  body('seoTitle')
    .optional()
    .trim()
    .isLength({ max: 60 })
    .withMessage('SEO title cannot exceed 60 characters'),

  body('seoDescription')
    .optional()
    .trim()
    .isLength({ max: 160 })
    .withMessage('SEO description cannot exceed 160 characters')
]), catchAsync(async (req, res) => {
  const postData = {
    ...req.body,
    author: req.user._id
  };

  const post = new BlogPost(postData);
  await post.save();

  const populatedPost = await BlogPost.findById(post._id)
    .populate('author', 'firstName lastName avatar');

  res.status(201).json({
    success: true,
    message: 'Blog post created successfully',
    data: {
      post: populatedPost
    }
  });
}));

// @route   PUT /api/blogs/:id
// @desc    Update blog post
// @access  Private (admin only)
router.put('/:id', verifyToken, authorizeRoles('admin'), validateInput([
  body('title')
    .optional()
    .trim()
    .isLength({ min: 10, max: 200 })
    .withMessage('Title must be between 10 and 200 characters'),

  body('content')
    .optional()
    .trim()
    .isLength({ min: 100 })
    .withMessage('Content must be at least 100 characters'),

  body('excerpt')
    .optional()
    .trim()
    .isLength({ min: 50, max: 300 })
    .withMessage('Excerpt must be between 50 and 300 characters'),

  body('tags')
    .optional()
    .isArray({ max: 10 })
    .withMessage('You can add up to 10 tags'),

  body('tags.*')
    .optional()
    .trim()
    .isLength({ max: 30 })
    .withMessage('Each tag cannot exceed 30 characters'),

  body('featuredImage')
    .optional()
    .isURL()
    .withMessage('Featured image must be a valid URL'),

  body('status')
    .optional()
    .isIn(['draft', 'published', 'archived'])
    .withMessage('Status must be draft, published, or archived')
]), catchAsync(async (req, res) => {
  const { id } = req.params;
  const updateData = { ...req.body };

  const post = await BlogPost.findByIdAndUpdate(
    id,
    updateData,
    { new: true, runValidators: true }
  ).populate('author', 'firstName lastName avatar');

  if (!post) {
    throw new NotFoundError('Blog post');
  }

  res.status(200).json({
    success: true,
    message: 'Blog post updated successfully',
    data: {
      post
    }
  });
}));

// @route   DELETE /api/blogs/:id
// @desc    Delete blog post
// @access  Private (admin only)
router.delete('/:id', verifyToken, authorizeRoles('admin'), catchAsync(async (req, res) => {
  const { id } = req.params;

  const post = await BlogPost.findByIdAndDelete(id);

  if (!post) {
    throw new NotFoundError('Blog post');
  }

  res.status(200).json({
    success: true,
    message: 'Blog post deleted successfully'
  });
}));

// @route   POST /api/blogs/:id/publish
// @desc    Publish blog post
// @access  Private (admin only)
router.post('/:id/publish', verifyToken, authorizeRoles('admin'), catchAsync(async (req, res) => {
  const { id } = req.params;

  const post = await BlogPost.findById(id);
  if (!post) {
    throw new NotFoundError('Blog post');
  }

  await post.publish();

  const populatedPost = await BlogPost.findById(id)
    .populate('author', 'firstName lastName avatar');

  res.status(200).json({
    success: true,
    message: 'Blog post published successfully',
    data: {
      post: populatedPost
    }
  });
}));

// @route   POST /api/blogs/:id/archive
// @desc    Archive blog post
// @access  Private (admin only)
router.post('/:id/archive', verifyToken, authorizeRoles('admin'), catchAsync(async (req, res) => {
  const { id } = req.params;

  const post = await BlogPost.findById(id);
  if (!post) {
    throw new NotFoundError('Blog post');
  }

  await post.archive();

  const populatedPost = await BlogPost.findById(id)
    .populate('author', 'firstName lastName avatar');

  res.status(200).json({
    success: true,
    message: 'Blog post archived successfully',
    data: {
      post: populatedPost
    }
  });
}));

// @route   POST /api/blogs/:id/like
// @desc    Like/unlike blog post
// @access  Private
router.post('/:id/like', verifyToken, catchAsync(async (req, res) => {
  const { id } = req.params;

  const post = await BlogPost.findById(id);
  if (!post) {
    throw new NotFoundError('Blog post');
  }

  if (post.status !== 'published') {
    throw new ValidationError('Can only like published posts');
  }

  await post.addLike(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Post liked successfully',
    data: {
      liked: true,
      likeCount: post.likeCount
    }
  });
}));

// @route   DELETE /api/blogs/:id/like
// @desc    Remove like from blog post
// @access  Private
router.delete('/:id/like', verifyToken, catchAsync(async (req, res) => {
  const { id } = req.params;

  const post = await BlogPost.findById(id);
  if (!post) {
    throw new NotFoundError('Blog post');
  }

  await post.removeLike(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Like removed successfully',
    data: {
      liked: false,
      likeCount: post.likeCount
    }
  });
}));

// @route   POST /api/blogs/:id/comments
// @desc    Add comment to blog post
// @access  Private
router.post('/:id/comments', verifyToken, validateInput([
  body('content')
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Comment must be between 1 and 500 characters')
]), catchAsync(async (req, res) => {
  const { id } = req.params;
  const { content } = req.body;

  const post = await BlogPost.findById(id);
  if (!post) {
    throw new NotFoundError('Blog post');
  }

  if (post.status !== 'published') {
    throw new ValidationError('Can only comment on published posts');
  }

  await post.addComment(req.user._id, content);

  const updatedPost = await BlogPost.findById(id)
    .populate('comments.user', 'firstName lastName avatar');

  const newComment = updatedPost.comments[updatedPost.comments.length - 1];

  res.status(201).json({
    success: true,
    message: 'Comment added successfully',
    data: {
      comment: newComment,
      commentCount: post.commentCount
    }
  });
}));

// @route   PUT /api/blogs/:id/comments/:commentId
// @desc    Approve/unapprove comment (admin only)
// @access  Private (admin only)
router.put('/:id/comments/:commentId', verifyToken, authorizeRoles('admin'), validateInput([
  body('isApproved')
    .isBoolean()
    .withMessage('isApproved must be a boolean')
]), catchAsync(async (req, res) => {
  const { id, commentId } = req.params;
  const { isApproved } = req.body;

  const post = await BlogPost.findById(id);
  if (!post) {
    throw new NotFoundError('Blog post');
  }

  await post.approveComment(commentId);

  const updatedPost = await BlogPost.findById(id)
    .populate('comments.user', 'firstName lastName avatar');

  const comment = updatedPost.comments.id(commentId);

  res.status(200).json({
    success: true,
    message: `Comment ${isApproved ? 'approved' : 'unapproved'} successfully`,
    data: {
      comment,
      commentCount: post.commentCount
    }
  });
}));

// @route   DELETE /api/blogs/:id/comments/:commentId
// @desc    Delete comment (admin or comment author)
// @access  Private
router.delete('/:id/comments/:commentId', verifyToken, catchAsync(async (req, res) => {
  const { id, commentId } = req.params;

  const post = await BlogPost.findById(id);
  if (!post) {
    throw new NotFoundError('Blog post');
  }

  const comment = post.comments.id(commentId);
  if (!comment) {
    throw new NotFoundError('Comment');
  }

  // Check if user is admin or comment author
  if (req.user.role !== 'admin' && comment.user.toString() !== req.user._id.toString()) {
    throw new ValidationError('You can only delete your own comments');
  }

  await post.removeComment(commentId);

  res.status(200).json({
    success: true,
    message: 'Comment deleted successfully',
    data: {
      commentCount: post.commentCount
    }
  });
}));

// @route   POST /api/blogs/:id/upload-image
// @desc    Upload featured image for blog post
// @access  Private (admin only)
router.post('/:id/upload-image', verifyToken, authorizeRoles('admin'), uploadSingleImage.single('image'), catchAsync(async (req, res) => {
  const { id } = req.params;

  if (!req.file) {
    throw new ValidationError('No image uploaded');
  }

  const post = await BlogPost.findById(id);
  if (!post) {
    throw new NotFoundError('Blog post');
  }

  // Upload image to Cloudinary
  const uploadResult = await uploadBlogImage(req.file);

  // Update post with featured image URL
  post.featuredImage = uploadResult.url;
  await post.save();

  res.status(200).json({
    success: true,
    message: 'Image uploaded successfully',
    data: {
      imageUrl: uploadResult.url,
      imageInfo: uploadResult
    }
  });
}));

// Admin routes for managing all posts
// @route   GET /api/blogs/admin/all
// @desc    Get all blog posts (including drafts and archived)
// @access  Private (admin only)
router.get('/admin/all', verifyToken, authorizeRoles('admin'), catchAsync(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    status,
    search,
    author,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  // Build query
  const query = {};

  if (status) {
    query.status = status;
  }

  if (author) {
    query.author = author;
  }

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { content: { $regex: search, $options: 'i' } },
      { excerpt: { $regex: search, $options: 'i' } }
    ];
  }

  // Sort options
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [posts, total] = await Promise.all([
    BlogPost.find(query)
      .populate('author', 'firstName lastName email')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit)),
    BlogPost.countDocuments(query)
  ]);

  const pagination = {
    current: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    total,
    hasNext: parseInt(page) < Math.ceil(total / parseInt(limit)),
    hasPrev: parseInt(page) > 1
  };

  res.status(200).json({
    success: true,
    data: {
      posts,
      pagination
    }
  });
}));

module.exports = router;