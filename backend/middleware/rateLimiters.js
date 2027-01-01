const { rateLimit } = require('express-rate-limit');

/**
 * Shared rate-limiting middleware for the Gram Panchayat Sahari API.
 * Uses express-rate-limit with standard RateLimit-* headers enabled
 * and legacy X-RateLimit-* headers disabled.
 */

// Helper to build a consistent JSON 429 response body
const createLimitMessage = (messageHi, messageEn) => ({
  success: false,
  status: 429,
  message: `${messageHi} / ${messageEn}`,
});

// 1. General API limiter: 200 requests per 1 minute per IP
// Protects read routes and general /api/* endpoints from traffic spikes
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: createLimitMessage(
    'बहुत अधिक अनुरोध प्राप्त हुए हैं। कृपया 1 मिनट बाद पुनः प्रयास करें।',
    'Too many requests. Please try again after 1 minute.'
  ),
});

// 2. Complaint submission limiter: 30 requests per 15 minutes per IP
// Prevents spam floods on POST complaint creation without blocking shared rural/hotspot/CGNAT IPs
const complaintLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: createLimitMessage(
    'आपने कुछ ही समय में बहुत अधिक शिकायतें दर्ज की हैं। कृपया 15 मिनट बाद पुनः प्रयास करें।',
    'Too many complaints submitted from this network. Please try again after 15 minutes.'
  ),
});

// 3. Auth limiter: 5 failed/repeated requests per 15 minutes per IP
// Protects Admin login and password-reset routes from brute-force attempts without penalizing successful logins
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: createLimitMessage(
    'बहुत अधिक लॉगिन प्रयास किए गए हैं। सुरक्षा के लिए कृपया 15 मिनट बाद पुनः प्रयास करें।',
    'Too many authentication attempts. For security, please try again after 15 minutes.'
  ),
});

// 4. AI limiter: 10 requests per 1 minute per IP
// Ready to attach to AI endpoints (e.g., Voice-to-Complaint, Draft Reply, description generation)
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: createLimitMessage(
    'AI सेवा के बहुत अधिक अनुरोध किए गए हैं। कृपया 1 मिनट बाद पुनः प्रयास करें।',
    'Too many AI requests. Please try again after 1 minute.'
  ),
});

// 5. Support alert limiter: 5 requests per 15 minutes per IP
// Prevents spam floods on the technical Help & Support email alert endpoint
const supportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: createLimitMessage(
    'आपने कुछ ही समय में बहुत अधिक सहायता अनुरोध भेजे हैं। कृपया 15 मिनट बाद पुनः प्रयास करें।',
    'Too many support requests sent from this network. Please try again after 15 minutes.'
  ),
});

module.exports = {
  generalLimiter,
  complaintLimiter,
  authLimiter,
  aiLimiter,
  supportLimiter,
};
