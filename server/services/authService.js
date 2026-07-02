/**
 * authService.js — Authentication helper functions.
 *
 * What is a Service layer:
 *   In the MVC pattern, Services contain business logic that is:
 *   - Too complex for a controller
 *   - Reused by multiple controllers
 *   - Independently testable
 *
 *   A controller receives an HTTP request and sends an HTTP response.
 *   It should not contain complex logic — just orchestration.
 *   Logic lives in services.
 *
 * Currently contains:
 *   generateToken — creates a signed JWT token
 *
 * Will contain in Session 3:
 *   handleGoogleAuth — finds or creates user from Google OAuth profile
 */

const jwt = require('jsonwebtoken');

/**
 * Generates a signed JWT access token for a user.
 *
 * What is a JWT (JSON Web Token):
 *   A JWT has three parts separated by dots: header.payload.signature
 *
 *   Header:    Base64-encoded algorithm info  → eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9
 *   Payload:   Base64-encoded data (claims)   → eyJpZCI6IjY2NTBhMWIyLi4uIn0
 *   Signature: HMAC-SHA256(header+payload, secret) → K5L3mHsj...
 *
 *   Base64 encoding is NOT encryption — anyone can decode the payload.
 *   The SIGNATURE is what makes it trustworthy.
 *   Only your server knows JWT_SECRET, so only your server can create valid signatures.
 *   Any server with the secret can VERIFY a token without a database lookup.
 *
 *   This is "stateless" auth: the server stores nothing.
 *   The token itself contains the user ID, and the signature proves it is genuine.
 *
 * @param {string|ObjectId} userId - The MongoDB _id of the user to encode in the token
 * @returns {string} A signed JWT token string
 */
const generateToken = (userId) => {
  return jwt.sign(
    // Payload: the data encoded inside the token.
    // We only put userId here — the minimum needed to identify the user.
    // Do NOT put sensitive data (password, payment info) in the payload.
    // Anyone can decode a JWT (it is Base64, not encrypted).
    // The server can always look up more user info from the DB using the id.
    { id: userId },

    // Secret: the signing key. Must match what jwt.verify() uses in auth.js.
    // From .env — never hardcoded. If someone steals this, they can forge tokens.
    process.env.JWT_SECRET,

    // Options
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      // expiresIn sets the 'exp' claim in the payload.
      // After 7 days, jwt.verify() throws TokenExpiredError automatically.
      // The user must log in again to get a new token.
      // Format: '7d' = 7 days, '24h' = 24 hours, '60m' = 60 minutes, '3600' = 3600 seconds
    }
  );
  // jwt.sign() returns a string: "eyJhbGci...header.eyJpZCI6...payload.signature"
};

module.exports = { generateToken };