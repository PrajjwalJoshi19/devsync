/**
 * OrgPage.jsx — Organization workspace page.
 *
 * Sections:
 *   1. Header: org name, description, member count, your role
 *   2. Members section: list with role badges, invite and remove actions
 *   3. Recent activity feed: last 20 events in this org
 *
 * Role-based UI:
 *   We receive the current user's role from the API in response.data.role.
 *   Owner/Admin → see invite button, see remove button (not on Owner)
 *   Owner only → see role change dropdowns
 *   Member → read-only view
 *
 * Real-time:
 *   Connects to Socket.io via useSocket(orgId).
 *   Listens for 'member:added' and 'activity:new' events.
 *   Updates state immediately without re-fetching from the API.
 */

/**
 * OrgPage.jsx — Organization workspace page.
 *
 * Changes from Session 9:
 *   - Added projects section between header and members/activity columns
 *   - Added fetchProjects() call on mount
 *   - Added CreateProjectModal with name, description, color picker
 *   - Added ProjectCard component — clicking navigates to /projects/:id
 *     with navigation state for the breadcrumb
 *   - "New Project" button only visible to Owner and Admin
 *
 * New layout:
 *   1. Header (org name, meta, invite button)
 *   2. Projects section (NEW)
 *   3. Two columns: Members (3-col) + Activity (2-col)
 *
 * All Session 9 functionality (members, invite modal, change role, remove)
 * is unchanged and fully preserved.
 */

import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Users, FolderOpen, UserPlus, Trash2, Plus, CheckSquare, Archive
} from 'lucide-react';
import toast from 'react-hot-toast';
import AppLayout from '../components/layout/AppLayout';
import { SkeletonMember, SkeletonActivity, SkeletonCard } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import ActivityItem from '../components/ActivityItem';
import Badge from '../components/ui/Badge';
import Avatar from '../components/ui/Avatar';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import useSocket from '../hooks/useSocket';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useOrgs } from '../context/OrgContext';

// ─── PRESET PROJECT COLORS ────────────────────────────────────────────────────
// A curated palette for project color pickers.
// All colors from our design system — each looks good as a small dot/bar.
const PROJECT_COLORS = [
  '#7C6AF7', // brand purple
  '#58A6FF', // accent blue
  '#3FB950', // success green
  '#D29922', // warning amber
  '#F85149', // error red
  '#FF7B72', // coral
  '#A371F7', // light purple
  '#79C0FF', // light blue
];

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────

const OrgPage = () => {
  const { orgId } = useParams();

  return (
    <AppLayout>
      <OrgContent orgId={orgId} />
    </AppLayout>
  );
};

// ─── ORG CONTENT (inside OrgContext) ─────────────────────────────────────────

