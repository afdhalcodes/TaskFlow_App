import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { useAuth } from '../../context/AuthContext';
import { campaignService } from '../../services/campaignService';
import { deliverableService } from '../../services/deliverableService';
import { escalationSettingsService } from '../../services/escalationSettingsService';
import {
  notificationService,
  subscribeToNotificationStream,
} from '../../services/notificationService';
import { projectService } from '../../services/projectService';
import { taskService } from '../../services/taskService';
import '../admin/DepartmentsPage.css';

function formatDateTime(iso) {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 16);
}

export default function RoleDashboardPage({
  portal,
  title,
  clientsPath,
  campaignsPath,
  projectsPath,
  deliverablesPath,
  tasksPath,
  teamPath,
}) {
  const { user } = useAuth();
  const isEmployeePortal = portal === 'employee';

  const [tasks, setTasks] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [projects, setProjects] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [liveUnreadOverride, setLiveUnreadOverride] = useState(null);
  const [thresholds, setThresholds] = useState({
    highThresholdPercent: 70,
    urgentThresholdPercent: 90,
  });
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [taskList, campList, projList, delivList, notifList, escSettings] =
        await Promise.all([
          isEmployeePortal
            ? taskService.getMyTasks().catch(() => [])
            : taskService.getAll().catch(() => []),
          campaignService.getAll().catch(() => []),
          projectService.getAll().catch(() => []),
          deliverableService.getAll().catch(() => []),
          notificationService.getAll(false).catch(() => []),
          escalationSettingsService.get().catch(() => null),
        ]);

      setTasks(taskList);
      setCampaigns(campList);
      setProjects(projList);
      setDeliverables(delivList);
      setNotifications(notifList);
      setLiveUnreadOverride(null);
      if (escSettings) {
        setThresholds({
          highThresholdPercent: escSettings.highThresholdPercent ?? 70,
          urgentThresholdPercent: escSettings.urgentThresholdPercent ?? 90,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [isEmployeePortal]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Live SSE updates on RoleDashboardPage
  useEffect(() => {
    return subscribeToNotificationStream({
      onUnreadCount: (nextCounts) => {
        if (typeof nextCounts?.unreadCount === 'number') {
          setLiveUnreadOverride(nextCounts.unreadCount);
        }
      },
      onNotification: (incoming) => {
        setNotifications((prev) => {
          const withoutDup = prev.filter((item) => item.id !== incoming.id);
          return [incoming, ...withoutDup];
        });
        if (incoming.referenceType === 'TASK') {
          loadData();
        }
      },
    });
  }, [loadData]);

  const metrics = useMemo(() => {
    const activeTasks = tasks.filter(
      (t) =>
        t.status === 'NOT_STARTED' ||
        t.status === 'IN_PROGRESS' ||
        t.status === 'IN_REVIEW' ||
        t.status === 'REVISION_REQUIRED'
    ).length;
    const urgentTasks = tasks.filter(
      (t) =>
        t.priority === 'URGENT' &&
        t.status !== 'COMPLETED' &&
        t.status !== 'CANCELLED'
    ).length;
    const overdueTasks = tasks.filter(
      (t) => t.overdue || t.status === 'OVERDUE'
    ).length;
    const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
    const unreadNotifs =
      liveUnreadOverride !== null
        ? liveUnreadOverride
        : notifications.filter((n) => !n.read).length;
    const actionNotifs = notifications.filter(
      (n) => n.actionRequired && !n.actionTaken
    ).length;
    return {
      totalTasks: tasks.length,
      activeTasks,
      urgentTasks,
      overdueTasks,
      completedTasks,
      unreadNotifs,
      actionNotifs,
      campaignsCount: campaigns.length,
      projectsCount: projects.length,
      deliverablesCount: deliverables.length,
    };
  }, [tasks, notifications, liveUnreadOverride, campaigns, projects, deliverables]);

  const priorityWatchlist = useMemo(() => {
    return tasks
      .filter(
        (t) =>
          t.status !== 'COMPLETED' &&
          t.status !== 'CANCELLED' &&
          (t.overdue ||
            t.status === 'OVERDUE' ||
            t.priority === 'URGENT' ||
            t.priority === 'HIGH')
      )
      .slice(0, 6);
  }, [tasks]);

  const recentNotifications = useMemo(() => notifications.slice(0, 5), [notifications]);

  return (
    <AdminLayout
      portal={portal}
      title={title}
      subtitle={`Signed in as ${user?.username} (${user?.email})`}
    >
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">
            {isEmployeePortal ? 'My Tasks' : 'Visible Tasks'}
          </span>
          <strong className="kpi-value">{loading ? '—' : metrics.totalTasks}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Active Tasks</span>
          <strong className="kpi-value">{loading ? '—' : metrics.activeTasks}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Urgent Priority</span>
          <strong
            className="kpi-value"
            style={{ color: metrics.urgentTasks ? '#fde68a' : '#ffffff' }}
          >
            {loading ? '—' : metrics.urgentTasks}
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Overdue</span>
          <strong
            className="kpi-value"
            style={{ color: metrics.overdueTasks ? '#fca5a5' : '#ffffff' }}
          >
            {loading ? '—' : metrics.overdueTasks}
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Completed Tasks</span>
          <strong className="kpi-value text-green">
            {loading ? '—' : metrics.completedTasks}
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Unread Alerts</span>
          <strong className="kpi-value">
            {loading ? '—' : metrics.unreadNotifs}
          </strong>
        </div>
      </div>

      <div className="alert warning" style={{ marginBottom: 18 }}>
        <span>
          <strong>Priority Automation Active:</strong> Tasks start at{' '}
          <strong>MEDIUM (Normal)</strong>, escalate to <strong>HIGH</strong> at{' '}
          <strong>{thresholds.highThresholdPercent}%</strong> elapsed time,{' '}
          <strong>URGENT</strong> at{' '}
          <strong>{thresholds.urgentThresholdPercent}%</strong>, and trigger{' '}
          <strong>OVERDUE Escalation</strong> once past the deadline.
        </span>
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
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <h2 className="panel-title" style={{ margin: 0 }}>
              Urgent & Overdue Watchlist
            </h2>
            <Link
              to={tasksPath}
              className="btn-sm"
              style={{ textDecoration: 'none' }}
            >
              Open Tasks
            </Link>
          </div>
          <p className="panel-subtitle">
            Tasks needing immediate attention based on status or priority.
          </p>

          {loading ? (
            <div className="empty-state">Loading tasks...</div>
          ) : priorityWatchlist.length === 0 ? (
            <div className="empty-state">No overdue or high-priority tasks right now.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {priorityWatchlist.map((t) => (
                <Link
                  key={t.id}
                  to={`${tasksPath}?taskId=${t.id}`}
                  style={{
                    display: 'block',
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(255, 255, 255, 0.03)',
                    border:
                      t.overdue || t.status === 'OVERDUE'
                        ? '1px solid rgba(248, 113, 113, 0.45)'
                        : '1px solid rgba(251, 191, 36, 0.35)',
                    textDecoration: 'none',
                    color: '#f8fafc',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: 13.5,
                      fontWeight: 600,
                    }}
                  >
                    <span>{t.title}</span>
                    <span className="emp-secondary">
                      {t.priority} · {t.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="emp-secondary" style={{ marginTop: 3 }}>
                    {t.clientName} · Assignee: {t.assignedToName} · Due:{' '}
                    {formatDateTime(t.dueAt)}
                  </div>
                </Link>
              ))}
            </div>
          )}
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
              to={`/${portal}/notifications`}
              className="btn-sm"
              style={{ textDecoration: 'none' }}
            >
              View All ({metrics.unreadNotifs})
            </Link>
          </div>
          <p className="panel-subtitle">
            {metrics.actionNotifs > 0
              ? `${metrics.actionNotifs} notification(s) awaiting your action.`
              : 'Latest assignments, reviews, unlocks, and priority alerts.'}
          </p>

          {loading ? (
            <div className="empty-state">Loading notifications...</div>
          ) : recentNotifications.length === 0 ? (
            <div className="empty-state">You have no notifications yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentNotifications.map((n) => (
                <Link
                  key={n.id}
                  to={`/${portal}/notifications`}
                  style={{
                    display: 'block',
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(255, 255, 255, 0.03)',
                    border:
                      n.actionRequired && !n.actionTaken
                        ? '1px solid rgba(248, 113, 113, 0.48)'
                        : n.read
                          ? '1px solid rgba(255, 255, 255, 0.08)'
                          : '1px solid rgba(96, 165, 250, 0.4)',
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
        <h2 className="panel-title">Workspace Shortcuts</h2>
        <p className="panel-subtitle">
          Active role:{' '}
          {(user?.roles || []).map((r) => r.replace('ROLE_', '')).join(', ')} ·{' '}
          {metrics.campaignsCount} Campaigns · {metrics.projectsCount} Projects ·{' '}
          {metrics.deliverablesCount} Deliverables
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {clientsPath && (
            <Link
              to={clientsPath}
              className="btn-secondary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Clients
            </Link>
          )}
          {campaignsPath && (
            <Link
              to={campaignsPath}
              className="btn-secondary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Campaigns ({metrics.campaignsCount})
            </Link>
          )}
          {projectsPath && (
            <Link
              to={projectsPath}
              className="btn-secondary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Projects ({metrics.projectsCount})
            </Link>
          )}
          {deliverablesPath && (
            <Link
              to={deliverablesPath}
              className="btn-secondary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Deliverables ({metrics.deliverablesCount})
            </Link>
          )}
          {tasksPath && (
            <Link
              to={tasksPath}
              className="btn-primary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              {isEmployeePortal ? 'Open My Tasks' : 'Open Tasks'}
            </Link>
          )}
          {teamPath && (
            <Link
              to={teamPath}
              className="btn-secondary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Team Directory
            </Link>
          )}
          <Link
            to={`/${portal}/profile`}
            className="btn-secondary"
            style={{ display: 'inline-block', textDecoration: 'none' }}
          >
            My Profile
          </Link>
        </div>
      </div>
    </AdminLayout>
  );
}