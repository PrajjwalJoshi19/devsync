/**
 * Select.jsx — Styled native select dropdown.
 *
 * We use the native <select> element rather than a custom dropdown because:
 *   1. Accessibility is built in (keyboard navigation, screen readers)
 *   2. Mobile shows native date/option pickers automatically
 *   3. No JavaScript needed for open/close behavior
 *   4. 10x less code than a fully custom dropdown
 *
 * The trade-off: option items cannot be styled with custom colors or icons.
 * For a portfolio project, this trade-off is correct. Production tools like
 * Linear use custom dropdowns so each option can show a colored priority dot.
 *
 * We use `appearance: none` to remove the browser's default arrow and
 * inject our own ChevronDown icon for visual consistency.
 *
 * Usage:
 *   <Select
 *     label="Priority"
 *     value={priority}
 *     onChange={e => setPriority(e.target.value)}
 *     options={[
 *       { value: 'low',    label: 'Low' },
 *       { value: 'medium', label: 'Medium' },
 *       { value: 'high',   label: 'High' },
 *     ]}
 *   />
 */

import { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Styled select dropdown matching the DevSync design system.
 *
 * @param {string}   [label]       - Label text shown above
 * @param {string}   [error]       - Error message shown below in red
 * @param {Array}    options        - [{ value, label, disabled? }] array
 * @param {string}   [placeholder] - Default "choose one" option (value="")
 * @param {string}   [className]   - Additional CSS classes on the wrapper
 * @param {string}   [id]          - Optional id; auto-generated from label if omitted
 */
const Select = forwardRef(({
  label,
  error,
  options = [],
  placeholder,
  className = '',
  id,
  ...rest
}, ref) => {
  // Generate an id if one is not provided.
  // Connecting <label htmlFor> to <select id> is required for accessibility —
  // screen readers announce the label when the select is focused.
  const selectId = id || `select-${(label || 'field').toLowerCase().replace(/\s+/g, '-')}`;

  return (
    <div className="flex flex-col gap-1.5 w-full">

      {/* Label — rendered above the select when provided */}
      {label && (
        <label
          htmlFor={selectId}
          className="text-sm font-medium"
          style={{ color: '#E6EDF3' }}
        >
          {label}
        </label>
      )}

      {/* Wrapper div — needed to position our custom arrow icon */}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          className={`
            w-full px-3 py-2.5 rounded-lg text-sm
            outline-none transition-colors duration-150
            appearance-none
            disabled:opacity-50 disabled:cursor-not-allowed
            ${error
              ? 'border border-[#F85149] focus:border-[#F85149] focus:ring-1 focus:ring-[#F85149]'
              : 'border border-[#30363D] focus:border-[#7C6AF7] focus:ring-1 focus:ring-[#7C6AF7]'
            }
            ${className}
          `}
          style={{
            backgroundColor: '#161B22',
            color: '#E6EDF3',
          }}
          {...rest}
        >
          {/* Placeholder is a disabled option that shows when nothing is selected */}
          {placeholder && (
            <option value="" disabled style={{ backgroundColor: '#161B22' }}>
              {placeholder}
            </option>
          )}

          {/* Render all provided options */}
          {options.map(opt => (
            <option
              key={opt.value}
              value={opt.value}
              disabled={opt.disabled}
              style={{ backgroundColor: '#161B22', color: '#E6EDF3' }}
            >
              {opt.label}
            </option>
          ))}
        </select>

        {/* Custom dropdown arrow — replaces the native arrow hidden by appearance-none */}
        <ChevronDown
          size={14}
          className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: '#8B949E' }}
          // pointer-events-none prevents the icon from intercepting clicks
          // that should go to the select element underneath
        />
      </div>

      {/* Error message */}
      {error && (
        <p className="text-xs" style={{ color: '#F85149' }} role="alert">
          {error}
        </p>
      )}
    </div>
  );
});

Select.displayName = 'Select';

export default Select;