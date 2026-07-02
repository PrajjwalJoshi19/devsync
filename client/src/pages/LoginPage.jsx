/**
 * LoginPage.jsx — Email/password login and Google OAuth entry point.
 *
 * Features:
 *   - Email + password form with validation
 *   - Google OAuth button (redirects to backend which handles the OAuth flow)
 *   - Shows error messages from failed login attempts
 *   - Shows message if redirected after registration
 *   - Redirects to /dashboard on successful login
 *   - Link to register page
 *
 * The Google OAuth button works by redirecting the browser to:
 *   http://localhost:5000/api/v1/auth/google
 * The backend then handles the full OAuth flow and redirects back to:
 *   http://localhost:5173/auth/callback?token=xxx
 * which is handled by AuthCallbackPage.
 */

import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail, Lock, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';

const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Check if we were redirected here with an error (e.g., from OAuth failure)
  const oauthError = searchParams.get('error');
  // Check if we were redirected here after successful registration
  const justRegistered = searchParams.get('registered');

  // ─── FORM VALIDATION ───────────────────────────────────────────────────────
  /**
   * Validates form fields client-side before submitting.
   * Server-side validation is the source of truth — this is just UX enhancement.
   *
   * @returns {boolean} true if valid, false if there are errors
   */
  const validateForm = () => {
    const newErrors = {};

    if (!email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!password) {
      newErrors.password = 'Password is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // ─── EMAIL/PASSWORD SUBMIT ─────────────────────────────────────────────────
  /**
   * Handles form submission for email/password login.
   * Prevents default form submit (page reload) and makes API call.
   */
  const handleSubmit = async (e) => {
    // e.preventDefault() stops the browser's default form submission behavior
    // (which would be a full page reload/navigation to the form's action URL).
    e.preventDefault();

    if (!validateForm()) return;

    setIsLoading(true);
    // Clear previous errors when starting a new submission
    setErrors({});

    try {
      const response = await api.post('/auth/login', { email, password });
      // Our API format: { success: true, data: { user, token } }
      const { user, token } = response.data.data;

      // Update AuthContext — sets user in React state and token in localStorage.
      login(user, token);

      // Show success notification
      toast.success(`Welcome back, ${user.name}!`);

      // Navigate to the dashboard. replace: true so pressing back from dashboard
      // doesn't go back to the login page.
      navigate('/dashboard', { replace: true });
    } catch (error) {
      // error.response.data is the API error response: { success: false, message }
      const message = error.response?.data?.message || 'Login failed. Please try again.';
      toast.error(message);

      // Show error in the relevant field if we can determine which one
      if (message.toLowerCase().includes('password')) {
        setErrors({ password: message });
      } else if (message.toLowerCase().includes('email')) {
        setErrors({ email: message });
      }
    } finally {
      // Always reset loading state, whether success or failure.
      // Without finally: if an error occurs, the button stays in loading state forever.
      setIsLoading(false);
    }
  };

  // ─── GOOGLE OAUTH ─────────────────────────────────────────────────────────
  /**
   * Redirects browser to the backend's Google OAuth initiation endpoint.
   * The backend handles the entire OAuth flow and redirects back to /auth/callback.
   */
  const handleGoogleLogin = () => {
    // Construct the server URL from the API URL environment variable.
    // VITE_API_URL = 'http://localhost:5000/api/v1'
    // We need: 'http://localhost:5000/api/v1/auth/google'
    const apiUrl = import.meta.env.VITE_API_URL;
    window.location.href = `${apiUrl}/auth/google`;
    // window.location.href triggers a full browser navigation.
    // We cannot use React Router here because we're leaving our app entirely
    // and going to the backend server, then Google, then coming back.
  };

  // ─── RENDER ────────────────────────────────────────────────────────────────
  return (
    // Full-page centered layout
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ backgroundColor: '#0D1117' }}
    >
      <div className="w-full max-w-sm">

        {/* ── HEADER ─────────────────────────────────────────────────── */}
        <div className="text-center mb-8">
          {/* Logo */}
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl mb-4"
               style={{ backgroundColor: '#7C6AF7' }}>
            <Zap size={24} className="text-white" />
          </div>

          <h1 className="text-2xl font-bold text-[#E6EDF3] mb-1">
            Welcome back
          </h1>
          <p className="text-sm text-[#8B949E]">
            Sign in to your DevSync account
          </p>
        </div>

        {/* ── CARD ────────────────────────────────────────────────────── */}
        <div
          className="rounded-xl p-6 border"
          style={{
            backgroundColor: '#161B22',
            borderColor: '#30363D',
            boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
          }}
        >
          {/* OAuth error message (redirected from failed Google login) */}
          {oauthError && (
            <div
              className="mb-4 px-3 py-2.5 rounded-lg text-sm border"
              style={{
                backgroundColor: 'rgba(248,81,73,0.1)',
                borderColor: 'rgba(248,81,73,0.3)',
                color: '#F85149',
              }}
            >
              Google sign-in failed. Please try again or use email and password.
            </div>
          )}

          {/* Success message after registration */}
          {justRegistered && (
            <div
              className="mb-4 px-3 py-2.5 rounded-lg text-sm border"
              style={{
                backgroundColor: 'rgba(63,185,80,0.1)',
                borderColor: 'rgba(63,185,80,0.3)',
                color: '#3FB950',
              }}
            >
              Account created! Please sign in.
            </div>
          )}

          {/* ── GOOGLE LOGIN BUTTON ──────────────────────────────────── */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg
                       text-sm font-medium text-[#E6EDF3] transition-colors duration-150
                       border border-[#30363D] bg-transparent hover:bg-[#21262D]"
          >
            {/* Google 'G' logo SVG — using the official Google colors */}
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
            Continue with Google
          </button>

          {/* ── DIVIDER ──────────────────────────────────────────────── */}
          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px" style={{ backgroundColor: '#30363D' }} />
            <span className="text-xs text-[#484F58]">or</span>
            <div className="flex-1 h-px" style={{ backgroundColor: '#30363D' }} />
          </div>

          {/* ── EMAIL/PASSWORD FORM ──────────────────────────────────── */}
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            {/* noValidate disables browser's built-in HTML5 validation UI.
                We handle validation ourselves for consistent styling. */}

            <Input
              label="Email address"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                // Clear field error when user starts typing again
                if (errors.email) setErrors(prev => ({ ...prev, email: undefined }));
              }}
              error={errors.email}
              placeholder="prajjwal@example.com"
              autoComplete="email"
              autoFocus
            />

            <div>
              <Input
                label="Password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors(prev => ({ ...prev, password: undefined }));
                }}
                error={errors.password}
                placeholder="Enter your password"
                autoComplete="current-password"
              />
            </div>

            <Button
              type="submit"
              fullWidth
              loading={isLoading}
              className="mt-1"
            >
              Sign in
            </Button>
          </form>
        </div>

        {/* ── REGISTER LINK ───────────────────────────────────────────── */}
        <p className="text-center text-sm text-[#8B949E] mt-6">
          Don't have an account?{' '}
          <Link
            to="/register"
            className="text-[#7C6AF7] hover:text-[#6B5CE7] font-medium transition-colors"
          >
            Create one free
          </Link>
        </p>
      </div>
    </div>
  );
};

export default LoginPage;