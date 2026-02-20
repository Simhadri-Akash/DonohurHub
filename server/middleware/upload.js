const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const path = require('path');
const { ValidationError } = require('./errorHandler');

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// File type validators
const imageFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new ValidationError('Only JPEG, JPG, PNG, GIF, and WebP images are allowed'), false);
  }
};

const documentFilter = (req, file, cb) => {
  const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new ValidationError('Only PDF and Word documents are allowed'), false);
  }
};

// Cloudinary storage for images
const imageStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'donorhub/images',
    allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
    transformation: [
      { width: 1200, height: 800, crop: 'limit', quality: 'auto' },
      { fetch_format: 'auto' }
    ]
  }
});

// Cloudinary storage for documents
const documentStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'donorhub/documents',
    resource_type: 'raw',
    allowed_formats: ['pdf', 'doc', 'docx']
  }
});

// Memory storage for processing before upload to Cloudinary
const memoryStorage = multer.memoryStorage();

// Upload configurations
const uploadSingleImage = (fieldName, maxSize = 5 * 1024 * 1024) => {
  return multer({
    storage: imageStorage,
    limits: {
      fileSize: maxSize,
      files: 1
    },
    fileFilter: imageFilter
  }).single(fieldName);
};

const uploadMultipleImages = (fieldName, maxFiles = 5, maxSize = 5 * 1024 * 1024) => {
  return multer({
    storage: imageStorage,
    limits: {
      fileSize: maxSize,
      files: maxFiles
    },
    fileFilter: imageFilter
  }).array(fieldName, maxFiles);
};

const uploadSingleDocument = (fieldName, maxSize = 10 * 1024 * 1024) => {
  return multer({
    storage: documentStorage,
    limits: {
      fileSize: maxSize,
      files: 1
    },
    fileFilter: documentFilter
  }).single(fieldName);
};

const uploadMultipleDocuments = (fieldName, maxFiles = 3, maxSize = 10 * 1024 * 1024) => {
  return multer({
    storage: documentStorage,
    limits: {
      fileSize: maxSize,
      files: maxFiles
    },
    fileFilter: documentFilter
  }).array(fieldName, maxFiles);
};

// Upload to memory for validation and Cloudinary processing
const uploadToMemory = (fieldName, maxFiles = 1, maxSize = 5 * 1024 * 1024, allowedTypes = 'image') => {
  const filter = allowedTypes === 'document' ? documentFilter : imageFilter;

  return multer({
    storage: memoryStorage,
    limits: {
      fileSize: maxSize,
      files: maxFiles
    },
    fileFilter: filter
  }).array(fieldName, maxFiles);
};

// Process uploaded images to Cloudinary with custom options
const processImages = async (files, options = {}) => {
  try {
    const uploadPromises = files.map(file => {
      return new Promise((resolve, reject) => {
        cloudinary.uploader.upload_stream({
          folder: options.folder || 'donorhub/images',
          resource_type: 'auto',
          transformation: options.transformation || [
            { width: 1200, height: 800, crop: 'limit', quality: 'auto' },
            { fetch_format: 'auto' }
          ],
          public_id: options.publicId || undefined,
          overwrite: options.overwrite !== false
        }, (error, result) => {
          if (error) {
            reject(error);
          } else {
            resolve({
              url: result.secure_url,
              publicId: result.public_id,
              width: result.width,
              height: result.height,
              format: result.format,
              size: result.bytes
            });
          }
        }).end(file.buffer);
      });
    });

    const results = await Promise.all(uploadPromises);
    return results;
  } catch (error) {
    throw new Error(`Image upload failed: ${error.message}`);
  }
};

// Process uploaded documents to Cloudinary
const processDocuments = async (files, options = {}) => {
  try {
    const uploadPromises = files.map(file => {
      return new Promise((resolve, reject) => {
        cloudinary.uploader.upload_stream({
          folder: options.folder || 'donorhub/documents',
          resource_type: 'raw',
          public_id: options.publicId || undefined,
          overwrite: options.overwrite !== false
        }, (error, result) => {
          if (error) {
            reject(error);
          } else {
            resolve({
              url: result.secure_url,
              publicId: result.public_id,
              format: result.format,
              size: result.bytes,
              resourceType: result.resource_type
            });
          }
        }).end(file.buffer);
      });
    });

    const results = await Promise.all(uploadPromises);
    return results;
  } catch (error) {
    throw new Error(`Document upload failed: ${error.message}`);
  }
};

