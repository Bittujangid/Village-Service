const express = require('express');
const router = express.Router();
const { createSupportAlert } = require('../controllers/supportController');
const { supportLimiter } = require('../middleware/rateLimiters');

// POST /api/support-alert — Rate-limited technical Help & Support alert endpoint
router.post('/', supportLimiter, createSupportAlert);

module.exports = router;
