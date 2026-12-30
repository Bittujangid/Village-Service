const mongoose = require('mongoose');
const Complaint = require('../models/Complaint');
const generateTrackingId = require('../utils/generateTrackingId');
const { evaluateComplaintLocation } = require('../utils/geofence');

// Validation rules and shared constants
const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_WARD_NUMBER = 1;
const MAX_WARD_NUMBER = 20;
const MIN_DESCRIPTION_LENGTH = 10;
const TOTAL_WARDS = 7;
const DEFAULT_ADMIN_REMARKS = 'शिकायत दर्ज कर ली गई है।';
const RESOLVED_STATUS_VALUES = ['resolved', 'Resolved', 'समाधान हो गया', 'समाधान पूर्ण', 'निस्तारित', 'समाधान', 'पूर्ण'];
const CLOSED_STATUS_VALUES = [...RESOLVED_STATUS_VALUES, 'rejected', 'Rejected', 'अस्वीकृत'];
const MAX_SIMILAR_RESULTS = 5;

// Normalize a 10-digit Indian mobile number into "+91XXXXXXXXXX" format (or null if invalid)
const normalizeIndianPhone = (rawPhone) => {
  if (!rawPhone) {
    return null;
  }

  let digits = rawPhone.toString().replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }

  if (!INDIAN_PHONE_REGEX.test(digits)) {
    return null;
  }

  return {
    digits,
    formatted: `+91${digits}`
  };
};

// Validate and clean the form fields sent when creating a new complaint
const validateComplaintInput = (body) => {
  const { citizenName, phone, wardNumber, category, description, email } = body;

  // Step 1: Make sure all required fields are present
  if (!citizenName || !phone || !wardNumber || !category || !description) {
    return {
      errorMessage:
        'सभी आवश्यक विवरण भरें (All required fields must be provided: citizenName, phone, wardNumber, category, description)'
    };
  }

  // Step 2: Check for a valid 10-digit Indian mobile number (starts with 6-9)
  const cleanPhone = phone.toString().trim();
  if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
    return {
      errorMessage:
        'कृपया एक मान्य 10-अंकीय भारतीय मोबाइल नंबर दर्ज करें (Please provide a valid 10-digit Indian phone number)'
    };
  }

  // Step 3: Check that the ward number is a valid number between 1 and 20
  const parsedWard = parseInt(wardNumber, 10);
  if (isNaN(parsedWard) || parsedWard < MIN_WARD_NUMBER || parsedWard > MAX_WARD_NUMBER) {
    return {
      errorMessage: 'वार्ड नंबर 1 से 20 के बीच होना चाहिए (Ward number must be between 1 and 20)'
    };
  }

  // Step 4: Check that the complaint description is long enough
  const cleanDescription = description.trim();
  if (cleanDescription.length < MIN_DESCRIPTION_LENGTH) {
    return {
      errorMessage:
        'शिकायत का विवरण कम से कम 10 अक्षरों का होना चाहिए (Description must be at least 10 characters long)'
    };
  }

  // Step 5: Clean and validate email only if the citizen provided one (email is optional)
  let cleanEmail = '';
  if (email) {
    cleanEmail = email.toString().trim().toLowerCase();
  }

  if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
    return {
      errorMessage: 'कृपया एक मान्य ईमेल पता दर्ज करें (Please provide a valid email address)'
    };
  }

  return {
    errorMessage: null,
    data: {
      citizenName: citizenName.trim(),
      phone: cleanPhone,
      wardNumber: parsedWard,
      category: category.trim(),
      description: cleanDescription,
      email: cleanEmail
    }
  };
};

// Get the uploaded image URL returned by Multer/Cloudinary (if a photo was attached)
const extractUploadedImageUrl = (uploadedFile) => {
  if (!uploadedFile) {
    return '';
  }

  if (uploadedFile.path) {
    return uploadedFile.path;
  }

  if (uploadedFile.secure_url) {
    return uploadedFile.secure_url;
  }

  if (uploadedFile.url) {
    return uploadedFile.url;
  }

  return '';
};

