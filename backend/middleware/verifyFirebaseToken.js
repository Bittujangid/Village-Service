const { initializeApp, getApps, getApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

// Initialize Firebase Admin SDK lazily once using environment variables
const getFirebaseAdminApp = () => {
  if (getApps().length > 0) {
    return getApp();
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !rawPrivateKey) {
    return null;
  }

  // Handle escaped "\n" newlines (and accidental wrapping quotes) from .env / Render dashboard
  const privateKey = rawPrivateKey
    .replace(/^["']|["']$/g, '')
    .replace(/\\n/g, '\n');

  return initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey
    })
  });
};

const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;

// Normalize a 10-digit or +91 Indian phone number into "+91XXXXXXXXXX" (or null if invalid)
const normalizeVerifiedPhone = (rawPhone) => {
  if (!rawPhone) {
    return null;
  }

  let digits = String(rawPhone).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }

  if (!INDIAN_PHONE_REGEX.test(digits)) {
    return null;
  }

  return `+91${digits}`;
};

// When ALLOW_DEV_OTP=true, allow a valid phone from X-Dev-Otp-Phone header (pre-Multer) or req.body.phone
const tryDevOtpFallback = (req, res, next) => {
  if (process.env.ALLOW_DEV_OTP !== 'true') {
    return false;
  }

  const rawPhone = req.headers['x-dev-otp-phone'] || req.body?.phone;
  const normalizedPhone = normalizeVerifiedPhone(rawPhone);
  if (!normalizedPhone) {
    return false;
  }

  req.verifiedPhone = normalizedPhone;
  req.isDevOtp = true;
  next();
  return true;
};

/**
 * Middleware to verify a Firebase Phone Auth ID Token sent in `Authorization: Bearer <idToken>`.
 * Attaches `req.firebaseUser` (decoded token) and `req.verifiedPhone` (`decoded.phone_number`).
 * When `ALLOW_DEV_OTP=true`, falls back to a validated phone number in `X-Dev-Otp-Phone` / `req.body.phone`.
 */
const verifyFirebaseToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const hasBearerToken = authHeader.startsWith('Bearer ') && authHeader.slice('Bearer '.length).trim();

    if (!hasBearerToken) {
      if (tryDevOtpFallback(req, res, next)) {
        return;
      }

      return res.status(401).json({
        success: false,
        message:
          'शिकायत दर्ज करने के लिए मोबाइल OTP सत्यापन अनिवार्य है। / Mobile OTP verification token is required to submit a complaint.'
      });
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    const app = getFirebaseAdminApp();
    if (!app) {
      if (tryDevOtpFallback(req, res, next)) {
        return;
      }

      console.error(
        '[verifyFirebaseToken] Missing FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, or FIREBASE_PRIVATE_KEY'
      );
      return res.status(503).json({
        success: false,
        message:
          'सर्वर OTP सत्यापन सेवा कॉन्फ़िगर नहीं है। कृपया बाद में पुनः प्रयास करें। / Server OTP verification service is not configured.'
      });
    }

    const decoded = await getAuth(app).verifyIdToken(idToken);
    if (!decoded || !decoded.phone_number) {
      if (tryDevOtpFallback(req, res, next)) {
        return;
      }

      return res.status(401).json({
        success: false,
        message:
          'इस टोकन में सत्यापित मोबाइल नंबर नहीं मिला। कृपया मोबाइल OTP से सत्यापित करें। / Verified phone number not found in token. Please verify with mobile OTP.'
      });
    }

    req.firebaseUser = decoded;
    req.verifiedPhone = decoded.phone_number;
    req.isDevOtp = false;
    return next();
  } catch (error) {
    if (tryDevOtpFallback(req, res, next)) {
      return;
    }

    console.warn('[verifyFirebaseToken] Token verification failed:', error?.code || error?.message);

    if (error && error.code === 'auth/id-token-expired') {
      return res.status(401).json({
        success: false,
        message:
          'OTP सत्यापन सत्र समाप्त हो गया है। कृपया पुनः OTP सत्यापित करें। / OTP verification session expired. Please verify your mobile number again.'
      });
    }

    return res.status(401).json({
      success: false,
      message:
        'मोबाइल सत्यापन टोकन अमान्य है। कृपया दोबारा OTP सत्यापित करें। / Invalid mobile verification token. Please verify OTP again.'
    });
  }
};

module.exports = verifyFirebaseToken;
