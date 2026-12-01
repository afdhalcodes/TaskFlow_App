import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, getHomePathForUser, useAuth } from './context/AuthContext';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import DepartmentsPage from './pages/admin/DepartmentsPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import LoginPage from './pages/LoginPage';

function WorkspacePlaceholder({ title }) {
  const { user, logout } = useAuth();

  return (
    <div style={{ maxWidth: 720, margin: '64px auto', padding: 24, background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0' }}>
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      <p>
        Signed in as <strong>{user?.username}</strong> ({user?.email})
      </p>
      <p>
        Roles: <code>{user?.roles?.join(', ')}</code>
      </p>
      <button
        type="button"
        onClick={logout}
        style={{
          marginTop: 12,
          padding: '8px 16px',
          borderRadius: 8,
          border: '1px solid #cbd5e1',
          background: '#f8fafc',
          cursor: 'pointer',
          fontWeight: 600,
        }}
      >
        Sign out
      </button>
    </div>
  );
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={user ? getHomePathForUser(user) : '/login'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage mode="staff" />} />
          <Route path="/admin/login" element={<LoginPage mode="admin" />} />

          <Route
            path="/change-password"
            element={
              <ProtectedRoute>
                <ChangePasswordPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/departments"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <DepartmentsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/manager/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <WorkspacePlaceholder title="Manager Workspace" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/lead/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <WorkspacePlaceholder title="Team Lead Workspace" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/employee/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <WorkspacePlaceholder title="Employee Workspace" />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}