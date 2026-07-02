/**
 * api.js — Axios instance configured for the DevSync API.
 *
 * This file creates ONE shared Axios instance used by every component and page.
 * Centralizing HTTP configuration here means:
 *   - The base URL is set in one place (from .env)
 *   - JWT auth is attached automatically to every request
 *   - 401 errors (expired session) are handled globally
 *   - Components never touch localStorage or worry about auth headers
 *
 * Usage in components:
 *   import api from '../services/api';
 *   const response = await api.get('/tasks?orgId=xxx');
 *   const data = response.data.data; // our API always wraps in { success, data }
 */

import axios from 'axios';

// ─── CREATE AXIOS INSTANCE ────────────────────────────────────────────────────
// axios.create() creates a new Axios instance with preset configuration.
// This is separate from axios itself — we can have multiple instances with
// different base URLs if needed (e.g., one for our API, one for third-party).
const api = axios.create({
  // import.meta.env is Vite's way of accessing environment variables.
  // Only variables prefixed with VITE_ are accessible here — others are hidden for security.
  // In development: reads from client/.env
  // In production: Vercel injects these as build-time environment variables
  baseURL: import.meta.env.VITE_API_URL,

  headers: {
    'Content-Type': 'application/json',
    // We do NOT set Authorization here — the request interceptor does that
    // dynamically so it reads the freshest token from localStorage on every call.
  },

  timeout: 15000, // 15 seconds — if the server doesn't respond, throw an error
  // Without this, a request can hang indefinitely if the server is down.
});

// ─── REQUEST INTERCEPTOR ──────────────────────────────────────────────────────
// Runs before EVERY request made with this api instance.
// The first argument is the success handler (config → config).
// The second argument is the error handler (for interceptor errors, not HTTP errors).
api.interceptors.request.use(
  (config) => {
    // Read the JWT token from localStorage on every request.
    // We read it here (not at import time) so it always reflects the current token —
    // even if the user just logged in after the module was first loaded.
    const token = localStorage.getItem('token');

    if (token) {
      // Attach the Bearer token to the Authorization header.
      // config.headers is the headers object for this specific request.
      // We set Authorization here so every request is authenticated.
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Must return config — if we forget, the request is cancelled.
    return config;
  },
  (error) => {
    // This runs if there's an error SETTING UP the request (rare).
    // Not a server error — an error before the request is even sent.
    return Promise.reject(error);
  }
);

// ─── RESPONSE INTERCEPTOR ────────────────────────────────────────────────────
// Runs after EVERY response (or error) received from the server.
// First argument: handles successful responses (2xx status codes).
// Second argument: handles error responses (4xx, 5xx, network errors).
api.interceptors.response.use(
  // Success handler: pass the response through unchanged.
  // Components receive the full Axios response object.
  // They access data via: response.data.data (our API format: { success, data })
  (response) => response,

  // Error handler: runs for any response outside 2xx range, or network failures.
  (error) => {
    // error.response exists when the server responded with an error status.
    // error.response is undefined for network errors (server unreachable).
    if (error.response?.status === 401) {
      // 401 Unauthorized: token is missing, invalid, or expired.
      // Clear all authentication data and redirect to login.
      // We do NOT use React Router's navigate() here because this file is not
      // a React component — it's a plain JavaScript module outside the component tree.
      // window.location.href triggers a full page navigation.
      localStorage.removeItem('token');

      // Only redirect if we're not already on the login page.
      // Without this check: login page API errors could create an infinite redirect loop.
      if (!window.location.pathname.includes('/login') &&
          !window.location.pathname.includes('/register') &&
          !window.location.pathname.includes('/auth/callback')) {
        window.location.href = '/login';
      }
    }

    // Re-throw the error so individual catch blocks in components can handle it.
    // If we did NOT re-throw: every failed request would silently succeed,
    // components would never know an error occurred.
    return Promise.reject(error);
  }
);

export default api;