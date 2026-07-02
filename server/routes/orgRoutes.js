/**
 * orgRoutes.js — Route definitions for /api/v1/orgs/*
 *
 * Route ordering matters:
 *   GET /mine must come BEFORE GET /:orgId.
 *   Express matches routes in registration order.
 *   If /:orgId came first, a request to /mine would match it with orgId = "mine".
 *   MongoDB would then try to find an org with _id "mine" and return a cast error.
 *   Listing the literal /mine first prevents this.
 *
 * Middleware chain for each route:
 *   protect       — verifies JWT, populates req.user
 *   requireRole   — checks Membership, populates req.membership and req.userRole
 *   validate      — checks express-validator results, returns 400 if invalid
 *   controller    — business logic, sends response
 *
 * Full paths (mounted at /api/v1/orgs in server.js):
 *   GET    /api/v1/orgs/mine                           getMyOrgs
 *   POST   /api/v1/orgs/                               createOrg
 *   GET    /api/v1/orgs/:orgId                         getOrg
 *   DELETE /api/v1/orgs/:orgId                         deleteOrg
 *   POST   /api/v1/orgs/:orgId/members                 inviteMember
 *   DELETE /api/v1/orgs/:orgId/members/:userId         removeMember
 *   PATCH  /api/v1/orgs/:orgId/members/:userId/role    updateMemberRole
 */

const express = require('express');
const { body } = require('express-validator');

const router = express.Router();

const {
  createOrg,
  getMyOrgs,
  getOrg,
  inviteMember,
  removeMember,
  updateMemberRole,
  deleteOrg,
} = require('../controllers/orgController');

const { protect } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const validate = require('../middleware/validate');

// ─── VALIDATION RULE ARRAYS ───────────────────────────────────────────────────

/**
 * Rules for creating an organization.
 */
const createOrgRules = [
  body('name')
    .trim()
    .notEmpty().withMessage('Organization name is required')
    .isLength({ min: 2 }).withMessage('Name must be at least 2 characters')
    .isLength({ max: 100 }).withMessage('Name cannot exceed 100 characters'),

  body('description')
    .optional()
    // optional() means: if the field is missing from the body, skip validation.
    // If the field IS present but empty string, that is fine (we allow empty descriptions).
    .trim()
    .isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters'),
];

/**
 * Rules for inviting a member — requires a valid email address.
 */
const inviteMemberRules = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email address is required')
    .isEmail().withMessage('Please provide a valid email address'),
];

/**
 * Rules for updating a member's role.
 * Only 'Admin' and 'Member' are allowed — cannot set 'Owner' via this endpoint.
 */
const updateRoleRules = [
  body('role')
    .notEmpty().withMessage('Role is required')
    .isIn(['Admin', 'Member']).withMessage("Role must be 'Admin' or 'Member'"),
    // 'Owner' is intentionally excluded — ownership transfer is a separate flow.
];

// ─── ROUTES ───────────────────────────────────────────────────────────────────

// GET /api/v1/orgs/mine
// Returns all orgs the authenticated user belongs to.
// MUST be registered before /:orgId to prevent "mine" being treated as an orgId.
router.get('/mine', protect, getMyOrgs);

// POST /api/v1/orgs/
// Creates a new organization. Creator automatically becomes Owner.
router.post('/', protect, createOrgRules, validate, createOrg);

// GET /api/v1/orgs/:orgId
// Returns a single org's details + member list.
// Membership check is inside the getOrg controller (any member can view).
router.get('/:orgId', protect, getOrg);

// DELETE /api/v1/orgs/:orgId
// Permanently deletes the organization. Owner only.
router.delete('/:orgId', protect, requireRole('Owner'), deleteOrg);

// POST /api/v1/orgs/:orgId/members
// Adds an existing DevSync user to the org by email.
// Owner or Admin can invite. New member always starts as 'Member'.
router.post(
  '/:orgId/members',
  protect,
  requireRole('Owner', 'Admin'),
  inviteMemberRules,
  validate,
  inviteMember
);

// DELETE /api/v1/orgs/:orgId/members/:userId
// Removes a member. Cannot remove the Owner.
router.delete(
  '/:orgId/members/:userId',
  protect,
  requireRole('Owner', 'Admin'),
  removeMember
);

// PATCH /api/v1/orgs/:orgId/members/:userId/role
// Updates a member's role. Owner only. Cannot set role to Owner.
router.patch(
  '/:orgId/members/:userId/role',
  protect,
  requireRole('Owner'),
  updateRoleRules,
  validate,
  updateMemberRole
);

module.exports = router;