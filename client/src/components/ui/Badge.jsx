/**
 * Badge.jsx — Status and priority indicator pills.
 *
 * Used for:
 *   Task status: Todo, In Progress, Done
 *   Task priority: Low, Medium, High
 *   Member roles: Owner, Admin, Member
 *
 * Props:
 *   type     — 'status' | 'priority' | 'role'
 *   value    — the value to display ('todo', 'inprogress', 'done', 'low', 'medium', 'high')
 *   className — additional CSS classes
 */

// ─── CONFIGURATION MAPS ───────────────────────────────────────────────────────
// Defined outside component to avoid recreation on every render.

const statusConfig = {
  todo: {
    label: 'Todo',
    className: 'bg-[#21262D] text-[#8B949E]',
    dot: '#8B949E',
  },
  inprogress: {
    label: 'In Progress',
    className: 'bg-[rgba(88,166,255,0.1)] text-[#58A6FF]',
    dot: '#58A6FF',
  },
  done: {
    label: 'Done',
    className: 'bg-[rgba(63,185,80,0.1)] text-[#3FB950]',
    dot: '#3FB950',
  },
};

const priorityConfig = {
  low: {
    label: 'Low',
    dot: '#3FB950',
    className: 'text-[#8B949E]',
  },
  medium: {
    label: 'Medium',
    dot: '#D29922',
    className: 'text-[#8B949E]',
  },
  high: {
    label: 'High',
    dot: '#F85149',
    className: 'text-[#8B949E]',
  },
};

const roleConfig = {
  Owner: {
    label: 'Owner',
    className: 'bg-[rgba(124,106,247,0.1)] text-[#7C6AF7]',
  },
  Admin: {
    label: 'Admin',
    className: 'bg-[rgba(88,166,255,0.1)] text-[#58A6FF]',
  },
  Member: {
    label: 'Member',
    className: 'bg-[#21262D] text-[#8B949E]',
  },
};

/**
 * Badge component for status, priority, and role indicators.
 *
 * @param {'status'|'priority'|'role'} type  - What kind of badge to render
 * @param {string}                     value - The value (e.g., 'todo', 'high', 'Owner')
 * @param {string}                     [className] - Extra CSS classes
 */
const Badge = ({ type, value, className = '' }) => {
  if (type === 'status') {
    const config = statusConfig[value] || statusConfig.todo;
    return (
      <span
        className={`
          inline-flex items-center gap-1.5 px-2 py-0.5
          rounded-full text-xs font-medium
          ${config.className} ${className}
        `}
      >
        {/* Status dot */}
        <span
          className="w-1.5 h-1.5 rounded-full flex-shrink-0"
          style={{ backgroundColor: config.dot }}
        />
        {config.label}
      </span>
    );
  }

  if (type === 'priority') {
    const config = priorityConfig[value] || priorityConfig.medium;
    return (
      <span
        className={`
          inline-flex items-center gap-1.5
          text-xs font-medium
          ${config.className} ${className}
        `}
      >
        {/* Priority dot — 8px circle before label, as specified in design system */}
        <span
          className="w-2 h-2 rounded-full flex-shrink-0"
          style={{ backgroundColor: config.dot }}
        />
        {config.label}
      </span>
    );
  }

  if (type === 'role') {
    const config = roleConfig[value] || roleConfig.Member;
    return (
      <span
        className={`
          inline-flex items-center px-2 py-0.5
          rounded-full text-xs font-medium
          ${config.className} ${className}
        `}
      >
        {config.label}
      </span>
    );
  }

  // Fallback: plain text badge
  return (
    <span
      className={`
        inline-flex items-center px-2 py-0.5
        rounded-full text-xs font-medium
        bg-[#21262D] text-[#8B949E] ${className}
      `}
    >
      {value}
    </span>
  );
};

export default Badge;