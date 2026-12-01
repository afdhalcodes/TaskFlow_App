import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import logoWithName from '../assets/logo_with_name.png';
import { getHomePathForUser, useAuth } from '../context/AuthContext';
import './AuthPages.css';

export default function LoginPage({ mode = 'staff' }) {
  const isAdminPortal = mode === 'admin';
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!loading && user) {
      navigate(getHomePathForUser(user), { replace: true });
    }
  }, [user, loading, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    const nextErrors = {};
    if (!identifier.trim()) nextErrors.identifier = 'Username or email is required';
    if (!password) nextErrors.password = 'Password is required';
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const authUser = await login(identifier, password, {
        requireAdmin: isAdminPortal,
      });
      navigate(getHomePathForUser(authUser), { replace: true });
    } catch (err) {
      setError(err.message || 'Sign in failed. Please check your credentials.');
      if (err.validationErrors) {
        setFieldErrors(err.validationErrors);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-brand-top">
            <div className="auth-logo-wrap">
              <img src={logoWithName} alt="Taskflow" className="auth-logo-img" />
            </div>
            <div className={`auth-badge ${isAdminPortal ? 'admin' : 'staff'}`}>
              {isAdminPortal ? 'Admin Portal' : 'Team Workspace'}
            </div>
          </div>
          <h1>{isAdminPortal ? 'Admin Sign In' : 'Welcome Back'}</h1>
          <p className="auth-subtitle">
            {isAdminPortal
              ? 'Sign in with an administrator account to manage organization setup.'
              : 'Sign in with your username or work email to access your workspace.'}
          </p>
        </div>

        <div className="portal-tabs" role="tablist" aria-label="Login Portal">
          <Link
            to="/login"
            className={`portal-tab ${!isAdminPortal ? 'active' : ''}`}
            onClick={() => setError('')}
          >
            Team & Staff Login
          </Link>
          <Link
            to="/admin/login"
            className={`portal-tab ${isAdminPortal ? 'active' : ''}`}
            onClick={() => setError('')}
          >
            Admin Login
          </Link>
        </div>

        {error && (
          <div className="auth-alert error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          <div className="form-group">
            <label htmlFor="identifier">Username or Email</label>
            <input
              id="identifier"
              type="text"
              autoComplete="username"
              placeholder={
                isAdminPortal
                  ? 'admin or admin@taskflow.local'
                  : 'e.g. mgr.alice or alice.morgan@taskflow.local'
              }
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              disabled={submitting}
            />
            {fieldErrors.identifier && (
              <span className="field-error">{fieldErrors.identifier}</span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="password-input-wrap">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
              />
              <button
                type="button"
                className="toggle-password"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {fieldErrors.password && (
              <span className="field-error">{fieldErrors.password}</span>
            )}
          </div>

          <button type="submit" className="auth-submit-btn" disabled={submitting}>
            {submitting
              ? 'Signing in...'
              : isAdminPortal
                ? 'Sign in to Admin Portal'
                : 'Sign in to Workspace'}
          </button>
        </form>

        <p className="auth-footnote">
          {isAdminPortal
            ? 'For Managers, Team Leads, and Employees, switch to Team & Staff Login.'
            : 'Need system administration access? Switch to Admin Login.'}
        </p>
      </div>
    </div>
  );
}