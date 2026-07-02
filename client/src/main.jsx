/**
 * main.jsx — Application entry point.
 *
 * This is the file Vite's index.html loads via:
 *   <script type="module" src="/src/main.jsx"></script>
 *
 * It mounts the React application into the DOM and wraps it with:
 *   BrowserRouter  — provides routing context (useNavigate, useParams, etc.)
 *   AuthProvider   — provides authentication state (useAuth() hook)
 *   Toaster        — renders react-hot-toast notifications at the top level
 *
 * Order of providers matters:
 *   BrowserRouter must wrap AuthProvider because AuthProvider might use
 *   navigation (for logout). If reversed, useNavigate inside AuthProvider would fail.
 *
 *   Actually: useNavigate is not used in AuthProvider (we use window.location.href
 *   to avoid this exact issue). But BrowserRouter outside is still correct convention.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import './index.css'; // Tailwind directives + global styles

// ReactDOM.createRoot() is the React 18 API for mounting.
// It enables concurrent features (automatic batching, transitions, etc.)
// document.getElementById('root') finds the <div id="root"> in index.html.
ReactDOM.createRoot(document.getElementById('root')).render(
  // StrictMode renders components twice in development to detect side effects.
  // This helps find bugs early — remove ONLY if a library breaks under StrictMode.
  // Does NOT affect production builds.
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />

        {/*
          Toaster renders toast notification popups.
          Placed at the root level so it can overlay any page content.
          position: top-right is the industry standard for notifications.
        */}
        <Toaster
          position="top-right"
          gutter={8} // Gap between multiple toasts (px)
          toastOptions={{
            // Applies to all toast types
            duration: 4000, // Auto-dismiss after 4 seconds
            style: {
              background: '#21262D',
              color: '#E6EDF3',
              border: '1px solid #30363D',
              borderRadius: '8px',
              fontSize: '14px',
              maxWidth: '360px',
            },
            // Individual type overrides
            success: {
              iconTheme: {
                primary: '#3FB950',
                secondary: '#21262D',
              },
            },
            error: {
              iconTheme: {
                primary: '#F85149',
                secondary: '#21262D',
              },
              duration: 6000, // Errors stay longer
            },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);