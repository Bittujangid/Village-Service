const crypto = require('crypto');
const { sendEmail, formatIstTimestamp, generateSupportAlertEmailHtml } = require('../utils/sendEmail');

const ALLOWED_ISSUE_TYPES = ['OTP', 'Photo Upload', 'Voice Typing', 'Track Status', 'Other'];
const TICKET_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// Generate a short, human-readable ticket ID like HELP-A7K2
const generateTicketId = () => {
  const bytes = crypto.randomBytes(4);
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += TICKET_ALPHABET[bytes[i] % TICKET_ALPHABET.length];
  }
  return `HELP-${suffix}`;
};

// Validate and normalize a required 10-digit Indian mobile number
const normalizeRequiredPhone = (rawPhone) => {
  if (typeof rawPhone !== 'string') return { valid: false, value: '' };
  const trimmed = rawPhone.trim();
  if (!trimmed) return { valid: false, value: '' };

  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length === 10 && /^[6-9]/.test(digitsOnly)) {
    return { valid: true, value: digitsOnly };
  }
  if (digitsOnly.length === 12 && digitsOnly.startsWith('91') && /^[6-9]/.test(digitsOnly.slice(2))) {
    return { valid: true, value: digitsOnly.slice(2) };
  }
  return { valid: false, value: '' };
};

/**
 * POST /api/support-alert
 * Receives a technical issue report from the public Help & Support modal
 * and forwards an HTML alert email to the configured support inbox.
 */
const createSupportAlert = async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const ward = typeof body.ward === 'string' || typeof body.ward === 'number'
      ? String(body.ward).trim().slice(0, 40)
      : '';
    const issueType = typeof body.issueType === 'string' ? body.issueType.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const pagePath = typeof body.pagePath === 'string' ? body.pagePath.trim().slice(0, 300) : '';
    const rawUserAgent = typeof body.userAgent === 'string' && body.userAgent.trim()
      ? body.userAgent.trim()
      : (req.get('user-agent') || '');
    const userAgent = rawUserAgent.slice(0, 500);

    // Validate issue type
    if (!ALLOWED_ISSUE_TYPES.includes(issueType)) {
      return res.status(400).json({
        success: false,
        message: 'कृपया सही समस्या प्रकार चुनें। / Please select a valid issue type.',
      });
    }

    // Validate required message
    if (message.length < 5) {
      return res.status(400).json({
        success: false,
        message: 'कृपया अपनी तकनीकी समस्या का संक्षिप्त विवरण लिखें (कम से कम 5 अक्षर)। / Please describe the issue (at least 5 characters).',
      });
    }
    if (message.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'संदेश 2000 अक्षरों से कम होना चाहिए। / Message must be 2000 characters or fewer.',
      });
    }

    // Validate required name
    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'कृपया अपना नाम दर्ज करें। / Please enter your name.',
      });
    }

    // Validate required 10-digit Indian phone number
    const phoneCheck = normalizeRequiredPhone(body.phone);
    if (!phoneCheck.valid) {
      return res.status(400).json({
        success: false,
        message: 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें। / Please enter a valid 10-digit mobile number.',
      });
    }

    // Resolve recipient strictly on the server (never exposed in API response or frontend)
    const recipientEmail = (
      process.env.SUPPORT_ALERT_EMAIL ||
      process.env.ADMIN_EMAIL ||
      process.env.EMAIL_USER ||
      ''
    ).trim();

    if (!recipientEmail) {
      console.error('[supportController] No SUPPORT_ALERT_EMAIL, ADMIN_EMAIL, or EMAIL_USER configured.');
      return res.status(503).json({
        success: false,
        message: 'सहायता ईमेल सेवा अभी उपलब्ध नहीं है। कृपया बाद में पुनः प्रयास करें। / Support alert service is temporarily unavailable. Please try again later.',
      });
    }

    const ticketId = generateTicketId();
    const submittedAt = new Date();
    const istTime = formatIstTimestamp(submittedAt);

    const html = generateSupportAlertEmailHtml({
      ticketId,
      name,
      phone: phoneCheck.value,
      ward,
      issueType,
      message,
      pagePath,
      userAgent,
      submittedAt,
    });

    const text = [
      `GramSeva Technical Support Alert`,
      `Ticket ID: #${ticketId}`,
      `Time: ${istTime}`,
      `Issue Type: ${issueType}`,
      `Name: ${name || 'Not provided'}`,
      `Phone: ${phoneCheck.value || 'Not provided'}`,
      `Ward: ${ward || 'Not provided'}`,
      ``,
      `Message:`,
      message,
      ``,
      `Page Path: ${pagePath || 'Not provided'}`,
      `Browser/Device: ${userAgent || 'Not provided'}`,
    ].join('\n');

    await sendEmail({
      to: recipientEmail,
      subject: `[GramSeva Help #${ticketId}] ${issueType} Issue Report`,
      html,
      text,
    });

    return res.status(200).json({
      success: true,
      ticketId,
    });
  } catch (error) {
    console.error('[supportController] Failed to process support alert:', error.message);
    return res.status(500).json({
      success: false,
      message: 'तकनीकी समस्या रिपोर्ट भेजने में त्रुटि हुई। कृपया कुछ समय बाद पुनः प्रयास करें। / Unable to submit your report right now. Please try again later.',
    });
  }
};

module.exports = {
  createSupportAlert,
  ALLOWED_ISSUE_TYPES,
};
