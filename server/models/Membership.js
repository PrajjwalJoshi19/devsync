/**
 * Membership.js — Junction collection linking users to organizations.
 *
 * Each document represents ONE user's membership in ONE organization.
 *
 * Why a separate collection instead of embedding in Organization:
 *   - Bidirectional queries: "orgs for user X" and "members of org Y" are both fast.
 *   - Unbounded arrays are a MongoDB anti-pattern. Orgs could have thousands of members.
 *   - Role updates are simple document updates, not array element patches.
 *   - Future metadata (invitedBy, lastActiveAt, permissions) can be added as fields.
 *
 * The compound unique index on (userId, orgId) is the most important constraint:
 *   - It prevents a user from having duplicate memberships in the same org.
 *   - Enforced at the database level — immune to race conditions in application code.
 *   - Even if two invite requests arrive simultaneously, only one Membership is created.
 */

const mongoose = require('mongoose');

const membershipSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
    },

    orgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'orgId is required'],
    },

    role: {
      type: String,
      enum: {
        values: ['Owner', 'Admin', 'Member'],
        message: '{VALUE} is not a valid role. Must be Owner, Admin, or Member.',
      },
      required: [true, 'role is required'],
      // Role hierarchy (highest to lowest privilege):
      //   Owner  — full access, cannot be removed, can delete the org
      //   Admin  — invite/remove members, manage projects and all tasks
      //   Member — create tasks, edit own assigned tasks, update task status
    },

    joinedAt: {
      type: Date,
      default: Date.now,
      // Records when this membership was created.
      // For Owner: when the org was created.
      // For others: when they were invited.
    },
  },
  {
    // No timestamps: false is the default. We use joinedAt instead of createdAt.
    // The schema doesn't need updatedAt because role changes are tracked in ActivityLog.
    timestamps: false,
  }
);

// ─── INDEXES ──────────────────────────────────────────────────────────────────

// COMPOUND UNIQUE INDEX — the most critical constraint in the schema.
// Ensures (userId, orgId) pair is globally unique: one membership per user per org.
// unique: true means MongoDB rejects any insert that would create a duplicate pair.
// The index covers: Membership.findOne({ userId, orgId }) — the RBAC middleware query.
membershipSchema.index({ userId: 1, orgId: 1 }, { unique: true });

// SINGLE-FIELD INDEX on orgId — for fast "list all members of this org" queries.
// Without this, Membership.find({ orgId }) would scan the entire collection.
// With this, MongoDB jumps directly to all memberships for that org.
membershipSchema.index({ orgId: 1 });

// Note: userId alone is NOT indexed separately because the compound index
// above covers the case of { userId } filter. MongoDB can use the compound
// index to satisfy queries that filter only on userId (leftmost prefix rule).

const Membership = mongoose.model('Membership', membershipSchema);

module.exports = Membership;