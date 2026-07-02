/**
 * ActivityItem.jsx — Single entry in an organization's activity feed.
 *
 * Shows: user avatar | action message | relative timestamp
 * Example: [PJ] Prajjwal Joshi created task "Fix login bug" — 2h ago
 *
 * Props:
 *   activity — ActivityLog document from the API:
 *     { userId: { name, avatar }, message, action, createdAt }
 */

import Avatar from './ui/Avatar';
import { formatRelativeTime } from '../utils/helpers';

/**
 * Renders a single activity log entry.
 *
 * @param {Object} activity - ActivityLog document with populated userId
 */
const ActivityItem = ({ activity }) => {
  if (!activity) return null;

  // activity.userId is populated — it's a User object { _id, name, avatar }
  // not just the userId string, because the backend calls .populate('userId', 'name avatar')
  const user = activity.userId;
  const timeAgo = formatRelativeTime(activity.createdAt);

  return (
    <div className="flex items-start gap-3 py-3">
      {/* User avatar */}
      <Avatar user={user} size="sm" className="flex-shrink-0 mt-0.5" />

      {/* Content */}
      <div className="flex-1 min-w-0">
        {/* Action message — the human-readable log entry */}
        <p
          className="text-sm leading-snug"
          style={{ color: '#E6EDF3' }}
        >
          {activity.message}
        </p>

        {/* Relative timestamp */}
        <p
          className="text-xs mt-0.5"
          style={{ color: '#484F58' }}
        >
          {timeAgo}
        </p>
      </div>
    </div>
  );
};

export default ActivityItem;