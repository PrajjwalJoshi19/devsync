/**
 * projectController.js — Handles all project HTTP requests.
 *
 * RBAC approach for projects:
 *   Project routes do NOT use the requireRole middleware because orgId is not
 *   always in req.params for every project endpoint. Instead, each controller
 *   function calls checkOrgMembership() to verify membership and role directly.
 *   This is a valid alternative to middleware-based RBAC — same security, different location.
 *
 * Functions:
 *   createProject     POST /api/v1/projects
 *   getOrgProjects    GET  /api/v1/projects?orgId=&status=&search=
 *   getProject        GET  /api/v1/projects/:projectId
 *   updateProject     PATCH /api/v1/projects/:projectId
 *   deleteProject     DELETE /api/v1/projects/:projectId
 */

const Project = require('../models/Project');
const Task = require('../models/Task');
const Membership = require('../models/Membership');
const ApiError = require('../utils/ApiError');
const { logActivity } = require('../services/activityService');

// ─── HELPER: MEMBERSHIP CHECK ─────────────────────────────────────────────────
/**
 * Verifies the user is a member of the org, optionally enforcing minimum role.
 * Throws ApiError directly — callers do not need extra null checks.
 *
 * @param {string} userId - The authenticated user's _id
 * @param {string} orgId - The organization to check membership in
 * @param {string[]|null} allowedRoles - If provided, role must be in this array
 * @returns {Promise<Membership>} The membership document
 * @throws {ApiError} 403 if not a member or insufficient role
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

// ─── CREATE PROJECT ───────────────────────────────────────────────────────────

/**
 * Creates a new project inside an organization.
 * Only Owner or Admin can create projects — Members cannot.
 *
 * @route  POST /api/v1/projects
 * @access Private (JWT + Admin or Owner role in the org)
 */
