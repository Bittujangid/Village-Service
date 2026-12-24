const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const Admin = require('../models/Admin');
const Complaint = require('../models/Complaint');
const {
  sendEmail,
  generateResetPasswordEmailHtml,
  generateResolutionEmailHtml
} = require('../utils/sendEmail');
const { recordFailedAttempt, resetFailedAttempts } = require('../middleware/loginLimiter');

// Authentication, lockout, and password-reset constants
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 15;
const LOCK_DURATION_MS = LOCK_DURATION_MINUTES * 60 * 1000;
const PIN_REGEX = /^\d{6}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_JWT_SECRET = 'gramseva_jwt_secure_secret_key_2026_village_governance';
const JWT_EXPIRES_IN = '8h';
const JWT_EXPIRES_IN_SECONDS = 28800; // 8 hours
const AUTH_COOKIE_MAX_AGE_MS = 8 * 60 * 60 * 1000; // 8 hours
const RESET_TOKEN_BYTES = 32;
const RESET_TOKEN_EXPIRE_MINUTES = 15;
const RESET_TOKEN_EXPIRE_MS = RESET_TOKEN_EXPIRE_MINUTES * 60 * 1000;
const MIN_PASSWORD_LENGTH = 6;
const PASSWORD_SALT_ROUNDS = 12;
const DEFAULT_FRONTEND_URL = 'http://localhost:5173';
const LOCKED_ACCOUNT_MESSAGE =
  'सुरक्षा कारणों से लॉगिन 15 मिनट के लिए लॉक कर दिया गया है। कृपया 15 मिनट बाद पुनः प्रयास करें। (Too many failed attempts. Account locked for 15 minutes.)';

// Complaint status and ward analytics constants
const STATUS_PENDING = 'Pending';
const STATUS_IN_PROGRESS = 'In Progress';
const STATUS_RESOLVED = 'Resolved';
const STATUS_REJECTED = 'Rejected';
const IN_PROGRESS_ALIASES = ['in-progress', 'in_progress', 'in progress'];
const TOTAL_WARDS = 7;
const DEFAULT_CATEGORY = 'अन्य';
const EMPTY_CATEGORY_LABEL = 'कोई नहीं';
const DEFAULT_AVG_RESOLUTION_DAYS = 2.4;
const PANCHAYAT_NAME = 'ग्राम पंचायत सहरी';
const MS_PER_DAY = 1000 * 60 * 60 * 24;

// Convert supported English or Hindi status labels into a standard status name (or null)
const normalizeComplaintStatus = (rawStatus) => {
  if (!rawStatus) {
    return null;
  }

  const lower = rawStatus.trim().toLowerCase();

  if (lower === 'pending' || rawStatus === 'लंबित' || lower === 'लंबित') {
    return STATUS_PENDING;
  }

  if (
    IN_PROGRESS_ALIASES.includes(lower) ||
    rawStatus === 'प्रगति पर' ||
    lower === 'प्रगति पर'
  ) {
    return STATUS_IN_PROGRESS;
  }

  if (
    lower === 'resolved' ||
    rawStatus === 'समाधान पूर्ण' ||
    lower === 'समाधान पूर्ण' ||
    rawStatus === 'निस्तारित' ||
    lower === 'निस्तारित'
  ) {
    return STATUS_RESOLVED;
  }

  if (lower === 'rejected' || rawStatus === 'अस्वीकृत' || lower === 'अस्वीकृत') {
    return STATUS_REJECTED;
  }

  return null;
};

// Check whether a lowercased status string counts as resolved in ward analytics
const isResolvedStatus = (lowerStatus) => {
  return (
    lowerStatus === 'resolved' ||
    lowerStatus === 'समाधान पूर्ण' ||
    lowerStatus === 'निस्तारित' ||
    lowerStatus === 'समाधान'
  );
};

// Increment failed login counters and lock the admin account after too many failures
const recordAdminLoginFailure = async (admin, req) => {
  admin.loginAttempts = (admin.loginAttempts || 0) + 1;
  const failResult = recordFailedAttempt(req);

  if (admin.loginAttempts >= MAX_LOGIN_ATTEMPTS || failResult.isLocked) {
    admin.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
    await admin.save();
    return { isLocked: true, remainingAttempts: 0 };
  }

  await admin.save();
  const remainingAttempts = Math.max(0, MAX_LOGIN_ATTEMPTS - admin.loginAttempts);
  return { isLocked: false, remainingAttempts };
};

