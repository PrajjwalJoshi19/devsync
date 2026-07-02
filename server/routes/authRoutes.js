/**
 * authRoutes.js — Route definitions for /api/v1/auth/*
 *
 * Routes:
 *   POST /register          — create account with email/password
 *   POST /login             — login with email/password, get JWT
 *   GET  /me                — get own profile (requires JWT)
 *   GET  /google            — initiate Google OAuth flow
 *   GET  /google/callback   — Google redirects here after user approves
 *
 * Mounted at /api/v1/auth in server.js, so full paths are:
 *   POST /api/v1/auth/register
 *   POST /api/v1/auth/login
 *   GET  /api/v1/auth/me
 *   GET  /api/v1/auth/google
 *   GET  /api/v1/auth/google/callback
 */

const express = require('express');
const { body } = require('express-validator');
const passport = require('passport');
// We import passport here to use passport.authenticate() in the Google routes.
// passport was configured in config/passport.js and initialized in server.js.

const router = express.Router();

const { register, login, getMe, googleCallback } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');

// ─── VALIDATION RULES ─────────────────────────────────────────────────────────

const registerRules = [
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2 }).withMessage('Name must be at least 2 characters long')
    .isLength({ max: 50 }).withMessage('Name cannot exceed 50 characters'),

  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email address'),

  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
];

const loginRules = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email address'),

  body('password')
    .notEmpty().withMessage('Password is required'),
];

// ─── EMAIL/PASSWORD ROUTES ────────────────────────────────────────────────────

router.post('/register', registerRules, validate, register);
router.post('/login', loginRules, validate, login);
router.get('/me', protect, getMe);

// ─── GOOGLE OAUTH ROUTES ──────────────────────────────────────────────────────

/**
 * GET /api/v1/auth/google
 *
 * Initiates the OAuth flow. When the user hits this URL:
 *   1. passport.authenticate builds the Google authorization URL
 *   2. Express sends a 302 redirect to that Google URL
 *   3. The browser follows the redirect and the user sees Google's consent screen
 *
 * scope: what Google profile data we request access to.
 *   'profile' → name, profile picture URL, Google account ID
 *   'email'   → email address
 *   This is the minimum needed. We do not request calendar, drive, etc.
 *   Google shows the user exactly what data we are requesting.
 */
router.get(
  '/google',
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    // scope tells Google what to include in the profile
    // The user sees these scopes on the consent screen
  })
);

/**
 * GET /api/v1/auth/google/callback
 *
 * Google redirects the user here AFTER they approve (or deny) on Google's consent screen.
 * The URL contains: ?code=AUTHORIZATION_CODE&state=CSRF_TOKEN
 *
 * passport.authenticate here does the heavy lifting:
 *   1. Reads the code and state from the query params
 *   2. Verifies the state matches what was stored (CSRF protection)
 *   3. Exchanges the code for an access token (server-to-server call to Google)
 *   4. Uses the access token to fetch the user's profile from Google
 *   5. Calls our verify callback in config/passport.js with the profile
 *   6. Our verify callback finds/creates the user and calls done(null, user)
 *   7. Passport puts the user on req.user and calls next()
 *   8. Our googleCallback controller runs
 *
 * failureRedirect: if any step above fails (user denied, bad state, etc.),
 *   redirect the browser to this URL. We go to login with an error message.
 *
 * session: false: after the OAuth callback is done, do NOT write the user
 *   to the session. We are done with the session now. JWT handles everything after.
 */
router.get(
  '/google/callback',
  passport.authenticate('google', {
    failureRedirect: `${process.env.CLIENT_URL || 'http://localhost:5173'}/login?error=google_auth_failed`,
    session: false,
    // session: false here tells Passport: "after you put the user on req.user,
    // do NOT serialize them into the session. We are taking over with JWT now."
    // The session was only needed for state CSRF verification during the handshake.
    // From this point on, JWT is the only auth mechanism.
  }),
  googleCallback
  // googleCallback generates our JWT and redirects the browser to the frontend.
);

module.exports = router;