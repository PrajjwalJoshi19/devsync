/**
 * ProjectPage.jsx — Kanban task board for a single project.
 *
 * Architecture:
 *   This is the most feature-rich page in DevSync.
 *
 *   Data loading sequence (order matters):
 *     1. fetchProject()       → gets name, description, orgId, color, status
 *     2. [parallel] fetchTasks(orgId) + fetchMembers(orgId)
 *        fetchTasks: all tasks for this project
 *        fetchMembers: org members needed for the assignee dropdown
 *
 *   Why wait for project before fetching tasks/members?
 *     The URL has projectId but NOT orgId. Both tasks and members endpoints
 *     require orgId. We get orgId from the project response.
 *
 *   Socket.io connection:
 *     useSocket(orgId) creates the connection only when orgId is available.
 *     orgId = project?.orgId?._id || project?.orgId
 *     While project is loading, orgId is undefined → useSocket returns null.
 *     Once project loads, orgId is set → useSocket creates the connection.
 *     This is lazy connection: we connect to the right room only when ready.
 *
 *   Optimistic status changes:
 *     User clicks status badge → task status changes in UI immediately
 *     API call runs in background → on error, rollback + toast
 *     The socket event handles updating other users' views
 *
 *   Real-time events:
 *     task:created  → add to tasks if belongs to this project
 *     task:updated  → replace task in state by _id
 *     task:deleted  → remove task from state by _id
 *
 *   Task grouping:
 *     filteredTasks = tasks filtered by (search + priority + assignee) via useMemo
 *     tasksByStatus = filteredTasks grouped into { todo, inprogress, done }
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Plus, Search, ArrowLeft, CheckSquare } from 'lucide-react';
import toast from 'react-hot-toast';
import AppLayout from '../components/layout/AppLayout';
import TaskCard from '../components/TaskCard';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Badge from '../components/ui/Badge';
import Avatar from '../components/ui/Avatar';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton, SkeletonStyles } from '../components/ui/Skeleton';
import useSocket from '../hooks/useSocket';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

// ─── CONSTANTS ────────────────────────────────────────────────────────────────

// Defines the three kanban columns — order matters for display
const STATUS_COLUMNS = [
  { key: 'todo',       label: 'Todo',        dotColor: '#8B949E' },
  { key: 'inprogress', label: 'In Progress', dotColor: '#58A6FF' },
  { key: 'done',       label: 'Done',        dotColor: '#3FB950' },
];

const PRIORITY_FILTER_OPTIONS = [
  { value: 'all',    label: 'All priorities' },
  { value: 'high',   label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low',    label: 'Low' },
];

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────

const ProjectPage = () => {
  const { projectId } = useParams();

  return (
    <AppLayout>
      <ProjectContent projectId={projectId} />
    </AppLayout>
  );
};

// ─── PROJECT CONTENT ──────────────────────────────────────────────────────────

const ProjectContent = ({ projectId }) => {
  const { user } = useAuth();
  const navigate  = useNavigate();
  const location  = useLocation();
  const locationState = location.state || {};

  // ── CORE DATA ─────────────────────────────────────────────────────────────
  const [project, setProject]   = useState(null);
  const [tasks, setTasks]       = useState([]);
  const [members, setMembers]   = useState([]);  // org members for assignee dropdown
  const [userRole, setUserRole] = useState(null);

  // ── LOADING FLAGS ─────────────────────────────────────────────────────────
  const [projectLoading, setProjectLoading] = useState(true);
  const [tasksLoading, setTasksLoading]     = useState(true);

  // ── FILTER STATE ──────────────────────────────────────────────────────────
  const [searchQuery, setSearchQuery]         = useState('');
  const [priorityFilter, setPriorityFilter]   = useState('all');
  const [assigneeFilter, setAssigneeFilter]   = useState('all');

  // ── MODAL STATE ───────────────────────────────────────────────────────────
  const [taskModalOpen, setTaskModalOpen]   = useState(false);
  const [editingTask, setEditingTask]       = useState(null);  // null = create, object = edit

  // ── SOCKET ────────────────────────────────────────────────────────────────
  // orgId comes from the project document. Null until project loads.
  // useSocket handles null gracefully (returns null socket, no connection).
  const orgId  = project?.orgId?._id || project?.orgId || null;
  const socket = useSocket(orgId);

  // ── FETCH PROJECT ─────────────────────────────────────────────────────────
  const fetchProject = useCallback(async () => {
    setProjectLoading(true);
    try {
      const response = await api.get(`/projects/${projectId}`);
      setProject(response.data.data.project);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load project');
      navigate(-1);  // go back if project not found
    } finally {
      setProjectLoading(false);
    }
  }, [projectId, navigate]);

  // ── FETCH TASKS + MEMBERS ─────────────────────────────────────────────────
  const fetchTasksAndMembers = useCallback(async (oid) => {
    setTasksLoading(true);
    try {
      const [tasksRes, membersRes] = await Promise.all([
        // All tasks for this project (no status filter — we group client-side)
        api.get(`/tasks?orgId=${oid}&projectId=${projectId}`),
        // Org members for the assignee selector in the modal.
        // This response also includes the current user's role in the org.
        api.get(`/orgs/${oid}`),
      ]);
      setTasks(tasksRes.data.data.tasks || []);
      setMembers(membersRes.data.data.members || []);
      setUserRole(membersRes.data.data.role);
    } catch (err) {
      console.error('Failed to load tasks/members:', err);
    } finally {
      setTasksLoading(false);
    }
  }, [projectId]);

  // ── INITIALIZATION ────────────────────────────────────────────────────────
  // Step 1: fetch project
  useEffect(() => {
    fetchProject();
  }, [fetchProject]);

  // Step 2: once project is loaded (orgId available), fetch tasks and members
  useEffect(() => {
    if (orgId) {
      fetchTasksAndMembers(orgId);
    }
  }, [orgId, fetchTasksAndMembers]);

  // ── SOCKET EVENTS ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    // ── task:created ──
    // Server emits this when any user creates a task in this org.
    // We check if the task belongs to our project before adding it.
    const handleTaskCreated = ({ task }) => {
      if (!task) return;

      // The task's projectId may be an object (populated) or a string ID.
      const taskProjectId = task.projectId?._id || task.projectId;
      if (taskProjectId !== projectId) return;  // different project, ignore

      // Add task to local state
      setTasks(prev => {
        // Guard against duplicate (e.g., if our own create already added it)
        if (prev.some(t => t._id === task._id)) return prev;
        return [task, ...prev];
      });

      // Show a notification if someone else created it (not the current user)
      const creatorId = task.createdBy?._id || task.createdBy;
      if (creatorId !== user?._id) {
        toast(`New task: "${task.title}"`, { icon: '📋', duration: 3000 });
      }
    };

    // ── task:updated ──
    // Server emits this when any user updates a task.
    const handleTaskUpdated = ({ task }) => {
      if (!task) return;

      const taskProjectId = task.projectId?._id || task.projectId;
      if (taskProjectId !== projectId) return;

      // Replace the old task object with the new one (same _id)
      setTasks(prev =>
        prev.map(t => t._id === task._id ? task : t)
      );
    };

    // ── task:deleted ──
    // Server emits { taskId, orgId } — task no longer exists in DB
    const handleTaskDeleted = ({ taskId }) => {
      if (!taskId) return;
      setTasks(prev => prev.filter(t => t._id !== taskId));
    };

    socket.on('task:created',  handleTaskCreated);
    socket.on('task:updated',  handleTaskUpdated);
    socket.on('task:deleted',  handleTaskDeleted);

    // Cleanup: critical to remove listeners on unmount or socket change
    return () => {
      socket.off('task:created',  handleTaskCreated);
      socket.off('task:updated',  handleTaskUpdated);
      socket.off('task:deleted',  handleTaskDeleted);
    };
  }, [socket, projectId, user?._id]);  // re-run when socket or projectId changes

  // ── OPTIMISTIC STATUS CHANGE ──────────────────────────────────────────────
  /**
   * Changes a task's status optimistically:
   *   1. Update local state immediately (instant UI)
   *   2. Call API in background
   *   3. If API fails: rollback + show error
   *
   * The Socket.io 'task:updated' event will update OTHER users' views.
   * We don't need the socket event for our own view — we already updated optimistically.
   */
  const handleStatusChange = async (taskId, newStatus) => {
    // Save rollback snapshot before modifying
    const previousTasks = [...tasks];

    // Immediately update local state (optimistic)
    setTasks(prev =>
      prev.map(t => t._id === taskId ? { ...t, status: newStatus } : t)
    );

    try {
      await api.patch(`/tasks/${taskId}`, { status: newStatus });
      // API success: nothing more to do (UI is already correct)
    } catch (err) {
      // API failed: rollback to previous state
      setTasks(previousTasks);
      toast.error(err.response?.data?.message || 'Failed to update task status');
    }
  };

  // ── TASK DELETION ─────────────────────────────────────────────────────────
  const handleDeleteTask = async (taskId, taskTitle) => {
    if (!window.confirm(`Delete "${taskTitle}"? This cannot be undone.`)) return;

    const previousTasks = [...tasks];
    // Optimistically remove from UI
    setTasks(prev => prev.filter(t => t._id !== taskId));

    try {
      await api.delete(`/tasks/${taskId}`);
      toast.success(`"${taskTitle}" deleted`);
    } catch (err) {
      setTasks(previousTasks);  // rollback
      toast.error(err.response?.data?.message || 'Failed to delete task');
    }
  };

  // ── TASK MODAL CALLBACKS ──────────────────────────────────────────────────
  const openCreateModal = () => {
    setEditingTask(null);  // null signals "create mode"
    setTaskModalOpen(true);
  };

  const openEditModal = (task) => {
    setEditingTask(task);  // object signals "edit mode"
    setTaskModalOpen(true);
  };

 const handleTaskSaved = (savedTask, isEdit) => {
    if (isEdit) {
      // Replace the edited task — .map() only updates existing entries, never adds
      // new ones, so this is naturally safe from duplication regardless of socket timing.
      setTasks(prev => prev.map(t => t._id === savedTask._id ? savedTask : t));
    } else {
      // Guard against a race with the Socket.io 'task:created' broadcast.
      // The server emits 'task:created' to EVERY socket in the org room,
      // including the tab that just created the task. If that socket event
      // arrives before this HTTP response does, the task is already in our
      // list — adding it again here would create a visible duplicate with
      // an identical _id, which also breaks React's key-based rendering.
      setTasks(prev => {
        if (prev.some(t => t._id === savedTask._id)) return prev;
        return [savedTask, ...prev];
      });
    }
    setTaskModalOpen(false);
    setEditingTask(null);
  };

  // ── CLIENT-SIDE FILTERING ─────────────────────────────────────────────────
  /**
   * useMemo computes the filtered task list only when its dependencies change.
   * Without useMemo, this filtering runs on every render (expensive for large lists).
   * With useMemo: only recalculated when tasks, searchQuery, or filters change.
   */
  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      // Search filter: case-insensitive substring match on title
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (!task.title.toLowerCase().includes(q)) return false;
      }

      // Priority filter: 'all' means show everything
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;

      // Assignee filter: 'all' shows all, 'unassigned' shows null assignees
      if (assigneeFilter === 'unassigned' && task.assigneeId) return false;
      if (assigneeFilter !== 'all' && assigneeFilter !== 'unassigned') {
        if (task.assigneeId?._id !== assigneeFilter) return false;
      }

      return true;
    });
  }, [tasks, searchQuery, priorityFilter, assigneeFilter]);

  /**
   * Groups filtered tasks by their status field.
   * Returns an object: { todo: [...], inprogress: [...], done: [...] }
   */
  const tasksByStatus = useMemo(() => {
    const groups = { todo: [], inprogress: [], done: [] };
    filteredTasks.forEach(task => {
      if (groups[task.status] !== undefined) {
        groups[task.status].push(task);
      }
    });
    return groups;
  }, [filteredTasks]);

  // ── ASSIGNEE FILTER OPTIONS (built from members list) ─────────────────────
  const assigneeOptions = useMemo(() => [
    { value: 'all',        label: 'All assignees' },
    { value: 'unassigned', label: 'Unassigned' },
    ...members.map(m => ({
      value: m.userId?._id,
      label: m.userId?.name || m.userId?.email || 'Unknown',
    })).filter(opt => opt.value),
  ], [members]);

  // ── PERMISSIONS ───────────────────────────────────────────────────────────
  const canCreateTask = !!userRole; // any org member can create tasks

  // ── LOADING STATE ─────────────────────────────────────────────────────────
  if (projectLoading) {
    return (
      <div>
        <div className="h-8 rounded mb-2" style={{ backgroundColor: '#21262D', width: '250px' }} />
        <div className="h-4 rounded mb-8" style={{ backgroundColor: '#21262D', width: '380px' }} />
        <div className="grid grid-cols-3 gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="rounded-lg p-3 space-y-2" style={{ backgroundColor: '#161B22' }}>
              {[1, 2, 3].map(j => <Skeleton key={j} className="h-20 rounded-lg" />)}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!project) return null;

  return (
    <div className="flex flex-col h-full">
      <SkeletonStyles />

      {/* ── PROJECT HEADER ────────────────────────────────────────────── */}
      <div className="mb-5">
        {/* Back button */}
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm mb-4 transition-colors"
          style={{ color: '#8B949E' }}
          onMouseEnter={e => e.currentTarget.style.color = '#E6EDF3'}
          onMouseLeave={e => e.currentTarget.style.color = '#8B949E'}
        >
          <ArrowLeft size={14} />
          Back to organization
        </button>

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {/* Color accent */}
            <div
              className="w-2 h-8 rounded-full flex-shrink-0 mt-1"
              style={{ backgroundColor: project.color || '#7C6AF7' }}
            />
            <div>
              <h1 className="text-xl font-bold" style={{ color: '#E6EDF3' }}>
                {project.name}
              </h1>
              {project.description && (
                <p className="text-sm mt-0.5" style={{ color: '#8B949E' }}>
                  {project.description}
                </p>
              )}
            </div>
          </div>

          {/* Create task button */}
          {canCreateTask && (
            <Button variant="primary" size="sm" onClick={openCreateModal}>
              <Plus size={14} />
              New task
            </Button>
          )}
        </div>

        {/* Task count row */}
        <div className="flex items-center gap-2 mt-2 ml-5">
          <span className="text-xs" style={{ color: '#484F58' }}>
            {tasks.length} total task{tasks.length !== 1 ? 's' : ''}
          </span>
          <span style={{ color: '#30363D' }}>·</span>
          <span className="text-xs" style={{ color: '#484F58' }}>
            {tasks.filter(t => t.status === 'done').length} completed
          </span>
        </div>
      </div>

      {/* ── FILTER BAR ────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 mb-5 flex-wrap">

        {/* Search input */}
        <div className="relative flex-1 min-w-40 max-w-60">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: '#484F58' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search tasks..."
            className="w-full pl-8 pr-3 py-2 rounded-lg text-sm border outline-none transition-colors"
            style={{
              backgroundColor: '#161B22',
              borderColor: '#30363D',
              color: '#E6EDF3',
            }}
            onFocus={e => e.target.style.borderColor = '#7C6AF7'}
            onBlur={e => e.target.style.borderColor = '#30363D'}
          />
        </div>

        {/* Priority filter */}
        <Select
          value={priorityFilter}
          onChange={e => setPriorityFilter(e.target.value)}
          options={PRIORITY_FILTER_OPTIONS}
          className="min-w-[130px] max-w-[160px]"
        />

        {/* Assignee filter */}
        <Select
          value={assigneeFilter}
          onChange={e => setAssigneeFilter(e.target.value)}
          options={assigneeOptions}
          className="min-w-[140px] max-w-[180px]"
        />

        {/* Active filter count badge */}
        {(searchQuery || priorityFilter !== 'all' || assigneeFilter !== 'all') && (
          <button
            onClick={() => { setSearchQuery(''); setPriorityFilter('all'); setAssigneeFilter('all'); }}
            className="text-xs px-2.5 py-1.5 rounded-lg transition-colors"
            style={{ color: '#8B949E', backgroundColor: '#21262D' }}
            onMouseEnter={e => { e.currentTarget.style.backgroundColor = '#2D333B'; e.currentTarget.style.color = '#E6EDF3'; }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = '#21262D'; e.currentTarget.style.color = '#8B949E'; }}
          >
            Clear filters
          </button>
        )}
      </div>

      {/* ── KANBAN BOARD ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1 min-h-0">
        {STATUS_COLUMNS.map(column => (
          <KanbanColumn
            key={column.key}
            column={column}
            tasks={tasksByStatus[column.key] || []}
            loading={tasksLoading}
            currentUserId={user?._id}
            userRole={userRole}
            onEdit={openEditModal}
            onDelete={handleDeleteTask}
            onStatusChange={handleStatusChange}
            onCreateTask={canCreateTask ? openCreateModal : null}
          />
        ))}
      </div>

      {/* ── TASK MODAL (create + edit) ────────────────────────────────── */}
      {orgId && (
        <TaskModal
          isOpen={taskModalOpen}
          onClose={() => { setTaskModalOpen(false); setEditingTask(null); }}
          task={editingTask}
          orgId={orgId}
          projectId={projectId}
          members={members}
          userRole={userRole}
          currentUserId={user?._id}
          onSaved={handleTaskSaved}
        />
      )}
    </div>
  );
};

