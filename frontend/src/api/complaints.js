import api from './axios';

/**
 * Submit a citizen grievance/complaint (supports multipart with optional image)
 * @param {FormData|object} formData
 * @param {string|null} [idToken] - Verified Firebase Phone Auth ID token
 * @param {string} [devOtpPhone] - 10-digit phone sent only when VITE_ALLOW_DEV_OTP === 'true'
 * @returns {Promise}
 */
export const submitComplaint = async (formData, idToken, devOtpPhone) => {
  const isFormData = formData instanceof FormData;
  const allowDevOtp = import.meta.env.VITE_ALLOW_DEV_OTP === 'true';
  const headers = {};

  if (isFormData) {
    headers['Content-Type'] = 'multipart/form-data';
  }

  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  } else if (allowDevOtp && devOtpPhone) {
    headers['X-Dev-Otp-Phone'] = String(devOtpPhone).trim();
  }

  const config = Object.keys(headers).length > 0 ? { headers } : undefined;
  const response = await api.post('/complaints', formData, config);
  return response.data;
};

/**
 * Track a complaint by tracking ID (e.g. GR-AB12) or 10-digit mobile number
 * @param {string} identifier
 * @returns {Promise}
 */
export const trackComplaint = async (identifier) => {
  const cleanId = String(identifier).trim();
  const response = await api.get(`/complaints/track/${encodeURIComponent(cleanId)}`);
  return response.data;
};

/**
 * Fetch public stats for homepage (resolved count, total wards, total complaints)
 * @returns {Promise}
 */
export const getPublicStats = async () => {
  const response = await api.get('/complaints/public-stats');
  return response.data;
};

/**
 * Find active (non-resolved, non-rejected) complaints in the same ward and category
 * so citizens can add "+1 Support" instead of submitting a duplicate complaint.
 * @param {number|string} ward
 * @param {string} category
 * @returns {Promise}
 */
export const getSimilarComplaints = async (ward, category) => {
  const response = await api.get('/complaints/similar', {
    params: { ward, category },
  });
  return response.data;
};

/**
 * Add a citizen's "+1 Support" vote to an existing active complaint
 * @param {string} complaintId
 * @param {string} phone - 10-digit Indian mobile number
 * @returns {Promise}
 */
export const supportComplaint = async (complaintId, phone) => {
  const response = await api.post(`/complaints/${encodeURIComponent(complaintId)}/support`, {
    phone,
  });
  return response.data;
};

/**
 * Parse a spoken Hindi/Hinglish complaint transcript via Gemini AI into form fields
 * @param {string} transcript
 * @param {string} language - 'hi' | 'en'
 * @returns {Promise<{ success: boolean, data: { name: string, ward: string, category: string, description: string } }>}
 */
export const parseVoiceComplaint = async (transcript, language = 'hi') => {
  const response = await api.post('/complaints/parse-voice', {
    transcript,
    language,
  });
  return response.data;
};