// Sign a JWT for the authenticated admin and attach it as an httpOnly cookie
const issueAuthTokenAndCookie = (admin, res) => {
  const secret = process.env.JWT_SECRET || DEFAULT_JWT_SECRET;
  const token = jwt.sign(
    {
      id: admin._id,
      username: admin.username,
      role: admin.role
    },
    secret,
    { expiresIn: JWT_EXPIRES_IN }
  );

  const isProduction = process.env.NODE_ENV === 'production';
  let sameSitePolicy = 'lax';
  if (isProduction) {
    sameSitePolicy = 'strict';
  }

  res.cookie('token', token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: sameSitePolicy,
    maxAge: AUTH_COOKIE_MAX_AGE_MS
  });

  return token;
};

// Build the MongoDB filter object from admin list query parameters
const buildComplaintFilter = (query) => {
  const { status, wardNumber, ward, search } = query;
  const queryFilter = {};

  // Filter by status (supports English and Hindi aliases)
  if (status && status.trim()) {
    const normalizedStatus = normalizeComplaintStatus(status);
    if (normalizedStatus) {
      queryFilter.status = normalizedStatus;
    } else {
      queryFilter.status = status;
    }
  }

  // Filter by ward number (accepts either "wardNumber" or "ward")
  const wardValue = wardNumber || ward;
  if (wardValue) {
    const parsedWard = parseInt(wardValue, 10);
    if (!isNaN(parsedWard)) {
      queryFilter.wardNumber = parsedWard;
    }
  }

  // Optional search across tracking ID, citizen name, or phone number
  if (search && search.trim()) {
    const searchRegex = new RegExp(search.trim(), 'i');
    queryFilter.$or = [
      { trackingId: searchRegex },
      { citizenName: searchRegex },
      { phone: searchRegex }
    ];
  }

  return queryFilter;
};

// Send the complaint resolution email in the background so API responses never wait or fail
const sendResolutionEmailInBackground = (complaint) => {
  if (!complaint.email || !EMAIL_REGEX.test(complaint.email)) {
    return;
  }

  setImmediate(async () => {
    try {
      let remarksText = '—';
      if (complaint.adminRemarks) {
        remarksText = complaint.adminRemarks;
      }

      const html = generateResolutionEmailHtml({
        citizenName: complaint.citizenName,
        trackingId: complaint.trackingId,
        category: complaint.category,
        wardNumber: complaint.wardNumber,
        adminRemarks: complaint.adminRemarks,
        resolvedAt: complaint.updatedAt
      });

      await sendEmail({
        to: complaint.email,
        subject: `शिकायत निस्तारण सूचना - #${complaint.trackingId} | ग्राम पंचायत सहरी`,
        html,
        text: `नमस्ते ${complaint.citizenName},\n\nआपकी शिकायत #${complaint.trackingId} (${complaint.category}, वार्ड ${complaint.wardNumber}) का निस्तारण कर दिया गया है।\n\nटिप्पणी: ${remarksText}\n\nग्राम पंचायत सहरी`
      });
    } catch (emailErr) {
      console.warn('[updateComplaintStatus] Resolution email failed (non-critical):', emailErr.message);
    }
  });
};

// Hash a password-reset token with SHA-256 before storing or querying MongoDB
const hashResetToken = (rawToken) => {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
};

// Mask the middle of an email address for safe display (e.g. ad***@gramseva.in)
const maskEmailAddress = (email) => {
  return email.replace(/(.{2})(.*)(?=@)/, (_, firstTwo, rest) => {
    return firstTwo + '*'.repeat(Math.max(1, rest.length));
  });
};

// Initialize empty per-ward complaint counters for wards 1 through TOTAL_WARDS
const createEmptyWardMap = () => {
  const wardMap = {};

  for (let wardNum = 1; wardNum <= TOTAL_WARDS; wardNum++) {
    wardMap[wardNum] = {
      wardNumber: wardNum,
      totalComplaints: 0,
      pending: 0,
      inProgress: 0,
      resolved: 0,
      rejected: 0,
      categoryCounts: {}
    };
  }

  return wardMap;
};

