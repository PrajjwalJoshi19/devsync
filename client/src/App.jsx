/**
 * App.jsx — Root component defining the routing structure.
 *
 * Route structure:
 *
 *   Public routes (accessible without login):
 *     /           → LoginPage
 *     /login      → LoginPage
 *     /register   → RegisterPage
 *     /auth/callback → AuthCallbackPage (Google OAuth redirect target)
 *
 *   Protected routes (require login, wrapped in ProtectedRoute):
 *     /dashboard         → DashboardPage
 *     /orgs/:orgId       → OrgPage
 *     /projects/:projectId → ProjectPage
 *
 * Why BrowserRouter is in main.jsx, not here:
 *   React Router's hooks (useNavigate, useLocation) must be called inside BrowserRouter.
 *   If BrowserRouter wraps App, then App itself cannot use those hooks.
 *   By putting BrowserRouter in main.jsx, App and all its children can use Router hooks.
 */

import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';

// Pages
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AuthCallbackPage from './pages/AuthCallbackPage';
import DashboardPage from './pages/DashboardPage';
import OrgPage from './pages/OrgPage';
import ProjectPage from './pages/ProjectPage';

// Components
import ProtectedRoute from './components/ProtectedRoute';

const App = () => {
  const { user } = useAuth();

  return (
    <Routes>
      {/* ── PUBLIC ROUTES ─────────────────────────────────────────────── */}

      {/* Root path: redirect to dashboard if logged in, login if not */}
      <Route
        path="/"
        element={user ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />}
      />

      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Google OAuth callback — must be public (user is not logged in yet when this loads) */}
      <Route path="/auth/callback" element={<AuthCallbackPage />} />

      {/* ── PROTECTED ROUTES ──────────────────────────────────────────── */}
      {/* Each protected route is individually wrapped in ProtectedRoute. */}
      {/* This is more flexible than wrapping a layout — some protected pages */}
      {/* may have different layouts (full-screen, sidebar, etc.). */}

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/orgs/:orgId"
        element={
          <ProtectedRoute>
            <OrgPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/projects/:projectId"
        element={
          <ProtectedRoute>
            <ProjectPage />
          </ProtectedRoute>
        }
      />

      {/* ── CATCH-ALL 404 ─────────────────────────────────────────────── */}
      {/* Any unmatched URL redirects to dashboard (or login if not authenticated) */}
      <Route
        path="*"
        element={<Navigate to={user ? '/dashboard' : '/login'} replace />}
      />
    </Routes>
  );
};

export default App;