/**
 * errorHandler.js — Global error handling middleware for Express.
 *
 * How errors reach here:
 *   Option A: Throw inside an async function with our asyncHandler wrapper:
 *             throw new ApiError(404, 'User not found');
 *   Option B: Manually call next(error) inside any middleware or route:
 *             return next(new ApiError(403, 'Forbidden'));
 *
 * This middleware must be the LAST app.use() call in server.js.
 * Express processes middleware in registration order. If this is first,
 * it catches nothing because no errors have been thrown yet.
 *
 * The 4-parameter signature tells Express this is an error handler.
 * Express checks function.length to identify error handlers.
 * Even if we never use the `next` parameter, it MUST be listed.
 * Removing it breaks the mechanism entirely.
 */

const ApiError = require('../utils/ApiError');

/**
 * Global error handling middleware.
 * @param {Error}    err  - The error object (could be ApiError or any other Error)
 * @param {Object}   req  - Express request object
 * @param {Object}   res  - Express response object
 * @param {Function} next - Express next function (required for signature even if unused)
 */
const errorHandler = (err, req, res, next) => {
  // Log the full error details in development so we can debug.
  // console.error sends to stderr (separate from normal stdout logs).
  // In production you would send this to a logging service.
  if (process.env.NODE_ENV === 'development') {
    console.error('\n❌ ERROR CAUGHT BY GLOBAL HANDLER:');
    console.error('   Name   :', err.name);
    console.error('   Message:', err.message);
    console.error('   Status :', err.statusCode || 500);
    if (err.stack) console.error('   Stack  :', err.stack);
    console.error('');
  }

  // Determine the HTTP status code to send back.
  // If this is our ApiError, use its statusCode (e.g., 404).
  // If it is some unexpected Error (like a library crashing), use 500.
  const statusCode = err.statusCode || 500;

  // Determine the message to send to the client.
  // For ApiErrors: send the specific message we wrote (e.g., "User not found").
  // For unexpected 500 errors in production: send a generic message.
  // IMPORTANT: Never send internal error details to clients in production.
  // An unexpected crash might reveal database structure, file paths, or
  // code details that attackers could use.
  let message = err.message || 'Something went wrong. Please try again.';
  if (statusCode === 500 && process.env.NODE_ENV === 'production') {
    message = 'Internal server error. Please try again later.';
  }

  // Build the response object.
  // In development, include the stack trace so we can debug in Thunder Client.
  // In production, never include the stack trace.
  const responseBody = {
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  };
  // The ...(condition && { key: value }) pattern is a common JS trick.
  // If condition is false, false && {} = false, and ...false does nothing.
  // If condition is true, true && { stack: err.stack } = { stack: err.stack },
  // and ...{ stack: err.stack } spreads that key into the object.

  // Send the response. This ends the request-response cycle.
  return res.status(statusCode).json(responseBody);
};

module.exports = errorHandler;