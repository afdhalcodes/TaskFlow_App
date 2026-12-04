import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import StitchIcon from '../../components/StitchIcon';
import { useAuth } from '../../context/AuthContext';
import { employeeService } from '../../services/employeeService';
import {
  notificationService,
  subscribeToNotificationStream,
} from '../../services/notificationService';
import { profileRequestService } from '../../services/profileRequestService';
import { taskService } from '../../services/taskService';
import { formatOptionWithRole } from '../../utils/hierarchyHelpers';
import './NotificationsPage.css';

function formatDateTime(iso) {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 16);
}

function formatEnum(val) {
  return (val || '').replace(/_/g, ' ');
}

function toDatetimeInput(iso) {
  return iso ? iso.slice(0, 16) : '';
}

function toLocalDateTimePayload(val) {
  if (!val) return null;
  return val.length === 16 ? `${val}:00` : val;
}

function isAssignableAssignee(emp) {
  const roles = emp?.roles || [];
  return (
    !roles.includes('ROLE_ADMIN') &&
    !roles.includes('ROLE_MANAGER') &&
    (roles.includes('ROLE_TEAM_LEAD') || roles.includes('ROLE_EMPLOYEE'))
  );
}

function notificationTone(type) {
  switch (type) {
    case 'TASK_OVERDUE_ESCALATION':
    case 'TASK_OVERDUE':
    case 'TASK_REVISION_REQUIRED':
    case 'PROFILE_CHANGE_DECLINED':
      return 'tone-red';
    case 'TASK_PRIORITY_URGENT':
    case 'PROFILE_CHANGE_REQUEST':
      return 'tone-amber';
    case 'TASK_PRIORITY_HIGH':
    case 'TASK_ASSIGNED':
    case 'CLIENT_ASSIGNED':
    case 'CAMPAIGN_ASSIGNED':
    case 'PROJECT_ASSIGNED':
    case 'DELIVERABLE_ASSIGNED':
    case 'DEPARTMENT_HEAD_ASSIGNED':
      return 'tone-blue';
    case 'TASK_APPROVED':
    case 'TASK_COMPLETED':
    case 'PROFILE_CHANGE_APPROVED':
    case 'TASK_UNLOCKED':
      return 'tone-green';
    default:
      return 'tone-neutral';
  }
}

