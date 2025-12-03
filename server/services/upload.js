const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { catchAsync, ValidationError } = require('../middleware/errorHandler');

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// Configure multer for memory storage
const storage = multer.memoryStorage();

// File filter function
const fileFilter = (req, file, cb) => {
  // Check file type
  const allowedTypes = /jpeg|jpg|png|gif|webp/;
  const extname = allowedTypes.test(file.originalname.toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);

  if (extname && mimetype) {
    return cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPEG, JPG, PNG, GIF, and WebP images are allowed.'));
  }
};

// Multer configuration for multiple files
const uploadImages = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB per file
    files: 5 // Maximum 5 files
  },
  fileFilter
});

// Multer configuration for single file
const uploadSingleImage = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB
  },
  fileFilter
});

// Upload file to Cloudinary
const uploadToCloudinary = catchAsync(async (file, folder = 'donorhub', options = {}) => {
  try {
    // Default upload options
    const uploadOptions = {
      folder,
      resource_type: 'auto',
      ...options
    };

    // Add transformation options for images
    if (file.mimetype.startsWith('image/')) {
      uploadOptions.transformation = [
        { width: 1200, height: 800, crop: 'limit' },
        { quality: 'auto:good' },
        { fetch_format: 'auto' }
      ];
    }

    // Upload file buffer to Cloudinary
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        uploadOptions,
        (error, result) => {
          if (error) {
            reject(error);
          } else {
            resolve(result);
          }
        }
      ).end(file.buffer);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      resourceType: result.resource_type,
      format: result.format,
      size: result.bytes,
      width: result.width,
      height: result.height
    };
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    throw new ValidationError('Failed to upload file. Please try again.');
  }
});

// Upload multiple files to Cloudinary
const uploadMultipleToCloudinary = catchAsync(async (files, folder = 'donorhub', options = {}) => {
  const uploadPromises = files.map(file => uploadToCloudinary(file, folder, options));
  const results = await Promise.all(uploadPromises);
  return results;
});

// Delete file from Cloudinary
const deleteFromCloudinary = catchAsync(async (publicId, resourceType = 'image') => {
  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType
    });

    return result;
  } catch (error) {
    console.error('Cloudinary delete error:', error);
    throw new ValidationError('Failed to delete file. Please try again.');
  }
});

// Get file info from Cloudinary
const getFileInfo = catchAsync(async (publicId, resourceType = 'image') => {
  try {
    const result = await cloudinary.api.resource(publicId, {
      resource_type: resourceType
    });

    return result;
  } catch (error) {
    console.error('Cloudinary get info error:', error);
    throw new ValidationError('Failed to get file information.');
  }
});

// Generate optimized image URL
const getOptimizedImageUrl = (publicId, options = {}) => {
  const defaultOptions = {
    quality: 'auto:good',
    fetch_format: 'auto',
    crop: 'limit'
  };

  const finalOptions = { ...defaultOptions, ...options };

  return cloudinary.url(publicId, finalOptions);
};

// Generate thumbnail URL
const getThumbnailUrl = (publicId, width = 300, height = 200) => {
  return cloudinary.url(publicId, {
    width,
    height,
    crop: 'fill',
    gravity: 'auto',
    quality: 'auto:good',
    fetch_format: 'auto'
  });
};

// Upload campaign images with specific settings
const uploadCampaignImages = catchAsync(async (files) => {
  const uploadOptions = {
    folder: 'donorhub/campaigns',
    transformation: [
      { width: 1200, height: 800, crop: 'limit' },
      { quality: 'auto:good' },
      { fetch_format: 'auto' }
    ]
  };

  return await uploadMultipleToCloudinary(files, 'donorhub/campaigns', uploadOptions);
});

// Upload user avatar with specific settings
const uploadUserAvatar = catchAsync(async (file) => {
  const uploadOptions = {
    folder: 'donorhub/avatars',
    transformation: [
      { width: 400, height: 400, crop: 'fill', gravity: 'face' },
      { quality: 'auto:good' },
      { fetch_format: 'auto' }
    ],
    public_id_prefix: 'avatar'
  };

  return await uploadToCloudinary(file, 'donorhub/avatars', uploadOptions);
});

// Upload blog featured image with specific settings
const uploadBlogImage = catchAsync(async (file) => {
  const uploadOptions = {
    folder: 'donorhub/blog',
    transformation: [
      { width: 1200, height: 630, crop: 'fill' },
      { quality: 'auto:good' },
      { fetch_format: 'auto' }
    ]
  };

  return await uploadToCloudinary(file, 'donorhub/blog', uploadOptions);
});

// Validate uploaded file
const validateFile = (file, options = {}) => {
  const {
    maxSize = 5 * 1024 * 1024, // 5MB default
    allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']
  } = options;

  if (!file) {
    throw new ValidationError('No file provided');
  }

  if (file.size > maxSize) {
    throw new ValidationError(`File size exceeds maximum allowed size of ${maxSize / (1024 * 1024)}MB`);
  }

  if (!allowedTypes.includes(file.mimetype)) {
    throw new ValidationError(`Invalid file type. Allowed types: ${allowedTypes.join(', ')}`);
  }

  return true;
};

// Clean up old or unused files from Cloudinary
const cleanupUnusedFiles = catchAsync(async (folder, maxAge = 30) => {
  try {
    // Get files older than maxAge days
    const olderThan = new Date();
    olderThan.setDate(olderThan.getDate() - maxAge);

    const result = await cloudinary.api.delete_resources_by_prefix(
      folder,
      {
        resource_type: 'image',
        type: 'upload',
        max_results: 500
      }
    );

    return result;
  } catch (error) {
    console.error('Cloudinary cleanup error:', error);
    throw new ValidationError('Failed to cleanup old files.');
  }
});

// Get folder usage statistics
const getFolderStats = catchAsync(async (folder) => {
  try {
    const result = await cloudinary.api.resources_by_prefix(
      folder,
      {
        resource_type: 'image',
        type: 'upload',
        max_results: 500
      }
    );

    const stats = {
      totalFiles: result.resources.length,
      totalSize: result.resources.reduce((sum, resource) => sum + resource.bytes, 0),
      files: result.resources.map(resource => ({
        publicId: resource.public_id,
        url: resource.secure_url,
        size: resource.bytes,
        format: resource.format,
        createdAt: resource.created_at
      }))
    };

    return stats;
  } catch (error) {
    console.error('Cloudinary folder stats error:', error);
    throw new ValidationError('Failed to get folder statistics.');
  }
});

module.exports = {
  uploadImages,
  uploadSingleImage,
  uploadToCloudinary,
  uploadMultipleToCloudinary,
  deleteFromCloudinary,
  getFileInfo,
  getOptimizedImageUrl,
  getThumbnailUrl,
  uploadCampaignImages,
  uploadUserAvatar,
  uploadBlogImage,
  validateFile,
  cleanupUnusedFiles,
  getFolderStats
};