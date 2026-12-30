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

/**
 * Middleware to verify a Firebase Phone Auth ID Token sent in `Authorization: Bearer <idToken>`.
 * Attaches `req.firebaseUser` (decoded token) and `req.verifiedPhone` (`decoded.phone_number`).
 */
const verifyFirebaseToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message:
          'शिकायत दर्ज करने के लिए मोबाइल OTP सत्यापन अनिवार्य है। / Mobile OTP verification token is required to submit a complaint.'
      });
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken) {
      return res.status(401).json({
        success: false,
        message:
          'अमान्य सत्यापन टोकन। कृपया दोबारा OTP सत्यापित करें। / Invalid verification token. Please verify OTP again.'
      });
    }

    const app = getFirebaseAdminApp();
    if (!app) {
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
      return res.status(401).json({
        success: false,
        message:
          'इस टोकन में सत्यापित मोबाइल नंबर नहीं मिला। कृपया मोबाइल OTP से सत्यापित करें। / Verified phone number not found in token. Please verify with mobile OTP.'
      });
    }

    req.firebaseUser = decoded;
    req.verifiedPhone = decoded.phone_number;
    return next();
  } catch (error) {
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
