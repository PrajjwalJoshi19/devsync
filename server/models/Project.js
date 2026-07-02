/**
 * Project.js — Mongoose schema for the projects collection.
 *
 * A project is the second level of DevSync's hierarchy:
 *   Organization → Projects → Tasks
 *
 * Design decisions:
 *   - orgId is required and indexed: every project belongs to exactly one org.
 *     This is the multi-tenancy isolation field for projects.
 *   - createdBy is required: tracks who initiated the project for activity logs.
 *   - status is 'active' or 'archived': archived projects are hidden by default
 *     but their tasks are preserved. Deletion is separate and explicit.
 *   - color is a hex string for visual identification in the UI kanban/list view.
 *     Each project gets a color so users can visually distinguish them.
 *
 * RBAC for projects:
 *   Create/Update/Delete: Owner or Admin only (enforced in controller, not schema)
 *   Read: any org member
 */

const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },

    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },

    orgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'orgId is required — every project belongs to an organization'],
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'createdBy is required'],
    },

    status: {
      type: String,
      enum: {
        values: ['active', 'archived'],
        message: '{VALUE} is not a valid project status. Must be "active" or "archived".',
      },
      default: 'active',
      // 'active': visible in the main project list, tasks can be added
      // 'archived': hidden from default view, tasks are read-only
    },

    color: {
      type: String,
      default: '#7C6AF7',
      // Hex color code for visual identification in the UI.
      // Used to color-code the project card border, task badges, etc.
      // Default: DevSync brand purple. Users can choose from a palette in the UI.
      match: [/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code (e.g., #7C6AF7)'],
    },
  },
  {
    timestamps: true,
    // Adds createdAt and updatedAt automatically.
    // createdAt: when the project was created.
    // updatedAt: last time any field changed (status archived, name edited, etc.)
  }
);

// ─── INDEXES ──────────────────────────────────────────────────────────────────

// Primary query: "get all projects in org X"
// Every org's project list page hits this query.
projectSchema.index({ orgId: 1 });

// Filtered query: "get all ACTIVE projects in org X"
// This is the default view — archived projects excluded.
// Compound index covers both the equality filter (orgId) and the equality filter (status).
projectSchema.index({ orgId: 1, status: 1 });

// ─── MODEL ────────────────────────────────────────────────────────────────────
const Project = mongoose.model('Project', projectSchema);

module.exports = Project;