import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { useAuth } from '../../context/AuthContext';
import { employeeService } from '../../services/employeeService';
import { subscribeToNotificationStream } from '../../services/notificationService';
import { profileRequestService } from '../../services/profileRequestService';
import '../notifications/NotificationsPage.css';

function formatDateTime(iso) {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 16);
}

function statusTone(status) {
  switch (status) {
    case 'APPROVED':
      return 'tone-green';
    case 'DECLINED':
      return 'tone-red';
    default:
      return 'tone-amber';
  }
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ProfilePage({ portal = 'admin' }) {
  const { user, refreshUser } = useAuth();
  const isAdmin = portal === 'admin' || user?.roles?.includes('ROLE_ADMIN');

  const [profile, setProfile] = useState(null);
  const [myRequests, setMyRequests] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [reviewComments, setReviewComments] = useState({});
  const [reviewingId, setReviewingId] = useState(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    designation: '',
    reason: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  const loadProfileData = useCallback(async () => {
    setError('');
    try {
      const [me, myReqs, pending] = await Promise.all([
        employeeService.getMyProfile(),
        profileRequestService.getMyRequests().catch(() => []),
        isAdmin
          ? profileRequestService.getPendingRequests().catch(() => [])
          : Promise.resolve([]),
      ]);
      setProfile(me);
      setMyRequests(myReqs);
      setPendingApprovals(pending);
      if (me) {
        setForm({
          fullName: me.fullName || '',
          email: me.email || '',
          phone: me.phone || '',
          designation: me.designation || '',
          reason: '',
        });
      }
    } catch (err) {
      setError(err.message || 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  useEffect(() => {
    return subscribeToNotificationStream({
      onNotification: (incoming) => {
        if (
          incoming.type === 'PROFILE_CHANGE_REQUEST' ||
          incoming.type === 'PROFILE_CHANGE_APPROVED' ||
          incoming.type === 'PROFILE_CHANGE_DECLINED'
        ) {
          loadProfileData();
          if (incoming.type === 'PROFILE_CHANGE_APPROVED' && refreshUser) {
            refreshUser().catch(() => {});
          }
        }
      },
    });
  }, [loadProfileData, refreshUser]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBanner('');

    if (!form.fullName.trim() || !form.email.trim()) {
      setError('Full name and email are required.');
      return;
    }

    setSaving(true);
    try {
      const result = await profileRequestService.submitChangeRequest({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        designation: form.designation.trim() || null,
        reason: form.reason.trim() || null,
      });

      if (result.status === 'APPROVED') {
        setBanner('Your Admin profile was updated directly.');
        if (refreshUser) {
          await refreshUser().catch(() => {});
        }
      } else {
        setBanner(
          'Your profile change request has been sent to the Admin for approval.'
        );
      }
      await loadProfileData();
    } catch (err) {
      setError(err.message || 'Could not submit profile update');
    } finally {
      setSaving(false);
    }
  };

  const handleReviewPending = async (requestId, approved) => {
    setError('');
    setBanner('');
    const comment = (reviewComments[requestId] || '').trim();
    if (!approved && !comment) {
      setError('Please enter a comment explaining why the request is declined.');
      return;
    }
    setReviewingId(requestId);
    try {
      await profileRequestService.reviewRequest(requestId, {
        approved,
        comment: comment || null,
      });
      setBanner(
        approved
          ? 'Profile change approved and applied to the employee account.'
          : 'Profile change request declined.'
      );
      await loadProfileData();
    } catch (err) {
      setError(err.message || 'Could not process profile review');
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <AdminLayout
      portal={portal}
      title="Profile & Account Settings"
      breadcrumb="Profile & Settings"
      actions={
        <Link
          to="/change-password"
          className="btn-primary"
          style={{ textDecoration: 'none' }}
        >
          Change Password
        </Link>
      }
    >
      <div style={{ maxWidth: 920, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {banner && (
          <div className="alert success" role="status" style={{ marginBottom: 0 }}>
            <span>{banner}</span>
            <button type="button" className="alert-close" onClick={() => setBanner('')}>
              ×
            </button>
          </div>
        )}

        {error && (
          <div className="alert error" role="alert" style={{ marginBottom: 0 }}>
            <span>{error}</span>
            <button type="button" className="alert-close" onClick={() => setError('')}>
              ×
            </button>
          </div>
        )}

        {loading ? (
          <div className="panel-card">
            <div className="empty-state">Loading profile...</div>
          </div>
        ) : (
          <>
            {/* Top Identity Header Card matching Stitch Screen 17 */}
            {profile && (
              <section
                className="panel-card"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: '9999px',
                      background: 'var(--gradient-brand)',
                      color: 'var(--on-primary)',
                      fontFamily: 'var(--font-headline)',
                      fontSize: 24,
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getInitials(profile.fullName)}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <h2 className="panel-title" style={{ margin: 0, fontSize: 22 }}>
                      {profile.fullName}
                    </h2>
                    <div className="emp-secondary" style={{ marginTop: 0 }}>
                      {profile.designation || 'Team Member'}
                      {profile.departmentName ? ` · ${profile.departmentName}` : ''}
                    </div>
                    <div className="font-mono" style={{ fontSize: 12, color: 'var(--primary)' }}>
                      {profile.employeeCode}
                      {profile.reportingManagerName
                        ? ` · Reports to ${profile.reportingManagerName}`
                        : ''}
                    </div>
                  </div>
                </div>
                <span className="status-badge active">
                  {(profile.roles || [])
                    .map((r) => r.replace('ROLE_', '').replace(/_/g, ' '))
                    .join(', ') || 'Active Employee'}
                </span>
              </section>
            )}

            {/* Admin Pending Staff Approvals */}
            {isAdmin && (
              <div className="panel-card">
                <h2 className="panel-title">
                  Pending Staff Profile Approvals ({pendingApprovals.length})
                </h2>
                <p className="panel-subtitle">
                  Review profile change requests submitted by Employees, Team Leads, and Managers.
                </p>

                {pendingApprovals.length === 0 ? (
                  <div className="empty-state">No pending profile change requests.</div>
                ) : (
                  <div className="notif-list">
                    {pendingApprovals.map((req) => (
                      <div key={req.id} className="notif-card action-pending">
                        <div className="notif-card-head">
                          <strong>
                            {req.currentFullName} ({req.employeeCode})
                          </strong>
                          <span className="emp-secondary font-mono">
                            Submitted {formatDateTime(req.createdAt)}
                          </span>
                        </div>

                        <div className="diff-grid">
                          <div>
                            <span className="diff-label">Full Name</span>
                            <div>
                              {req.currentFullName} → <strong>{req.requestedFullName}</strong>
                            </div>
                          </div>
                          <div>
                            <span className="diff-label">Email</span>
                            <div>
                              {req.currentEmail} → <strong>{req.requestedEmail}</strong>
                            </div>
                          </div>
                          <div>
                            <span className="diff-label">Phone</span>
                            <div>
                              {req.currentPhone || '—'} →{' '}
                              <strong>{req.requestedPhone || '—'}</strong>
                            </div>
                          </div>
                          <div>
                            <span className="diff-label">Designation</span>
                            <div>
                              {req.currentDesignation || '—'} →{' '}
                              <strong>{req.requestedDesignation || '—'}</strong>
                            </div>
                          </div>
                        </div>

                        {req.reason && (
                          <div className="diff-reason">
                            Reason: <em>{req.reason}</em>
                          </div>
                        )}

                        <div className="notif-inline-actions">
                          <input
                            type="text"
                            placeholder="Review comment (required if declining)"
                            value={reviewComments[req.id] || ''}
                            onChange={(e) =>
                              setReviewComments((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="btn-sm btn-ok"
                            disabled={reviewingId === req.id}
                            onClick={() => handleReviewPending(req.id, true)}
                          >
                            Accept Change
                          </button>
                          <button
                            type="button"
                            className="btn-sm danger"
                            disabled={reviewingId === req.id}
                            onClick={() => handleReviewPending(req.id, false)}
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Personal Information Card matching Stitch Screen 17 */}
            <div className="panel-card">
              <h2 className="panel-title">
                {isAdmin ? 'Personal Information' : 'Personal Information & Update Request'}
              </h2>
              <p className="panel-subtitle">
                {isAdmin
                  ? 'Changes to your Admin profile apply immediately.'
                  : 'Submit updated contact details below. An Admin must approve the change before it takes effect.'}
              </p>

              <form onSubmit={handleSubmit} className="modal-form">
                <div className="form-grid-2">
                  <div className="form-group">
                    <label htmlFor="profName">Full Name *</label>
                    <input
                      id="profName"
                      type="text"
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      disabled={saving}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="profEmail">Work Email *</label>
                    <input
                      id="profEmail"
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      disabled={saving}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="profPhone">Phone</label>
                    <input
                      id="profPhone"
                      type="text"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      disabled={saving}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="profDesignation">Designation</label>
                    <input
                      id="profDesignation"
                      type="text"
                      value={form.designation}
                      onChange={(e) => setForm({ ...form, designation: e.target.value })}
                      disabled={saving}
                    />
                  </div>
                </div>

                {!isAdmin && (
                  <div className="form-group">
                    <label htmlFor="profReason">Reason for Change</label>
                    <textarea
                      id="profReason"
                      rows={2}
                      placeholder="Optional note for the Admin..."
                      value={form.reason}
                      onChange={(e) => setForm({ ...form, reason: e.target.value })}
                      disabled={saving}
                    />
                  </div>
                )}

                <div className="modal-actions">
                  <button type="submit" className={isAdmin ? 'btn-primary' : 'btn-secondary'} disabled={saving}>
                    {saving
                      ? 'Submitting...'
                      : isAdmin
                        ? 'Save Profile'
                        : 'Request Profile Update'}
                  </button>
                </div>
              </form>
            </div>

            {!isAdmin && (
              <div className="panel-card">
                <h2 className="panel-title">My Profile Change History</h2>
                {myRequests.length === 0 ? (
                  <div className="empty-state">You have not submitted any profile change requests.</div>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Requested Details</th>
                          <th>Reason</th>
                          <th>Status</th>
                          <th>Admin Review</th>
                          <th>Submitted</th>
                        </tr>
                      </thead>
                      <tbody>
                        {myRequests.map((req) => (
                          <tr key={req.id}>
                            <td>
                              <div>
                                <strong>{req.requestedFullName}</strong> · {req.requestedEmail}
                              </div>
                              <div className="emp-secondary">
                                {req.requestedPhone || 'No phone'} ·{' '}
                                {req.requestedDesignation || 'No designation'}
                              </div>
                            </td>
                            <td>{req.reason || '—'}</td>
                            <td>
                              <span className={`ws-status ${statusTone(req.status)}`}>
                                {req.status}
                              </span>
                            </td>
                            <td>
                              {req.reviewedByName ? (
                                <div>
                                  <div>{req.reviewedByName}</div>
                                  <div className="emp-secondary">
                                    {req.reviewComment || 'No comment'}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-muted">Awaiting Admin</span>
                              )}
                            </td>
                            <td className="font-mono">{formatDateTime(req.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AdminLayout>
  );
}