// Calculate the weighted severity score for a ward based on open complaints
const calculateSeverityScore = (total, pending, inProgress) => {
  if (total <= 0) {
    return 0;
  }

  const rawScore = ((pending * 2) + (inProgress * 1.5)) / total;
  return parseFloat(rawScore.toFixed(2));
};

// Find the most frequent complaint category in a ward (or a fallback label)
const findTopCategory = (categoryCounts) => {
  let topCategory = EMPTY_CATEGORY_LABEL;
  let maxCategoryCount = 0;

  for (const [category, count] of Object.entries(categoryCounts)) {
    if (count > maxCategoryCount) {
      maxCategoryCount = count;
      topCategory = category;
    }
  }

  return topCategory;
};

// Decide whether the candidate ward should replace the current highest-priority critical ward
const shouldReplaceCriticalWard = (
  wardMap,
  currentCriticalWard,
  highestSeverityScore,
  candidateSeverity,
  candidateOpenCount
) => {
  if (candidateOpenCount <= 0) {
    return false;
  }

  if (candidateSeverity > highestSeverityScore) {
    return true;
  }

  if (candidateSeverity === highestSeverityScore) {
    const currentCritical = wardMap[currentCriticalWard];
    if (!currentCritical) {
      return false;
    }
    const currentOpenCount = currentCritical.pending + currentCritical.inProgress;
    return candidateOpenCount > currentOpenCount;
  }

  return false;
};

/**
 * Authenticate an admin using username, password, and a 6-digit Security PIN.
 * Route:  POST /api/admin/login
 * Access: Public
 */