// Keep generating tracking IDs until we find one not already used in MongoDB
const generateUniqueTrackingId = async () => {
  let trackingId = '';
  let isUnique = false;

  while (!isUnique) {
    trackingId = generateTrackingId();
    const existingComplaint = await Complaint.findOne({ trackingId });

    if (!existingComplaint) {
      isUnique = true;
    }
  }

  return trackingId;
};

// Escape special regex characters so user input is matched as plain text
const escapeRegexCharacters = (text) => {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Create and save a new citizen complaint with an optional uploaded photo.
 * Route:  POST /api/complaints
 * Access: Public
 */
const createComplaint = async (req, res, next) => {
  try {
    // 1. Always trust the Firebase-verified phone number (decoded.phone_number) instead of req.body.phone
    const verifiedPhoneInfo = normalizeIndianPhone(req.verifiedPhone);
    if (!verifiedPhoneInfo) {
      return res.status(400).json({
        success: false,
        message:
          'सत्यापित भारतीय 10-अंकीय मोबाइल नंबर मान्य नहीं है। / Verified phone number must be a valid 10-digit Indian mobile number.'
      });
    }

    // 2. Validate and clean incoming request fields using the verified phone number
    const validationResult = validateComplaintInput({
      ...req.body,
      phone: verifiedPhoneInfo.digits
    });
    if (validationResult.errorMessage) {
      return res.status(400).json({
        success: false,
        message: validationResult.errorMessage
      });
    }

    const complaintInput = validationResult.data;

    // 3. Validate mandatory GPS coordinates and calculate village distance on the server.
    //    Any client-sent distanceKm, isOutsideVillage, or status values are ignored.
    const locationResult = evaluateComplaintLocation(req.body.latitude, req.body.longitude);
    if (!locationResult.isValid) {
      return res.status(400).json({
        success: false,
        message: locationResult.errorMessage
      });
    }

    // 4. Read the Cloudinary image URL if the user uploaded a photo
    const imageUrl = extractUploadedImageUrl(req.file);

    // 5. Create a tracking ID that does not already exist in MongoDB
    const trackingId = await generateUniqueTrackingId();

    // 6. Check whether this verified mobile number is filing its very first complaint
    const phoneLookup = { $in: [verifiedPhoneInfo.digits, verifiedPhoneInfo.formatted] };
    const previousComplaintCount = await Complaint.countDocuments({ phone: phoneLookup });
    const isFirstComplaint = previousComplaintCount === 0;

    // 7. Build and save the new complaint document in MongoDB (submitter counts as first supporter)
    const initialSupporters = [verifiedPhoneInfo.formatted];

    const newComplaint = new Complaint({
      trackingId,
      citizenName: complaintInput.citizenName,
      phone: complaintInput.phone,
      wardNumber: complaintInput.wardNumber,
      category: complaintInput.category,
      description: complaintInput.description,
      imageUrl,
      email: complaintInput.email,
      location: locationResult.location,
      status: 'pending',
      adminRemarks: DEFAULT_ADMIN_REMARKS,
      supportCount: 1,
      supporters: initialSupporters
    });

    const savedComplaint = await newComplaint.save();

    // 7. Return the saved complaint, tracking ID, and first-complaint flag to the client
    return res.status(201).json({
      success: true,
      message: 'शिकायत सफलतापूर्वक दर्ज कर ली गई है। (Complaint registered successfully)',
      trackingId: savedComplaint.trackingId,
      isFirstComplaint,
      data: savedComplaint
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Look up complaint status by either a 10-digit phone number or a tracking ID.
 * Route:  GET /api/complaints/track/:identifier
 * Access: Public
 */
const trackComplaint = async (req, res, next) => {
  try {
    // 1. Decode URL parameter and remove "#" symbols and spaces
    let rawIdentifier = '';
    if (req.params.identifier) {
      rawIdentifier = req.params.identifier;
    }

    const decodedIdentifier = decodeURIComponent(rawIdentifier);
    const cleanedIdentifier = decodedIdentifier.replace(/#/g, '').replace(/\s+/g, '').trim();

    if (!cleanedIdentifier) {
      return res.status(400).json({
        success: false,
        message: 'कृपया ट्रैकिंग आईडी या मोबाइल नंबर प्रदान करें (Tracking ID or Phone is required)'
      });
    }

    // 2. If the user entered a 10-digit mobile number, return all matching complaints (newest first)
    const isPhoneSearch = INDIAN_PHONE_REGEX.test(cleanedIdentifier);
    if (isPhoneSearch) {
      const rawComplaints = await Complaint.find({ phone: cleanedIdentifier })
        .select('-supporters')
        .sort({ createdAt: -1 })
        .lean();

      if (!rawComplaints || rawComplaints.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'शिकायत नहीं मिली। कृपया ट्रैकिंग आईडी या फ़ोन नंबर जांचें।'
        });
      }

      const complaints = rawComplaints.map((doc) => ({
        ...doc,
        supportCount: Math.max(1, Number(doc.supportCount) || 1)
      }));

      return res.status(200).json({
        success: true,
        type: 'phone',
        count: complaints.length,
        complaints,
        data: complaints
      });
    }

    // 3. Otherwise, search by tracking ID (case-insensitive, optional leading "#") or phone
    const escapedIdentifier = escapeRegexCharacters(cleanedIdentifier);
    const trackingIdPattern = new RegExp(`^#?${escapedIdentifier}$`, 'i');

    const rawComplaint = await Complaint.findOne({
      $or: [
        { trackingId: trackingIdPattern },
        { phone: cleanedIdentifier }
      ]
    })
      .select('-supporters')
      .lean();

    if (!rawComplaint) {
      return res.status(404).json({
        success: false,
        message: 'शिकायत नहीं मिली। कृपया ट्रैकिंग आईडी या फ़ोन नंबर जांचें।'
      });
    }

    const complaint = {
      ...rawComplaint,
      supportCount: Math.max(1, Number(rawComplaint.supportCount) || 1)
    };

    return res.status(200).json({
      success: true,
      type: 'trackingId',
      trackingId: complaint.trackingId,
      complaint,
      data: complaint
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Return public summary statistics (resolved complaints, total wards, total complaints).
 * Route:  GET /api/complaints/public-stats
 * Access: Public
 */
const getPublicStats = async (req, res, next) => {
  try {
    // 1. Count complaints marked as resolved (English and Hindi status labels)
    const resolvedCount = await Complaint.countDocuments({
      status: { $in: RESOLVED_STATUS_VALUES }
    });

    // 2. Count all complaints stored in MongoDB
    const totalComplaints = await Complaint.countDocuments({});

    // 3. Send stats in the response format expected by the frontend
    return res.status(200).json({
      success: true,
      resolvedCount,
      totalWards: TOTAL_WARDS,
      totalComplaints,
      data: {
        resolvedCount,
        totalWards: TOTAL_WARDS,
        totalComplaints
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Return active (non-resolved, non-rejected) complaints in the same ward and category
 * so citizens can support an existing issue instead of creating a duplicate.
 * Route:  GET /api/complaints/similar?ward=...&category=...
 * Access: Public
 */
const getSimilarComplaints = async (req, res) => {
  try {
    const rawWard = req.query.ward || req.query.wardNumber;
    const rawCategory = req.query.category;
    const parsedWard = parseInt(rawWard, 10);
    const cleanCategory = rawCategory ? rawCategory.toString().trim() : '';

    if (isNaN(parsedWard) || parsedWard < MIN_WARD_NUMBER || parsedWard > MAX_WARD_NUMBER || !cleanCategory) {
      return res.status(400).json({
        success: false,
        message: 'वार्ड और श्रेणी दोनों आवश्यक हैं (Both valid ward and category are required)',
        count: 0,
        complaints: []
      });
    }

    const matchingDocs = await Complaint.find({
      wardNumber: parsedWard,
      category: cleanCategory,
      status: { $nin: CLOSED_STATUS_VALUES }
    })
      .select('trackingId wardNumber category description status supportCount createdAt')
      .sort({ supportCount: -1, createdAt: -1 })
      .limit(MAX_SIMILAR_RESULTS)
      .lean();

    // Safely default supportCount to 1 for older MongoDB records without the field
    const complaints = matchingDocs.map((doc) => ({
      _id: doc._id,
      trackingId: doc.trackingId,
      wardNumber: doc.wardNumber,
      category: doc.category,
      description: doc.description,
      status: doc.status,
      supportCount: Math.max(1, Number(doc.supportCount) || 1),
      createdAt: doc.createdAt
    }));

    return res.status(200).json({
      success: true,
      count: complaints.length,
      complaints
    });
  } catch (error) {
    console.warn('[getSimilarComplaints] Lookup error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'समान शिकायतों की जांच नहीं हो सकी (Could not check similar complaints)',
      count: 0,
      complaints: []
    });
  }
};

/**
 * Add a citizen's "+1 Support" vote to an existing active complaint.
 * Prevents duplicate votes from the same mobile number using atomic $addToSet and $inc.
 * Route:  POST /api/complaints/:id/support
 * Access: Public
 */
const supportComplaint = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'अमान्य शिकायत आईडी (Invalid complaint ID)'
      });
    }

    const phoneInfo = normalizeIndianPhone(req.body?.phone);
    if (!phoneInfo) {
      return res.status(400).json({
        success: false,
        message: 'कृपया 10 अंकों का वैध मोबाइल नंबर दर्ज करें (Please enter a valid 10-digit mobile number)'
      });
    }

    const existingComplaint = await Complaint.findById(id).lean();
    if (!existingComplaint) {
      return res.status(404).json({
        success: false,
        message: 'शिकायत नहीं मिली (Complaint not found)'
      });
    }

    if (CLOSED_STATUS_VALUES.includes(existingComplaint.status)) {
      return res.status(400).json({
        success: false,
        message: 'बंद या समाधान हो चुकी शिकायत का समर्थन नहीं किया जा सकता (Cannot support a closed complaint)'
      });
    }

    // Treat missing supporters/supportCount safely on older records
    const existingSupporters = Array.isArray(existingComplaint.supporters)
      ? existingComplaint.supporters
      : [];

    if (
      existingSupporters.includes(phoneInfo.formatted) ||
      existingComplaint.phone === phoneInfo.digits
    ) {
      return res.status(409).json({
        success: false,
        alreadySupported: true,
        trackingId: existingComplaint.trackingId,
        supportCount: Math.max(1, Number(existingComplaint.supportCount) || 1),
        message: 'आप पहले ही इस समस्या का समर्थन कर चुके हैं। (You have already supported this issue.)'
      });
    }

    // Initialize missing fields on older documents before running atomic $inc/$addToSet
    if (typeof existingComplaint.supportCount !== 'number' || existingComplaint.supportCount < 1) {
      await Complaint.updateOne(
        { _id: id, $or: [{ supportCount: { $exists: false } }, { supportCount: { $lt: 1 } }] },
        { $set: { supportCount: 1 } }
      );
    }

    if (!Array.isArray(existingComplaint.supporters)) {
      await Complaint.updateOne(
        { _id: id, supporters: { $exists: false } },
        { $set: { supporters: [] } }
      );
    }

    const updated = await Complaint.findOneAndUpdate(
      { _id: id, supporters: { $ne: phoneInfo.formatted } },
      {
        $addToSet: { supporters: phoneInfo.formatted },
        $inc: { supportCount: 1 }
      },
      { new: true }
    ).select('trackingId supportCount status');

    if (!updated) {
      return res.status(409).json({
        success: false,
        alreadySupported: true,
        trackingId: existingComplaint.trackingId,
        supportCount: Math.max(1, Number(existingComplaint.supportCount) || 1),
        message: 'आप पहले ही इस समस्या का समर्थन कर चुके हैं। (You have already supported this issue.)'
      });
    }

    return res.status(200).json({
      success: true,
      trackingId: updated.trackingId,
      supportCount: Math.max(1, Number(updated.supportCount) || 1),
      message: 'आपका समर्थन दर्ज कर लिया गया है! (Your support has been recorded!)'
    });
  } catch (error) {
    console.warn('[supportComplaint] Support update error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'समर्थन दर्ज करने में समस्या आई। कृपया पुनः प्रयास करें। (Failed to record support.)'
    });
  }
};

module.exports = {
  createComplaint,
  trackComplaint,
  getPublicStats,
  getSimilarComplaints,
  supportComplaint
};