// Delete files from Cloudinary
const deleteFromCloudinary = async (publicIds, resourceType = 'image') => {
  try {
    const deletePromises = publicIds.map(publicId => {
      return cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
        invalidate: true
      });
    });

    const results = await Promise.all(deletePromises);
    return results;
  } catch (error) {
    throw new Error(`File deletion failed: ${error.message}`);
  }
};

// Get file metadata
const getFileInfo = (file) => {
  return {
    fieldname: file.fieldname,
    originalname: file.originalname,
    encoding: file.encoding,
    mimetype: file.mimetype,
    size: file.size,
    extension: path.extname(file.originalname).toLowerCase()
  };
};

// Validate uploaded files
const validateUploadedFiles = (files, options = {}) => {
  const {
    maxFiles = 1,
    maxSize = 5 * 1024 * 1024,
    allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']
  } = options;

  const errors = [];

  if (!files || files.length === 0) {
    errors.push('No files uploaded');
    return { isValid: false, errors };
  }

  if (files.length > maxFiles) {
    errors.push(`Maximum ${maxFiles} files allowed`);
  }

  files.forEach((file, index) => {
    if (file.size > maxSize) {
      errors.push(`File ${index + 1} size exceeds maximum allowed size`);
    }

    if (!allowedTypes.includes(file.mimetype)) {
      errors.push(`File ${index + 1} type not allowed`);
    }
  });

  return {
    isValid: errors.length === 0,
    errors
  };
};

// Middleware to handle file upload errors
const handleUploadError = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return next(new ValidationError('File size too large'));
    } else if (error.code === 'LIMIT_FILE_COUNT') {
      return next(new ValidationError('Too many files uploaded'));
    } else if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return next(new ValidationError('Unexpected file field'));
    } else if (error.code === 'LIMIT_PART_COUNT') {
      return next(new ValidationError('Too many parts'));
    } else if (error.code === 'LIMIT_FIELD_KEY') {
      return next(new ValidationError('Field name too long'));
    } else if (error.code === 'LIMIT_FIELD_VALUE') {
      return next(new ValidationError('Field value too long'));
    } else if (error.code === 'LIMIT_FIELD_COUNT') {
      return next(new ValidationError('Too many fields'));
    }
  }

  next(error);
};

// Specialized upload middleware for different use cases

// Profile picture upload
const uploadProfilePicture = uploadSingleImage('profilePicture', 2 * 1024 * 1024);

// Campaign images upload
const uploadCampaignImages = uploadMultipleImages('images', 5, 5 * 1024 * 1024);

// Campaign main image upload
const uploadCampaignMainImage = uploadSingleImage('mainImage', 5 * 1024 * 1024);

// Blog featured image upload
const uploadBlogImage = uploadSingleImage('featuredImage', 5 * 1024 * 1024);

// Document upload for verification
const uploadVerificationDocument = uploadSingleDocument('document', 10 * 1024 * 1024);
// -----------------------------
// Helper: normalize req.files
// ensures each uploaded file has a .path (public URL) and .publicId
// Works for multer-storage-cloudinary results and for processed results
// -----------------------------
const normalizeUploadedFilesToReq = (req) => {
  if (!req || !req.files) return;
  if (!Array.isArray(req.files)) return;

  req.files = req.files.map((f) => {
    // muler-storage-cloudinary often returns: { path, filename, originalname, mimetype, ... }
    // cloudinary.uploader.upload_stream returns result with secure_url & public_id
    // some middleware returns file.secure_url or file.url
    const file = { ...f };

    // prefer secure_url, then url, then path
    file.path = file.secure_url || file.url || file.path || file.location || null;

    // Cloudinary public id could be in public_id or publicId
    file.publicId = file.public_id || file.publicId || file.key || null;

    // fallback: if multer stored local file and path is local FS path,
    // you may want to convert to an accessible URL in production. Keep as-is for now.
    return file;
  });
};

module.exports = {
  // Storage configurations
  imageStorage,
  documentStorage,
  memoryStorage,

  // Upload middleware
  uploadSingleImage,
  uploadMultipleImages,
  uploadSingleDocument,
  uploadMultipleDocuments,
  uploadToMemory,

  // Processing functions
  processImages,
  processDocuments,
  deleteFromCloudinary,

  // Utility functions
  getFileInfo,
  validateUploadedFiles,
  handleUploadError,

  // Specialized upload middleware
  uploadProfilePicture,
  uploadCampaignImages,
  uploadCampaignMainImage,
  uploadBlogImage,
  uploadVerificationDocument,

  // Cloudinary instance (for advanced usage)
  cloudinary

};