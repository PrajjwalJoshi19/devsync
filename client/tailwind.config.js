/** @type {import('tailwindcss').Config} */
export default {
  // content: tells Tailwind which files to scan for class names.
  // Tailwind removes unused classes from the production build (tree-shaking).
  // It must know where to look to keep the right classes.
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    // ** means any subfolder depth
    // {js,ts,jsx,tsx} means any of these extensions
  ],

  theme: {
    extend: {
      // Extend the default Tailwind colors with our DevSync design system.
      // 'extend' merges with defaults — we keep all Tailwind colors AND add ours.
      // Without 'extend', we would REPLACE all colors with only ours.
      colors: {
        // Page backgrounds
        'bg-page':    '#0D1117',  // usage: bg-bg-page (works but verbose)
        'bg-surface': '#161B22',  // primary surface: sidebar, panels
        'bg-card':    '#21262D',  // cards, modals, dropdowns
        'bg-hover':   '#2D333B',  // elevated hover states

        // Brand colors
        brand: {
          DEFAULT: '#7C6AF7',     // usage: bg-brand, text-brand
          hover:   '#6B5CE7',
        },

        // Status colors
        success: '#3FB950',
        warning: '#D29922',
        error:   '#F85149',
        accent:  '#58A6FF',

        // Text colors
        'text-primary':   '#E6EDF3',
        'text-secondary': '#8B949E',
        'text-muted':     '#484F58',

        // Border colors
        'border-default': '#30363D',
        'border-subtle':  '#21262D',
      },

      // Custom font family using Inter
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },

      // Custom border radius values
      borderRadius: {
        'card': '8px',
      },

      // Custom box shadow for cards
      boxShadow: {
        'card': '0 1px 3px rgba(0, 0, 0, 0.3)',
      },

      backgroundSize: {
        '300%': '300%',
      },
      animation: {
        'gradient': 'gradient 8s linear infinite',
      },
      keyframes: {
        gradient: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
      },
    },
  },

  plugins: [],
};