// ─── KANBAN COLUMN ────────────────────────────────────────────────────────────

/**
 * KanbanColumn — one of three status columns in the board.
 * Shows the column header with task count and a list of TaskCard components.
 */
const KanbanColumn = ({
  column, tasks, loading, currentUserId, userRole,
  onEdit, onDelete, onStatusChange, onCreateTask
}) => {
  return (
    <div
      className="flex flex-col rounded-lg overflow-hidden"
      style={{ backgroundColor: '#161B22', border: '1px solid #30363D' }}
    >
      {/* Column header */}
      <div
        className="flex items-center justify-between px-4 py-3 border-b flex-shrink-0"
        style={{ borderColor: '#21262D' }}
      >
        <div className="flex items-center gap-2">
          {/* Status color dot */}
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: column.dotColor }}
          />
          <span className="text-xs font-semibold" style={{ color: '#E6EDF3' }}>
            {column.label}
          </span>
          {/* Task count badge */}
          <span
            className="text-xs px-1.5 py-0.5 rounded-full"
            style={{ backgroundColor: '#21262D', color: '#8B949E' }}
          >
            {tasks.length}
          </span>
        </div>

        {/* Quick add task button */}
        {onCreateTask && (
          <button
            onClick={onCreateTask}
            className="w-5 h-5 rounded flex items-center justify-center transition-colors"
            style={{ color: '#484F58' }}
            title="Add task"
            onMouseEnter={e => { e.currentTarget.style.color = '#E6EDF3'; e.currentTarget.style.backgroundColor = '#21262D'; }}
            onMouseLeave={e => { e.currentTarget.style.color = '#484F58'; e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <Plus size={14} />
          </button>
        )}
      </div>

      {/* Column body — scrollable when many tasks */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2 min-h-[200px]">

        {/* Loading skeletons */}
        {loading && (
          <>
            <Skeleton className="h-20 rounded-lg" />
            <Skeleton className="h-16 rounded-lg" />
          </>
        )}

        {/* Empty column state */}
        {!loading && tasks.length === 0 && (
          <div className="flex items-center justify-center h-full py-8">
            <p className="text-xs text-center" style={{ color: '#484F58' }}>
              No tasks
            </p>
          </div>
        )}

        {/* Task cards */}
        {!loading && tasks.map(task => (
          <TaskCard
            key={task._id}
            task={task}
            currentUserId={currentUserId}
            userRole={userRole}
            onEdit={onEdit}
            onDelete={onDelete}
            onStatusChange={onStatusChange}
          />
        ))}
      </div>
    </div>
  );
};

// ─── TASK MODAL ───────────────────────────────────────────────────────────────

/**
 * TaskModal — handles both creating a new task and editing an existing one.
 *
 * Mode detection: editingTask prop is null = create mode, object = edit mode.
 *
 * Fields:
 *   title (required), description, assigneeId, status, priority, dueDate
 *
 * Permission notes:
 *   Members can create tasks but the assigneeId field is only shown to
 *   Admin/Owner — reassigning tasks is an administrative action.
 */
const TaskModal = ({
  isOpen, onClose, task, orgId, projectId, members, userRole, currentUserId, onSaved
}) => {
  const isEdit = !!task;

  // Form state — initialized from task when editing, defaults when creating
  const [title, setTitle]       = useState('');
  const [description, setDescription] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [status, setStatus]     = useState('todo');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate]   = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors]     = useState({});

  // Initialize form when the task changes (switching from create to edit or between tasks)
  useEffect(() => {
    if (task) {
      setTitle(task.title || '');
      setDescription(task.description || '');
      setAssigneeId(task.assigneeId?._id || '');
      setStatus(task.status || 'todo');
      setPriority(task.priority || 'medium');
      // Format dueDate to YYYY-MM-DD for the date input
      setDueDate(task.dueDate ? task.dueDate.substring(0, 10) : '');
    } else {
      // Reset to defaults for new task
      setTitle('');
      setDescription('');
      setAssigneeId('');
      setStatus('todo');
      setPriority('medium');
      setDueDate('');
    }
    setErrors({});
  }, [task, isOpen]);

  const isAdminOrOwner = userRole === 'Owner' || userRole === 'Admin';

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = {};
    if (!title.trim()) newErrors.title = 'Task title is required';
    else if (title.trim().length < 2) newErrors.title = 'Title must be at least 2 characters';
    if (Object.keys(newErrors).length > 0) { setErrors(newErrors); return; }

    setIsSubmitting(true);
    try {
      let response;
      const payload = {
        title: title.trim(),
        description: description.trim(),
        priority,
        dueDate: dueDate || null,
        ...(isAdminOrOwner && { assigneeId: assigneeId || null }),
        ...(isEdit && { status }),
        // Only include status in EDIT mode — new tasks always start as 'todo'
      };

      if (isEdit) {
        response = await api.patch(`/tasks/${task._id}`, payload);
        toast.success('Task updated');
      } else {
        response = await api.post('/tasks', {
          ...payload,
          orgId,
          projectId,
        });
        toast.success('Task created');
      }

      onSaved(response.data.data.task, isEdit);
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to ${isEdit ? 'update' : 'create'} task`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Build options for the assignee select
  const assigneeOptions = [
    { value: '', label: 'Unassigned' },
    ...members
      .filter(m => m.userId)
      .map(m => ({ value: m.userId._id, label: m.userId.name || m.userId.email })),
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit task` : 'Create task'}
      size="md"
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">

        {/* Title */}
        <Input
          label="Title"
          type="text"
          value={title}
          onChange={e => { setTitle(e.target.value); if (errors.title) setErrors(p => ({ ...p, title: undefined })); }}
          error={errors.title}
          placeholder="e.g. Fix login bug, Add dark mode"
          autoFocus
        />

        {/* Description */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium" style={{ color: '#E6EDF3' }}>
            Description
          </label>
          <textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Add more detail... (optional)"
            rows={3}
            className="w-full px-3 py-2.5 rounded-lg text-sm border outline-none resize-none transition-colors"
            style={{ backgroundColor: '#161B22', borderColor: '#30363D', color: '#E6EDF3' }}
            onFocus={e => e.target.style.borderColor = '#7C6AF7'}
            onBlur={e => e.target.style.borderColor = '#30363D'}
          />
        </div>

        {/* Priority + Status row */}
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Priority"
            value={priority}
            onChange={e => setPriority(e.target.value)}
            options={[
              { value: 'low',    label: '● Low' },
              { value: 'medium', label: '● Medium' },
              { value: 'high',   label: '● High' },
            ]}
          />

          {/* Status is only editable when editing — new tasks always start as todo */}
          {isEdit ? (
            <Select
              label="Status"
              value={status}
              onChange={e => setStatus(e.target.value)}
              options={[
                { value: 'todo',       label: 'Todo' },
                { value: 'inprogress', label: 'In Progress' },
                { value: 'done',       label: 'Done' },
              ]}
            />
          ) : (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" style={{ color: '#E6EDF3' }}>
                Status
              </label>
              <div
                className="h-[42px] flex items-center px-3 rounded-lg border"
                style={{ backgroundColor: '#161B22', borderColor: '#30363D' }}
              >
                <Badge type="status" value="todo" />
              </div>
            </div>
          )}
        </div>

        {/* Assignee + Due Date row */}
        <div className="grid grid-cols-2 gap-3">
          {/* Assignee — Admin/Owner only */}
          {isAdminOrOwner ? (
            <Select
              label="Assignee"
              value={assigneeId}
              onChange={e => setAssigneeId(e.target.value)}
              options={assigneeOptions}
            />
          ) : (
            <div />  // empty grid cell to maintain layout
          )}

          {/* Due date */}
          <Input
            label="Due date"
            type="date"
            value={dueDate}
            onChange={e => setDueDate(e.target.value)}
          />
        </div>

        {/* Actions */}
        <div className="flex gap-2 justify-end pt-1">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={isSubmitting}>
            {isEdit ? 'Save changes' : 'Create task'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default ProjectPage;