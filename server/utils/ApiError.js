/**
 * ApiError.js — Custom error class for DevSync API.
 *
 * The built-in JavaScript Error class only has a message property.
 * HTTP responses need a status code (404, 401, 403, 400, etc.).
 * This class extends Error to carry both: a message and a status code.
 *
 * Usage anywhere in the codebase:
 *   throw new ApiError(404, 'User not found');
 *   throw new ApiError(401, 'Please log in to continue');
 *   throw new ApiError(403, 'You do not have permission to do this');
 *   throw new ApiError(400, 'Email is required');
 *
 * The errorHandler middleware in middleware/errorHandler.js automatically
 * catches every thrown ApiError and sends the correct JSON response.
 */

class ApiError extends Error {
  /**
   * Creates a new ApiError instance.
   * @param {number} statusCode - HTTP status code (404, 401, 403, 400, 500, etc.)
   * @param {string} message    - Human-readable error message sent to the client
   */
  constructor(statusCode, message) {
    // super(message) calls the parent Error class constructor.
    // This sets this.message = message and this.stack = (the call stack trace).
    // The call stack trace shows exactly which files and lines led to this error —
    // invaluable for debugging.
    super(message);

    // Store the HTTP status code on the instance so errorHandler can read it.
    this.statusCode = statusCode;

    // Change the error name from the default "Error" to "ApiError".
    // Useful when looking at logs — you can see it is one of our intentional errors
    // vs an unexpected crash.
    this.name = 'ApiError';

    // captureStackTrace removes this constructor function itself from the trace.
    // Without this, the first line of every stack trace would be "at new ApiError"
    // which tells you nothing. With this, the trace starts at the caller — the
    // line in your controller or service where you actually threw the error.
    Error.captureStackTrace(this, this.constructor);
  }
}

// Export the class so other files can import it with:
// const ApiError = require('../utils/ApiError');
module.exports = ApiError;