const login = async (req, res, next) => {
  try {
    const { username, password, pin } = req.body;

    // 1. Ensure username and password were provided
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'कृपया उपयोगकर्ता नाम और पासवर्ड दोनों दर्ज करें (Username and password are required)'
      });
    }

    // 2. Look up the admin account by normalized username
    const cleanUsername = username.trim().toLowerCase();
    const admin = await Admin.findOne({ username: cleanUsername });

    if (!admin) {
      const failResult = recordFailedAttempt(req);
      if (failResult.isLocked) {
        return res.status(429).json({
          success: false,
          message: LOCKED_ACCOUNT_MESSAGE,
          locked: true,
          remainingMinutes: LOCK_DURATION_MINUTES
        });
      }

      return res.status(401).json({
        success: false,
        message: `अमान्य क्रेडेंशियल्स: उपयोगकर्ता नाम या पासवर्ड गलत है (${failResult.remainingAttempts} प्रयास शेष) (Invalid username or password)`
      });
    }

    // 3. Reject login if this admin account is currently locked in MongoDB
    if (admin.isLocked()) {
      const remainingMinutes = Math.max(1, Math.ceil((admin.lockUntil.getTime() - Date.now()) / 60000));
      return res.status(429).json({
        success: false,
        message: `सुरक्षा कारणों से लॉगिन 15 मिनट के लिए लॉक कर दिया गया है। कृपया ${remainingMinutes} मिनट बाद पुनः प्रयास करें। (Account locked for 15 minutes.)`,
        locked: true,
        remainingMinutes
      });
    }

    // 4. Step 1 of 2FA: verify password
    const isPasswordMatch = await admin.comparePassword(password);
    if (!isPasswordMatch) {
      const failureResult = await recordAdminLoginFailure(admin, req);
      if (failureResult.isLocked) {
        return res.status(429).json({
          success: false,
          message: LOCKED_ACCOUNT_MESSAGE,
          locked: true,
          remainingMinutes: LOCK_DURATION_MINUTES
        });
      }

      return res.status(401).json({
        success: false,
        message: `अमान्य क्रेडेंशियल्स: उपयोगकर्ता नाम या पासवर्ड गलत है (${failureResult.remainingAttempts} प्रयास शेष) (Invalid username or password - ${failureResult.remainingAttempts} attempts remaining)`
      });
    }

    // 5. If no PIN was supplied yet, tell the frontend to prompt for the 6-digit Security PIN
    if (pin === undefined || pin === null || pin === '') {
      return res.status(200).json({
        success: true,
        requirePin: true,
        message: 'क्रेडेंशियल्स सत्यापित। कृपया 6-अंकीय सुरक्षा पिन दर्ज करें (Credentials verified. Please enter 6-digit Security PIN)',
        user: {
          id: admin._id,
          username: admin.username
        }
      });
    }

    // 6. Step 2 of 2FA: verify the 6-digit Security PIN format and hash
    const cleanPin = pin.toString().trim();
    let isPinMatch = false;
    if (PIN_REGEX.test(cleanPin)) {
      isPinMatch = await admin.comparePin(cleanPin);
    }

    if (!isPinMatch) {
      const failureResult = await recordAdminLoginFailure(admin, req);
      if (failureResult.isLocked) {
        return res.status(429).json({
          success: false,
          message: LOCKED_ACCOUNT_MESSAGE,
          locked: true,
          remainingMinutes: LOCK_DURATION_MINUTES
        });
      }

      return res.status(401).json({
        success: false,
        message: `अमान्य सुरक्षा पिन (${failureResult.remainingAttempts} प्रयास शेष) (Invalid Security PIN - ${failureResult.remainingAttempts} attempts remaining)`
      });
    }

    // 7. Reset failed login counters after successful 2FA login
    admin.loginAttempts = 0;
    admin.lockUntil = null;
    await admin.save();
    resetFailedAttempts(req);

    // 8. Issue JWT token, set httpOnly cookie, and return login response
    const token = issueAuthTokenAndCookie(admin, res);

    return res.status(200).json({
      success: true,
      message: 'सफलतापूर्वक लॉगिन किया गया (Login successful)',
      token,
      expiresIn: JWT_EXPIRES_IN_SECONDS,
      admin: {
        id: admin._id,
        username: admin.username,
        role: admin.role
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Return a paginated, filtered list of complaints for the admin dashboard.
 * Route:  GET /api/admin/complaints
 * Access: Private (Admin)
 */
const getComplaints = async (req, res, next) => {
  try {
    // 1. Parse pagination parameters (default page 1, limit 10)
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, parseInt(req.query.limit, 10) || 10);

    // 2. Build MongoDB query filter from status, ward, and search parameters
    const queryFilter = buildComplaintFilter(req.query);

    // 3. Count matching complaints and fetch the requested page (newest first)
    const total = await Complaint.countDocuments(queryFilter);
    const totalPages = Math.ceil(total / limit) || 1;
    const complaints = await Complaint.find(queryFilter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    // 4. Return list along with pagination metadata
    return res.status(200).json({
      success: true,
      total,
      complaints,
      data: complaints,
      pagination: {
        total,
        page,
        limit,
        totalPages
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update a complaint's status and admin remarks, and email the citizen when newly resolved.
 * Route:  PATCH /api/admin/complaints/:id/status
 * Access: Private (Admin)
 */
const updateComplaintStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, adminRemarks } = req.body;

    // 1. Validate and normalize the requested status (if provided)
    let normalizedStatus = status;
    if (status) {
      normalizedStatus = normalizeComplaintStatus(status);
      if (!normalizedStatus) {
        return res.status(400).json({
          success: false,
          message: 'अमान्य स्थिति। मान्य स्थितियां: Pending, In Progress, Resolved, Rejected'
        });
      }
    }

    // 2. Find the complaint in MongoDB
    const complaint = await Complaint.findById(id);
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'शिकायत नहीं मिली (Complaint not found)'
      });
    }

    // 3. Rejections require a non-empty reason in adminRemarks
    const nextStatus = normalizedStatus || complaint.status;
    const nextRemarks =
      adminRemarks !== undefined
        ? adminRemarks.trim()
        : (complaint.adminRemarks || '').trim();

    if (nextStatus === STATUS_REJECTED && !nextRemarks) {
      return res.status(400).json({
        success: false,
        message: 'अस्वीकृति का कारण लिखें / Please provide a reason for rejection'
      });
    }

    // 4. Save the previous status so we only send the email when newly marked Resolved
    const previousStatus = complaint.status;

    if (normalizedStatus) {
      complaint.status = normalizedStatus;
    }

    if (adminRemarks !== undefined) {
      complaint.adminRemarks = nextRemarks;
    }

    // 5. Save updated complaint to MongoDB
    const updatedComplaint = await complaint.save();

    // 6. Trigger Brevo/SMTP resolution email alert non-blockingly
    if (normalizedStatus === STATUS_RESOLVED && previousStatus !== STATUS_RESOLVED) {
      sendResolutionEmailInBackground(updatedComplaint);
    }

    return res.status(200).json({
      success: true,
      message: 'शिकायत की स्थिति सफलतापूर्वक अपडेट की गई (Complaint status updated successfully)',
      data: updatedComplaint
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Return total, pending, in-progress, and resolved complaint counts for the admin dashboard.
 * Route:  GET /api/admin/stats
 * Access: Private (Admin)
 */
const getDashboardStats = async (req, res, next) => {
  try {
    // 1. Fetch total complaint count and counts grouped by lowercased status
    const total = await Complaint.countDocuments();
    const statusGroups = await Complaint.aggregate([
      {
        $group: {
          _id: { $toLower: '$status' },
          count: { $sum: 1 }
        }
      }
    ]);

    // 2. Combine English and Hindi status labels into dashboard totals
    let pending = 0;
    let inProgress = 0;
    let resolved = 0;
    let rejected = 0;

    for (const group of statusGroups) {
      const normalizedStatus = normalizeComplaintStatus(group._id || '');
      if (normalizedStatus === STATUS_PENDING) {
        pending += group.count;
      } else if (normalizedStatus === STATUS_IN_PROGRESS) {
        inProgress += group.count;
      } else if (normalizedStatus === STATUS_RESOLVED) {
        resolved += group.count;
      } else if (normalizedStatus === STATUS_REJECTED) {
        rejected += group.count;
      }
    }

    const result = {
      total,
      pending,
      inProgress,
      resolved,
      rejected
    };

    // 3. Return stats in the format expected by the admin dashboard
    return res.status(200).json({
      success: true,
      ...result,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Generate a time-limited password reset token and email the reset link to the admin.
 * Route:  POST /api/admin/forgot-password
 * Access: Public
 */
const forgotPassword = async (req, res, next) => {
  try {
    // 1. Read username or email identifier from the request body
    const rawIdentifier = req.body.emailOrUsername || req.body.username || req.body.email;
    if (!rawIdentifier || !rawIdentifier.trim()) {
      return res.status(400).json({
        success: false,
        message: 'कृपया अपना पंजीकृत उपयोगकर्ता नाम (Username) या ईमेल दर्ज करें'
      });
    }

    const identifier = rawIdentifier.trim().toLowerCase();

    // 2. Find matching admin account and ensure it has an email address
    const admin = await Admin.findOne({
      $or: [{ username: identifier }, { email: identifier }]
    });

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: 'इस विवरण से कोई अधिकृत एडमिन खाता नहीं मिला (No authorized admin account found)'
      });
    }

    if (!admin.email) {
      return res.status(400).json({
        success: false,
        message: 'इस एडमिन खाते से कोई ईमेल पता संलग्न नहीं है। कृपया तकनीकी सहायता से संपर्क करें।'
      });
    }

    // 3. Create a random reset token, hash it for storage, and set a 15-minute expiry
    const rawToken = crypto.randomBytes(RESET_TOKEN_BYTES).toString('hex');
    const hashedToken = hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRE_MS);

    // Update the raw collection directly so mongoose hooks do not alter existing fields
    await Admin.collection.updateOne(
      { _id: admin._id },
      {
        $set: {
          resetPasswordToken: hashedToken,
          resetPasswordExpires: expiresAt,
          updatedAt: new Date()
        }
      }
    );

    // 4. Build the password reset link and email content
    const frontendUrl = process.env.FRONTEND_URL || DEFAULT_FRONTEND_URL;
    const cleanFrontendUrl = frontendUrl.replace(/\/$/, '');
    const resetUrl = `${cleanFrontendUrl}/admin/reset-password/${rawToken}`;

    const emailHtml = generateResetPasswordEmailHtml({
      resetUrl,
      username: admin.username,
      expireMinutes: RESET_TOKEN_EXPIRE_MINUTES
    });

    // 5. Send the reset email through the configured Brevo/SMTP service
    await sendEmail({
      to: admin.email,
      subject: 'ग्राम पंचायत सहरी पोर्टल - पासवर्ड रीसेट अनुरोध (Password Reset Request)',
      html: emailHtml,
      text: `नमस्ते ${admin.username},\n\nग्राम पंचायत सहरी प्रशासन पोर्टल खाते के लिए पासवर्ड रीसेट अनुरोध प्राप्त हुआ है।\nपासवर्ड रीसेट करने के लिए नीचे दिए गए लिंक पर जाएं:\n${resetUrl}\n\nयह लिंक ${RESET_TOKEN_EXPIRE_MINUTES} मिनट तक ही मान्य है।\nयदि आपने यह अनुरोध नहीं किया था, तो इसे अनदेखा करें।`
    });

    // 6. Mask the email address before returning confirmation to the client
    const maskedEmail = maskEmailAddress(admin.email);

    return res.status(200).json({
      success: true,
      message: `पासवर्ड रीसेट लिंक आपके पंजीकृत ईमेल (${maskedEmail}) पर भेज दिया गया है।`,
      email: maskedEmail
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Verify a password reset token and update the admin's password in MongoDB.
 * Route:  POST /api/admin/reset-password/:token
 * Access: Public
 */
const resetPassword = async (req, res, next) => {
  try {
    // 1. Validate the URL token and new password fields
    const rawToken = req.params.token;
    if (!rawToken || !rawToken.trim()) {
      return res.status(400).json({
        success: false,
        message: 'अमान्य रीसेट टोकन (Invalid reset token)'
      });
    }

    const { password, confirmPassword } = req.body;

    if (!password || password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        success: false,
        message: 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए (Password must be at least 6 characters)'
      });
    }

    if (confirmPassword && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'दोनों पासवर्ड मेल नहीं खाते हैं (Passwords do not match)'
      });
    }

    // 2. Hash the token and find an admin with a matching, unexpired reset request
    const hashedToken = hashResetToken(rawToken.trim());
    const admin = await Admin.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() }
    });

    if (!admin) {
      return res.status(400).json({
        success: false,
        message: 'रीसेट लिंक अमान्य या समाप्त (expired) हो चुका है। कृपया दोबारा अनुरोध करें।'
      });
    }

    // 3. Hash the new password with bcrypt
    const salt = await bcrypt.genSalt(PASSWORD_SALT_ROUNDS);
    const hashedPassword = await bcrypt.hash(password, salt);

    // 4. Save the new password and clear the reset token fields
    await Admin.collection.updateOne(
      { _id: admin._id },
      {
        $set: {
          password: hashedPassword,
          resetPasswordToken: null,
          resetPasswordExpires: null,
          updatedAt: new Date()
        }
      }
    );

    return res.status(200).json({
      success: true,
      message: 'पासवर्ड सफलतापूर्वक बदल दिया गया है। अब आप नए पासवर्ड के साथ लॉगिन कर सकते हैं।'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Compute ward-by-ward complaint analytics, category breakdown, and resolution metrics.
 * Route:  GET /api/admin/analytics/ward-insights
 * Access: Private (Admin)
 */
const getWardAnalytics = async (req, res, next) => {
  try {
    // 1. Load all complaints from MongoDB as plain JavaScript objects
    const allComplaints = await Complaint.find({}).lean();

    const wardMap = createEmptyWardMap();
    const overallCategoryCounts = {};
    let totalAllComplaints = 0;
    let totalResolvedAll = 0;
    let totalResolutionDaysAll = 0;
    let resolvedCountWithDates = 0;

    // 2. Tally overall and per-ward status and category counts
    for (const complaint of allComplaints) {
      totalAllComplaints++;
      const wardNumber = Number(complaint.wardNumber);
      const lowerStatus = (complaint.status || '').toLowerCase().trim();
      const category = (complaint.category || DEFAULT_CATEGORY).trim();

      overallCategoryCounts[category] = (overallCategoryCounts[category] || 0) + 1;

      const resolved = isResolvedStatus(lowerStatus);
      if (resolved) {
        totalResolvedAll++;
        if (
          complaint.createdAt &&
          complaint.updatedAt &&
          new Date(complaint.updatedAt) > new Date(complaint.createdAt)
        ) {
          const daysToResolve =
            (new Date(complaint.updatedAt) - new Date(complaint.createdAt)) / MS_PER_DAY;
          totalResolutionDaysAll += daysToResolve;
          resolvedCountWithDates++;
        }
      }

      if (wardNumber >= 1 && wardNumber <= TOTAL_WARDS) {
        const targetWard = wardMap[wardNumber];
        targetWard.totalComplaints++;

        const normalizedStatus = normalizeComplaintStatus(lowerStatus);
        if (resolved) {
          targetWard.resolved++;
        } else if (normalizedStatus === STATUS_PENDING) {
          targetWard.pending++;
        } else if (normalizedStatus === STATUS_IN_PROGRESS) {
          targetWard.inProgress++;
        } else if (lowerStatus === 'rejected' || lowerStatus === 'अस्वीकृत') {
          targetWard.rejected++;
        } else {
          targetWard.pending++;
        }

        targetWard.categoryCounts[category] = (targetWard.categoryCounts[category] || 0) + 1;
      }
    }

    // 3. Build per-ward summary cards and determine the most critical ward
    let highestSeverityScore = -1;
    let criticalWard = 1;
    const wardBreakdown = [];

    for (let wardNumber = 1; wardNumber <= TOTAL_WARDS; wardNumber++) {
      const wardData = wardMap[wardNumber];
      const total = wardData.totalComplaints;
      const pending = wardData.pending;
      const inProgress = wardData.inProgress;
      const resolved = wardData.resolved;
      const rejected = wardData.rejected;
      const openCount = pending + inProgress;

      const severityScore = calculateSeverityScore(total, pending, inProgress);
      const topCategory = findTopCategory(wardData.categoryCounts);

      let resolutionRate = 100;
      if (total > 0) {
        resolutionRate = Math.round((resolved / total) * 100);
      }

      if (
        shouldReplaceCriticalWard(
          wardMap,
          criticalWard,
          highestSeverityScore,
          severityScore,
          openCount
        )
      ) {
        highestSeverityScore = severityScore;
        criticalWard = wardNumber;
      }

      wardBreakdown.push({
        wardNumber,
        totalComplaints: total,
        pending,
        inProgress,
        resolved,
        rejected,
        openCount,
        resolutionRate,
        severityScore,
        topCategory
      });
    }

    // 4. Build sorted overall category distribution
    const categoryDistribution = Object.entries(overallCategoryCounts)
      .map(([category, count]) => {
        let percentage = 0;
        if (totalAllComplaints > 0) {
          percentage = Math.round((count / totalAllComplaints) * 100);
        }
        return { category, count, percentage };
      })
      .sort((a, b) => b.count - a.count);

    // 5. Calculate overall resolution rate and average days to resolve
    let overallResolutionRate = 0;
    if (totalAllComplaints > 0) {
      overallResolutionRate = Math.round((totalResolvedAll / totalAllComplaints) * 100);
    }

    let averageResolutionDays = DEFAULT_AVG_RESOLUTION_DAYS;
    if (resolvedCountWithDates > 0) {
      averageResolutionDays = parseFloat(
        (totalResolutionDaysAll / resolvedCountWithDates).toFixed(1)
      );
    }

    return res.status(200).json({
      success: true,
      data: {
        wardBreakdown,
        categoryDistribution,
        resolutionMetrics: {
          overallResolutionRate,
          averageResolutionDays,
          totalAllComplaints,
          totalResolvedAll
        },
        criticalWard,
        panchayatName: PANCHAYAT_NAME,
        totalWards: TOTAL_WARDS,
        generatedAt: new Date()
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  login,
  getComplaints,
  updateComplaintStatus,
  getDashboardStats,
  forgotPassword,
  resetPassword,
  getWardAnalytics
};
