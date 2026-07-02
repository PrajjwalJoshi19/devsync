/**
 * auth.js — JWT authentication middleware.
 *
 * What this middleware does:
 *   Every protected route (anything that requires login) uses this middleware.
 *   It runs BEFORE the route handler and:
 *   1. Reads the Authorization header from the request
 *   2. Extracts and verifies the JWT token
 *   3. Looks up the user in the database
 *   4. Attaches the user to req.user
 *   5. Calls next() so the route handler can access req.user
 *
 * If any step fails, it returns a 401 error immediately.
 * The route handler never runs if authentication fails.
 *
 * Authorization header format:
 *   Authorization: Bearer eyJhbGci...
 *   The "Bearer" prefix is a convention from the OAuth 2.0 spec.
 *   It distinguishes token-based auth from other auth schemes (Basic, Digest, etc.)
 *
 * Why we look up the user in DB on every request:
 *   The JWT payload only has the user id. The DB has the current user data.
 *   If a user is deleted, their token would still be valid (tokens cannot be "revoked").
 *   By fetching from DB, we ensure the user still exists.
 *   We also get current user data (roles, etc.) not stale token data.
 *   Cost: one DB query per protected request. Acceptable.
 */

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');

/**
 * Protect middleware — verifies JWT and attaches user to req.user.
 * Use on any route that requires the user to be logged in.
 *
 * Usage in a route:
 *   router.get('/me', protect, getMe);
 *   router.post('/tasks', protect, createTask);
 *
 * @param {Object}   req  - Express request object
 * @param {Object}   res  - Express response object
 * @param {Function} next - Express next function
 */
const protect = async (req, res, next) => {
  try {
    // ── STEP 1: CHECK FOR AUTHORIZATION HEADER ─────────────────────────────
    // req.headers contains all HTTP request headers as lowercase keys.
    // 'authorization' header should be: "Bearer eyJhbGci..."
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      // No header at all, or it does not start with "Bearer "
      // Return 401 — the request is not authenticated
      return next(
        new ApiError(401, 'Access denied. Please log in to continue.')
      );
    }

    // ── STEP 2: EXTRACT THE TOKEN STRING ───────────────────────────────────
    // authHeader is "Bearer eyJhbGci..."
    // split(' ') creates ["Bearer", "eyJhbGci..."]
    // [1] takes the second element — the actual token
    const token = authHeader.split(' ')[1];

    if (!token || token === 'undefined') {
      // Header was "Bearer " with nothing after it, or literally "Bearer undefined"
      // (a common React bug when token is not yet loaded)
      return next(
        new ApiError(401, 'Token is missing. Please log in again.')
      );
    }

    // ── STEP 3: VERIFY THE TOKEN ────────────────────────────────────────────
    // jwt.verify() does three things:
    //   a) Decodes the token (Base64)
    //   b) Recomputes the signature using JWT_SECRET
    //   c) Compares with the signature in the token
    //   d) Checks the 'exp' (expiry) claim
    //
    // If signature is invalid (token tampered): throws JsonWebTokenError
    // If token is expired: throws TokenExpiredError
    // If token is malformed: throws JsonWebTokenError
    // If valid: returns the decoded payload { id: "userId...", iat: ..., exp: ... }
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtError) {
      // Handle specific JWT errors with helpful messages
      if (jwtError.name === 'TokenExpiredError') {
        return next(
          new ApiError(401, 'Your session has expired. Please log in again.')
        );
      }
      if (jwtError.name === 'JsonWebTokenError') {
        return next(
          new ApiError(401, 'Invalid token. Please log in again.')
        );
      }
      // Any other JWT error
      return next(
        new ApiError(401, 'Authentication failed. Please log in again.')
      );
    }

    // ── STEP 4: FIND THE USER IN DATABASE ──────────────────────────────────
    // decoded.id is the userId we put in the payload in generateToken()
    // We look up the current user data from DB.
    //
    // Note: We do NOT use .select('+password') here.
    // The protect middleware does not need the password — it just verifies identity.
    // The password field has select: false, so it is excluded automatically.
    const user = await User.findById(decoded.id);

    if (!user) {
      // The token is valid but the user no longer exists in the database.
      // Scenarios: user account was deleted after the token was issued.
      return next(
        new ApiError(
          401,
          'The account associated with this token no longer exists.'
        )
      );
    }

    // ── STEP 5: ATTACH USER TO REQUEST ─────────────────────────────────────
    // req is the Express request object. It persists for the entire request cycle.
    // Every subsequent middleware and route handler for THIS request can read req.user.
    //
    // This is how route handlers know who made the request:
    //   const task = await Task.create({ createdBy: req.user._id, ... })
    //   if (req.user.role !== 'admin') return next(ApiError(403, ...))
    req.user = user;

    // ── STEP 6: PROCEED ─────────────────────────────────────────────────────
    // Authentication passed. Pass control to the next middleware or route handler.
    next();
  } catch (error) {
    // Catch any unexpected errors (e.g., database connection issue during findById)
    // and pass to the global error handler
    next(error);
  }
};

module.exports = { protect };