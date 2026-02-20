// client/src/services/apiInstance.js
import axios from 'axios';
import toast from 'react-hot-toast';

/**
 * API base - prefer VITE_API_BASE_URL in .env (eg. VITE_API_BASE_URL=http://localhost:5000)
 * Note: Vite exposes env vars prefixed with VITE_ to the client.
 */
const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/+$/, '');

const DEFAULT_TIMEOUT = 20000;
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 400; // base delay for retry backoff

const api = axios.create({
  baseURL: `${API_BASE}/api`,
  withCredentials: true, // keep true only if server uses cookies (and CORS allows credentials)
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  timeout: DEFAULT_TIMEOUT,
});

/**
 * Programmatic token helpers (useful when logging out or using a refresh flow)
 * Exported as a named export below.
 */
const setAuthToken = (token) => {
  if (token) {
    localStorage.setItem('token', token);
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    localStorage.removeItem('token');
    delete api.defaults.headers.common.Authorization;
  }
};

// attach token from localStorage before each request (fallback for direct localStorage changes)
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token') || window?.APP_TOKEN || null;
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    // set a short cache-control for Dev if you want fresh results; remove in prod
    //config.headers['Cache-Control'] = config.headers['Cache-Control'] || 'no-cache';
    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Simple retry logic for network errors / timeouts (not for HTTP 4xx/5xx)
 */
api.interceptors.response.use(
  (resp) => resp,
  async (err) => {
    const config = err?.config;
    const status = err?.response?.status;

    // If 401 -> show toast (you may implement auto-logout or refresh token here)
    if (status === 401) {
      console.warn('API 401 - unauthorized', err.response?.data);
      toast.error('Session expired or unauthorized. Please login again.');
      return Promise.reject(err);
    }

    // retry only for network errors / timeouts (no response) or 502/503/504
    const shouldRetry =
      (!err.response && config) ||
      [502, 503, 504].includes(status);

    if (shouldRetry && config && !config.__isRetryRequest) {
      config.__isRetryRequest = true;
      config.__retryCount = config.__retryCount || 0;

      if (config.__retryCount >= MAX_RETRIES) {
        return Promise.reject(err);
      }

      config.__retryCount += 1;
      const delay = RETRY_DELAY_MS * Math.pow(2, config.__retryCount - 1);
      await new Promise((r) => setTimeout(r, delay));
      return api(config);
    }

    // show friendly error for network failure
    if (!err.response) {
      toast.error('Network or server unavailable. Check your connection or server status.');
    }

    return Promise.reject(err);
  }
);

export default api;
export { setAuthToken };
