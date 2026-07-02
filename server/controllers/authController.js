/**
 * authController.js — Handles all authentication-related HTTP requests.
 *
 * Functions:
 *   register        — POST /api/v1/auth/register
 *   login           — POST /api/v1/auth/login
 *   getMe           — GET  /api/v1/auth/me
 *   googleCallback  — GET  /api/v1/auth/google/callback (after Passport auth)
 */

const User = require('../models/User');
const { generateToken } = require('../services/authService');
const ApiError = require('../utils/ApiError');

// ─── REGISTER ─────────────────────────────────────────────────────────────────

/**
 * Register a new user account with email and password.
 * Validation is done by express-validator rules in authRoutes.js.
 *
 * @route  POST /api/v1/auth/register
 * @access Public
 */
const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    // Check for duplicate email before attempting create.
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return next(
        new ApiError(409, 'This email is already registered. Please log in instead.')
      );
    }

    // User.create triggers the pre-save hook which hashes the password.
    const user = await User.create({ name, email, password });

    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      data: { user, token },
    });
  } catch (error) {
    // Handle MongoDB duplicate key error (race condition — two simultaneous registrations)
    if (error.code === 11000) {
      return next(new ApiError(409, 'This email is already registered.'));
    }
    next(error);
  }
};

// ─── LOGIN ────────────────────────────────────────────────────────────────────

/**
 * Log in with email and password. Returns JWT token.
 * Error messages are intentionally generic to prevent user enumeration.
 *
 * @route  POST /api/v1/auth/login
 * @access Public
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // .select('+password') overrides select:false for this query only.
    // We need the password hash here to verify it — nowhere else.
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

    if (!user) {
      // Generic message — do not reveal whether the email exists (user enumeration attack)
      return next(new ApiError(401, 'Invalid email or password'));
    }

    // Google OAuth users have no password — give a helpful specific error.
    if (!user.password) {
      return next(
        new ApiError(
          400,
          'This account was created with Google. Please use the "Continue with Google" option.'
        )
      );
    }

    const isPasswordCorrect = await user.comparePassword(password);
    if (!isPasswordCorrect) {
      return next(new ApiError(401, 'Invalid email or password'));
    }

    const token = generateToken(user._id);

    // Remove password from the response object.
    // Setting to undefined on the document removes it from serialization.
    // toJSON() also removes it — double protection.
    user.password = undefined;

    return res.status(200).json({
      success: true,
      data: { user, token },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET ME ───────────────────────────────────────────────────────────────────

/**
 * Return the currently authenticated user's profile.
 * The protect middleware already fetched and attached req.user.
 *
 * @route  GET /api/v1/auth/me
 * @access Private (requires JWT)
 */
const getMe = async (req, res, next) => {
  try {
    return res.status(200).json({
      success: true,
      data: { user: req.user },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GOOGLE CALLBACK ─────────────────────────────────────────────────────────

/**
 * Handles the final step of Google OAuth after Passport has:
 *   1. Received the authorization code from Google
 *   2. Exchanged it for an access token
 *   3. Fetched the user's Google profile
 *   4. Run our verify callback (in config/passport.js) to find/create the user
 *   5. Attached the user to req.user
 *
 * Our job: generate our JWT and send it to the frontend.
 *
 * How the token reaches the frontend:
 *   We cannot use res.json() here because the user's browser made a GET request
 *   (following the redirect from Google), not an Axios API call.
 *   The frontend is not listening for a JSON response on that URL.
 *   Instead, we REDIRECT the browser to the frontend with the token in the URL.
 *   React reads it from the URL query params and stores it in localStorage.
 *
 * Development vs Production:
 *   Development:  Redirect to a backend test endpoint that shows the token as JSON.
 *                 The React frontend is not running yet, so we cannot redirect there.
 *   Production:   Redirect to the React app's callback page.
 *
 * @route  GET /api/v1/auth/google/callback (called by Passport after verifying)
 * @access Public (Google redirects here — no manual JWT needed)
 */
const googleCallback = async (req, res, next) => {
  try {
    // req.user was populated by Passport's verify callback in config/passport.js.
    // It is the MongoDB user document returned by done(null, user).
    const token = generateToken(req.user._id);

    // ── DEVELOPMENT: redirect to a token display page on our own backend ──
    // Since the React frontend is not running yet, we redirect to a backend
    // endpoint that shows the token as JSON. This lets you copy the token
    // and test protected endpoints in Thunder Client.
    //
    // ── PRODUCTION: redirect to React frontend ────────────────────────────
    // The React frontend has a route /auth/callback that:
    //   1. Reads the token from window.location.search (the URL query string)
    //   2. Stores it in localStorage
    //   3. Redirects to the dashboard
    if (process.env.NODE_ENV === 'development') {
      // Redirect to our own token display endpoint (defined in server.js)
      return res.redirect(
        `http://localhost:${process.env.PORT || 5000}/api/v1/auth/token-display?token=${token}`
      );
    }

    // Production redirect to React frontend
    return res.redirect(`${process.env.CLIENT_URL}/auth/callback?token=${token}`);
  } catch (error) {
    next(error);
  }
};

module.exports = { register, login, getMe, googleCallback };