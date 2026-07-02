/**
 * RegisterPage.jsx — New account registration form.
 *
 * Collects: name, email, password.
 * On success: logs the user in immediately and redirects to dashboard.
 * Shows inline field errors from server validation responses.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';

const RegisterPage = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const { login } = useAuth();
  const navigate = useNavigate();

  // ─── VALIDATION ─────────────────────────────────────────────────────────
  const validateForm = () => {
    const newErrors = {};

    if (!name.trim()) {
      newErrors.name = 'Name is required';
    } else if (name.trim().length < 2) {
      newErrors.name = 'Name must be at least 2 characters';
    } else if (name.trim().length > 50) {
      newErrors.name = 'Name cannot exceed 50 characters';
    }

    if (!email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!password) {
      newErrors.password = 'Password is required';
    } else if (password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // ─── SUBMIT ─────────────────────────────────────────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsLoading(true);
    setErrors({});

    try {
      const response = await api.post('/auth/register', { name, email, password });
      const { user, token } = response.data.data;

      // Log the user in immediately after registration — no separate login step.
      login(user, token);

      toast.success(`Welcome to DevSync, ${user.name}!`);
      navigate('/dashboard', { replace: true });
    } catch (error) {
      const message = error.response?.data?.message || 'Registration failed. Please try again.';

      // Map server error messages to the relevant form fields
      if (message.toLowerCase().includes('email already')) {
        setErrors({ email: 'This email is already registered' });
        toast.error('This email is already registered');
      } else if (message.toLowerCase().includes('name')) {
        setErrors({ name: message });
      } else {
        toast.error(message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // ─── RENDER ─────────────────────────────────────────────────────────────
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ backgroundColor: '#0D1117' }}
    >
      <div className="w-full max-w-sm">

        {/* Header */}
        <div className="text-center mb-8">
          <div
            className="inline-flex items-center justify-center w-12 h-12 rounded-xl mb-4"
            style={{ backgroundColor: '#7C6AF7' }}
          >
            <Zap size={24} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-[#E6EDF3] mb-1">
            Create your account
          </h1>
          <p className="text-sm text-[#8B949E]">
            Start collaborating with your team
          </p>
        </div>

        {/* Card */}
        <div
          className="rounded-xl p-6 border"
          style={{
            backgroundColor: '#161B22',
            borderColor: '#30363D',
            boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
          }}
        >
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">

            <Input
              label="Full name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors(prev => ({ ...prev, name: undefined }));
              }}
              error={errors.name}
              placeholder="Prajjwal Joshi"
              autoComplete="name"
              autoFocus
            />

            <Input
              label="Email address"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors(prev => ({ ...prev, email: undefined }));
              }}
              error={errors.email}
              placeholder="prajjwal@example.com"
              autoComplete="email"
            />

            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors(prev => ({ ...prev, password: undefined }));
              }}
              error={errors.password}
              placeholder="At least 6 characters"
              autoComplete="new-password"
              helperText={!errors.password ? 'Must be at least 6 characters' : undefined}
            />

            <Button
              type="submit"
              fullWidth
              loading={isLoading}
              className="mt-1"
            >
              Create account
            </Button>
          </form>
        </div>

        {/* Login link */}
        <p className="text-center text-sm text-[#8B949E] mt-6">
          Already have an account?{' '}
          <Link
            to="/login"
            className="text-[#7C6AF7] hover:text-[#6B5CE7] font-medium transition-colors"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

export default RegisterPage;