import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import logoWithName from '../assets/logo_with_name.png';
import { getHomePathForUser, useAuth } from '../context/AuthContext';
import './AuthPages.css';

export default function ChangePasswordPage() {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    const nextErrors = {};
    if (!currentPassword) nextErrors.currentPassword = 'Current password is required';
    if (newPassword.length < 8 || newPassword.length > 72) {
      nextErrors.newPassword = 'New password must be between 8 and 72 characters';
    }
    if (newPassword !== confirmNewPassword) {
      nextErrors.confirmNewPassword = 'Passwords do not match';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const { user: updatedUser } = await changePassword(
        currentPassword,
        newPassword,
        confirmNewPassword
      );
      navigate(getHomePathForUser(updatedUser), { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to change password.');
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
            <div className="auth-badge staff">Security Update Required</div>
          </div>
          <h1>Set Your Password</h1>
          <p className="auth-subtitle">
            Welcome, <strong>{user?.username}</strong>. Please update your temporary password before continuing.
          </p>
        </div>

        {error && (
          <div className="auth-alert error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          <div className="form-group">
            <label htmlFor="currentPassword">Current (Temporary) Password</label>
            <input
              id="currentPassword"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={submitting}
            />
            {fieldErrors.currentPassword && (
              <span className="field-error">{fieldErrors.currentPassword}</span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="newPassword">New Password</label>
            <input
              id="newPassword"
              type="password"
              placeholder="8 to 72 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={submitting}
            />
            {fieldErrors.newPassword && (
              <span className="field-error">{fieldErrors.newPassword}</span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="confirmNewPassword">Confirm New Password</label>
            <input
              id="confirmNewPassword"
              type="password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              disabled={submitting}
            />
            {fieldErrors.confirmNewPassword && (
              <span className="field-error">{fieldErrors.confirmNewPassword}</span>
            )}
          </div>

          <button type="submit" className="auth-submit-btn" disabled={submitting}>
            {submitting ? 'Updating...' : 'Update Password & Continue'}
          </button>

          <button
            type="button"
            className="auth-secondary-btn"
            onClick={logout}
            disabled={submitting}
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}