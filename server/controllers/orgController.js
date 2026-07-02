/**
 * orgController.js — Handles all organization HTTP requests.
 *
 * Functions:
 *   createOrg         POST /api/v1/orgs/
 *   getMyOrgs         GET  /api/v1/orgs/mine
 *   getOrg            GET  /api/v1/orgs/:orgId
 *   inviteMember      POST /api/v1/orgs/:orgId/members
 *   removeMember      DELETE /api/v1/orgs/:orgId/members/:userId
 *   updateMemberRole  PATCH /api/v1/orgs/:orgId/members/:userId/role
 *   deleteOrg         DELETE /api/v1/orgs/:orgId
 */

const Organization = require('../models/Organization');
const Membership = require('../models/Membership');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { emitToOrg } = require('../socket/socketHandler');
const { logActivity } = require('../services/activityService');
const { sendMemberAddedEmail } = require('../services/emailService');

// ─── CREATE ORGANIZATION ──────────────────────────────────────────────────────

/**
 * Creates a new organization and makes the creator its Owner.
 * Two database writes happen in sequence: create Org, then create Membership.
 * In a financial system, we would use a MongoDB transaction to make these atomic.
 * For a portfolio app, sequential writes with error handling is acceptable.
 *
 * @route  POST /api/v1/orgs/
 * @access Private (requires JWT)
 */
