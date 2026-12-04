import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  NOTIFICATIONS_UPDATED_EVENT,
  notificationService,
  subscribeToNotificationStream,
} from '../services/notificationService';
import taskflowLogoMark from '../assets/taskflow_logo_mark.jpg';
import StitchIcon from './StitchIcon';
import './AdminLayout.css';

const PORTAL_CONFIG = {
  admin: {
    label: 'Admin Workspace',
    roleDot: 'admin',
    roleSub: 'System Admin',
    breadcrumbRoot: 'Taskflow',
    logoutRedirect: '/admin/login',
    nav: [
      { to: '/admin/workspace', label: 'Workspace', icon: 'space_dashboard' },
      { to: '/admin/departments', label: 'Departments', icon: 'corporate_fare' },
      { to: '/admin/employees', label: 'Employees', icon: 'badge' },
      { to: '/admin/clients', label: 'Clients', icon: 'apartment' },
      { to: '/admin/campaigns', label: 'Campaigns', icon: 'campaign' },
      { to: '/admin/projects', label: 'Projects', icon: 'folder_open' },
      { to: '/admin/deliverables', label: 'Deliverables', icon: 'inventory_2' },
      { to: '/admin/tasks', label: 'Tasks', icon: 'check_box' },
      { to: '/admin/calendar', label: 'Calendar', icon: 'calendar_today' },
      {
        to: '/admin/notifications',
        label: 'Notifications',
        icon: 'notifications',
        isNotifications: true,
      },
      { to: '/admin/profile', label: 'Profile', icon: 'person' },
    ],
  },
  manager: {
    label: 'Manager Workspace',
    roleDot: 'manager',
    roleSub: 'Account Manager',
    breadcrumbRoot: 'Taskflow',
    logoutRedirect: '/login',
    nav: [
      { to: '/manager/workspace', label: 'Workspace', icon: 'space_dashboard' },
      { to: '/manager/clients', label: 'Clients', icon: 'apartment' },
      { to: '/manager/campaigns', label: 'Campaigns', icon: 'campaign' },
      { to: '/manager/projects', label: 'Projects', icon: 'folder_open' },
      { to: '/manager/deliverables', label: 'Deliverables', icon: 'inventory_2' },
      { to: '/manager/tasks', label: 'Tasks', icon: 'check_box' },
      { to: '/manager/calendar', label: 'Calendar', icon: 'calendar_today' },
      { to: '/manager/team', label: 'Team Directory', icon: 'groups' },
      {
        to: '/manager/notifications',
        label: 'Notifications',
        icon: 'notifications',
        isNotifications: true,
      },
      { to: '/manager/profile', label: 'Profile', icon: 'person' },
    ],
  },
  lead: {
    label: 'Team Lead Workspace',
    roleDot: 'lead',
    roleSub: 'Team Lead',
    breadcrumbRoot: 'Taskflow',
    logoutRedirect: '/login',
    nav: [
      { to: '/lead/workspace', label: 'Workspace', icon: 'space_dashboard' },
      { to: '/lead/campaigns', label: 'Campaigns', icon: 'campaign' },
      { to: '/lead/projects', label: 'Projects', icon: 'folder_open' },
      { to: '/lead/deliverables', label: 'Deliverables', icon: 'inventory_2' },
      { to: '/lead/tasks', label: 'Tasks', icon: 'check_box' },
      { to: '/lead/calendar', label: 'Calendar', icon: 'calendar_today' },
      { to: '/lead/team', label: 'Team Directory', icon: 'groups' },
      {
        to: '/lead/notifications',
        label: 'Notifications',
        icon: 'notifications',
        isNotifications: true,
      },
      { to: '/lead/profile', label: 'Profile', icon: 'person' },
    ],
  },
  employee: {
    label: 'Employee Workspace',
    roleDot: 'employee',
    roleSub: 'Team Member',
    breadcrumbRoot: 'Taskflow',
    logoutRedirect: '/login',
    nav: [
      { to: '/employee/workspace', label: 'Workspace', icon: 'space_dashboard' },
      { to: '/employee/campaigns', label: 'Campaigns', icon: 'campaign' },
      { to: '/employee/projects', label: 'Projects', icon: 'folder_open' },
      { to: '/employee/deliverables', label: 'Deliverables', icon: 'inventory_2' },
      { to: '/employee/tasks', label: 'Tasks', icon: 'check_box' },
      { to: '/employee/resources', label: 'Resources', icon: 'attach_file' },
      { to: '/employee/calendar', label: 'Calendar', icon: 'calendar_today' },
      {
        to: '/employee/notifications',
        label: 'Notifications',
        icon: 'notifications',
        isNotifications: true,
      },
      { to: '/employee/profile', label: 'Profile', icon: 'person' },
    ],
  },
};

