/**
 * ProtectedRoute.jsx — Guards routes that require authentication.
 *
 * Usage in App.jsx:
 *   <Route path="/dashboard" element={
 *     <ProtectedRoute>
 *       <DashboardPage />
 *     </ProtectedRoute>
 *   } />
 *
 * Behavior:
 *   loading === true  → Show a full-page spinner (auth check in progress)
 *   user === null     → Redirect to /login (not authenticated)
 *   user exists       → Render children (authenticated)
 *
 * Why we need the loading check:
 *   On page refresh, AuthProvider calls /auth/me asynchronously.
 *   Before that completes, user is null — but the user IS logged in.
 *   Without the loading check, we'd redirect to /login briefly, then back.
 *   This creates a jarring flash. The spinner prevents it.
 */

import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Wraps a route element with authentication protection.
 *
 * @param {React.ReactNode} children - The page component to render if authenticated
 * @param {string} [redirectTo='/login'] - Where to redirect if not authenticated
 */
const ProtectedRoute = ({ children, redirectTo = '/login' }) => {
  const { user, loading } = useAuth();

  // Phase 1: Auth check in progress — show spinner
  if (loading) {
    return (
      // Full page centered spinner with the dark background
      <div
        style={{ backgroundColor: '#0D1117' }}
        className="min-h-screen flex items-center justify-center"
      >
        {/* Animated spinner using CSS border trick */}
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin"
          style={{
            borderColor: '#30363D',
            borderTopColor: '#7C6AF7',
            // CSS animation: continuously rotate 360°
            // The top border is purple, rest are dark — creates the spinning effect
          }}
        />
      </div>
    );
  }

  // Phase 2: Auth check complete, user not logged in — redirect
  if (!user) {
    // Navigate component renders a redirect instead of the children.
    // replace: true replaces the current history entry.
    // Why replace? If we push a new entry, the user can press back to get to
    // the protected route, which would just redirect them again (bad UX).
    // Replace means the login page IS the current history entry.
    return <Navigate to={redirectTo} replace />;
  }

  // Phase 3: User is authenticated — render the protected page
  return children;
};

export default ProtectedRoute;