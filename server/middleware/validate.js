/**
 * validate.js — Express middleware that checks express-validator results.
 *
 * How express-validator works:
 *   1. You define validation rules on the route using body(), param(), query()
 *   2. express-validator runs those rules and stores any errors internally
 *   3. This middleware calls validationResult(req) to retrieve those stored errors
 *   4. If there are errors, it sends a 400 response immediately
 *   5. If there are no errors, it calls next() and the controller runs
 *
 * This is the separation of concerns:
 *   - Route file: WHAT to validate (rules)
 *   - This file:  HOW to respond when validation fails (always 400)
 *   - Controller: Business logic (runs only if data is valid)
 *
 * Usage in a route:
 *   router.post('/register', [body('email').isEmail()], validate, registerController);
 *                             ──────────────────────    ────────  ──────────────────
 *                             validation rules          this file  business logic
 */

const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

/**
 * Middleware that reads express-validator results and returns 400 if any rule failed.
 * Must be placed AFTER validation rule arrays and BEFORE controller in route definition.
 * @param {Object}   req  - Express request object
 * @param {Object}   res  - Express response object
 * @param {Function} next - Express next function
 */
const validate = (req, res, next) => {
  // validationResult(req) reads all errors accumulated by express-validator rules
  // that ran before this middleware in the chain.
  const errors = validationResult(req);

  // isEmpty() returns true if no validation errors were found.
  if (!errors.isEmpty()) {
    // errors.array() returns all errors as an array of objects like:
    // [{ type: 'field', msg: 'Email is required', path: 'email', location: 'body' }]
    // We take only the first error to keep the response clean.
    // (Some APIs return all errors at once — a design choice. We return one at a time.)
    const firstError = errors.array()[0];

    // Pass a 400 ApiError to the global error handler.
    // The controller never runs if we reach this point.
    return next(new ApiError(400, firstError.msg));
  }

  // All validation rules passed — allow the request to proceed to the controller.
  next();
};

module.exports = validate;