const OrgContent = ({ orgId }) => {
  const { user } = useAuth();
  const { refreshOrgs } = useOrgs();
  const navigate = useNavigate();

  // ── ORG + MEMBERS DATA ────────────────────────────────────────────────────
  const [org, setOrg]               = useState(null);
  const [members, setMembers]       = useState([]);
  const [activities, setActivities] = useState([]);
  const [userRole, setUserRole]     = useState(null);
  const [orgLoading, setOrgLoading] = useState(true);
  const [activityLoading, setActivityLoading] = useState(true);

  // ── PROJECTS DATA (NEW) ───────────────────────────────────────────────────
  const [projects, setProjects]             = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);

  // ── MODAL STATE ───────────────────────────────────────────────────────────
  const [inviteOpen, setInviteOpen]           = useState(false);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [removingUserId, setRemovingUserId]   = useState(null);
  const [changeRoleFor, setChangeRoleFor]     = useState(null);

  // ── SOCKET ────────────────────────────────────────────────────────────────
  const socket = useSocket(orgId);

  // ── FETCH FUNCTIONS ───────────────────────────────────────────────────────

  const fetchOrg = useCallback(async () => {
    setOrgLoading(true);
    try {
      const response = await api.get(`/orgs/${orgId}`);
      const { organization, members: memberList, role } = response.data.data;
      setOrg(organization);
      setMembers(memberList);
      setUserRole(role);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load organization');
    } finally {
      setOrgLoading(false);
    }
  }, [orgId]);

  const fetchActivity = useCallback(async () => {
    setActivityLoading(true);
    try {
      const response = await api.get(`/tasks/activity?orgId=${orgId}&limit=20`);
      setActivities(response.data.data.activities || []);
    } catch {
      // Non-critical — fail silently, just log
      console.error('Failed to load activity feed');
    } finally {
      setActivityLoading(false);
    }
  }, [orgId]);

  /**
   * Fetches active projects for this org.
   * We only show active by default; archived projects are visible in the filter.
   */
  const fetchProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      // status=active is the default in the controller but we pass it explicitly
      const response = await api.get(`/projects?orgId=${orgId}&status=active`);
      setProjects(response.data.data.projects || []);
    } catch {
      console.error('Failed to load projects');
    } finally {
      setProjectsLoading(false);
    }
  }, [orgId]);

  // ── INITIAL FETCH ─────────────────────────────────────────────────────────
  useEffect(() => {
    fetchOrg();
    fetchActivity();
    fetchProjects();
  }, [fetchOrg, fetchActivity, fetchProjects]);

  // ── SOCKET EVENTS ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    const handleMemberAdded = ({ membership }) => {
      if (!membership) return;
      setMembers(prev => {
        if (prev.some(m => m.userId?._id === membership.userId?._id)) return prev;
        return [...prev, membership];
      });
    };

    const handleActivityNew = ({ activity }) => {
      if (!activity) return;
      setActivities(prev => [activity, ...prev].slice(0, 20));
    };

    socket.on('member:added', handleMemberAdded);
    socket.on('activity:new', handleActivityNew);

    return () => {
      socket.off('member:added', handleMemberAdded);
      socket.off('activity:new', handleActivityNew);
    };
  }, [socket]);

  // ── MEMBER OPERATIONS ─────────────────────────────────────────────────────

  const handleRemoveMember = async (targetUserId, targetUserName) => {
    if (!window.confirm(`Remove ${targetUserName} from this organization?`)) return;

    setRemovingUserId(targetUserId);
    try {
      await api.delete(`/orgs/${orgId}/members/${targetUserId}`);
      setMembers(prev => prev.filter(m => m.userId?._id !== targetUserId));
      refreshOrgs();
      toast.success(`${targetUserName} has been removed`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove member');
    } finally {
      setRemovingUserId(null);
    }
  };

  const handleRoleChange = async (targetUserId, newRole) => {
    try {
      await api.patch(`/orgs/${orgId}/members/${targetUserId}/role`, { role: newRole });
      setMembers(prev =>
        prev.map(m => m.userId?._id === targetUserId ? { ...m, role: newRole } : m)
      );
      setChangeRoleFor(null);
      toast.success('Role updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update role');
    }
  };

  // ── COMPUTED ──────────────────────────────────────────────────────────────
  const canManageMembers  = userRole === 'Owner' || userRole === 'Admin';
  const canManageProjects = userRole === 'Owner' || userRole === 'Admin';

  // ── LOADING STATE ─────────────────────────────────────────────────────────
  if (orgLoading) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <div className="h-6 rounded mb-2" style={{ backgroundColor: '#21262D', width: '200px' }} />
          <div className="h-4 rounded" style={{ backgroundColor: '#21262D', width: '300px' }} />
        </div>
        <div className="rounded-lg p-5 border" style={{ backgroundColor: '#161B22', borderColor: '#30363D' }}>
          {[1, 2, 3].map(i => <SkeletonMember key={i} />)}
        </div>
      </div>
    );
  }

  if (!org) return null;

  return (
    <div className="max-w-5xl mx-auto">

      {/* ── HEADER ──────────────────────────────────────────────────── */}
      <div className="mb-6">
        <div className="flex items-start gap-3 mb-2">
          <div
            className="w-2 h-8 rounded-full flex-shrink-0 mt-1"
            style={{ backgroundColor: org.color || '#7C6AF7' }}
          />
          <div>
            <h1 className="text-xl font-bold" style={{ color: '#E6EDF3' }}>
              {org.name}
            </h1>
            {org.description && (
              <p className="text-sm mt-0.5" style={{ color: '#8B949E' }}>
                {org.description}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3 ml-5">
          <span className="text-xs" style={{ color: '#484F58' }}>
            {members.length} {members.length === 1 ? 'member' : 'members'}
          </span>
          <span style={{ color: '#30363D' }}>·</span>
          <Badge type="role" value={userRole} />
          {canManageMembers && (
            <>
              <span style={{ color: '#30363D' }}>·</span>
              <Button variant="secondary" size="sm" onClick={() => setInviteOpen(true)}>
                <UserPlus size={14} />
                Invite member
              </Button>
            </>
          )}
        </div>
      </div>

      {/* ── PROJECTS SECTION ────────────────────────────────────────── */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold" style={{ color: '#E6EDF3' }}>
            Projects
          </h2>
          {canManageProjects && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreateProjectOpen(true)}
            >
              <Plus size={14} />
              New project
            </Button>
          )}
        </div>

        {/* Loading skeleton */}
        {projectsLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[1, 2].map(i => <SkeletonCard key={i} />)}
          </div>
        )}

        {/* Empty state */}
        {!projectsLoading && projects.length === 0 && (
          <EmptyState
            icon={FolderOpen}
            heading="No active projects"
            subtext={canManageProjects
              ? 'Create a project to start organizing tasks.'
              : 'No projects yet. Ask an Admin to create one.'}
            size="sm"
            action={canManageProjects ? {
              label: 'Create project',
              onClick: () => setCreateProjectOpen(true),
            } : undefined}
          />
        )}

        {/* Project cards grid */}
        {!projectsLoading && projects.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {projects.map(project => (
              <ProjectCard
                key={project._id}
                project={project}
                onClick={() =>
                  navigate(`/projects/${project._id}`, {
                    // Pass state for breadcrumb display in Navbar
                    state: {
                      orgId:       org._id,
                      orgName:     org.name,
                      projectName: project.name,
                    },
                  })
                }
              />
            ))}
          </div>
        )}
      </div>

      {/* ── MEMBERS + ACTIVITY COLUMNS ───────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">

        {/* Members */}
        <div className="lg:col-span-3">
          <Section title="Members">
            {members.length === 0 ? (
              <EmptyState
                icon={Users}
                heading="No members yet"
                subtext="Invite team members to collaborate"
                size="sm"
              />
            ) : (
              <div className="divide-y" style={{ borderColor: '#21262D' }}>
                {members.map(member => (
                  <MemberRow
                    key={member.userId?._id}
                    member={member}
                    currentUserId={user?._id}
                    userRole={userRole}
                    isRemoving={removingUserId === member.userId?._id}
                    onRemove={() => handleRemoveMember(member.userId?._id, member.userId?.name)}
                    onChangeRole={() => setChangeRoleFor(member)}
                  />
                ))}
              </div>
            )}
          </Section>
        </div>

        {/* Activity */}
        <div className="lg:col-span-2">
          <Section title="Recent Activity">
            {activityLoading && (
              <div className="divide-y" style={{ borderColor: '#21262D' }}>
                {[1, 2, 3, 4].map(i => <SkeletonActivity key={i} />)}
              </div>
            )}
            {!activityLoading && activities.length === 0 && (
              <EmptyState
                icon={FolderOpen}
                heading="No activity yet"
                subtext="Actions in this organization appear here"
                size="sm"
              />
            )}
            {!activityLoading && activities.length > 0 && (
              <div className="divide-y" style={{ borderColor: '#21262D' }}>
                {activities.map(activity => (
                  <ActivityItem key={activity._id} activity={activity} />
                ))}
              </div>
            )}
          </Section>
        </div>
      </div>

      {/* ── MODALS ────────────────────────────────────────────────────── */}

      <InviteMemberModal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        orgId={orgId}
        onSuccess={(membership) => {
          setMembers(prev => [...prev, membership]);
          refreshOrgs();
          setInviteOpen(false);
          toast.success(`${membership.userId?.name || 'User'} has been added`);
        }}
      />

      <CreateProjectModal
        isOpen={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
        orgId={orgId}
        onSuccess={(project) => {
          setProjects(prev => [project, ...prev]);
          setCreateProjectOpen(false);
          toast.success(`Project "${project.name}" created`);
          // Navigate to the new project immediately
          navigate(`/projects/${project._id}`, {
            state: { orgId: org._id, orgName: org.name, projectName: project.name },
          });
        }}
      />

      {changeRoleFor && (
        <ChangeRoleModal
          isOpen={!!changeRoleFor}
          member={changeRoleFor}
          onClose={() => setChangeRoleFor(null)}
          onConfirm={(newRole) => handleRoleChange(changeRoleFor.userId?._id, newRole)}
          currentRole={changeRoleFor.role}
        />
      )}
    </div>
  );
};

