/**
 * helpers.js — Pure utility functions used across the application.
 *
 * Pure functions: same input always produces same output, no side effects.
 * No React, no API calls, no state. Just data transformation.
 *
 * Extracted here because:
 *   - Used in multiple components (ActivityItem, Navbar, TaskCard)
 *   - Easier to test in isolation
 *   - DRY — one implementation, not copy-pasted
 */

/**
 * Converts a date to a human-readable relative time string.
 * Matches the style used by GitHub, Linear, and Jira.
 *
 * @param {string|Date} date - The date to format
 * @returns {string} e.g. "just now", "5m ago", "3h ago", "2d ago", "Jan 15"
 */
export const formatRelativeTime = (date) => {
  if (!date) return '';

  const then = new Date(date);
  const now = new Date();
  // Difference in milliseconds
  const diffMs = now - then;
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) return 'just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  // Older than a week: show the actual date
  // toLocaleDateString with options gives "Jan 15" or "Jan 15, 2023"
  const isSameYear = then.getFullYear() === now.getFullYear();
  return then.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(isSameYear ? {} : { year: 'numeric' }),
    // Only include the year if it's a different year
  });
};

/**
 * Formats a date into a readable string like "Jan 15, 2024".
 * Used for due dates, created dates, etc.
 *
 * @param {string|Date|null} date - The date to format
 * @returns {string} Formatted date string, or "—" if null
 */
export const formatDate = (date) => {
  if (!date) return '—';

  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

/**
 * Truncates a string to a maximum length, appending "..." if truncated.
 * Used for long task titles or descriptions in compact views.
 *
 * @param {string} text      - The text to truncate
 * @param {number} maxLength - Maximum number of characters to show
 * @returns {string} Truncated string
 */
export const truncateText = (text, maxLength = 60) => {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  // Trim to maxLength and add ellipsis
  return text.substring(0, maxLength).trimEnd() + '…';
};

/**
 * Converts a task status value to a display-friendly label.
 *
 * @param {string} status - 'todo' | 'inprogress' | 'done'
 * @returns {string} Human-readable label
 */
export const statusLabel = (status) => {
  const labels = {
    todo: 'Todo',
    inprogress: 'In Progress',
    done: 'Done',
  };
  return labels[status] || status;
};

/**
 * Checks if a date is in the past (overdue).
 * Used to highlight overdue task due dates in red.
 *
 * @param {string|Date|null} date - Due date to check
 * @returns {boolean} true if the date has passed
 */
export const isOverdue = (date) => {
  if (!date) return false;
  return new Date(date) < new Date();
};