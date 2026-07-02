/**
 * taskController.js — Handles all task HTTP requests and activity retrieval.
 *
 * Changes in Session 7:
 *   - Imported emitToOrg from socket/socketHandler
 *   - Moved User model import to top of file (was an inline require in Session 6)
 *   - Added emitToOrg calls after createTask, updateTask, deleteTask
 *   - emitToOrg is fire-and-forget — never awaited, never blocks the response
 *
 * Real-time event contract (what the frontend listens for):
 *   task:created  → { task: populatedTaskObject }
 *   task:updated  → { task: populatedTaskObject }
 *   task:deleted  → { taskId: string, orgId: string }
 *
 * Functions:
 *   createTask          POST   /api/v1/tasks
 *   getTasks            GET    /api/v1/tasks?orgId=&projectId=&status=&priority=&assigneeId=&search=
 *   getTask             GET    /api/v1/tasks/:taskId
 *   updateTask          PATCH  /api/v1/tasks/:taskId
 *   deleteTask          DELETE /api/v1/tasks/:taskId
 *   getRecentActivity   GET    /api/v1/tasks/activity?orgId=
 */

const Task = require('../models/Task');
const Project = require('../models/Project');
const Membership = require('../models/Membership');
const ActivityLog = require('../models/ActivityLog');
const User = require('../models/User');
// Fixed: User was required inline in Session 6 (non-idiomatic pattern).
// Moved here so all imports are visible at the top of the file.

const ApiError = require('../utils/ApiError');
const { logActivity } = require('../services/activityService');
const { emitToOrg } = require('../socket/socketHandler');
// emitToOrg broadcasts events to all Socket.io clients in an org room.
// It is fire-and-forget — if Socket.io is not yet initialized or the emit fails,
// the REST API response is unaffected.

// ─── HELPER: MEMBERSHIP CHECK ─────────────────────────────────────────────────
/**
 * Checks membership and optionally enforces allowed roles.
 * Throws ApiError — no extra null check needed in callers.
 *
 * @param {string} userId
 * @param {string} orgId
 * @param {string[]|null} allowedRoles
 * @returns {Promise<Membership>}
 */
const checkOrgMembership = async (userId, orgId, allowedRoles = null) => {
  const membership = await Membership.findOne({ userId, orgId });

  if (!membership) {
    throw new ApiError(403, 'You are not a member of this organization.');
  }

  if (allowedRoles && !allowedRoles.includes(membership.role)) {
    throw new ApiError(403, 'You do not have permission to perform this action.');
  }

  return membership;
};

// ─── CREATE TASK ──────────────────────────────────────────────────────────────

/**
 * Creates a new task inside a project.
 * Any org member can create tasks (Owner, Admin, or Member).
 * Emits 'task:created' to all sockets in the org room after creation.
 *
 * @route  POST /api/v1/tasks
 * @access Private (JWT + any org member)
 */
