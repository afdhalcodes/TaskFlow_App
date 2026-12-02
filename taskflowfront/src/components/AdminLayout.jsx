import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import logoIcon from '../assets/logo.png';
import { useAuth } from '../context/AuthContext';
import {
  NOTIFICATIONS_UPDATED_EVENT,
  notificationService,
  subscribeToNotificationStream,
} from '../services/notificationService';
import './AdminLayout.css';

const PORTAL_CONFIG = {
  admin: {
    label: 'Admin Workspace',
    logoutRedirect: '/admin/login',
    nav: [
      { to: '/admin/workspace', label: 'Workspace' },
      { to: '/admin/departments', label: 'Departments' },
      { to: '/admin/employees', label: 'Employees' },
      { to: '/admin/clients', label: 'Clients' },
      { to: '/admin/campaigns', label: 'Campaigns' },
      { to: '/admin/projects', label: 'Projects' },
      { to: '/admin/deliverables', label: 'Deliverables' },
      { to: '/admin/tasks', label: 'Tasks' },
      { to: '/admin/calendar', label: 'Calendar' },
      { to: '/admin/notifications', label: 'Notifications', isNotifications: true },
    ],
  },
  manager: {
    label: 'Manager Workspace',
    logoutRedirect: '/login',
    nav: [
      { to: '/manager/workspace', label: 'Workspace' },
      { to: '/manager/clients', label: 'Clients' },
      { to: '/manager/campaigns', label: 'Campaigns' },
      { to: '/manager/projects', label: 'Projects' },
      { to: '/manager/deliverables', label: 'Deliverables' },
      { to: '/manager/tasks', label: 'Tasks' },
      { to: '/manager/notifications', label: 'Notifications', isNotifications: true },
      { to: '/manager/calendar', label: 'Calendar' },
      { to: '/manager/team', label: 'Employees' },
    ],
  },
  lead: {
    label: 'Team Lead Workspace',
    logoutRedirect: '/login',
    nav: [
      { to: '/lead/workspace', label: 'Workspace' },
      { to: '/lead/campaigns', label: 'Campaigns' },
      { to: '/lead/projects', label: 'Projects' },
      { to: '/lead/deliverables', label: 'Deliverables' },
      { to: '/lead/tasks', label: 'Tasks' },
      { to: '/lead/notifications', label: 'Notifications', isNotifications: true },
      { to: '/lead/calendar', label: 'Calendar' },
      { to: '/lead/team', label: 'Employees' },
    ],
  },
  employee: {
    label: 'Employee Workspace',
    logoutRedirect: '/login',
    nav: [
      { to: '/employee/workspace', label: 'Workspace' },
      { to: '/employee/tasks', label: 'Tasks' },
      { to: '/employee/resources', label: 'Resources' },
      { to: '/employee/notifications', label: 'Notifications', isNotifications: true },
      { to: '/employee/calendar', label: 'Calendar' },
    ],
  },
};

function formatNotifTime(iso) {
  if (!iso) return '';
  return iso.replace('T', ' ').slice(0, 16);
}

