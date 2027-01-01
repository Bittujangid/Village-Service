import api from './axios';

/**
 * Submit a technical Help & Support alert to the backend.
 * Recipient email is resolved strictly on the server so no personal contact info is exposed.
 *
 * @param {object} payload
 * @param {string} payload.name
 * @param {string} payload.phone
 * @param {string} [payload.ward]
 * @param {string} payload.issueType - One of: OTP, Photo Upload, Voice Typing, Track Status, Other
 * @param {string} payload.message
 * @param {string} [payload.pagePath]
 * @param {string} [payload.userAgent]
 */
export const submitSupportAlert = async (payload) => {
  const response = await api.post('/support-alert', payload);
  return response.data;
};
