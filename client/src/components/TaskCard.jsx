/**
 * TaskCard.jsx — Compact task display card for kanban columns.
 *
 * Layout:
 *   ┌────────────────────────────────────────────┐
 *   │ ● Title text here            [✏] [🗑]       │  ← [✏][🗑] only on hover
 *   │ 📅 Jan 15 ⚠                                │  ← ⚠ only if overdue
 *   │ [● Todo]                              [PJ]  │
 *   └────────────────────────────────────────────┘
 *
 * Interactions:
 *   Click card body    → opens full task detail/edit modal
 *   Click status badge → shows a 2-option popover to switch to another status
 *   Click ✏ (hover)   → opens full edit modal
 *   Click 🗑 (hover)   → confirms then deletes task (Admin/Owner only)
 *
 * Status change popover: clicking the status badge shows a small floating
 * menu with the other two status options. This is called "quick status change"
 * — the user doesn't need to open the full modal for a simple status move.
 *
 * Optimistic updates: this component does NOT manage API calls.
 * It calls props.onStatusChange(taskId, newStatus) and the parent
 * (ProjectPage) handles the optimistic update and rollback.
 * This separation of concerns means TaskCard only renders — it has no data logic.
 *
 * Permission rules (visual only — server enforces the real checks):
 *   canEdit:   Owner | Admin | task is assigned to current user
 *   canDelete: Owner | Admin only
 */

import { useState, useEffect } from 'react';
import { Pencil, Trash2, Calendar, AlertCircle } from 'lucide-react';
import Avatar from './ui/Avatar';
import Badge from './ui/Badge';
import { formatDate, isOverdue } from '../utils/helpers';

// Priority indicator dot colors — must match our design system exactly
const PRIORITY_DOT_COLORS = {
  high:   '#F85149',  // error red
  medium: '#D29922',  // warning amber
  low:    '#3FB950',  // success green
};

// All three statuses — used to build the popover options
const STATUSES = ['todo', 'inprogress', 'done'];

/**
 * Renders a single task in a kanban column.
 *
 * @param {Object}   task            - Full task object with populated assigneeId, createdBy, projectId
 * @param {string}   currentUserId   - Logged-in user's _id for permission check
 * @param {string}   userRole        - 'Owner' | 'Admin' | 'Member'
 * @param {Function} onEdit          - Called with (task) when edit is triggered
 * @param {Function} onDelete        - Called with (taskId, taskTitle) for delete
 * @param {Function} onStatusChange  - Called with (taskId, newStatus) for quick status change
 */
