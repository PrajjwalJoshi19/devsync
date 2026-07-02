/**
 * activityService.js — Activity log creation with real-time broadcast.
 *
 * Changes in Session 7:
 *   - After creating an ActivityLog document, emit 'activity:new' to the org room.
 *   - This means any page showing the activity feed updates instantly for all viewers.
 *   - The emit is inside the try block but its failure does NOT fail the log write.
 *
 * Design principle:
 *   The log write (ActivityLog.create) is more important than the real-time emit.
 *   If create succeeds but emit fails: the log exists, real-time missed, no harm done.
 *   If create fails: we catch and log the error, do NOT emit (nothing to emit).
 *   The outer catch swallows all errors — logging failure never bubbles up.
 */

const ActivityLog = require('../models/ActivityLog');
const { emitToOrg } = require('../socket/socketHandler');
// emitToOrg broadcasts to Socket.io room. Safe to import here — socketHandler
// does not import activityService, so there is no circular dependency.

/**
 * Creates an activity log entry and broadcasts it in real-time to org members.
 * Silently swallows all errors — logging failure must never break the API response.
 *
 * @param {Object} params
 * @param {string|ObjectId} params.orgId       - Organization the event occurred in
 * @param {string|ObjectId} params.userId      - User who performed the action
 * @param {string}          params.action      - Machine-readable action name (snake_case)
 * @param {string}          params.message     - Human-readable description for the activity feed
 * @param {string}          [params.targetType] - 'user' | 'task' | 'project' | 'organization'
 * @param {string|ObjectId} [params.targetId]  - MongoDB _id of the affected entity
 * @returns {Promise<void>}
 */
const logActivity = async ({ orgId, userId, action, message, targetType, targetId }) => {
  try {
    // Create the activity log document in MongoDB.
    // This is the primary operation — it is what we care about most.
    const activity = await ActivityLog.create({
      orgId,
      userId,
      action,
      message,
      targetType: targetType || null,
      targetId: targetId || null,
    });

    // Populate the userId field so the real-time event includes the user's name
    // and avatar. Without this, the frontend receives only the userId ObjectId
    // and would need an extra API call to get the user's display name.
    await activity.populate('userId', 'name avatar');

    // Broadcast the new activity to all sockets in the org room.
    // This updates activity feeds on the org page and dashboard in real-time
    // for all users currently viewing this org — without any polling.
    //
    // emitToOrg is synchronous — no await. If it fails silently, the log still exists.
    emitToOrg(orgId, 'activity:new', { activity: activity.toObject() });
    // activity.toObject() gives a plain JS object, JSON-serializable by Socket.io.
  } catch (error) {
    // Swallow the error. Do NOT re-throw.
    // The operation that triggered this log has already succeeded (task created, etc.).
    // Failing the API response because of an activity log failure would be wrong.
    console.error(`[ActivityService] Failed (action: ${action}):`, error.message);
  }
};

module.exports = { logActivity };