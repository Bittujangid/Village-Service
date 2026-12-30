const express = require('express');
const router = express.Router();
const complaintController = require('../controllers/complaintController');
const { parseVoiceComplaint } = require('../controllers/voiceComplaintController');
const upload = require('../middleware/upload');
const verifyFirebaseToken = require('../middleware/verifyFirebaseToken');
const { complaintLimiter, aiLimiter } = require('../middleware/rateLimiters');

// @route   POST /api/complaints/parse-voice
// @desc    Extract structured complaint fields from spoken Hindi/Hinglish text using Gemini AI
// @access  Public (protected by aiLimiter)
router.post('/parse-voice', aiLimiter, parseVoiceComplaint);

// @route   POST /api/complaints
// @desc    Submit a new complaint with optional image (requires verified Firebase Phone Auth token)
// @access  Private (Firebase Phone OTP)
router.post(
  '/',
  complaintLimiter,
  verifyFirebaseToken,
  upload.single('image'),
  complaintController.createComplaint
);

// @route   GET /api/complaints/public-stats
// @desc    Get public statistics (resolved count, total wards, total complaints)
// @access  Public
router.get('/public-stats', complaintController.getPublicStats);

// @route   GET /api/complaints/similar
// @desc    Find active complaints in the same ward and category to prevent duplicates
// @access  Public
router.get('/similar', complaintController.getSimilarComplaints);

// @route   POST /api/complaints/:id/support
// @desc    Add a "+1 Support" vote from a citizen mobile number to an existing complaint
// @access  Public
router.post('/:id/support', complaintController.supportComplaint);

// @route   GET /api/complaints/track/:identifier
// @desc    Track complaint status by tracking ID or phone number
// @access  Public
router.get('/track/:identifier', complaintController.trackComplaint);

module.exports = router;