export default function NotificationsPage({ portal = 'admin' }) {
  const { user } = useAuth();
  const isAdmin = portal === 'admin' || user?.roles?.includes('ROLE_ADMIN');

  const [notifications, setNotifications] = useState([]);
  const [pendingProfileRequests, setPendingProfileRequests] = useState({});
  const [profileComments, setProfileComments] = useState({});
  const [reviewingProfileId, setReviewingProfileId] = useState(null);

  const [filterMode, setFilterMode] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  // Overdue escalation modal
  const [actionModal, setActionModal] = useState({
    open: false,
    notification: null,
    task: null,
    loadingTask: false,
  });
  const [assignableEmployees, setAssignableEmployees] = useState([]);
  const [reassignForm, setReassignForm] = useState({
    assignedToId: '',
    newDueAt: '',
    comment: '',
  });
  const [reassignError, setReassignError] = useState('');
  const [reassigning, setReassigning] = useState(false);

  const loadNotifications = useCallback(async () => {
    setError('');
    try {
      const [list, pendingReqs] = await Promise.all([
        notificationService.getAll(filterMode === 'UNREAD'),
        isAdmin
          ? profileRequestService.getPendingRequests().catch(() => [])
          : Promise.resolve([]),
      ]);
      setNotifications(list);

      const reqMap = {};
      for (const req of pendingReqs) {
        reqMap[req.id] = req;
      }
      setPendingProfileRequests(reqMap);
    } catch (err) {
      setError(err.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [filterMode, isAdmin]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const unsubscribe = subscribeToNotificationStream({
      onNotification: (incoming) => {
        setNotifications((prev) => {
          const withoutDup = prev.filter((item) => item.id !== incoming.id);
          return [incoming, ...withoutDup];
        });

        if (isAdmin && incoming.type === 'PROFILE_CHANGE_REQUEST') {
          profileRequestService
            .getPendingRequests()
            .then((pendingReqs) => {
              const reqMap = {};
              for (const req of pendingReqs) {
                reqMap[req.id] = req;
              }
              setPendingProfileRequests(reqMap);
            })
            .catch(() => {});
        }
      },
    });
    return unsubscribe;
  }, [isAdmin]);

  const displayedNotifications = useMemo(() => {
    if (filterMode === 'ACTION') {
      return notifications.filter((n) => n.actionRequired && !n.actionTaken);
    }
    if (filterMode === 'UNREAD') {
      return notifications.filter((n) => !n.read);
    }
    return notifications;
  }, [notifications, filterMode]);

  const counts = useMemo(() => {
    const unread = notifications.filter((n) => !n.read).length;
    const actionRequired = notifications.filter(
      (n) => n.actionRequired && !n.actionTaken
    ).length;
    return { total: notifications.length, unread, actionRequired };
  }, [notifications]);

  const resolveDeepLink = (n) => {
    if (!n.referenceType) return null;
    switch (n.referenceType) {
      case 'TASK':
        return {
          to: `/${portal}/tasks${n.referenceId ? `?taskId=${n.referenceId}` : ''}`,
          label: 'Open Task',
        };
      case 'CLIENT':
        return {
          to:
            portal === 'admin' || portal === 'manager'
              ? `/${portal}/clients`
              : `/${portal}/campaigns`,
          label: 'View Clients / Campaigns',
        };
      case 'CAMPAIGN':
        return { to: `/${portal}/campaigns`, label: 'Open Campaigns' };
      case 'PROJECT':
        return { to: `/${portal}/projects`, label: 'Open Projects' };
      case 'DELIVERABLE':
        return { to: `/${portal}/deliverables`, label: 'Open Deliverables' };
      case 'PROFILE_CHANGE_REQUEST':
        return { to: `/${portal}/profile`, label: 'View Profile Requests' };
      case 'DEPARTMENT':
        return portal === 'admin'
          ? { to: '/admin/departments', label: 'View Departments' }
          : null;
      default:
        return null;
    }
  };

  const handleMarkRead = async (id) => {
    try {
      const updated = await notificationService.markAsRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)));
    } catch (err) {
      setError(err.message || 'Could not mark notification as read');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Could not mark all notifications as read');
    }
  };

  const handleReviewProfileRequest = async (requestId, approved) => {
    setError('');
    const comment = (profileComments[requestId] || '').trim();
    if (!approved && !comment) {
      setError('Please enter a correction note explaining what needs to be fixed.');
      return;
    }
    setReviewingProfileId(requestId);
    try {
      await profileRequestService.reviewRequest(requestId, {
        approved,
        comment: comment || null,
      });
      setBanner(
        approved
          ? 'Profile change request approved and employee profile updated.'
          : 'Correction requested — user has been notified to update their request.'
      );
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Failed to review profile change request');
    } finally {
      setReviewingProfileId(null);
    }
  };

  const openOverdueActionModal = async (notif) => {
    setReassignError('');
    setActionModal({
      open: true,
      notification: notif,
      task: null,
      loadingTask: true,
    });
    try {
      const [taskData, empList] = await Promise.all([
        taskService.getById(notif.referenceId),
        employeeService.getAll({ enabled: true }).catch(() => []),
      ]);
      const assignable = empList
        .filter(isAssignableAssignee)
        .sort((a, b) => a.fullName.localeCompare(b.fullName));
      setAssignableEmployees(assignable);
      setReassignForm({
        assignedToId: taskData?.assignedToProfileId
          ? String(taskData.assignedToProfileId)
          : '',
        newDueAt: toDatetimeInput(taskData?.dueAt),
        comment: '',
      });
      setActionModal({
        open: true,
        notification: notif,
        task: taskData,
        loadingTask: false,
      });
    } catch (err) {
      setReassignError(err.message || 'Could not load task details');
      setActionModal((prev) => ({ ...prev, loadingTask: false }));
    }
  };

  const handleSubmitOverdueReassign = async (e) => {
    e.preventDefault();
    setReassignError('');

    if (!reassignForm.assignedToId) {
      setReassignError('Please select a Team Lead or Employee');
      return;
    }
    if (!reassignForm.comment.trim()) {
      setReassignError('A comment is required when taking action on an overdue task');
      return;
    }

    setReassigning(true);
    try {
      const updated = await taskService.reassign(actionModal.task.id, {
        assignedToId: Number(reassignForm.assignedToId),
        comment: reassignForm.comment.trim(),
        newDueAt: toLocalDateTimePayload(reassignForm.newDueAt),
      });
      setBanner(
        `Action recorded: "${updated.title}" reassigned to ${updated.assignedToName}.`
      );
      setActionModal({ open: false, notification: null, task: null, loadingTask: false });
      await loadNotifications();
    } catch (err) {
      setReassignError(err.message || 'Failed to reassign task');
    } finally {
      setReassigning(false);
    }
  };

  return (
    <AdminLayout
      portal={portal}
      title="Notification Center"
      breadcrumb="Notifications"
      actions={
        counts.unread > 0 && (
          <button type="button" className="btn-secondary" onClick={handleMarkAllRead}>
            <StitchIcon name="done_all" size={16} />
            <span>Mark All Read ({counts.unread})</span>
          </button>
        )
      }
    >
      {banner && (
        <div className="alert success" role="status">
          <span>{banner}</span>
          <button type="button" className="alert-close" onClick={() => setBanner('')}>
            ×
          </button>
        </div>
      )}

      {error && (
        <div className="alert error" role="alert">
          <span>{error}</span>
          <button type="button" className="alert-close" onClick={() => setError('')}>
            ×
          </button>
        </div>
      )}

      {/* Filter Tabs matching Stitch Screen 14 */}
      <div className="toolbar" style={{ marginBottom: 20 }}>
        <div className="filter-pills">
          {[
            { id: 'ALL', label: `All Activity (${counts.total})` },
            { id: 'UNREAD', label: `Unread (${counts.unread})` },
            { id: 'ACTION', label: `Action Required (${counts.actionRequired})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`pill-btn ${filterMode === tab.id ? 'active' : ''}`}
              onClick={() => setFilterMode(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn-sm" onClick={loadNotifications}>
          Refresh
        </button>
      </div>

      {/* Stitch Notification List Card */}
      <div className="panel-card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div className="empty-state">Loading notifications...</div>
        ) : displayedNotifications.length === 0 ? (
          <div className="empty-state">No notifications match this filter.</div>
        ) : (
          <div className="notif-list">
            {displayedNotifications.map((n) => {
              const deepLink = resolveDeepLink(n);
              const pendingProfile =
                isAdmin &&
                n.type === 'PROFILE_CHANGE_REQUEST' &&
                n.referenceId &&
                pendingProfileRequests[n.referenceId];

              const dotColor = n.actionRequired
                ? 'var(--danger)'
                : !n.read
                  ? 'var(--warning)'
                  : 'var(--success)';

              return (
                <div
                  key={n.id}
                  className={`notif-card ${n.read ? '' : 'unread'} ${
                    n.actionRequired && !n.actionTaken ? 'action-pending' : ''
                  }`}
                >
                  <div className="notif-card-head">
                    <div className="notif-card-badges">
                      <span
                        className="stitch-activity-dot"
                        style={{ background: dotColor, marginTop: 0 }}
                        aria-hidden="true"
                      />
                      <h3 className="notif-card-title">{n.title}</h3>
                      <span className={`ws-status ${notificationTone(n.type)}`}>
                        {formatEnum(n.type)}
                      </span>
                      {n.actionRequired && !n.actionTaken && (
                        <span className="overdue-pill">Action Required</span>
                      )}
                      {n.actionRequired && n.actionTaken && (
                        <span className="ws-status tone-green">Action Taken</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="emp-secondary font-mono">
                        {formatDateTime(n.createdAt)}
                      </span>
                      {!n.read && (
                        <button
                          type="button"
                          className="btn-sm"
                          onClick={() => handleMarkRead(n.id)}
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="notif-card-message">
                    {n.actorName ? `${n.actorName} · ` : ''}
                    {n.message}
                  </p>

                  {pendingProfile && !n.actionTaken && (
                    <div className="notif-inline-diff">
                      <div className="diff-grid">
                        <div>
                          <span className="diff-label">Full Name</span>
                          <div>
                            {pendingProfile.currentFullName} →{' '}
                            <strong>{pendingProfile.requestedFullName}</strong>
                          </div>
                        </div>
                        <div>
                          <span className="diff-label">Email</span>
                          <div>
                            {pendingProfile.currentEmail} →{' '}
                            <strong>{pendingProfile.requestedEmail}</strong>
                          </div>
                        </div>
                        <div>
                          <span className="diff-label">Phone</span>
                          <div>
                            {pendingProfile.currentPhone || '—'} →{' '}
                            <strong>{pendingProfile.requestedPhone || '—'}</strong>
                          </div>
                        </div>
                        <div>
                          <span className="diff-label">Designation</span>
                          <div>
                            {pendingProfile.currentDesignation || '—'} →{' '}
                            <strong>{pendingProfile.requestedDesignation || '—'}</strong>
                          </div>
                        </div>
                      </div>
                      {pendingProfile.reason && (
                        <div className="diff-reason">
                          Reason: <em>{pendingProfile.reason}</em>
                        </div>
                      )}
                      <div className="notif-inline-actions">
                        <input
                          type="text"
                          placeholder="Review / correction note (required if requesting correction)"
                          value={profileComments[pendingProfile.id] || ''}
                          onChange={(e) =>
                            setProfileComments((prev) => ({
                              ...prev,
                              [pendingProfile.id]: e.target.value,
                            }))
                          }
                        />
                        <button
                          type="button"
                          className="btn-sm btn-ok"
                          disabled={reviewingProfileId === pendingProfile.id}
                          onClick={() =>
                            handleReviewProfileRequest(pendingProfile.id, true)
                          }
                        >
                          Accept &amp; Apply
                        </button>
                        <button
                          type="button"
                          className="btn-sm danger"
                          disabled={reviewingProfileId === pendingProfile.id}
                          onClick={() =>
                            handleReviewProfileRequest(pendingProfile.id, false)
                          }
                        >
                          Request Correction
                        </button>
                      </div>
                    </div>
                  )}

                  {(deepLink ||
                    (n.type === 'TASK_OVERDUE_ESCALATION' &&
                      n.actionRequired &&
                      !n.actionTaken &&
                      n.referenceId)) && (
                    <div className="notif-card-actions">
                      {n.type === 'TASK_OVERDUE_ESCALATION' &&
                        n.actionRequired &&
                        !n.actionTaken &&
                        n.referenceId && (
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => openOverdueActionModal(n)}
                          >
                            Take Action / Reassign with Comment
                          </button>
                        )}

                      {deepLink && (
                        <Link
                          to={deepLink.to}
                          className="btn-sm"
                          style={{ textDecoration: 'none' }}
                        >
                          {deepLink.label}
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* OVERDUE ESCALATION REASSIGN MODAL */}
      {actionModal.open && (
        <div
          className="modal-backdrop"
          onClick={() =>
            !reassigning &&
            setActionModal({ open: false, notification: null, task: null, loadingTask: false })
          }
        >
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Overdue Escalation — Reassign / Re-issue</h2>
              <button
                type="button"
                className="modal-close"
                onClick={() =>
                  !reassigning &&
                  setActionModal({
                    open: false,
                    notification: null,
                    task: null,
                    loadingTask: false,
                  })
                }
              >
                ×
              </button>
            </div>

            {actionModal.loadingTask ? (
              <div className="empty-state">Loading task details...</div>
            ) : !actionModal.task ? (
              <div className="alert error">
                <span>{reassignError || 'Task could not be loaded.'}</span>
              </div>
            ) : (
              <form onSubmit={handleSubmitOverdueReassign} className="modal-form">
                {reassignError && (
                  <div className="alert error" role="alert">
                    <span>{reassignError}</span>
                  </div>
                )}

                <div className="escalation-summary">
                  <strong>{actionModal.task.title}</strong>
                  <div className="emp-secondary">
                    Client: {actionModal.task.clientName} · Current Assignee:{' '}
                    {actionModal.task.assignedToName} · Due:{' '}
                    {formatDateTime(actionModal.task.dueAt)}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-group">
                    <label htmlFor="escAssignee">
                      Assign To (same person or another Team Lead / Employee) *
                    </label>
                    <select
                      id="escAssignee"
                      value={reassignForm.assignedToId}
                      onChange={(e) =>
                        setReassignForm({ ...reassignForm, assignedToId: e.target.value })
                      }
                      disabled={reassigning}
                    >
                      <option value="">— Select Team Lead or Employee —</option>
                      {assignableEmployees.map((emp) => (
                        <option key={emp.employeeId} value={emp.employeeId}>
                          {formatOptionWithRole(emp, { includeCode: true })}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="escNewDue">Extend Due Date / Time (Optional)</label>
                    <input
                      id="escNewDue"
                      type="datetime-local"
                      value={reassignForm.newDueAt}
                      onChange={(e) =>
                        setReassignForm({ ...reassignForm, newDueAt: e.target.value })
                      }
                      disabled={reassigning}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="escComment">Escalation Comment / Instructions *</label>
                  <textarea
                    id="escComment"
                    rows={3}
                    placeholder="Explain why this task is being reassigned or what needs immediate attention..."
                    value={reassignForm.comment}
                    onChange={(e) =>
                      setReassignForm({ ...reassignForm, comment: e.target.value })
                    }
                    disabled={reassigning}
                  />
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={reassigning}
                    onClick={() =>
                      setActionModal({
                        open: false,
                        notification: null,
                        task: null,
                        loadingTask: false,
                      })
                    }
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" disabled={reassigning}>
                    {reassigning ? 'Saving...' : 'Confirm Reassignment'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
