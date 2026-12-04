import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthSplitShell from '../components/AuthSplitShell';
import StitchIcon from '../components/StitchIcon';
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
    <AuthSplitShell badgeText="Security Update">
      <div className="auth-heading">
        <h1>Set Your Password</h1>
        <p className="auth-subtitle">
          Welcome, <strong>{user?.username}</strong>. Please update your password to continue.
        </p>
      </div>

      {error && (
        <div className="auth-alert error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-form" noValidate>
        <div className="auth-field">
          <label htmlFor="currentPassword">Current Password</label>
          <div className="auth-input-wrap">
            <StitchIcon name="lock" size={18} className="auth-input-icon" />
            <input
              id="currentPassword"
              type="password"
              placeholder="Enter current or temporary password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={submitting}
            />
          </div>
          {fieldErrors.currentPassword && (
            <span className="field-error">{fieldErrors.currentPassword}</span>
          )}
        </div>

        <div className="auth-field">
          <label htmlFor="newPassword">New Password</label>
          <div className="auth-input-wrap">
            <StitchIcon name="key" size={18} className="auth-input-icon" />
            <input
              id="newPassword"
              type="password"
              placeholder="8 to 72 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={submitting}
            />
          </div>
          {fieldErrors.newPassword && (
            <span className="field-error">{fieldErrors.newPassword}</span>
          )}
        </div>

        <div className="auth-field">
          <label htmlFor="confirmNewPassword">Confirm New Password</label>
          <div className="auth-input-wrap">
            <StitchIcon name="verified_user" size={18} className="auth-input-icon" />
            <input
              id="confirmNewPassword"
              type="password"
              placeholder="Re-enter new password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              disabled={submitting}
            />
          </div>
          {fieldErrors.confirmNewPassword && (
            <span className="field-error">{fieldErrors.confirmNewPassword}</span>
          )}
        </div>

        <button type="submit" className="auth-submit-btn" disabled={submitting}>
          <span>{submitting ? 'Updating...' : 'Update Password & Continue'}</span>
          <StitchIcon name="arrow_forward" size={18} />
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
    </AuthSplitShell>
  );
}