const createOrg = async (req, res, next) => {
  try {
    const { name, description } = req.body;

    // Create the organization. The pre-save hook generates the slug automatically.
    // ownerId is the currently authenticated user.
    const org = await Organization.create({
      name,
      description: description || '',
      ownerId: req.user._id,
    });

    // Create the Owner membership for the creator.
    // This must happen immediately — an org with no Owner is an invalid state.
    const membership = await Membership.create({
      userId: req.user._id,
      orgId: org._id,
      role: 'Owner',
    });

    // Log the creation event to the activity feed.
    await logActivity({
      orgId: org._id,
      userId: req.user._id,
      action: 'org_created',
      message: `${req.user.name} created the organization`,
      targetType: 'organization',
      targetId: org._id,
    });

    return res.status(201).json({
      success: true,
      data: {
        organization: org,
        membership,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET MY ORGANIZATIONS ─────────────────────────────────────────────────────

/**
 * Returns all organizations the authenticated user belongs to,
 * enriched with their role and member count in each.
 *
 * Query pattern: find memberships → populate org data → count members per org.
 * Uses Promise.all to run member count queries in parallel, not sequentially.
 *
 * @route  GET /api/v1/orgs/mine
 * @access Private (requires JWT)
 */
const getMyOrgs = async (req, res, next) => {
  try {
    // Find all memberships for this user and populate the linked org document.
    // The 'orgId' field in Membership references Organization.
    // .populate() replaces the ObjectId with the actual Organization document.
    const memberships = await Membership.find({ userId: req.user._id }).populate({
      path: 'orgId',
      select: 'name slug description ownerId createdAt',
      // Only populate specific fields to avoid sending unnecessary data.
      populate: {
        path: 'ownerId',
        select: 'name email avatar',
        // Nested populate: within each org, also populate the owner's user data.
        // This gives the frontend the owner's name/avatar to display.
      },
    });

    // Filter out any memberships where orgId is null.
    // This can happen if an org was deleted but its memberships were not cleaned up.
    const validMemberships = memberships.filter((m) => m.orgId !== null);

    // Enrich each membership with member count.
    // Promise.all runs all countDocuments queries concurrently (in parallel).
    // Without Promise.all, these would run sequentially — N queries * ~10ms each.
    // With Promise.all, all N queries run simultaneously — total time ≈ one query.
    const organizations = await Promise.all(
      validMemberships.map(async (membership) => {
        const memberCount = await Membership.countDocuments({ orgId: membership.orgId._id });

        // Build the response shape for each org.
        // Spread the org's plain object, then add the membership-specific fields.
        return {
          ...membership.orgId.toObject(),
          // toObject() converts the Mongoose Document to a plain JS object.
          // Required before spreading — you cannot spread a Mongoose proxy.
          role: membership.role,
          joinedAt: membership.joinedAt,
          memberCount,
        };
      })
    );

    return res.status(200).json({
      success: true,
      data: { organizations },
    });
  } catch (error) {
    next(error);
  }
};

// ─── GET SINGLE ORGANIZATION ──────────────────────────────────────────────────

/**
 * Returns a single organization's details with member list.
 * Verifies the requester is a member before returning data.
 * (getOrg route uses only 'protect' middleware — membership check is here.)
 *
 * @route  GET /api/v1/orgs/:orgId
 * @access Private (requires JWT + must be a member)
 */
const getOrg = async (req, res, next) => {
  try {
    const { orgId } = req.params;

    // Verify the requesting user is actually a member of this org.
    // We cannot use requireRole here (route only has 'protect') so we check manually.
    const requesterMembership = await Membership.findOne({
      userId: req.user._id,
      orgId,
    });

    if (!requesterMembership) {
      return next(new ApiError(403, 'You are not a member of this organization.'));
    }

    // Fetch the organization with owner details populated.
    const org = await Organization.findById(orgId).populate(
      'ownerId',
      'name email avatar'
    );

    if (!org) {
      return next(new ApiError(404, 'Organization not found.'));
    }

    // Fetch all members with their user data.
    const memberships = await Membership.find({ orgId })
      .populate('userId', 'name email avatar')
      .sort({ joinedAt: 1 });
    // Sort by joinedAt ascending: owner appears first (they joined when org was created).

    return res.status(200).json({
      success: true,
      data: {
        organization: org,
        members: memberships.map((m) => ({
          // Shape each member entry for the frontend.
          userId: m.userId,  // populated User document
          role: m.role,
          joinedAt: m.joinedAt,
          membershipId: m._id,
        })),
        memberCount: memberships.length,
        role: requesterMembership.role, // the requesting user's own role in this org
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── INVITE MEMBER ────────────────────────────────────────────────────────────

/**
 * Adds an existing DevSync user to the organization as a Member.
 *
 * Critical design decision: We only invite users who already have accounts.
 * We do NOT send signup emails or create magic links.
 * If the email is not found: 400 error with a message to register first.
 *
 * The RBAC middleware (requireRole('Owner', 'Admin')) runs before this.
 * By the time we reach here, the requester is guaranteed to be Owner or Admin.
 *
 * @route  POST /api/v1/orgs/:orgId/members
 * @access Private (JWT + Owner or Admin role)
 */
const inviteMember = async (req, res, next) => {
  try {
    const { orgId } = req.params;
    const { email } = req.body;

    // Find the user to be added by their email address.
    const userToAdd = await User.findOne({ email: email.toLowerCase() });

    // If no account found: do NOT create one, do NOT send a signup email.
    // The product requirement is explicit: users must register themselves first.
    if (!userToAdd) {
      return next(
        new ApiError(
          400,
          `No account found with email "${email}". Please ask them to register at DevSync first.`
        )
      );
    }

    // Check if the user is already a member of this org.
    // Attempting to create a duplicate would fail on the unique index anyway,
    // but checking first gives a cleaner, more specific error message.
    const existingMembership = await Membership.findOne({
      userId: userToAdd._id,
      orgId,
    });

    if (existingMembership) {
      return next(
        new ApiError(400, `${userToAdd.name} is already a member of this organization.`)
      );
    }

    // Create the membership with role 'Member'.
    // All invites start as Member. Role can be upgraded via updateMemberRole.
    const membership = await Membership.create({
      userId: userToAdd._id,
      orgId,
      role: 'Member',
    });

    // Fetch the org name for the email and activity log.
    const org = await Organization.findById(orgId).select('name');

    // Send a courtesy notification email to the added user.
    // Fire-and-forget: we do NOT await this to block the response.
    // Even if email fails, the membership was created successfully.
    sendMemberAddedEmail(userToAdd.email, org.name, req.user.name);

    // Log the activity.
    await logActivity({
      orgId,
      userId: req.user._id,
      action: 'member_added',
      message: `${req.user.name} added ${userToAdd.name} to the organization`,
      targetType: 'user',
      targetId: userToAdd._id,
    });

    // Populate userId before sending the response so the frontend has user details.
    const populatedMembership = await membership.populate('userId', 'name email avatar');

    // ── REAL-TIME BROADCAST ────────────────────────────────────────────────
    // Without this, only the inviting user's browser knows a member was added.
    // Other tabs/users viewing this org only find out on next page refresh.
    // emitToOrg pushes the new membership to everyone currently in this org's room,
    // so their member list updates instantly — same mechanism as task events.
    emitToOrg(orgId, 'member:added', {
      membership: populatedMembership.toObject(),
    });

    return res.status(201).json({
      success: true,
      data: { membership: populatedMembership },
    });
  } catch (error) {
    // MongoDB unique index violation: race condition where two admins simultaneously
    // invited the same person. The compound unique index caught it.
    if (error.code === 11000) {
      return next(new ApiError(400, 'This user is already a member of the organization.'));
    }
    next(error);
  }
};

// ─── REMOVE MEMBER ────────────────────────────────────────────────────────────

/**
 * Removes a member from the organization.
 * The Owner cannot be removed by anyone — they must delete the org or transfer ownership.
 * Admins can remove Members. Owners can remove both Admins and Members.
 *
 * @route  DELETE /api/v1/orgs/:orgId/members/:userId
 * @access Private (JWT + Owner or Admin role via RBAC)
 */
const removeMember = async (req, res, next) => {
  try {
    const { orgId, userId } = req.params;

    // Find the membership of the user to be removed.
    const targetMembership = await Membership.findOne({ userId, orgId });

    if (!targetMembership) {
      return next(new ApiError(404, 'This user is not a member of the organization.'));
    }

    // The Owner cannot be removed. This protects against orgs becoming ownerless.
    if (targetMembership.role === 'Owner') {
      return next(
        new ApiError(
          400,
          'The organization Owner cannot be removed. Delete the organization or transfer ownership instead.'
        )
      );
    }

    // Additional check: Admins cannot remove other Admins — only Owners can.
    // req.userRole is set by the requireRole middleware.
    if (req.userRole === 'Admin' && targetMembership.role === 'Admin') {
      return next(new ApiError(403, 'Admins cannot remove other Admins. Only the Owner can.'));
    }

    // Fetch the user being removed for the activity log message.
    const removedUser = await User.findById(userId).select('name');

    // Delete the membership document.
    await Membership.findByIdAndDelete(targetMembership._id);

    await logActivity({
      orgId,
      userId: req.user._id,
      action: 'member_removed',
      message: `${req.user.name} removed ${removedUser?.name || 'a user'} from the organization`,
      targetType: 'user',
      targetId: userId,
    });

    return res.status(200).json({
      success: true,
      data: { message: `${removedUser?.name || 'User'} has been removed from the organization.` },
    });
  } catch (error) {
    next(error);
  }
};

// ─── UPDATE MEMBER ROLE ───────────────────────────────────────────────────────

/**
 * Updates a member's role. Only the Owner can do this.
 * Cannot change the Owner's own role (would leave the org without an Owner).
 * Role can only be set to 'Admin' or 'Member' — never 'Owner' through this endpoint.
 * (Ownership transfer would require a dedicated separate flow.)
 *
 * @route  PATCH /api/v1/orgs/:orgId/members/:userId/role
 * @access Private (JWT + Owner role only via RBAC)
 */
const updateMemberRole = async (req, res, next) => {
  try {
    const { orgId, userId } = req.params;
    const { role } = req.body;

    // Find the membership to update.
    const targetMembership = await Membership.findOne({ userId, orgId });

    if (!targetMembership) {
      return next(new ApiError(404, 'This user is not a member of the organization.'));
    }

    // The Owner's role cannot be changed. This prevents the org from losing its Owner.
    if (targetMembership.role === 'Owner') {
      return next(
        new ApiError(
          400,
          "The Owner's role cannot be changed. To transfer ownership, use the dedicated ownership transfer feature."
        )
      );
    }

    // Guard against promoting someone to Owner via this endpoint.
    // Ownership transfer is a deliberate, separate action — not a simple role update.
    if (role === 'Owner') {
      return next(
        new ApiError(
          400,
          "Cannot set role to Owner via this endpoint. Use the ownership transfer feature."
        )
      );
    }

    // Fetch the user being updated for the activity log message.
    const targetUser = await User.findById(userId).select('name');

    const previousRole = targetMembership.role;
    targetMembership.role = role;
    await targetMembership.save();

    await logActivity({
      orgId,
      userId: req.user._id,
      action: 'member_role_updated',
      message: `${req.user.name} changed ${targetUser?.name || 'a member'}'s role from ${previousRole} to ${role}`,
      targetType: 'user',
      targetId: userId,
    });

    return res.status(200).json({
      success: true,
      data: { membership: targetMembership },
    });
  } catch (error) {
    next(error);
  }
};

// ─── DELETE ORGANIZATION ──────────────────────────────────────────────────────

/**
 * Permanently deletes the organization and all its memberships.
 * Only the Owner can delete an org.
 * Future sessions will also delete associated projects, tasks, and activity logs.
 *
 * @route  DELETE /api/v1/orgs/:orgId
 * @access Private (JWT + Owner role only via RBAC)
 */
const deleteOrg = async (req, res, next) => {
  try {
    const { orgId } = req.params;

    // Delete all memberships in the org first.
    // If we deleted the org first and then memberships failed, we'd have
    // orphaned memberships pointing to a non-existent org.
    await Membership.deleteMany({ orgId });

    // Delete the organization document itself.
    await Organization.findByIdAndDelete(orgId);

    // Note: Projects, Tasks, ActivityLogs belonging to this org are NOT yet deleted here.
    // We add cascade deletion in Session 6 when we build Project/Task models.
    // For now, those orphaned documents cause no visible problems.

    return res.status(200).json({
      success: true,
      data: { message: 'Organization has been permanently deleted.' },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createOrg,
  getMyOrgs,
  getOrg,
  inviteMember,
  removeMember,
  updateMemberRole,
  deleteOrg,
};