// ─── SECTION WRAPPER ─────────────────────────────────────────────────────────

const Section = ({ title, children }) => (
  <div
    className="rounded-lg border overflow-hidden"
    style={{ backgroundColor: '#161B22', borderColor: '#30363D' }}
  >
    <div className="px-4 py-3 border-b" style={{ borderColor: '#21262D' }}>
      <h2 className="text-sm font-semibold" style={{ color: '#E6EDF3' }}>{title}</h2>
    </div>
    <div className="px-4 py-1">{children}</div>
  </div>
);

// ─── PROJECT CARD ─────────────────────────────────────────────────────────────

/**
 * ProjectCard — clickable card for a project in the org page.
 * Shows color accent, name, description, task progress, created by.
 */
const ProjectCard = ({ project, onClick }) => {
  // Completion percentage calculation
  const percent = project.taskCount > 0
    ? Math.round((project.completedCount / project.taskCount) * 100)
    : 0;

  return (
    <button
      onClick={onClick}
      className="text-left w-full rounded-lg p-4 border transition-all duration-150"
      style={{ backgroundColor: '#21262D', borderColor: '#30363D' }}
      onMouseEnter={e => {
        e.currentTarget.style.borderColor = '#484F58';
        e.currentTarget.style.backgroundColor = '#2D333B';
      }}
      onMouseLeave={e => {
        e.currentTarget.style.borderColor = '#30363D';
        e.currentTarget.style.backgroundColor = '#21262D';
      }}
    >
      {/* Color accent bar */}
      <div
        className="w-6 h-1 rounded-full mb-3"
        style={{ backgroundColor: project.color || '#7C6AF7' }}
      />

      {/* Name */}
      <h3 className="text-sm font-semibold mb-1 truncate" style={{ color: '#E6EDF3' }}>
        {project.name}
      </h3>

      {/* Description */}
      {project.description && (
        <p className="text-xs mb-3 line-clamp-2" style={{ color: '#8B949E' }}>
          {project.description}
        </p>
      )}

      {/* Progress bar */}
      {project.taskCount > 0 && (
        <div className="mb-3">
          <div className="flex justify-between text-xs mb-1" style={{ color: '#484F58' }}>
            <span>{project.completedCount}/{project.taskCount} tasks</span>
            <span>{percent}%</span>
          </div>
          <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: '#30363D' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${percent}%`,
                backgroundColor: percent === 100 ? '#3FB950' : '#7C6AF7',
              }}
            />
          </div>
        </div>
      )}

      {/* Footer: task count + created by avatar */}
      <div className="flex items-center justify-between">
        <span className="text-xs" style={{ color: '#484F58' }}>
          {project.taskCount ?? 0} task{project.taskCount !== 1 ? 's' : ''}
        </span>
        {project.createdBy && (
          <Avatar user={project.createdBy} size="xs" />
        )}
      </div>
    </button>
  );
};

// ─── MEMBER ROW ───────────────────────────────────────────────────────────────

const MemberRow = ({ member, currentUserId, userRole, isRemoving, onRemove, onChangeRole }) => {
  const memberUser    = member.userId;
  const isCurrentUser = memberUser?._id === currentUserId;
  const isMemberOwner = member.role === 'Owner';

  const canRemove =
    (userRole === 'Owner' || userRole === 'Admin') &&
    !isMemberOwner &&
    !isCurrentUser;

  const canChangeRole = userRole === 'Owner' && !isMemberOwner && !isCurrentUser;

  return (
    <div className="flex items-center gap-3 py-3">
      <Avatar user={memberUser} size="sm" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="text-sm font-medium truncate" style={{ color: '#E6EDF3' }}>
            {memberUser?.name}
          </p>
          {isCurrentUser && (
            <span className="text-xs" style={{ color: '#484F58' }}>(you)</span>
          )}
        </div>
        <p className="text-xs truncate" style={{ color: '#8B949E' }}>
          {memberUser?.email}
        </p>
      </div>
      <Badge type="role" value={member.role} />
      <div className="flex items-center gap-1">
        {canChangeRole && (
          <button
            onClick={onChangeRole}
            className="text-xs px-2 py-1 rounded transition-colors"
            style={{ color: '#8B949E' }}
            onMouseEnter={e => { e.currentTarget.style.backgroundColor = '#21262D'; e.currentTarget.style.color = '#E6EDF3'; }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = '#8B949E'; }}
          >
            Edit role
          </button>
        )}
        {canRemove && (
          <button
            onClick={onRemove}
            disabled={isRemoving}
            className="w-7 h-7 rounded flex items-center justify-center transition-colors"
            style={{ color: '#484F58' }}
            onMouseEnter={e => { if (!isRemoving) { e.currentTarget.style.color = '#F85149'; e.currentTarget.style.backgroundColor = 'rgba(248,81,73,0.08)'; }}}
            onMouseLeave={e => { e.currentTarget.style.color = '#484F58'; e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
};

// ─── INVITE MEMBER MODAL ──────────────────────────────────────────────────────

const InviteMemberModal = ({ isOpen, onClose, orgId, onSuccess }) => {
  const [email, setEmail]           = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError]           = useState(null);

  const handleClose = () => { setEmail(''); setError(null); onClose(); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return setError('Email address is required');
    if (!/\S+@\S+\.\S+/.test(email)) return setError('Please enter a valid email address');

    setIsSubmitting(true);
    setError(null);
    try {
      const response = await api.post(`/orgs/${orgId}/members`, { email: email.trim() });
      setEmail('');
      onSuccess(response.data.data.membership);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to invite member');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Invite member" size="sm">
      <p className="text-sm mb-4" style={{ color: '#8B949E' }}>
        Enter the email of a registered DevSync user.
      </p>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label="Email address"
          type="email"
          value={email}
          onChange={e => { setEmail(e.target.value); if (error) setError(null); }}
          error={error}
          placeholder="teammate@example.com"
          autoFocus
        />
        <div className="flex gap-2 justify-end pt-1">
          <Button type="button" variant="secondary" size="sm" onClick={handleClose}>Cancel</Button>
          <Button type="submit" variant="primary" size="sm" loading={isSubmitting}>
            <UserPlus size={14} />
            Add member
          </Button>
        </div>
      </form>
    </Modal>
  );
};

// ─── CREATE PROJECT MODAL ─────────────────────────────────────────────────────

/**
 * CreateProjectModal — form to create a new project in the org.
 * Fields: name (required), description (optional), color (preset palette).
 */
const CreateProjectModal = ({ isOpen, onClose, orgId, onSuccess }) => {
  const [name, setName]             = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor]           = useState('#7C6AF7');  // default: brand purple
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors]         = useState({});

  const handleClose = () => {
    setName(''); setDescription(''); setColor('#7C6AF7'); setErrors({});
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = {};
    if (!name.trim()) newErrors.name = 'Project name is required';
    else if (name.trim().length < 2) newErrors.name = 'Name must be at least 2 characters';
    else if (name.trim().length > 100) newErrors.name = 'Name cannot exceed 100 characters';
    if (description.length > 500) newErrors.description = 'Description cannot exceed 500 characters';

    if (Object.keys(newErrors).length > 0) { setErrors(newErrors); return; }

    setIsSubmitting(true);
    try {
      const response = await api.post('/projects', {
        orgId,
        name: name.trim(),
        description: description.trim(),
        color,
      });
      handleClose();
      onSuccess(response.data.data.project);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create project');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="New project" size="sm">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label="Project name"
          type="text"
          value={name}
          onChange={e => { setName(e.target.value); if (errors.name) setErrors(p => ({ ...p, name: undefined })); }}
          error={errors.name}
          placeholder="e.g. Backend API, Mobile App"
          autoFocus
        />

        <Input
          label="Description"
          type="text"
          value={description}
          onChange={e => { setDescription(e.target.value); if (errors.description) setErrors(p => ({ ...p, description: undefined })); }}
          error={errors.description}
          placeholder="Optional — what is this project for?"
        />

        {/* Color picker — preset swatches */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium" style={{ color: '#E6EDF3' }}>
            Color
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            {PROJECT_COLORS.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="w-6 h-6 rounded-full transition-transform"
                style={{
                  backgroundColor: c,
                  // Show a ring around the selected color
                  outline: color === c ? `2px solid ${c}` : 'none',
                  outlineOffset: '2px',
                  transform: color === c ? 'scale(1.2)' : 'scale(1)',
                }}
                title={c}
              />
            ))}
          </div>
        </div>

        <div className="flex gap-2 justify-end pt-1">
          <Button type="button" variant="secondary" size="sm" onClick={handleClose}>Cancel</Button>
          <Button type="submit" variant="primary" size="sm" loading={isSubmitting}>
            Create project
          </Button>
        </div>
      </form>
    </Modal>
  );
};

// ─── CHANGE ROLE MODAL ────────────────────────────────────────────────────────

const ChangeRoleModal = ({ isOpen, member, onClose, onConfirm, currentRole }) => {
  const [role, setRole]             = useState(currentRole);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (role === currentRole) { onClose(); return; }
    setIsSubmitting(true);
    await onConfirm(role);
    setIsSubmitting(false);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Change role — ${member?.userId?.name}`} size="sm">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          {['Admin', 'Member'].map(r => (
            <label
              key={r}
              className="flex items-start gap-3 p-3 rounded-lg cursor-pointer border"
              style={{
                backgroundColor: role === r ? 'rgba(124,106,247,0.08)' : 'transparent',
                borderColor: role === r ? 'rgba(124,106,247,0.3)' : '#30363D',
              }}
            >
              <input type="radio" name="role" value={r} checked={role === r}
                     onChange={() => setRole(r)} className="mt-0.5 accent-[#7C6AF7]" />
              <div>
                <div className="text-sm font-medium" style={{ color: '#E6EDF3' }}>{r}</div>
                <div className="text-xs mt-0.5" style={{ color: '#8B949E' }}>
                  {r === 'Admin'
                    ? 'Can invite/remove members and manage projects and tasks'
                    : 'Can create tasks and edit assigned tasks'}
                </div>
              </div>
            </label>
          ))}
        </div>
        <div className="flex gap-2 justify-end pt-1">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" size="sm" loading={isSubmitting}>Update role</Button>
        </div>
      </form>
    </Modal>
  );
};

export default OrgPage;