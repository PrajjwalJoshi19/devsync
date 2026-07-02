/**
 * AuthCallbackPage.jsx — Handles the redirect after Google OAuth login.
 *
 * Flow:
 *   1. Google OAuth redirects browser to: http://localhost:5173/auth/callback?token=eyJ...
 *   2. This component mounts and reads the token from the URL
 *   3. IMMEDIATELY removes the token from the URL (security — tokens should not stay in history)
 *   4. Stores the token in localStorage (via login())
 *   5. Fetches the current user from /auth/me
 *   6. Updates AuthContext with the user
 *   7. Navigates to /dashboard
 *
 * Why remove the token from the URL immediately?
 *   If the token stays in the URL:
 *   - It appears in browser history → user can copy it from history
 *   - If the user shares their tab URL accidentally → token leaked
 *   - Server logs may log the full URL → token in server logs
 *   window.history.replaceState changes the URL in the address bar WITHOUT
 *   triggering React Router navigation. The page stays the same, URL changes.
 *
 * Error handling:
 *   If the token is missing or invalid: redirect to /login with an error param.
 *   The LoginPage shows an error message when ?error= is present in the URL.
 */

import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const AuthCallbackPage = () => {
  const [searchParams] = useSearchParams();
  // useSearchParams reads URL query parameters: /auth/callback?token=xxx
  // searchParams.get('token') returns 'xxx' or null if not present

  const navigate = useNavigate();
  const { login } = useAuth();
  const [error, setError] = useState(null);

  useEffect(() => {
    // This entire flow runs once on mount.
    const handleCallback = async () => {
      // Step 1: Read the token from the URL
      const token = searchParams.get('token');

      // Step 2: IMMEDIATELY remove the token from the URL.
      // window.history.replaceState(state, title, url) changes the browser URL
      // without reloading the page or triggering React Router navigation.
      // We replace the current history entry so the token-bearing URL is gone.
      // The back button will not take the user to the URL with the token.
      window.history.replaceState(
        {},                           // state object (not used)
        document.title,               // title (browsers mostly ignore this)
        window.location.pathname      // pathname only, strips query string
        // pathname is '/auth/callback' — we keep the path but remove ?token=...
      );

      // Step 3: Handle missing token
      if (!token) {
        navigate('/login?error=oauth_failed', { replace: true });
        return;
      }

      try {
        // Step 4: Store token in localStorage so the Axios interceptor can use it.
        // We set it here BEFORE calling api.get('/auth/me') because the interceptor
        // reads localStorage on every request — it needs the token to be there.
        localStorage.setItem('token', token);

        // Step 5: Fetch the current user to verify the token and get user data.
        const response = await api.get('/auth/me');
        const userData = response.data.data.user;

        // Step 6: Update AuthContext with user and token.
        // login() sets user state in context. The token is already in localStorage.
        login(userData, token);

        // Step 7: Redirect to the dashboard. replace: true so the user cannot
        // press back to return to /auth/callback (which would fail without a token).
        navigate('/dashboard', { replace: true });
      } catch (err) {
        // Token was invalid despite being present in the URL.
        // This could happen if: token was tampered, server restarted with new secret, etc.
        localStorage.removeItem('token');
        setError('Google login failed. Please try again.');
        navigate('/login?error=oauth_failed', { replace: true });
      }
    };

    handleCallback();
  }, []); // Empty deps: runs once on mount only

  // Show a loading state while processing
  return (
    <div
      style={{ backgroundColor: '#0D1117' }}
      className="min-h-screen flex flex-col items-center justify-center gap-4"
    >
      {error ? (
        <p className="text-[#F85149] text-sm">{error}</p>
      ) : (
        <>
          <Loader2 size={32} className="animate-spin text-[#7C6AF7]" />
          <p className="text-[#8B949E] text-sm">Completing sign in...</p>
        </>
      )}
    </div>
  );
};

export default AuthCallbackPage;