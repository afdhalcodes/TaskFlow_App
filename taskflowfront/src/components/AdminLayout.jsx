import { NavLink, useNavigate } from 'react-router-dom';
import logoIcon from '../assets/logo.png';
import { useAuth } from '../context/AuthContext';
import './AdminLayout.css';

const PORTAL_CONFIG = {
  admin: {
    label: 'Admin Console',
    logoutRedirect: '/admin/login',
    nav: [
      { to: '/admin/dashboard', label: 'Overview' },
      { to: '/admin/departments', label: 'Departments' },
      { to: '/admin/employees', label: 'Employees' },
      { to: '/admin/clients', label: 'Clients' },
      { to: '/admin/campaigns', label: 'Campaigns' },
      { to: '/admin/projects', label: 'Projects' },
      { to: '/admin/deliverables', label: 'Deliverables' },
      { to: '/admin/tasks', label: 'Tasks' },
    ],
  },
  manager: {
    label: 'Manager Workspace',
    logoutRedirect: '/login',
    nav: [
      { to: '/manager/dashboard', label: 'Overview' },
      { to: '/manager/clients', label: 'Clients' },
      { to: '/manager/campaigns', label: 'Campaigns' },
      { to: '/manager/projects', label: 'Projects' },
      { to: '/manager/deliverables', label: 'Deliverables' },
      { to: '/manager/tasks', label: 'Tasks' },
      { to: '/manager/team', label: 'Team Directory' },
    ],
  },
  lead: {
    label: 'Team Lead Workspace',
    logoutRedirect: '/login',
    nav: [
      { to: '/lead/dashboard', label: 'Overview' },
      { to: '/lead/campaigns', label: 'Campaigns' },
      { to: '/lead/projects', label: 'Projects' },
      { to: '/lead/deliverables', label: 'Deliverables' },
      { to: '/lead/tasks', label: 'Tasks' },
      { to: '/lead/team', label: 'Team Directory' },
    ],
  },
  employee: {
    label: 'Employee Workspace',
    logoutRedirect: '/login',
    nav: [
      { to: '/employee/dashboard', label: 'Overview' },
      { to: '/employee/campaigns', label: 'Campaigns' },
      { to: '/employee/projects', label: 'Projects' },
      { to: '/employee/deliverables', label: 'Deliverables' },
      { to: '/employee/tasks', label: 'My Tasks' },
    ],
  },
};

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
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-pill">
            <div className="user-name">{user?.username}</div>
            <div className="user-email">{user?.email}</div>
          </div>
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
          {actions && <div className="header-actions">{actions}</div>}
        </header>

        <div className="admin-content">{children}</div>
      </main>
    </div>
  );
}