const createProject = async (req, res, next) => {
  try {
    const { orgId, name, description, color } = req.body;

    // Verify the user is an Admin or Owner of this org.
    // Members do not have permission to create projects.
    await checkOrgMembership(req.user._id, orgId, ['Owner', 'Admin']);

    const project = await Project.create({
      name,
      description: description || '',
      orgId,
      createdBy: req.user._id,
      color: color || '#7C6AF7',
      // status defaults to 'active' via schema default — no need to set it here
    });

    // Populate createdBy so the response includes the creator's name, not just their ID.
    await project.populate('createdBy', 'name email avatar');

    await logActivity({
      orgId,
      userId: req.user._id,
      action: 'project_created',
      message: `${req.user.name} created project "${project.name}"`,
      targetType: 'project',
      targetId: project._id,
    });

    return res.status(201).json({
      success: true,
      data: { project },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET ALL PROJECTS IN ORG ──────────────────────────────────────────────────

/**
 * Returns all projects in an organization, with optional filtering.
 * Any member of the org can view projects.
 *
 * Query parameters:
 *   orgId   (required) — which organization
 *   status  (optional) — "active" | "archived" | omit for all
 *   search  (optional) — partial name search, case-insensitive
 *
 * @route  GET /api/v1/projects?orgId=xxx&status=active&search=backend
 * @access Private (JWT + any org member)
 */
const getOrgProjects = async (req, res, next) => {
  try {
    const { orgId, status, search } = req.query;

    if (!orgId) {
      return next(new ApiError(400, 'orgId is required as a query parameter.'));
    }

    // Verify membership — any role can view projects.
    await checkOrgMembership(req.user._id, orgId);

    // Build the query filter object dynamically.
    // Start with the required orgId filter for multi-tenant isolation.
    const filter = { orgId };

    if (status) {
      // If status is provided, filter by it. Mongoose enum validation at the DB level
      // will reject invalid values, but express-validator catches it first at the route.
      filter.status = status;
    } else {
      // Default: only return active projects.
      // Archived projects are hidden unless explicitly requested.
      filter.status = 'active';
    }

    if (search) {
      // $regex: creates a MongoDB regex query against the 'name' field.
      // The regex itself is the search string (MongoDB treats it as a substring search).
      // $options: 'i' = case-insensitive. "auth" matches "Authentication".
      filter.name = { $regex: search, $options: 'i' };
    }

    const projects = await Project.find(filter)
      .populate('createdBy', 'name avatar')
      .sort({ createdAt: -1 });
    // Sort newest first — most recently created projects appear at the top.

    // Enrich each project with its task count.
    // Promise.all runs all countDocuments calls in parallel — one round trip per project
    // but all concurrent. Without Promise.all they would be sequential.
    const projectsWithStats = await Promise.all(
      projects.map(async (project) => {
        const taskCount = await Task.countDocuments({ projectId: project._id });
        const completedCount = await Task.countDocuments({
          projectId: project._id,
          status: 'done',
        });

        return {
          ...project.toObject(),
          taskCount,
          completedCount,
          // completedCount / taskCount gives the completion percentage.
          // Frontend calculates percentage: (completedCount / taskCount * 100).toFixed(0)
        };
      })
    );

    return res.status(200).json({
      success: true,
      data: {
        projects: projectsWithStats,
        total: projectsWithStats.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET SINGLE PROJECT ───────────────────────────────────────────────────────

/**
 * Returns a single project by ID with full details.
 * Membership is verified using the project's orgId (looked up from the DB).
 *
 * @route  GET /api/v1/projects/:projectId
 * @access Private (JWT + any org member)
 */
const getProject = async (req, res, next) => {
  try {
    const { projectId } = req.params;

    const project = await Project.findById(projectId).populate(
      'createdBy',
      'name email avatar'
    );

    if (!project) {
      return next(new ApiError(404, 'Project not found.'));
    }

    // Verify the user is a member of the org this project belongs to.
    // project.orgId is the org we need to check against.
    await checkOrgMembership(req.user._id, project.orgId);

    // Get task statistics for this project.
    const [taskCount, completedCount, inProgressCount] = await Promise.all([
      Task.countDocuments({ projectId: project._id }),
      Task.countDocuments({ projectId: project._id, status: 'done' }),
      Task.countDocuments({ projectId: project._id, status: 'inprogress' }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        project: {
          ...project.toObject(),
          taskCount,
          completedCount,
          inProgressCount,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── UPDATE PROJECT ───────────────────────────────────────────────────────────

/**
 * Updates a project's name, description, status, or color.
 * Only Admin or Owner can update projects.
 * Archiving a project (status → archived) is done via this endpoint.
 *
 * @route  PATCH /api/v1/projects/:projectId
 * @access Private (JWT + Admin or Owner)
 */
const updateProject = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const { name, description, status, color } = req.body;

    const project = await Project.findById(projectId);
    if (!project) {
      return next(new ApiError(404, 'Project not found.'));
    }

    // Check that the requester is Admin or Owner in this project's org.
    await checkOrgMembership(req.user._id, project.orgId, ['Owner', 'Admin']);

    const wasArchived = project.status === 'active' && status === 'archived';

    // Only update fields that were actually sent in the request body.
    // Checking for undefined prevents overwriting existing values with undefined.
    if (name !== undefined) project.name = name;
    if (description !== undefined) project.description = description;
    if (status !== undefined) project.status = status;
    if (color !== undefined) project.color = color;

    await project.save();

    // Log archiving specifically — it is a significant state change.
    if (wasArchived) {
      await logActivity({
        orgId: project.orgId,
        userId: req.user._id,
        action: 'project_archived',
        message: `${req.user.name} archived project "${project.name}"`,
        targetType: 'project',
        targetId: project._id,
      });
    } else if (name || description !== undefined || color) {
      await logActivity({
        orgId: project.orgId,
        userId: req.user._id,
        action: 'project_updated',
        message: `${req.user.name} updated project "${project.name}"`,
        targetType: 'project',
        targetId: project._id,
      });
    }

    await project.populate('createdBy', 'name avatar');

    return res.status(200).json({
      success: true,
      data: { project },
    });
  } catch (error) {
    next(error);
  }
};

// ─── DELETE PROJECT ───────────────────────────────────────────────────────────

/**
 * Permanently deletes a project and ALL its tasks.
 * Only Admin or Owner can delete projects.
 *
 * Cascade deletion: we must delete all tasks in this project before or after
 * deleting the project. We delete tasks first to avoid orphaned task documents
 * with a projectId pointing to a non-existent project.
 *
 * In production: use a MongoDB transaction so both deletes are atomic.
 * If tasks delete but project delete fails, you get orphaned tasks.
 * For portfolio scale: sequential delete with error handling is acceptable.
 *
 * @route  DELETE /api/v1/projects/:projectId
 * @access Private (JWT + Admin or Owner)
 */
const deleteProject = async (req, res, next) => {
  try {
    const { projectId } = req.params;

    const project = await Project.findById(projectId);
    if (!project) {
      return next(new ApiError(404, 'Project not found.'));
    }

    // Verify Admin or Owner role.
    await checkOrgMembership(req.user._id, project.orgId, ['Owner', 'Admin']);

    const projectName = project.name; // save before deletion for the activity log
    const orgId = project.orgId;      // save before deletion

    // Step 1: Delete all tasks in this project.
    // deleteMany returns { deletedCount: N } — we log but don't fail if count is 0.
    const { deletedCount } = await Task.deleteMany({ projectId });

    // Step 2: Delete the project itself.
    await Project.findByIdAndDelete(projectId);

    await logActivity({
      orgId,
      userId: req.user._id,
      action: 'project_deleted',
      message: `${req.user.name} deleted project "${projectName}" and its ${deletedCount} task(s)`,
      targetType: 'project',
      targetId: projectId,
    });

    return res.status(200).json({
      success: true,
      data: {
        message: `Project "${projectName}" and ${deletedCount} task(s) have been permanently deleted.`,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createProject,
  getOrgProjects,
  getProject,
  updateProject,
  deleteProject,
};