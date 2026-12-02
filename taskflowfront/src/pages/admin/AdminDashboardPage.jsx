import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { clientService } from '../../services/clientService';
import { departmentService } from '../../services/departmentService';
import { employeeService } from '../../services/employeeService';
import { escalationSettingsService } from '../../services/escalationSettingsService';
import {
  notificationService,
  subscribeToNotificationStream,
} from '../../services/notificationService';
import { profileRequestService } from '../../services/profileRequestService';
import { taskService } from '../../services/taskService';
import './DepartmentsPage.css';

function formatDateTime(iso) {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 16);
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState({
    departments: 0,
    activeDepartments: 0,
    employees: 0,
    clients: 0,
    tasks: 0,
    overdueTasks: 0,
    pendingProfiles: 0,
    unreadNotifications: 0,
  });
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [thresholdForm, setThresholdForm] = useState({
    highThresholdPercent: 70,
    urgentThresholdPercent: 90,
  });
  const [settingsUpdatedAt, setSettingsUpdatedAt] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    try {
      const [
        depts,
        emps,
        clients,
        tasks,
        pendingReqs,
        notifCounts,
        notifs,
        escSettings,
      ] = await Promise.all([
        departmentService.getAll().catch(() => []),
        employeeService.getAll().catch(() => []),
        clientService.getAll().catch(() => []),
        taskService.getAll().catch(() => []),
        profileRequestService.getPendingRequests().catch(() => []),
        notificationService.getUnreadCount().catch(() => ({ unreadCount: 0 })),
        notificationService.getAll(false).catch(() => []),
        escalationSettingsService.get().catch(() => null),
      ]);

      setStats({
        departments: depts.length,
        activeDepartments: depts.filter((d) => d.active).length,
        employees: emps.length,
        clients: clients.length,
        tasks: tasks.length,
        overdueTasks: tasks.filter((t) => t.overdue || t.status === 'OVERDUE').length,
        pendingProfiles: pendingReqs.length,
        unreadNotifications: notifCounts?.unreadCount ?? 0,
      });

      setRecentNotifications(notifs.slice(0, 5));

      if (escSettings) {
        setThresholdForm({
          highThresholdPercent: escSettings.highThresholdPercent ?? 70,
          urgentThresholdPercent: escSettings.urgentThresholdPercent ?? 90,
        });
        setSettingsUpdatedAt(escSettings.updatedAt || null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Live SSE updates for unread counts & incoming alerts
  useEffect(() => {
    return subscribeToNotificationStream({
      onUnreadCount: (nextCounts) => {
        setStats((prev) => ({
          ...prev,
          unreadNotifications: nextCounts?.unreadCount ?? prev.unreadNotifications,
        }));
      },
      onNotification: (incoming) => {
        setRecentNotifications((prev) => {
          const withoutDup = prev.filter((item) => item.id !== incoming.id);
          return [incoming, ...withoutDup].slice(0, 5);
        });
        if (
          incoming.type === 'PROFILE_CHANGE_REQUEST' ||
          incoming.type === 'TASK_OVERDUE_ESCALATION'
        ) {
          loadDashboard();
        }
      },
    });
  }, [loadDashboard]);

  const handleSaveThresholds = async (e) => {
    e.preventDefault();
    setSettingsMsg('');
    setSettingsError('');

    const high = Number(thresholdForm.highThresholdPercent);
    const urgent = Number(thresholdForm.urgentThresholdPercent);

    if (!Number.isInteger(high) || !Number.isInteger(urgent)) {
      setSettingsError('Thresholds must be whole numbers.');
      return;
    }
    if (high < 1 || high >= urgent || urgent > 99) {
      setSettingsError(
        'Thresholds must satisfy 1 <= High % < Urgent % <= 99 (e.g. 70% and 90%).'
      );
      return;
    }

    setSavingSettings(true);
    try {
      const updated = await escalationSettingsService.update({
        highThresholdPercent: high,
        urgentThresholdPercent: urgent,
      });
      setThresholdForm({
        highThresholdPercent: updated.highThresholdPercent,
        urgentThresholdPercent: updated.urgentThresholdPercent,
      });
      setSettingsUpdatedAt(updated.updatedAt);
      setSettingsMsg(
        `Saved escalation rules: HIGH at ${updated.highThresholdPercent}% elapsed, URGENT at ${updated.urgentThresholdPercent}% elapsed.`
      );
    } catch (err) {
      setSettingsError(err.message || 'Could not update escalation thresholds');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <AdminLayout
      portal="admin"
      title="Admin Overview"
      subtitle="Organization setup, escalations, approvals, and automation rules"
    >
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total Departments</span>
          <strong className="kpi-value">{loading ? '—' : stats.departments}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Active Departments</span>
          <strong className="kpi-value text-green">
            {loading ? '—' : stats.activeDepartments}
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Employees</span>
          <strong className="kpi-value">{loading ? '—' : stats.employees}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Clients</span>
          <strong className="kpi-value">{loading ? '—' : stats.clients}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Tasks</span>
          <strong className="kpi-value">{loading ? '—' : stats.tasks}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Overdue Tasks</span>
          <strong
            className="kpi-value"
            style={{ color: stats.overdueTasks ? '#fca5a5' : '#ffffff' }}
          >
            {loading ? '—' : stats.overdueTasks}
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Pending Profile Approvals</span>
          <strong
            className="kpi-value"
            style={{ color: stats.pendingProfiles ? '#fde68a' : '#ffffff' }}
          >
            {loading ? '—' : stats.pendingProfiles}
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Unread Notifications</span>
          <strong className="kpi-value">
            {loading ? '—' : stats.unreadNotifications}
          </strong>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: 18,
          marginBottom: 20,
        }}
      >
        <div className="panel-card">
          <h2 className="panel-title">Automatic Priority & Overdue Rules</h2>
          <p className="panel-subtitle">
            Tasks start at <strong>MEDIUM (Normal)</strong> and escalate automatically
            based on elapsed time between Start/Created and Due Date.
          </p>

          {settingsMsg && (
            <div className="alert success" role="status">
              <span>{settingsMsg}</span>
            </div>
          )}
          {settingsError && (
            <div className="alert error" role="alert">
              <span>{settingsError}</span>
            </div>
          )}

          <form onSubmit={handleSaveThresholds} className="modal-form">
            <div className="form-grid-2">
              <div className="form-group">
                <label htmlFor="highThreshold">Switch to HIGH at (%)</label>
                <input
                  id="highThreshold"
                  type="number"
                  min={1}
                  max={98}
                  value={thresholdForm.highThresholdPercent}
                  onChange={(e) =>
                    setThresholdForm({
                      ...thresholdForm,
                      highThresholdPercent: e.target.value,
                    })
                  }
                  disabled={savingSettings}
                />
              </div>
              <div className="form-group">
                <label htmlFor="urgentThreshold">Switch to URGENT at (%)</label>
                <input
                  id="urgentThreshold"
                  type="number"
                  min={2}
                  max={99}
                  value={thresholdForm.urgentThresholdPercent}
                  onChange={(e) =>
                    setThresholdForm({
                      ...thresholdForm,
                      urgentThresholdPercent: e.target.value,
                    })
                  }
                  disabled={savingSettings}
                />
              </div>
            </div>

            <div className="emp-secondary" style={{ marginBottom: 12 }}>
              0%–{thresholdForm.highThresholdPercent}%: MEDIUM (Normal) ·{' '}
              {thresholdForm.highThresholdPercent}%–{thresholdForm.urgentThresholdPercent}
              %: HIGH (notifies Assignee) · {thresholdForm.urgentThresholdPercent}
              %–100%: URGENT (notifies Assignee, Team Lead & Manager) · &gt;100%:
              OVERDUE (escalates to Creator for Reassign/Action).
              {settingsUpdatedAt ? ` Last updated: ${formatDateTime(settingsUpdatedAt)}.` : ''}
            </div>

            <div className="modal-actions">
              <button
                type="submit"
                className="btn-primary"
                disabled={savingSettings}
              >
                {savingSettings ? 'Saving...' : 'Save Thresholds'}
              </button>
            </div>
          </form>
        </div>

        <div className="panel-card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <h2 className="panel-title" style={{ margin: 0 }}>
              Recent Notifications
            </h2>
            <Link
              to="/admin/notifications"
              className="btn-sm"
              style={{ textDecoration: 'none' }}
            >
              View All
            </Link>
          </div>
          <p className="panel-subtitle">
            Latest escalations, profile requests, and task activity.
          </p>

          {recentNotifications.length === 0 ? (
            <div className="empty-state">No notifications yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentNotifications.map((n) => (
                <Link
                  key={n.id}
                  to="/admin/notifications"
                  style={{
                    display: 'block',
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(255, 255, 255, 0.03)',
                    border: n.read
                      ? '1px solid rgba(255, 255, 255, 0.08)'
                      : '1px solid rgba(96, 165, 250, 0.35)',
                    textDecoration: 'none',
                    color: '#f8fafc',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    <span>{n.title}</span>
                    <span className="emp-secondary">
                      {formatDateTime(n.createdAt)}
                    </span>
                  </div>
                  <div className="emp-secondary" style={{ marginTop: 3 }}>
                    {n.message}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="panel-card">
        <h2 className="panel-title">Quick Actions</h2>
        <p className="panel-subtitle">
          Create departments, provision employees, review profile updates, and manage
          client workspaces.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link
            to="/admin/departments"
            className="btn-primary"
            style={{ display: 'inline-block', textDecoration: 'none' }}
          >
            Manage Departments
          </Link>
          <Link
            to="/admin/employees"
            className="btn-secondary"
            style={{ display: 'inline-block', textDecoration: 'none' }}
          >
            Manage Employees
          </Link>
          <Link
            to="/admin/clients"
            className="btn-secondary"
            style={{ display: 'inline-block', textDecoration: 'none' }}
          >
            Manage Clients
          </Link>
          <Link
            to="/admin/tasks"
            className="btn-secondary"
            style={{ display: 'inline-block', textDecoration: 'none' }}
          >
            Manage Tasks
          </Link>
          <Link
            to="/admin/profile"
            className="btn-secondary"
            style={{ display: 'inline-block', textDecoration: 'none' }}
          >
            Profile Approvals ({stats.pendingProfiles})
          </Link>
        </div>
      </div>
    </AdminLayout>
  );
}