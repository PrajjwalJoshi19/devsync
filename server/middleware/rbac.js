/**
 * rbac.js — Role-Based Access Control middleware factory.
 *
 * What a middleware factory is:
 *   A regular Express middleware has this signature: (req, res, next) => { }
 *   A middleware factory is a function that RETURNS a middleware function.
 *   You call the factory with parameters, and it gives you back a configured middleware.
 *
 *   Example:
 *     requireRole('Owner', 'Admin')
 *     │
 *     └─ Returns: async (req, res, next) => { check if role is Owner or Admin }
 *
 *   The returned function is the actual middleware Express will call.
 *   The parameters ('Owner', 'Admin') are captured in closure — the inner function
 *   permanently remembers them even after requireRole() finishes executing.
 *
 * How to use in routes:
 *   router.post('/:orgId/members',
 *     protect,                        ← populates req.user
 *     requireRole('Owner', 'Admin'),  ← checks user's role in this org
 *     inviteMember                    ← runs only if role check passes
 *   );
 *
 * What it attaches to req:
 *   req.membership — the full Membership document (userId, orgId, role, joinedAt)
 *   req.userRole   — the user's role string ('Owner', 'Admin', 'Member')
 *   Controllers can use these without making additional DB queries.
 */

const Membership = require('../models/Membership');
const ApiError = require('../utils/ApiError');

/**
 * Middleware factory: creates a middleware that enforces role-based access.
 * Depends on protect middleware running first (to populate req.user).
 *
 * @param {...string} allowedRoles - Roles permitted to proceed. E.g., 'Owner', 'Admin'.
 * @returns {Function} Express middleware (req, res, next)
 */
const requireRole = (...allowedRoles) => {
  // This is the closure. allowedRoles is captured here and available in the
  // returned function even after requireRole() exits.
  return async (req, res, next) => {
    try {
      // Routes using requireRole must have :orgId in their path.
      // Examples: /:orgId/members, /:orgId/members/:userId/role
      const { orgId } = req.params;

      if (!orgId) {
        // This indicates a programming error, not a user error.
        // requireRole was placed on a route that has no :orgId parameter.
        return next(
          new ApiError(500, 'Server configuration error: requireRole used on a route without :orgId.')
        );
      }

      // Look up this specific user's membership in this specific organization.
      // The compound index on (userId, orgId) makes this a fast, indexed lookup.
      // protect middleware runs before this — req.user is guaranteed to be set.
      const membership = await Membership.findOne({
        userId: req.user._id,
        orgId,
      });

      // No membership document found = user is not a member of this org at all.
      // They may be authenticated (valid JWT) but not part of this organization.
      // 403, not 404: revealing the org does not exist would be an information leak.
      if (!membership) {
        return next(
          new ApiError(403, 'You are not a member of this organization.')
        );
      }

      // Check if the user's role is in the list of allowed roles for this operation.
      // allowedRoles was captured in the closure when requireRole was called.
      if (!allowedRoles.includes(membership.role)) {
        return next(
          new ApiError(403, 'You do not have permission to perform this action.')
        );
      }

      // Attach membership data to req for use in controllers.
      // Without this, every controller that needs the role would have to
      // re-query the Membership collection — wasting an extra DB roundtrip.
      req.membership = membership;  // full Membership document
      req.userRole = membership.role; // convenience shortcut: 'Owner', 'Admin', or 'Member'

      // Authorization passed. Proceed to the next middleware or controller.
      next();
    } catch (error) {
      next(error);
    }
  };
};

module.exports = { requireRole };