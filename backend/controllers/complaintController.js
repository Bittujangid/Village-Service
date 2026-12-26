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
    // 1. Validate and clean incoming request fields
    const validationResult = validateComplaintInput(req.body);
    if (validationResult.errorMessage) {
      return res.status(400).json({
        success: false,
        message: validationResult.errorMessage
      });
    }

    const complaintInput = validationResult.data;

    // 2. Validate mandatory GPS coordinates and calculate village distance on the server.
    //    Any client-sent distanceKm, isOutsideVillage, or status values are ignored.
    const locationResult = evaluateComplaintLocation(req.body.latitude, req.body.longitude);
    if (!locationResult.isValid) {
      return res.status(400).json({
        success: false,
        message: locationResult.errorMessage
      });
    }

    // 3. Read the Cloudinary image URL if the user uploaded a photo
    const imageUrl = extractUploadedImageUrl(req.file);

    // 4. Create a tracking ID that does not already exist in MongoDB
    const trackingId = await generateUniqueTrackingId();

    // 5. Build and save the new complaint document in MongoDB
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
      adminRemarks: DEFAULT_ADMIN_REMARKS
    });

    const savedComplaint = await newComplaint.save();

    // 6. Return the saved complaint and tracking ID to the client
    return res.status(201).json({
      success: true,
      message: 'शिकायत सफलतापूर्वक दर्ज कर ली गई है। (Complaint registered successfully)',
      trackingId: savedComplaint.trackingId,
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
      const complaints = await Complaint.find({ phone: cleanedIdentifier }).sort({ createdAt: -1 });

      if (!complaints || complaints.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'शिकायत नहीं मिली। कृपया ट्रैकिंग आईडी या फ़ोन नंबर जांचें।'
        });
      }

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

    const complaint = await Complaint.findOne({
      $or: [
        { trackingId: trackingIdPattern },
        { phone: cleanedIdentifier }
      ]
    });

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'शिकायत नहीं मिली। कृपया ट्रैकिंग आईडी या फ़ोन नंबर जांचें।'
      });
    }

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

module.exports = {
  createComplaint,
  trackComplaint,
  getPublicStats
};
