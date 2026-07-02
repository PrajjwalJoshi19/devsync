/**
 * projectRoutes.js — Route definitions for /api/v1/projects/*
 *
 * RBAC approach:
 *   Unlike org routes, project routes do NOT use the requireRole middleware.
 *   Reason: orgId is not always in the URL params for project routes.
 *   For POST /projects, orgId comes from req.body.
 *   For GET /:projectId, we look up the project to get its orgId, then check.
 *   So membership and role checking happens inside each controller function
 *   via the checkOrgMembership() helper. Equivalent security, different location.
 *
 * All routes require JWT authentication via the protect middleware.
 *
 * Full paths (mounted at /api/v1/projects in server.js):
 *   POST   /api/v1/projects                 createProject  (Admin/Owner)
 *   GET    /api/v1/projects?orgId=xxx        getOrgProjects (any member)
 *   GET    /api/v1/projects/:projectId       getProject     (any member)
 *   PATCH  /api/v1/projects/:projectId       updateProject  (Admin/Owner)
 *   DELETE /api/v1/projects/:projectId       deleteProject  (Admin/Owner)
 */

const express = require('express');
const { body, query } = require('express-validator');

const router = express.Router();

const {
  createProject,
  getOrgProjects,
  getProject,
  updateProject,
  deleteProject,
} = require('../controllers/projectController');

const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');

// ─── VALIDATION RULES ─────────────────────────────────────────────────────────

/**
 * Validation for creating a project.
 * orgId in body must be a valid MongoDB ObjectId.
 */
const createProjectRules = [
  body('orgId')
    .notEmpty().withMessage('orgId is required')
    .isMongoId().withMessage('orgId must be a valid ID'),
    // isMongoId() validates that the string is a valid 24-char MongoDB ObjectId hex string.
    // This prevents passing "undefined" or arbitrary strings as orgId.

  body('name')
    .trim()
    .notEmpty().withMessage('Project name is required')
    .isLength({ min: 2 }).withMessage('Name must be at least 2 characters')
    .isLength({ max: 100 }).withMessage('Name cannot exceed 100 characters'),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters'),

  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('Color must be a valid hex code (e.g., #7C6AF7)'),
];

/**
 * Validation for updating a project.
 * All fields are optional — only fields sent will be updated (PATCH semantics).
 */
const updateProjectRules = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2 }).withMessage('Name must be at least 2 characters')
    .isLength({ max: 100 }).withMessage('Name cannot exceed 100 characters'),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters'),

  body('status')
    .optional()
    .isIn(['active', 'archived']).withMessage('Status must be "active" or "archived"'),

  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('Color must be a valid hex code (e.g., #7C6AF7)'),
];

// ─── ROUTES ───────────────────────────────────────────────────────────────────

// POST /api/v1/projects
// Creates a new project. orgId, name, description, color in body.
router.post('/', protect, createProjectRules, validate, createProject);

// GET /api/v1/projects?orgId=xxx&status=active&search=backend
// Lists projects in an org with optional filters.
router.get('/', protect, getOrgProjects);

// GET /api/v1/projects/:projectId
// Returns a single project with task stats.
router.get('/:projectId', protect, getProject);

// PATCH /api/v1/projects/:projectId
// Updates project fields. Only Admin/Owner. PATCH semantics: partial update.
router.patch('/:projectId', protect, updateProjectRules, validate, updateProject);

// DELETE /api/v1/projects/:projectId
// Permanently deletes project and all its tasks. Only Admin/Owner.
router.delete('/:projectId', protect, deleteProject);

module.exports = router;