export default function AdminLayout({
  portal = 'admin',
  title,
  subtitle,
  actions,
  children,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const config = PORTAL_CONFIG[portal] || PORTAL_CONFIG.admin;

  const [counts, setCounts] = useState({ unreadCount: 0, actionRequiredCount: 0 });
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [recentNotifs, setRecentNotifs] = useState([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [liveToast, setLiveToast] = useState(null);
  const bellWrapRef = useRef(null);
  const toastTimerRef = useRef(null);

  const notificationsPath = `/${portal}/notifications`;
  const profilePath = `/${portal}/profile`;
  const profileInitial = (user?.username || 'P').slice(0, 1).toUpperCase();

  const fetchCounts = useCallback(async () => {
    if (!user) return;
    try {
      const data = await notificationService.getUnreadCount();
      setCounts({
        unreadCount: data?.unreadCount ?? 0,
        actionRequiredCount: data?.actionRequiredCount ?? 0,
      });
    } catch {
      // Ignore transient errors
    }
  }, [user]);

  const loadRecentNotifs = useCallback(async () => {
    if (!user) return;
    setLoadingNotifs(true);
    try {
      const list = await notificationService.getAll(false);
      setRecentNotifs(list.slice(0, 6));
    } catch {
      setRecentNotifs([]);
    } finally {
      setLoadingNotifs(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;

    fetchCounts();

    const unsubscribe = subscribeToNotificationStream({
      onUnreadCount: (nextCounts) => {
        setCounts({
          unreadCount: nextCounts?.unreadCount ?? 0,
          actionRequiredCount: nextCounts?.actionRequiredCount ?? 0,
        });
      },
      onNotification: (incoming) => {
        setRecentNotifs((prev) => {
          const withoutDup = prev.filter((item) => item.id !== incoming.id);
          return [incoming, ...withoutDup].slice(0, 6);
        });

        setLiveToast(incoming);
        if (toastTimerRef.current) {
          clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = setTimeout(() => {
          setLiveToast(null);
        }, 6000);
      },
    });

    const handleSync = () => {
      fetchCounts();
      if (popoverOpen) {
        loadRecentNotifs();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchCounts();
      }
    };

    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSync);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      unsubscribe();
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSync);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, [user, fetchCounts, loadRecentNotifs, popoverOpen]);

  useEffect(() => {
    if (!popoverOpen) return undefined;
    loadRecentNotifs();

    const handleClickOutside = (e) => {
      if (bellWrapRef.current && !bellWrapRef.current.contains(e.target)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [popoverOpen, loadRecentNotifs]);

  const handleNotificationClick = async (notif) => {
    if (!notif.read) {
      await notificationService.markAsRead(notif.id).catch(() => {});
    }
    setPopoverOpen(false);
    setLiveToast(null);
    navigate(notificationsPath);
  };

  const handleMarkAllRead = async () => {
    await notificationService.markAllAsRead().catch(() => {});
    await loadRecentNotifs();
    await fetchCounts();
  };

  const handleLogout = async () => {
    await logout();
    navigate(config.logoutRedirect, { replace: true });
  };

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark">
            <img src={logoIcon} alt="Taskflow logo" className="brand-logo-img" />
          </span>
          <div>
            <div className="brand-name">Taskflow</div>
            <div className="brand-role">{config.label}</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Workspace navigation">
          {config.nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <span>{item.label}</span>
              {item.isNotifications && counts.unreadCount > 0 && (
                <span
                  className={`nav-badge ${
                    counts.actionRequiredCount > 0 ? 'urgent' : ''
                  }`}
                >
                  {counts.unreadCount > 99 ? '99+' : counts.unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <Link to={profilePath} className="user-pill user-pill-link">
            <div className="user-name">{user?.username}</div>
            <div className="user-email">{user?.email}</div>
            <div className="user-profile-hint">My Profile →</div>
          </Link>
          <Link to="/change-password" className="sidebar-secondary-link">
            Change Password
          </Link>
          <button type="button" className="sidebar-logout" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <div>
            <h1>{title}</h1>
            {subtitle && <p className="header-subtitle">{subtitle}</p>}
          </div>

          <div className="header-actions">
            {actions}

            <div className="notif-bell-wrap" ref={bellWrapRef}>
              <button
                type="button"
                className={`notif-bar-btn ${counts.actionRequiredCount > 0 ? 'has-action' : ''}`}
                aria-label="Open notifications"
                onClick={() => setPopoverOpen((prev) => !prev)}
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                <span>Notifications</span>
                {counts.unreadCount > 0 && (
                  <span
                    className={`notif-inline-count ${
                      counts.actionRequiredCount > 0 ? 'urgent' : ''
                    }`}
                  >
                    {counts.unreadCount > 99 ? '99+' : counts.unreadCount}
                  </span>
                )}
              </button>

              {popoverOpen && (
                <div className="notif-popover">
                  <div className="notif-popover-head">
                    <div>
                      <strong>Notifications</strong>
                      {counts.actionRequiredCount > 0 && (
                        <span className="notif-action-pill">
                          {counts.actionRequiredCount} action required
                        </span>
                      )}
                    </div>
                    {counts.unreadCount > 0 && (
                      <button
                        type="button"
                        className="notif-link-btn"
                        onClick={handleMarkAllRead}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="notif-popover-list">
                    {loadingNotifs ? (
                      <div className="notif-empty">Loading...</div>
                    ) : recentNotifs.length === 0 ? (
                      <div className="notif-empty">No notifications yet.</div>
                    ) : (
                      recentNotifs.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          className={`notif-popover-item ${n.read ? '' : 'unread'}`}
                          onClick={() => handleNotificationClick(n)}
                        >
                          <div className="notif-item-top">
                            <span className="notif-item-title">{n.title}</span>
                            {n.actionRequired && !n.actionTaken && (
                              <span className="notif-action-dot">Action</span>
                            )}
                          </div>
                          <p className="notif-item-msg">{n.message}</p>
                          <span className="notif-item-time">
                            {formatNotifTime(n.createdAt)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>

                  <div className="notif-popover-foot">
                    <Link
                      to={notificationsPath}
                      className="notif-view-all"
                      onClick={() => setPopoverOpen(false)}
                    >
                      View all notifications →
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <Link
              to={profilePath}
              className="header-profile-pill"
              title="Open My Profile"
              aria-label="Open My Profile"
            >
              {profileInitial}
            </Link>
          </div>
        </header>

        {counts.actionRequiredCount > 0 && (
          <div className="action-notification-bar">
            <span>
              <strong>Action Required:</strong> You have {counts.actionRequiredCount}{' '}
              pending item{counts.actionRequiredCount > 1 ? 's' : ''} (profile approval
              requests or overdue task escalations).
            </span>
            <Link to={notificationsPath} className="action-bar-link">
              Review Now →
            </Link>
          </div>
        )}

        <div className="admin-content">{children}</div>
      </main>

      {liveToast && (
        <div
          className={`sse-toast ${liveToast.actionRequired ? 'urgent' : ''}`}
          role="status"
          aria-live="polite"
        >
          <div className="sse-toast-head">
            <span className="sse-toast-tag">Live Alert</span>
            <button
              type="button"
              className="sse-toast-close"
              aria-label="Dismiss notification toast"
              onClick={() => setLiveToast(null)}
            >
              ×
            </button>
          </div>
          <div className="sse-toast-title">{liveToast.title}</div>
          <div className="sse-toast-msg">{liveToast.message}</div>
          <div className="sse-toast-foot">
            <button
              type="button"
              className="notif-link-btn"
              onClick={() => handleNotificationClick(liveToast)}
            >
              Open Notification →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}