const createTask = async (req, res, next) => {
  try {
    const { orgId, projectId, title, description, assigneeId, priority, dueDate } = req.body;

    await checkOrgMembership(req.user._id, orgId);

    const project = await Project.findOne({ _id: projectId, orgId });
    if (!project) {
      return next(new ApiError(404, 'Project not found in this organization.'));
    }

    if (assigneeId) {
      const assigneeMembership = await Membership.findOne({ userId: assigneeId, orgId });
      if (!assigneeMembership) {
        return next(new ApiError(400, 'The assigned user is not a member of this organization.'));
      }
    }

    const task = await Task.create({
      title,
      description: description || '',
      projectId,
      orgId,
      assigneeId: assigneeId || null,
      priority: priority || 'medium',
      dueDate: dueDate || null,
      createdBy: req.user._id,
      status: 'todo',
    });

    await task.populate([
      { path: 'createdBy', select: 'name email avatar' },
      { path: 'assigneeId', select: 'name email avatar' },
      { path: 'projectId', select: 'name color' },
    ]);

    await logActivity({
      orgId,
      userId: req.user._id,
      action: 'task_created',
      message: `${req.user.name} created task "${task.title}"`,
      targetType: 'task',
      targetId: task._id,
    });

    // ── REAL-TIME BROADCAST ────────────────────────────────────────────────
    // Emit to all sockets currently in this org's room.
    // This fires after the HTTP response is built but BEFORE it is sent.
    // emitToOrg is synchronous (non-async) — no await needed.
    // Even if this silently fails, res.status(201) still sends correctly.
    emitToOrg(orgId, 'task:created', { task: task.toObject() });
    // task.toObject() converts the Mongoose Document to a plain JSON-serializable object.
    // Socket.io serializes this to JSON internally before sending.

    return res.status(201).json({
      success: true,
      data: { task },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET TASKS ────────────────────────────────────────────────────────────────

/**
 * Returns filtered tasks for an org, with optional search.
 * No real-time broadcast here — reading data does not change state.
 *
 * @route  GET /api/v1/tasks?orgId=xxx&projectId=xxx&status=todo
 * @access Private (JWT + any org member)
 */
const getTasks = async (req, res, next) => {
  try {
    const { orgId, projectId, status, priority, assigneeId, search } = req.query;

    if (!orgId) {
      return next(new ApiError(400, 'orgId is required as a query parameter.'));
    }

    await checkOrgMembership(req.user._id, orgId);

    const filter = { orgId };
    if (projectId) filter.projectId = projectId;
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (assigneeId) {
      filter.assigneeId = assigneeId === 'unassigned' ? null : assigneeId;
    }
    if (search) {
      filter.title = { $regex: search, $options: 'i' };
    }

    const tasks = await Task.find(filter)
      .populate('assigneeId', 'name email avatar')
      .populate('createdBy', 'name avatar')
      .populate('projectId', 'name color')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: { tasks, total: tasks.length },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET SINGLE TASK ──────────────────────────────────────────────────────────

/**
 * Returns a single task with all populated fields.
 *
 * @route  GET /api/v1/tasks/:taskId
 * @access Private (JWT + any org member)
 */
const getTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;

    const task = await Task.findById(taskId)
      .populate('assigneeId', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('projectId', 'name color status');

    if (!task) {
      return next(new ApiError(404, 'Task not found.'));
    }

    await checkOrgMembership(req.user._id, task.orgId);

    return res.status(200).json({
      success: true,
      data: { task },
    });
  } catch (error) {
    next(error);
  }
};

// ─── UPDATE TASK ──────────────────────────────────────────────────────────────

/**
 * Updates a task. Role-based field restrictions apply.
 * Emits 'task:updated' to all sockets in the org room.
 * Also emits 'activity:new' indirectly via activityService → emitToOrg.
 *
 * @route  PATCH /api/v1/tasks/:taskId
 * @access Private (JWT + org member; Member restricted to own tasks)
 */
const updateTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const { title, description, assigneeId, status, priority, dueDate, projectId } = req.body;

    const task = await Task.findById(taskId);
    if (!task) {
      return next(new ApiError(404, 'Task not found.'));
    }

    const membership = await checkOrgMembership(req.user._id, task.orgId);
    const isMember = membership.role === 'Member';
    const isAdminOrOwner = ['Admin', 'Owner'].includes(membership.role);

    if (isMember && task.assigneeId?.toString() !== req.user._id.toString()) {
      return next(
        new ApiError(
          403,
          'Members can only edit tasks that are assigned to them. Ask an Admin to reassign this task to you first.'
        )
      );
    }

    if (isMember && assigneeId !== undefined) {
      return next(
        new ApiError(403, 'Members cannot change task assignments. Only Admins and Owners can do that.')
      );
    }

    if (isMember && projectId !== undefined) {
      return next(new ApiError(403, 'Members cannot move tasks between projects.'));
    }

    const oldStatus = task.status;
    const oldAssigneeId = task.assigneeId?.toString();

    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (status !== undefined) task.status = status;
    if (priority !== undefined) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = dueDate || null;

    if (isAdminOrOwner && assigneeId !== undefined) {
      task.assigneeId = assigneeId || null;
    }

    if (isAdminOrOwner && projectId !== undefined) {
      const newProject = await Project.findOne({ _id: projectId, orgId: task.orgId });
      if (!newProject) {
        return next(new ApiError(404, 'Target project not found in this organization.'));
      }
      task.projectId = projectId;
    }

    await task.save();

    // ── ACTIVITY LOGGING ──────────────────────────────────────────────────
    // logActivity also calls emitToOrg('activity:new', ...) internally.
    // So every status/assignee change appears in real-time on the activity feed
    // without needing to emit separately here.
    if (status && status !== oldStatus) {
      const statusLabel = { todo: 'Todo', inprogress: 'In Progress', done: 'Done' };
      await logActivity({
        orgId: task.orgId,
        userId: req.user._id,
        action: 'task_status_changed',
        message: `${req.user.name} moved "${task.title}" from ${statusLabel[oldStatus]} to ${statusLabel[status]}`,
        targetType: 'task',
        targetId: task._id,
      });
    }

    const newAssigneeId = assigneeId?.toString();
    if (isAdminOrOwner && assigneeId !== undefined && newAssigneeId !== oldAssigneeId) {
      if (assigneeId) {
        const assignee = await User.findById(assigneeId).select('name');
        await logActivity({
          orgId: task.orgId,
          userId: req.user._id,
          action: 'task_assigned',
          message: `${req.user.name} assigned "${task.title}" to ${assignee?.name || 'someone'}`,
          targetType: 'task',
          targetId: task._id,
        });
      } else {
        await logActivity({
          orgId: task.orgId,
          userId: req.user._id,
          action: 'task_unassigned',
          message: `${req.user.name} removed the assignee from "${task.title}"`,
          targetType: 'task',
          targetId: task._id,
        });
      }
    }

    await task.populate([
      { path: 'assigneeId', select: 'name email avatar' },
      { path: 'createdBy', select: 'name avatar' },
      { path: 'projectId', select: 'name color' },
    ]);

    // ── REAL-TIME BROADCAST ────────────────────────────────────────────────
    // Broadcast the updated task to all viewers of this org.
    // The frontend listens for 'task:updated' and replaces the task in its local state.
    emitToOrg(task.orgId, 'task:updated', { task: task.toObject() });

    return res.status(200).json({
      success: true,
      data: { task },
    });
  } catch (error) {
    next(error);
  }
};

// ─── DELETE TASK ──────────────────────────────────────────────────────────────

/**
 * Permanently deletes a task. Admin or Owner only.
 * Emits 'task:deleted' so frontends can remove the task from their UI.
 *
 * @route  DELETE /api/v1/tasks/:taskId
 * @access Private (JWT + Admin or Owner)
 */
const deleteTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;

    const task = await Task.findById(taskId);
    if (!task) {
      return next(new ApiError(404, 'Task not found.'));
    }

    await checkOrgMembership(req.user._id, task.orgId, ['Owner', 'Admin']);

    const taskTitle = task.title;
    const orgId = task.orgId;
    const taskIdStr = task._id.toString();

    await Task.findByIdAndDelete(taskId);

    await logActivity({
      orgId,
      userId: req.user._id,
      action: 'task_deleted',
      message: `${req.user.name} deleted task "${taskTitle}"`,
      targetType: 'task',
      targetId: taskId,
    });

    // ── REAL-TIME BROADCAST ────────────────────────────────────────────────
    // For deletion, we emit the taskId (not the task object — it no longer exists).
    // The frontend listens for 'task:deleted' and filters the task out of its list.
    emitToOrg(orgId, 'task:deleted', {
      taskId: taskIdStr,
      orgId: orgId.toString(),
    });

    return res.status(200).json({
      success: true,
      data: { message: `Task "${taskTitle}" has been permanently deleted.` },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET RECENT ACTIVITY ──────────────────────────────────────────────────────

/**
 * Returns the most recent activity log entries for an organization.
 *
 * @route  GET /api/v1/tasks/activity?orgId=xxx&limit=20
 * @access Private (JWT + any org member)
 */
const getRecentActivity = async (req, res, next) => {
  try {
    const { orgId, limit: limitParam } = req.query;

    if (!orgId) {
      return next(new ApiError(400, 'orgId is required as a query parameter.'));
    }

    await checkOrgMembership(req.user._id, orgId);

    const limit = Math.min(parseInt(limitParam, 10) || 20, 50);

    const activities = await ActivityLog.find({ orgId })
      .populate('userId', 'name avatar')
      .sort({ createdAt: -1 })
      .limit(limit);

    return res.status(200).json({
      success: true,
      data: { activities, total: activities.length },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createTask,
  getTasks,
  getTask,
  updateTask,
  deleteTask,
  getRecentActivity,
};