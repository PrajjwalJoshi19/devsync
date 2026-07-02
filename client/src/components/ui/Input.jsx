/**
 * Input.jsx — Form input with label, error message, and design system styles.
 *
 * Props:
 *   label       — text shown above the input
 *   error       — error message shown below (in red) when validation fails
 *   helperText  — helper text shown below when no error
 *   fullWidth   — boolean: stretches to 100% width (default: true)
 *   ...rest     — all standard input attributes (type, value, onChange, placeholder, etc.)
 *
 * Usage:
 *   <Input
 *     label="Email address"
 *     type="email"
 *     value={email}
 *     onChange={e => setEmail(e.target.value)}
 *     error={errors.email}
 *     placeholder="prajjwal@example.com"
 *   />
 */

import { forwardRef } from 'react';

/**
 * Input component with label and error handling.
 * Uses forwardRef so parent components can access the underlying <input> element.
 * This is needed for features like: focusing the input programmatically,
 * or integrating with form libraries that need direct DOM access.
 */
const Input = forwardRef(({
  label,
  error,
  helperText,
  fullWidth = true,
  className = '',
  id,
  ...rest
}, ref) => {
  // Generate a unique id if not provided, for connecting label to input.
  // label[for] + input[id] must match for accessibility — screen readers announce
  // the label when the input is focused.
  const inputId = id || `input-${label?.toLowerCase().replace(/\s+/g, '-')}`;

  return (
    <div className={`flex flex-col gap-1.5 ${fullWidth ? 'w-full' : ''}`}>
      {/* LABEL */}
      {label && (
        <label
          htmlFor={inputId}
          // htmlFor is JSX's className equivalent for the for attribute.
          // Clicking the label focuses its associated input.
          className="text-sm font-medium text-[#E6EDF3]"
        >
          {label}
        </label>
      )}

      {/* INPUT */}
      <input
        ref={ref}
        id={inputId}
        className={[
          // Base input styles
          'w-full px-3 py-2.5 rounded-lg text-sm',
          'bg-[#161B22] text-[#E6EDF3]',
          'placeholder:text-[#484F58]',
          'outline-none transition-colors duration-150',

          // Border: red if error, default otherwise, purple on focus
          error
            ? 'border border-[#F85149] focus:border-[#F85149] focus:ring-1 focus:ring-[#F85149]'
            : 'border border-[#30363D] focus:border-[#7C6AF7] focus:ring-1 focus:ring-[#7C6AF7]',

          // Disabled state
          'disabled:opacity-50 disabled:cursor-not-allowed',

          className,
        ].filter(Boolean).join(' ')}
        {...rest}
      />

      {/* ERROR OR HELPER TEXT */}
      {error ? (
        // Error message — shown when validation fails
        <p className="text-xs text-[#F85149]" role="alert">
          {/* role="alert" tells screen readers to announce this immediately */}
          {error}
        </p>
      ) : helperText ? (
        // Helper text — shown when there's no error
        <p className="text-xs text-[#8B949E]">{helperText}</p>
      ) : null}
    </div>
  );
});

// displayName is needed for React DevTools to show the correct component name.
// Without this, forwardRef components show as "ForwardRef" in DevTools.
Input.displayName = 'Input';

export default Input;