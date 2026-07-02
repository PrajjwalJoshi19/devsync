/**
 * ActivityLog.js — Immutable record of every significant state change.
 *
 * What gets logged:
 *   - Organization created, deleted
 *   - Member added, removed, role changed
 *   - Project created, deleted, archived
 *   - Task created, status changed, assigned
 *
 * Design decisions:
 *   - Immutable: logs are never updated, only created and read.
 *   - orgId indexed: the most common query is "activity feed for org X".
 *   - Compound index on (orgId, createdAt desc): covers the feed query precisely.
 *   - message is human-readable: the frontend renders it directly.
 *   - action is machine-readable: the frontend can filter/group by action.
 */

const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema(
  {
    orgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'orgId is required for activity logging'],
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required for activity logging'],
    },
    action: {
      type: String,
      required: [true, 'action is required'],
      // Machine-readable, snake_case action name.
      // Examples: 'org_created', 'member_added', 'member_removed',
      //           'member_role_updated', 'project_created', 'task_created',
      //           'task_status_changed', 'task_assigned'
    },
    targetType: {
      type: String,
      // What kind of entity was affected by this action.
      enum: ['user', 'task', 'project', 'organization'],
      default: null,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      // The specific entity affected. E.g., if a task was moved, this is the task _id.
      // null when the action affects the org itself (e.g., org_created).
      default: null,
    },
    message: {
      type: String,
      required: [true, 'message is required'],
      // Human-readable, past tense. Frontend renders this directly in the activity feed.
      // Examples:
      //   "Prajjwal Joshi created organization DevSync Team"
      //   "Prajjwal Joshi added Rahul Sharma to the organization"
      //   "Rahul Sharma moved task 'Fix login bug' to Done"
    },
  },
  {
    timestamps: true,
    // createdAt: when this event happened. This is the activity timestamp.
    // updatedAt: not meaningful (logs never change), but harmless to include.
  }
);

// ─── INDEXES ──────────────────────────────────────────────────────────────────
// Primary query pattern: "give me the 50 most recent activities for org X"
// MongoDB can satisfy this query entirely using this index — no collection scan.
// Direction: orgId ascending (equality filter), createdAt descending (sort newest first).
activityLogSchema.index({ orgId: 1, createdAt: -1 });

const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);

module.exports = ActivityLog;