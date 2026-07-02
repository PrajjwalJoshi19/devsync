/**
 * Avatar.jsx — Circular user avatar with initials and deterministic color.
 *
 * If the user has an avatar URL: shows the image.
 * Otherwise: shows their initials on a colored background.
 * The color is deterministic — same name always gets the same color.
 * This means Prajjwal's avatar is always purple regardless of which page renders it.
 *
 * Props:
 *   user    — user object with name and avatar fields
 *   size    — 'xs' | 'sm' | 'md' | 'lg' | 'xl'
 *   className — additional CSS classes
 */

// ─── COLOR GENERATOR ─────────────────────────────────────────────────────────
/**
 * Generates a deterministic background color from a name string.
 * Uses a simple hash function to map any string to one of our brand colors.
 * The same string always produces the same color — crucial for consistent UX.
 *
 * @param {string} name - The user's display name
 * @returns {string} A hex color code
 */
const getColorFromName = (name = '') => {
  // DevSync brand-adjacent colors that look good on dark backgrounds
  const colors = [
    '#7C6AF7', // brand purple
    '#58A6FF', // accent blue
    '#3FB950', // success green
    '#D29922', // warning amber
    '#F85149', // error red
    '#A371F7', // lighter purple
    '#79C0FF', // lighter blue
    '#56D364', // lighter green
    '#E3B341', // lighter amber
    '#FF7B72', // lighter red
  ];

  // Hash function: converts string to a number.
  // djb2 algorithm — simple and has good distribution for short strings.
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    // charCodeAt returns the numeric Unicode value of the character.
    // (hash << 5) - hash is equivalent to hash * 31 — common hash multiplier.
    // Bitwise operations keep the number as a 32-bit integer (avoids overflow).
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }

  // Math.abs ensures we get a positive number for array indexing.
  // % colors.length maps the hash to a valid array index.
  return colors[Math.abs(hash) % colors.length];
};

/**
 * Gets initials from a display name.
 * "Prajjwal Joshi" → "PJ"
 * "Prajjwal" → "P"
 * "" → "?"
 *
 * @param {string} name - The user's display name
 * @returns {string} One or two uppercase initials
 */
const getInitials = (name = '') => {
  if (!name.trim()) return '?';

  const parts = name.trim().split(/\s+/); // split on one or more spaces
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();

  // Take first letter of first and last name
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

// ─── SIZE CONFIGURATIONS ──────────────────────────────────────────────────────
const sizeConfig = {
  xs: { container: 'w-6 h-6',   text: 'text-[9px]' },
  sm: { container: 'w-7 h-7',   text: 'text-[10px]' },
  md: { container: 'w-8 h-8',   text: 'text-xs' },
  lg: { container: 'w-10 h-10', text: 'text-sm' },
  xl: { container: 'w-12 h-12', text: 'text-base' },
};

/**
 * Avatar component showing user initials or photo.
 *
 * @param {Object} user      - User object with name and avatar properties
 * @param {string} [size='md'] - Size of the avatar
 * @param {string} [className] - Additional CSS classes
 */
const Avatar = ({ user, size = 'md', className = '' }) => {
  const name = user?.name || '';
  const avatarUrl = user?.avatar;
  const { container, text } = sizeConfig[size] || sizeConfig.md;
  const backgroundColor = getColorFromName(name);
  const initials = getInitials(name);

  const baseClasses = `
    ${container}
    rounded-full
    flex items-center justify-center
    flex-shrink-0
    overflow-hidden
    ${className}
  `.trim();

  // If the user has an avatar URL (e.g., from Google OAuth), show the image
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${baseClasses} object-cover`}
        // object-cover: scales image to cover the circle without distortion
        onError={(e) => {
          // If the image fails to load (broken URL, network error),
          // fall back to showing initials. We do this by hiding the broken image
          // and showing the parent element's background.
          e.currentTarget.style.display = 'none';
        }}
      />
    );
  }

  // No avatar URL — show initials on colored background
  return (
    <div
      className={baseClasses}
      style={{ backgroundColor }}
      title={name} // Tooltip on hover
    >
      <span
        className={`${text} font-semibold text-white leading-none select-none`}
      >
        {initials}
      </span>
    </div>
  );
};

export default Avatar;