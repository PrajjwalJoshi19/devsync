/**
 * Button.jsx — Reusable button component with variant and state support.
 *
 * Variants:
 *   primary   — purple background, white text (main actions)
 *   secondary — transparent with border (secondary actions)
 *   ghost     — transparent, no border (tertiary actions, nav items)
 *   danger    — red background (destructive actions)
 *
 * Props:
 *   variant   — 'primary' | 'secondary' | 'ghost' | 'danger'
 *   loading   — boolean: shows spinner, disables button
 *   fullWidth — boolean: button stretches to 100% width
 *   size      — 'sm' | 'md' | 'lg'
 *   ...rest   — all standard button attributes (onClick, type, disabled, etc.)
 *
 * Usage:
 *   <Button onClick={handleSave} loading={isSubmitting}>Save</Button>
 *   <Button variant="danger" onClick={handleDelete}>Delete</Button>
 *   <Button variant="secondary" type="button">Cancel</Button>
 */

import { Loader2 } from 'lucide-react';

// ─── VARIANT STYLE MAPS ───────────────────────────────────────────────────────
// Defined outside the component so they're not recreated on every render.
// Each variant has: normal styles + hover + focus + disabled states.

const variantStyles = {
  primary: [
    'bg-[#7C6AF7] text-white',
    'hover:bg-[#6B5CE7]',
    'focus:ring-2 focus:ring-[#7C6AF7] focus:ring-offset-2 focus:ring-offset-[#0D1117]',
    'disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#7C6AF7]',
  ].join(' '),

  secondary: [
    'bg-transparent text-[#E6EDF3] border border-[#30363D]',
    'hover:bg-[#21262D] hover:border-[#484F58]',
    'focus:ring-2 focus:ring-[#30363D] focus:ring-offset-2 focus:ring-offset-[#0D1117]',
    'disabled:opacity-50 disabled:cursor-not-allowed',
  ].join(' '),

  ghost: [
    'bg-transparent text-[#8B949E] border-none',
    'hover:bg-[#21262D] hover:text-[#E6EDF3]',
    'focus:ring-2 focus:ring-[#30363D] focus:ring-offset-2 focus:ring-offset-[#0D1117]',
    'disabled:opacity-50 disabled:cursor-not-allowed',
  ].join(' '),

  danger: [
    'bg-[#F85149] text-white border-none',
    'hover:bg-[#da3633]',
    'focus:ring-2 focus:ring-[#F85149] focus:ring-offset-2 focus:ring-offset-[#0D1117]',
    'disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#F85149]',
  ].join(' '),
};

const sizeStyles = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-9 px-4 text-sm',
  lg: 'h-11 px-6 text-base',
};

/**
 * Button component with design system variants.
 *
 * @param {string}   [variant='primary'] - Visual variant of the button
 * @param {boolean}  [loading=false]     - Show loading spinner and disable
 * @param {boolean}  [fullWidth=false]   - Stretch to full container width
 * @param {string}   [size='md']         - Size variant
 * @param {string}   [className='']      - Additional CSS classes to merge
 * @param {React.ReactNode} children     - Button label/content
 */
const Button = ({
  variant = 'primary',
  loading = false,
  fullWidth = false,
  size = 'md',
  className = '',
  children,
  disabled,
  ...rest  // All other button HTML attributes: onClick, type, form, etc.
}) => {
  // Base styles applied to ALL button variants
  const baseStyles = [
    'inline-flex items-center justify-center gap-2',
    'rounded-lg font-medium',
    'transition-colors duration-150',
    'outline-none',
    'select-none', // Prevent text selection on rapid clicks
    fullWidth ? 'w-full' : '',
    sizeStyles[size] || sizeStyles.md,
    variantStyles[variant] || variantStyles.primary,
    className,
  ].filter(Boolean).join(' ');
  // filter(Boolean) removes empty strings from the array before joining

  return (
    <button
      className={baseStyles}
      // Disable the button if loading is true OR if the disabled prop is passed.
      // This prevents double-submissions and provides visual feedback.
      disabled={loading || disabled}
      {...rest}
    >
      {loading && (
        // Loader2 from lucide-react is a circle with a gap — perfect for spinners.
        // animate-spin is a Tailwind utility that applies a CSS rotation animation.
        <Loader2 size={14} className="animate-spin" />
      )}
      {children}
    </button>
  );
};

export default Button;