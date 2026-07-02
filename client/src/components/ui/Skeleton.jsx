/**
 * Skeleton.jsx — Animated loading placeholder components.
 *
 * What Skeleton components are:
 *   Gray shapes that mimic the layout of content about to appear.
 *   The shimmer animation (moving highlight) signals "loading" without confusion.
 *   Superior to a spinner because: the page layout doesn't "jump" when real content
 *   arrives, since skeletons occupy the same space.
 *
 * How the shimmer animation works:
 *   We define a CSS keyframe animation that moves a gradient left-to-right.
 *   The base color is #1C2128 (slightly lighter than the surface).
 *   The highlight is #2D333B (elevated color from design system).
 *   The gradient sweeps from left to right over 1.5 seconds, infinitely.
 *
 *   Technique:
 *     background: linear-gradient(90deg, base 25%, highlight 50%, base 75%)
 *     background-size: 200% 100%  ← gradient is twice as wide as element
 *     animation: shimmer 1.5s infinite
 *     @keyframes shimmer { 0% { background-position: 100% 0 } 100% { background-position: -100% 0 } }
 *     Moving position from 100% to -100% sweeps the highlight across.
 */

/**
 * Base Skeleton component — a single animated rectangle.
 * Use this to build specific skeleton variants.
 *
 * @param {string} [className=''] - Tailwind classes for size, shape, margins
 */
export const Skeleton = ({ className = '' }) => {
  return (
    <div
      className={`rounded-md overflow-hidden ${className}`}
      style={{
        // The base gradient: dark gray base with lighter shimmer stripe
        background: 'linear-gradient(90deg, #1C2128 25%, #2D333B 50%, #1C2128 75%)',
        // Gradient is 200% wide so we have room to slide it
        backgroundSize: '200% 100%',
        animation: 'skeleton-shimmer 1.5s infinite linear',
      }}
    />
  );
};

/**
 * SkeletonText — simulates a line of text.
 * Use multiple with different widths to simulate a paragraph.
 *
 * @param {string} [width='100%'] - CSS width value (e.g., '60%', '200px')
 * @param {string} [className=''] - Additional classes
 */
export const SkeletonText = ({ width = '100%', className = '' }) => (
  <Skeleton className={`h-4 ${className}`} style={{ width }} />
);

/**
 * SkeletonCard — simulates a content card.
 * Used in DashboardPage while org cards are loading.
 */
export const SkeletonCard = () => (
  <div
    className="rounded-lg p-4 border"
    style={{ backgroundColor: '#21262D', borderColor: '#30363D' }}
  >
    {/* Simulates an org name */}
    <Skeleton className="h-5 w-3/4 mb-3" />
    {/* Simulates a description line */}
    <Skeleton className="h-3.5 w-full mb-2" />
    {/* Simulates a shorter second line */}
    <Skeleton className="h-3.5 w-2/3 mb-4" />
    {/* Simulates member count and role badge */}
    <div className="flex items-center gap-2">
      <Skeleton className="h-3.5 w-20" />
      <Skeleton className="h-5 w-16 rounded-full" />
    </div>
  </div>
);

/**
 * SkeletonMember — simulates a member row in the org page.
 */
export const SkeletonMember = () => (
  <div className="flex items-center gap-3 py-3">
    {/* Avatar circle */}
    <Skeleton className="w-8 h-8 rounded-full flex-shrink-0" />
    <div className="flex-1 min-w-0">
      {/* Name */}
      <Skeleton className="h-4 w-40 mb-1.5" />
      {/* Email */}
      <Skeleton className="h-3 w-52" />
    </div>
    {/* Role badge */}
    <Skeleton className="h-5 w-16 rounded-full" />
  </div>
);

/**
 * SkeletonActivity — simulates an activity log entry.
 */
export const SkeletonActivity = () => (
  <div className="flex items-start gap-3 py-3">
    <Skeleton className="w-7 h-7 rounded-full flex-shrink-0 mt-0.5" />
    <div className="flex-1 min-w-0">
      <Skeleton className="h-3.5 w-full mb-1.5" />
      <Skeleton className="h-3 w-24" />
    </div>
  </div>
);

/**
 * IMPORTANT: The keyframe animation is injected via a style tag.
 * Tailwind cannot define @keyframes — we need a CSS mechanism.
 * We inject a <style> element once globally via this component.
 * In a production app this would go in index.css instead.
 */
export const SkeletonStyles = () => (
  <style>{`
    @keyframes skeleton-shimmer {
      0%   { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
  `}</style>
);

// Default export: the base component
export default Skeleton;