import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthSplitShell from '../components/AuthSplitShell';
import StitchIcon from '../components/StitchIcon';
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
    <AuthSplitShell
      badgeText={isAdminPortal ? 'Admin Portal' : 'Enterprise SaaS'}
      isAdminBadge={isAdminPortal}
    >
      <div className="auth-heading">
        <h1>{isAdminPortal ? 'Admin Sign In' : 'Welcome back'}</h1>
        <p className="auth-subtitle">
          {isAdminPortal
            ? 'Sign in with an administrator account to manage organization setup.'
            : 'Sign in with your work email or username to open your role workspace.'}
        </p>
      </div>

      <div className="portal-tabs" role="tablist" aria-label="Login Portal">
        <Link
          to="/login"
          role="tab"
          aria-selected={!isAdminPortal}
          className={`portal-tab ${!isAdminPortal ? 'active' : ''}`}
          onClick={() => setError('')}
        >
          Team &amp; Staff
        </Link>
        <Link
          to="/admin/login"
          role="tab"
          aria-selected={isAdminPortal}
          className={`portal-tab ${isAdminPortal ? 'active' : ''}`}
          onClick={() => setError('')}
        >
          Admin Portal
        </Link>
      </div>

      {error && (
        <div className="auth-alert error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-form" noValidate>
        <div className="auth-field">
          <label htmlFor="identifier">Work email or username</label>
          <div className="auth-input-wrap">
            <StitchIcon name="mail" size={18} className="auth-input-icon" />
            <input
              id="identifier"
              type="text"
              autoComplete="username"
              placeholder={
                isAdminPortal
                  ? 'admin or admin@taskflow.local'
                  : 'name@company.com or username'
              }
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              disabled={submitting}
            />
          </div>
          {fieldErrors.identifier && (
            <span className="field-error">{fieldErrors.identifier}</span>
          )}
        </div>

        <div className="auth-field">
          <div className="auth-field-head">
            <label htmlFor="password">Password</label>
          </div>
          <div className="auth-input-wrap has-trailing">
            <StitchIcon name="lock" size={18} className="auth-input-icon" />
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
              className="toggle-password-icon"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <StitchIcon
                name={showPassword ? 'visibility_off' : 'visibility'}
                size={18}
              />
            </button>
          </div>
          {fieldErrors.password && (
            <span className="field-error">{fieldErrors.password}</span>
          )}
        </div>

        <button type="submit" className="auth-submit-btn" disabled={submitting}>
          <span>
            {submitting
              ? 'Signing in...'
              : isAdminPortal
                ? 'Sign In to Admin Portal'
                : 'Sign In to Workspace'}
          </span>
          <StitchIcon name="arrow_forward" size={18} />
        </button>
      </form>

      <div className="auth-role-info">
        <StitchIcon
          name="verified_user"
          size={16}
          style={{ color: 'var(--success)' }}
        />
        <span>
          {isAdminPortal
            ? 'Administrator access · Switch to Team & Staff for role workspaces'
            : 'Role-based SSO & workspace routing active'}
        </span>
      </div>
    </AuthSplitShell>
  );
}
