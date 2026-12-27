const express = require('express');
const router = express.Router();
const multer = require('multer');
const { generateDescription } = require('../controllers/aiController');
const { aiLimiter } = require('../middleware/rateLimiters');

const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

// Accept only JPEG, PNG, and WebP images for Vision AI
const imageFileFilter = (req, file, cb) => {
  if (ALLOWED_IMAGE_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error(
      'केवल JPG, PNG या WEBP इमेज फाइलें ही स्वीकार्य हैं। (Only JPG, PNG, and WebP images are allowed.)'
    );
    err.statusCode = 400;
    cb(err, false);
  }
};

// Memory storage for optional multipart file uploads (up to 5MB, strict MIME allowlist)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: imageFileFilter
});

/**
 * @route   POST /api/ai/generate-description
 * @desc    Generate complaint description using Vision AI from uploaded image, ward, category
 * @access  Public (protected by aiLimiter)
 */
router.post('/generate-description', aiLimiter, upload.single('image'), generateDescription);

module.exports = router;