function formatNotifTime(iso) {
  if (!iso) return '';
  return iso.replace('T', ' ').slice(0, 16);
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function AdminLayout({
  portal = 'admin',
  title,
  breadcrumb,
  subtitle,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  actions,
  children,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const config = PORTAL_CONFIG[portal] || PORTAL_CONFIG.admin;

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [counts, setCounts] = useState({ unreadCount: 0, actionRequiredCount: 0 });
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [recentNotifs, setRecentNotifs] = useState([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [liveToast, setLiveToast] = useState(null);
  const bellWrapRef = useRef(null);
  const toastTimerRef = useRef(null);

  const notificationsPath = `/${portal}/notifications`;
  const profilePath = `/${portal}/profile`;
  const displayName = user?.fullName || user?.username || 'User';
  const initials = getInitials(displayName);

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
      {mobileOpen && (
        <div
          className="mobile-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`admin-sidebar ${collapsed ? 'collapsed' : ''} ${
          mobileOpen ? 'mobile-open' : ''
        }`}
      >
        <div className="sidebar-top-wrap">
          <div className="sidebar-brand-row">
            <div className="sidebar-brand-left">
              <img
                src={taskflowLogoMark}
                alt="Taskflow"
                className="brand-mark-img"
              />
              <span className="brand-name">Taskflow</span>
            </div>
            <button
              type="button"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="sidebar-collapse-btn"
              onClick={() => setCollapsed((prev) => !prev)}
            >
              <StitchIcon
                name={collapsed ? 'left_panel_open' : 'left_panel_close'}
                size={18}
              />
            </button>
          </div>

          <div className="sidebar-role-wrap">
            <div className="sidebar-role-pill">
              <span className="sidebar-role-label">{config.label}</span>
              <span className={`sidebar-role-dot ${config.roleDot}`} aria-hidden="true" />
            </div>
          </div>

          <nav className="sidebar-nav" aria-label="Workspace navigation">
            {config.nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                title={item.label}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <span className="nav-item-inner">
                  <StitchIcon name={item.icon} size={18} className="nav-icon" />
                  <span className="nav-item-label">{item.label}</span>
                </span>
                {item.isNotifications && counts.unreadCount > 0 && !collapsed && (
                  <span className="nav-badge">
                    {counts.unreadCount > 99 ? '99+' : counts.unreadCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-user-row">
            <Link
              to={profilePath}
              className="sidebar-user-link"
              title="Open Profile & Settings"
              onClick={() => setMobileOpen(false)}
            >
              <div className="sidebar-avatar">{initials}</div>
              <div className="user-text-col">
                <span className="user-name">{displayName}</span>
                <span className="user-role-sub">
                  {user?.email || config.roleSub}
                </span>
              </div>
            </Link>
            {!collapsed && (
              <button
                type="button"
                className="sidebar-logout-icon"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
              >
                <StitchIcon name="logout" size={18} />
              </button>
            )}
          </div>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <div className="header-left">
            <button
              type="button"
              aria-label="Open navigation"
              className="mobile-nav-btn"
              onClick={() => setMobileOpen(true)}
            >
              <StitchIcon name="menu" size={18} />
            </button>

            <div className="header-title-stack">
              <div className="header-breadcrumb">
                <span>{config.breadcrumbRoot}</span>
                <span>/</span>
                <span className="header-breadcrumb-current">{breadcrumb || title}</span>
              </div>
              <h1 title={subtitle || undefined}>{title}</h1>
            </div>
          </div>

          <div className="header-actions">
            {typeof onSearchChange === 'function' && (
              <div className="header-search-wrap">
                <StitchIcon name="search" size={16} className="header-search-icon" />
                <input
                  type="search"
                  className="header-search-input"
                  placeholder={searchPlaceholder || 'Search...'}
                  value={searchValue ?? ''}
                  onChange={(e) => onSearchChange(e.target.value)}
                />
              </div>
            )}

            <div className="notif-bell-wrap" ref={bellWrapRef}>
              <button
                type="button"
                className={`notif-icon-btn ${counts.actionRequiredCount > 0 ? 'has-action' : ''}`}
                aria-label="Open notifications"
                onClick={() => setPopoverOpen((prev) => !prev)}
              >
                <StitchIcon name="notifications" size={18} />
                {counts.unreadCount > 0 && (
                  <span
                    className={`notif-bell-dot ${
                      counts.actionRequiredCount > 0 ? 'urgent' : ''
                    }`}
                    aria-hidden="true"
                  />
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

            {actions}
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
