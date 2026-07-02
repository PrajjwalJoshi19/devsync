/**
 * EmptyState.jsx — Centered informational display for when there is no content.
 *
 * When to use:
 *   - No organizations yet (new user)
 *   - No members in an org (just created)
 *   - No tasks in a project
 *   - No search results
 *
 * Design principle:
 *   Never leave a user staring at a blank white area wondering if it's a bug.
 *   An empty state tells the user: "This section is empty. Here's why. Here's what to do."
 *
 *   Good empty states have three elements:
 *   1. A recognizable icon that represents the entity type
 *   2. A clear heading: "No organizations yet"
 *   3. Optional: a CTA button ("Create your first organization")
 *
 * Props:
 *   icon      — A Lucide React icon component (e.g., Building2, Users, CheckSquare)
 *   heading   — Main message: "No organizations yet"
 *   subtext   — Secondary message: "Create a workspace to collaborate with your team"
 *   action    — Optional: { label: string, onClick: Function } for a CTA button
 *   size      — 'sm' | 'md' | 'lg' — controls padding and icon size
 */

import Button from './Button';

const sizeConfig = {
  sm: { padding: 'py-8',  iconSize: 32, headingSize: 'text-sm', subtextSize: 'text-xs' },
  md: { padding: 'py-12', iconSize: 40, headingSize: 'text-base', subtextSize: 'text-sm' },
  lg: { padding: 'py-16', iconSize: 48, headingSize: 'text-lg', subtextSize: 'text-sm' },
};

/**
 * EmptyState component.
 *
 * @param {React.ElementType} icon    - Lucide icon component (not JSX — the component itself)
 * @param {string}            heading - Main heading text
 * @param {string}            [subtext]  - Supporting description
 * @param {{ label: string, onClick: Function }} [action] - Optional call-to-action
 * @param {'sm'|'md'|'lg'}   [size='md'] - Size variant
 * @param {string}            [className] - Additional classes
 */
const EmptyState = ({
  icon: Icon,
  heading,
  subtext,
  action,
  size = 'md',
  className = '',
}) => {
  const config = sizeConfig[size] || sizeConfig.md;

  return (
    <div
      className={`
        flex flex-col items-center justify-center text-center
        ${config.padding} ${className}
      `}
    >
      {/* Icon — rendered in a subtle circular container for visual weight */}
      {Icon && (
        <div
          className="w-14 h-14 rounded-full flex items-center justify-center mb-4"
          style={{ backgroundColor: 'rgba(124,106,247,0.08)' }}
        >
          <Icon
            size={config.iconSize}
            style={{ color: '#484F58' }}
            strokeWidth={1.5} // Thinner stroke looks more refined
          />
        </div>
      )}

      {/* Heading */}
      <h3
        className={`font-semibold ${config.headingSize} mb-1.5`}
        style={{ color: '#E6EDF3' }}
      >
        {heading}
      </h3>

      {/* Subtext */}
      {subtext && (
        <p
          className={`${config.subtextSize} mb-5 max-w-xs`}
          style={{ color: '#8B949E' }}
        >
          {subtext}
        </p>
      )}

      {/* Optional CTA Button */}
      {action && (
        <Button
          variant="primary"
          size="sm"
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      )}
    </div>
  );
};

export default EmptyState;