const TaskCard = ({ task, currentUserId, userRole, onEdit, onDelete, onStatusChange }) => {
  // Controls the status change popover visibility
  const [showStatusMenu, setShowStatusMenu] = useState(false);

  // ── PERMISSIONS ────────────────────────────────────────────────────────────
  const isAssignedToMe = task.assigneeId?._id === currentUserId;
  // Members can only edit tasks assigned to them. Admin/Owner can edit anything.
  const canEdit   = userRole === 'Owner' || userRole === 'Admin' || isAssignedToMe;
  const canDelete = userRole === 'Owner' || userRole === 'Admin';

  // ── DUE DATE ───────────────────────────────────────────────────────────────
  // isOverdue() checks if the date is in the past.
  // We don't show overdue styling on completed tasks — that would be confusing.
  const due     = task.dueDate;
  const overdue = due && isOverdue(due) && task.status !== 'done';

  // ── CLOSE POPOVER ON OUTSIDE CLICK ─────────────────────────────────────────
  // When the status menu is open, clicking anywhere outside it should close it.
  // We add a one-time document click listener with a small setTimeout to prevent
  // the click that opened the menu from immediately closing it.
  useEffect(() => {
    if (!showStatusMenu) return;

    const closeMenu = () => setShowStatusMenu(false);

    // setTimeout with 0ms: pushes the event listener registration to the next
    // event loop tick, so the current click event doesn't immediately fire it.
    const timer = setTimeout(() => {
      document.addEventListener('click', closeMenu, { once: true });
      // { once: true } auto-removes the listener after it fires once
    }, 0);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', closeMenu);
    };
  }, [showStatusMenu]);

  /**
   * Handles clicking a status option in the popover.
   * Stops propagation to prevent the card body click from also firing.
   */
  const handleStatusSelect = (e, newStatus) => {
    e.stopPropagation();  // prevent card body onClick from firing
    setShowStatusMenu(false);
    if (newStatus !== task.status) {
      onStatusChange(task._id, newStatus);
    }
  };

  // ── RENDER ─────────────────────────────────────────────────────────────────
  return (
    <div
      // 'group' class is a Tailwind utility: child elements can use group-hover:
      // to show/hide themselves when the parent (this div) is hovered.
      className="group relative p-3 rounded-lg border cursor-pointer transition-all duration-150"
      style={{
        backgroundColor: '#21262D',
        borderColor: '#30363D',
        boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
      }}
      onMouseEnter={e => e.currentTarget.style.borderColor = '#484F58'}
      onMouseLeave={e => e.currentTarget.style.borderColor = '#30363D'}
      onClick={() => onEdit(task)}  // clicking the card body opens full detail
    >

      {/* ── TITLE ROW: priority dot + title + action buttons ───────────── */}
      <div className="flex items-start gap-2 mb-2">

        {/* Priority colored dot — 8px circle as per design spec */}
        <span
          className="w-2 h-2 rounded-full flex-shrink-0 mt-1.5"
          style={{ backgroundColor: PRIORITY_DOT_COLORS[task.priority] || '#8B949E' }}
          title={`${task.priority} priority`}
        />

        {/* Task title — line-clamp-2 truncates to 2 lines with ellipsis */}
        <p
          className="text-sm font-medium leading-snug flex-1 min-w-0 line-clamp-2"
          style={{ color: '#E6EDF3' }}
        >
          {task.title}
        </p>

        {/* Action buttons — opacity-0 normally, opacity-100 on parent hover */}
        {/* The group-hover:opacity-100 class makes them visible when the card is hovered */}
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 ml-1">

          {/* Edit button — only shown if user has permission */}
          {canEdit && (
            <ActionButton
              icon={<Pencil size={12} />}
              title="Edit task"
              onClick={e => {
                e.stopPropagation();  // prevent card body onClick
                onEdit(task);
              }}
              hoverColor="#E6EDF3"
              hoverBg="#2D333B"
            />
          )}

          {/* Delete button — only shown for Admin/Owner */}
          {canDelete && (
            <ActionButton
              icon={<Trash2 size={12} />}
              title="Delete task"
              onClick={e => {
                e.stopPropagation();
                onDelete(task._id, task.title);
              }}
              hoverColor="#F85149"
              hoverBg="rgba(248,81,73,0.12)"
            />
          )}
        </div>
      </div>

      {/* ── DUE DATE ─────────────────────────────────────────────────────── */}
      {due && (
        <div className="flex items-center gap-1.5 mb-2.5">
          <Calendar
            size={11}
            style={{ color: overdue ? '#F85149' : '#484F58' }}
          />
          <span
            className="text-xs"
            style={{ color: overdue ? '#F85149' : '#484F58' }}
          >
            {formatDate(due)}
          </span>
          {overdue && (
            <AlertCircle size={10} style={{ color: '#F85149' }} title="Overdue!" />
          )}
        </div>
      )}

      {/* ── FOOTER: clickable status badge + assignee avatar ─────────────── */}
      <div className="flex items-center justify-between gap-2">

        {/* Status badge — wrapped in a div that stops click propagation */}
        {/* Clicking the badge opens a popover with the other two status options */}
        <div
          className="relative"
          onClick={e => e.stopPropagation()}  // prevent card body click
        >
          <button
            type="button"
            className="rounded transition-opacity hover:opacity-80"
            onClick={e => {
              e.stopPropagation();
              setShowStatusMenu(prev => !prev);
            }}
            title="Change status"
          >
            <Badge type="status" value={task.status} />
          </button>

          {/* Status change popover */}
          {showStatusMenu && (
            <div
              className="absolute top-full left-0 mt-1 rounded-lg border z-30 overflow-hidden"
              style={{
                backgroundColor: '#21262D',
                borderColor: '#30363D',
                boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
                minWidth: '140px',
              }}
              onClick={e => e.stopPropagation()}
            >
              {STATUSES
                .filter(s => s !== task.status)  // only show the OTHER two statuses
                .map(status => (
                  <button
                    key={status}
                    type="button"
                    className="w-full flex items-center px-3 py-2.5 text-xs transition-colors"
                    style={{ color: '#E6EDF3' }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = '#2D333B'}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                    onClick={e => handleStatusSelect(e, status)}
                  >
                    <Badge type="status" value={status} />
                  </button>
                ))
              }
            </div>
          )}
        </div>

        {/* Assignee avatar — only shown if task is assigned */}
        {task.assigneeId && (
          <Avatar
            user={task.assigneeId}
            size="xs"
            className="flex-shrink-0"
          />
        )}
      </div>
    </div>
  );
};

// ─── ACTION BUTTON ─────────────────────────────────────────────────────────────

/**
 * Small icon button used for edit/delete actions in TaskCard.
 * Extracted to avoid repeating hover state logic.
 */
const ActionButton = ({ icon, title, onClick, hoverColor, hoverBg }) => (
  <button
    type="button"
    className="w-6 h-6 rounded flex items-center justify-center transition-colors"
    style={{ color: '#8B949E', backgroundColor: 'transparent' }}
    onMouseEnter={e => {
      e.currentTarget.style.color = hoverColor;
      e.currentTarget.style.backgroundColor = hoverBg;
    }}
    onMouseLeave={e => {
      e.currentTarget.style.color = '#8B949E';
      e.currentTarget.style.backgroundColor = 'transparent';
    }}
    onClick={onClick}
    title={title}
  >
    {icon}
  </button>
);

export default TaskCard;