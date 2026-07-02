/**
 * Task.js — Mongoose schema for the tasks collection.
 *
 * A task is the core unit of work in DevSync:
 *   Organization → Projects → Tasks
 *
 * Why orgId AND projectId:
 *   projectId: tells you which project this task belongs to (for project view).
 *   orgId:     enables org-level queries WITHOUT going through projects.
 *              "All tasks assigned to me in org X" requires orgId directly.
 *              "Dashboard stats for org X" requires orgId directly.
 *              Storing orgId denormalizes slightly but eliminates expensive joins.
 *              This is a deliberate MongoDB pattern — denormalize for query efficiency.
 *
 * RBAC for tasks (enforced in controller):
 *   Create:     any org member (Owner, Admin, Member)
 *   Read:       any org member
 *   Update:     Admin/Owner can update any task
 *               Member can only update tasks where assigneeId === their userId
 *   Delete:     Admin or Owner only
 */

const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: [2, 'Title must be at least 2 characters'],
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },

    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
      default: '',
    },

    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'projectId is required — every task belongs to a project'],
    },

    orgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'orgId is required — needed for multi-tenant isolation'],
      // Denormalized from project.orgId for direct org-level queries.
      // Trade-off: slight data duplication vs dramatically simpler queries.
    },

    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      // null means the task is unassigned.
      // Any org member can be assigned, including non-members if data is bad —
      // but the invitation system prevents non-members from existing.
    },

    status: {
      type: String,
      enum: {
        values: ['todo', 'inprogress', 'done'],
        message: '{VALUE} is not a valid status. Must be "todo", "inprogress", or "done".',
      },
      default: 'todo',
      // Status transitions: todo → inprogress → done (or any direction).
      // We do not enforce strict state machine transitions here.
      // That would be a business rule better suited to a dedicated service.
    },

    priority: {
      type: String,
      enum: {
        values: ['low', 'medium', 'high'],
        message: '{VALUE} is not a valid priority. Must be "low", "medium", or "high".',
      },
      default: 'medium',
    },

    dueDate: {
      type: Date,
      default: null,
      // null means no due date set.
      // When set: ISO 8601 date string from client, stored as MongoDB Date.
      // The frontend formats this for display (e.g., "Due in 3 days" or "Overdue").
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'createdBy is required'],
    },
  },
  {
    timestamps: true,
  }
);

// ─── INDEXES ──────────────────────────────────────────────────────────────────
// Index strategy: cover the most frequent query patterns.
// Each index has a small write overhead — only add indexes you actually need.

// "Get all tasks in project X" — the project board view
taskSchema.index({ projectId: 1 });

// "Get all tasks in org X" — for dashboard stats and cross-project views
taskSchema.index({ orgId: 1 });

// "Get tasks assigned to me" — the personal task view
taskSchema.index({ assigneeId: 1 });

// "Get todo tasks in project X" — the most common filtered view
// Compound: covers both projectId-only AND projectId+status queries (leftmost prefix rule)
taskSchema.index({ projectId: 1, status: 1 });

// "Get tasks in org X filtered by status" — dashboard status breakdown
taskSchema.index({ orgId: 1, status: 1 });

// ─── MODEL ────────────────────────────────────────────────────────────────────
const Task = mongoose.model('Task', taskSchema);

module.exports = Task;