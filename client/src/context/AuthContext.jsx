/**
 * AuthContext.jsx — Global authentication state for the entire React application.
 *
 * What this file provides to every component in the app:
 *   user    — the current user object (null if not logged in)
 *   loading — true while we're checking if a session exists (prevents flash)
 *   login   — function to call after successful login/register
 *   logout  — function to call when the user logs out
 *
 * How authentication state persists across page refreshes:
 *   The JWT token is stored in localStorage (persists across refreshes).
 *   On mount, AuthProvider reads the token and calls /auth/me to get user data.
 *   If the token is valid → user is set, they see the app.
 *   If the token is invalid/expired → localStorage is cleared, they see login page.
 *
 * The 'loading' state:
 *   Initially true. While true, ProtectedRoute shows a spinner instead of
 *   redirecting to /login. This prevents a "flash of redirect" where logged-in
 *   users briefly see the login page before the auth check completes.
 */

import { createContext, useContext, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

// ─── CREATE CONTEXT ───────────────────────────────────────────────────────────
// createContext(defaultValue) creates a Context object.
// The default value is only used when a component reads context WITHOUT a Provider
// above it in the tree — should never happen in our app, but null is a safe default.
export const AuthContext = createContext(null);

// ─── PROVIDER COMPONENT ───────────────────────────────────────────────────────

/**
 * AuthProvider — wraps the entire app and provides authentication state.
 * Must be placed above BrowserRouter in main.jsx so navigate() works everywhere.
 *
 * @param {React.ReactNode} children - The component tree to wrap
 */
export const AuthProvider = ({ children }) => {
  // user: null = not logged in | User object = logged in
  const [user, setUser] = useState(null);

  // loading: true while checking localStorage and calling /auth/me.
  // ProtectedRoute shows a spinner while loading === true.
  // This prevents the brief "flash to login" that logged-in users would otherwise see.
  const [loading, setLoading] = useState(true);

  // ─── ON MOUNT: CHECK EXISTING SESSION ────────────────────────────────────
  // This effect runs once when the app first loads.
  // It checks localStorage for a JWT and validates it by calling /auth/me.
  useEffect(() => {
    const initializeAuth = async () => {
      const token = localStorage.getItem('token');

      if (!token) {
        // No token in localStorage — user is definitely not logged in.
        // Set loading to false immediately so the app can render.
        setLoading(false);
        return;
      }

      try {
        // Token exists. Validate it by calling the protected /auth/me endpoint.
        // The request interceptor in api.js automatically attaches the token.
        // If the token is valid: server returns the user object.
        // If the token is expired/invalid: server returns 401, interceptor clears storage.
        const response = await api.get('/auth/me');

        // response.data is the Axios response body.
        // Our API format: { success: true, data: { user: {...} } }
        setUser(response.data.data.user);
      } catch (error) {
        // Token is invalid (expired, tampered, user deleted).
        // The 401 interceptor in api.js already cleared localStorage.
        // Just make sure user is null.
        localStorage.removeItem('token');
        setUser(null);
      } finally {
        // Always set loading to false — whether auth succeeded or failed.
        // This allows the app to render.
        setLoading(false);
      }
    };

    initializeAuth();
  }, []); // Empty array: runs once on mount only

  // ─── LOGIN FUNCTION ───────────────────────────────────────────────────────
  /**
   * Called after successful email/password login or OAuth callback.
   * Saves the token to localStorage and updates user state.
   *
   * @param {Object} userData  - User object returned from the API
   * @param {string} token     - JWT token to store in localStorage
   */
  const login = (userData, token) => {
    // Store token so it persists across page refreshes.
    // The request interceptor reads this on every API call.
    localStorage.setItem('token', token);

    // Update React state to reflect the logged-in user.
    // This triggers re-renders in any component reading user from context.
    setUser(userData);
  };

  // ─── LOGOUT FUNCTION ─────────────────────────────────────────────────────
  /**
   * Clears all authentication data and redirects to login page.
   * Called from the user menu or when a 401 response is received.
   */
  const logout = () => {
    // Remove the token — the interceptor will no longer attach it to requests.
    localStorage.removeItem('token');

    // Clear user state — ProtectedRoute will now redirect to /login.
    setUser(null);

    // Redirect to login page.
    // We use window.location.href instead of navigate() because:
    // 1. This function may be called from the Axios interceptor (not a React component)
    // 2. A full navigation clears any cached component state cleanly
    window.location.href = '/login';
  };

  // ─── CONTEXT VALUE ────────────────────────────────────────────────────────
  // The value prop on Provider is what all consumers receive when they call useContext.
  // We memoize it to prevent unnecessary re-renders if the provider re-renders
  // for unrelated reasons (though at this level it rarely matters).
  const contextValue = {
    user,     // null | { _id, name, email, avatar, ... }
    loading,  // boolean: true while checking session on mount
    login,    // (userData, token) => void
    logout,   // () => void
  };

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

// ─── CUSTOM HOOK ──────────────────────────────────────────────────────────────
/**
 * useAuth — convenience hook to access AuthContext.
 *
 * Usage:
 *   const { user, loading, login, logout } = useAuth();
 *
 * Better than useContext(AuthContext) everywhere because:
 *   - Shorter import (one import instead of two)
 *   - Enforces usage inside AuthProvider (throws a helpful error if not)
 *
 * @returns {{ user, loading, login, logout }}
 */
export const useAuth = () => {
  const context = useContext(AuthContext);

  // If context is null, it means useAuth was called outside of AuthProvider.
  // This is a programming error — throw immediately with a helpful message.
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>. Check your component tree.');
  }

  return context;
};