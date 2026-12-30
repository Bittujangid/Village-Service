import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 60000, // 60s timeout to allow Render free tier backend cold-starts to wake up
});

// Request interceptor to attach admin Bearer token (session-only) without overriding explicit auth headers (e.g. Firebase ID token)
api.interceptors.request.use(
  (config) => {
    const existingAuth = config.headers?.Authorization || config.headers?.authorization;
    const isDevOtpRequest = Boolean(
      config.headers?.['X-Dev-Otp-Phone'] || config.headers?.['x-dev-otp-phone']
    );
    if (existingAuth || isDevOtpRequest) {
      return config;
    }

    // Strictly session-only: read ONLY from sessionStorage
    const token =
      sessionStorage.getItem('gramseva_token') ||
      sessionStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle 401 Unauthorized
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      sessionStorage.removeItem('gramseva_token');
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('gramseva_token_expires_at');
      sessionStorage.removeItem('adminToken');
      sessionStorage.removeItem('user');
      sessionStorage.removeItem('isAuthenticated');

      try {
        localStorage.removeItem('gramseva_token');
        localStorage.removeItem('token');
        localStorage.removeItem('gramseva_token_expires_at');
        localStorage.removeItem('adminToken');
        localStorage.removeItem('user');
        localStorage.removeItem('isAuthenticated');
      } catch {
        // ignore
      }

      // If unauthorized and currently in admin route, redirect to admin login
      if (window.location.pathname.startsWith('/admin') && window.location.pathname !== '/admin/login') {
        window.location.href = '/admin/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
