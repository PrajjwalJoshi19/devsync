/**
 * taskRoutes.js — Route definitions for /api/v1/tasks/*
 *
 * CRITICAL ROUTE ORDERING:
 *   GET /activity MUST come BEFORE GET /:taskId.
 *   Express matches routes in registration order.
 *   If /:taskId came first, a request to /activity would match it with taskId="activity".
 *   MongoDB would then try Task.findById("activity") which throws a CastError
 *   because "activity" is not a valid ObjectId.
 *   Registering literal paths before parameterized paths is a core Express rule.
 *
 * Full paths (mounted at /api/v1/tasks in server.js):
 *   POST   /api/v1/tasks                         createTask     (any member)
 *   GET    /api/v1/tasks?orgId=xxx                getTasks       (any member)
 *   GET    /api/v1/tasks/activity?orgId=xxx       getRecentActivity (any member)
 *   GET    /api/v1/tasks/:taskId                  getTask        (any member)
 *   PATCH  /api/v1/tasks/:taskId                  updateTask     (member/admin)
 *   DELETE /api/v1/tasks/:taskId                  deleteTask     (admin/owner)
 */

const express = require('express');
const { body } = require('express-validator');

const router = express.Router();

const {
  createTask,
  getTasks,
  getTask,
  updateTask,
  deleteTask,
  getRecentActivity,
} = require('../controllers/taskController');

const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');

// ─── VALIDATION RULES ─────────────────────────────────────────────────────────

/**
 * Validation for creating a task.
 */
const createTaskRules = [
  body('orgId')
    .notEmpty().withMessage('orgId is required')
    .isMongoId().withMessage('orgId must be a valid ID'),

  body('projectId')
    .notEmpty().withMessage('projectId is required')
    .isMongoId().withMessage('projectId must be a valid ID'),

  body('title')
    .trim()
    .notEmpty().withMessage('Task title is required')
    .isLength({ min: 2 }).withMessage('Title must be at least 2 characters')
    .isLength({ max: 200 }).withMessage('Title cannot exceed 200 characters'),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 }).withMessage('Description cannot exceed 2000 characters'),

  body('assigneeId')
    .optional()
    .isMongoId().withMessage('assigneeId must be a valid user ID'),

  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high']).withMessage('Priority must be "low", "medium", or "high"'),

  body('dueDate')
    .optional()
    .isISO8601().withMessage('dueDate must be a valid ISO 8601 date (e.g., 2024-12-31)')
    .toDate(),
    // .toDate() converts the validated string to a JavaScript Date object.
    // This runs after isISO8601 passes — the value in req.body.dueDate becomes a Date.
];

/**
 * Validation for updating a task.
 * All fields are optional — PATCH semantics.
 */
const updateTaskRules = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 2 }).withMessage('Title must be at least 2 characters')
    .isLength({ max: 200 }).withMessage('Title cannot exceed 200 characters'),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 }).withMessage('Description cannot exceed 2000 characters'),

  body('assigneeId')
    .optional({ nullable: true })
    // optional({ nullable: true }) allows the field to be null (to unassign a task).
    // Without nullable: true, passing null would fail the isMongoId check.
    .custom((value) => {
      // Allow null (unassign) or a valid MongoDB ObjectId string.
      if (value === null || value === '') return true;
      return /^[0-9a-fA-F]{24}$/.test(value);
    })
    .withMessage('assigneeId must be a valid user ID or null'),

  body('status')
    .optional()
    .isIn(['todo', 'inprogress', 'done'])
    .withMessage('Status must be "todo", "inprogress", or "done"'),

  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high'])
    .withMessage('Priority must be "low", "medium", or "high"'),

  body('dueDate')
    .optional({ nullable: true })
    .custom((value) => {
      if (value === null || value === '') return true; // allow clearing the due date
      return !isNaN(Date.parse(value));              // valid date string
    })
    .withMessage('dueDate must be a valid date or null'),

  body('projectId')
    .optional()
    .isMongoId().withMessage('projectId must be a valid ID'),
];

// ─── ROUTES ───────────────────────────────────────────────────────────────────

// POST /api/v1/tasks
// Creates a new task. Any org member can create tasks.
router.post('/', protect, createTaskRules, validate, createTask);

// GET /api/v1/tasks?orgId=xxx&projectId=xxx&status=todo
// Lists tasks with optional filters. Any member can list tasks.
router.get('/', protect, getTasks);

// GET /api/v1/tasks/activity?orgId=xxx
// CRITICAL: This MUST come before GET /:taskId
// Returns recent activity log for an org.
router.get('/activity', protect, getRecentActivity);

// GET /api/v1/tasks/:taskId
// Returns a single task with full populated details.
router.get('/:taskId', protect, getTask);

// PATCH /api/v1/tasks/:taskId
// Updates a task. Role-based field restrictions enforced in controller.
router.patch('/:taskId', protect, updateTaskRules, validate, updateTask);

// DELETE /api/v1/tasks/:taskId
// Deletes a task permanently. Admin/Owner only (checked in controller).
router.delete('/:taskId', protect, deleteTask);

module.exports = router;