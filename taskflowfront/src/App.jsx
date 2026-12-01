import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import AdminLayout from './components/AdminLayout';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, getHomePathForUser, useAuth } from './context/AuthContext';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import DepartmentsPage from './pages/admin/DepartmentsPage';
import EmployeesPage from './pages/admin/EmployeesPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import LoginPage from './pages/LoginPage';
import TeamDirectoryPage from './pages/team/TeamDirectoryPage';
import ClientsPage from './pages/clients/ClientsPage';

function RoleOverview({ portal, title, teamPath }) {
  const { user } = useAuth();

  return (
    <AdminLayout
      portal={portal}
      title={title}
      subtitle={`Signed in as ${user?.username} (${user?.email})`}
    >
      <div className="panel-card">
        <h2 className="panel-title">Workspace Ready</h2>
        <p className="panel-subtitle">
          Active roles: {(user?.roles || []).map((r) => r.replace('ROLE_', '')).join(', ')}
        </p>
        {teamPath && (
          <Link
            to={teamPath}
            className="btn-primary"
            style={{ display: 'inline-block', textDecoration: 'none' }}
          >
            Open Team Directory
          </Link>
        )}
      </div>
    </AdminLayout>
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
            path="/admin/employees"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <EmployeesPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/manager/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <RoleOverview
                  portal="manager"
                  title="Manager Overview"
                  teamPath="/manager/team"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/team"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <TeamDirectoryPage portal="manager" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/lead/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <RoleOverview
                  portal="lead"
                  title="Team Lead Overview"
                  teamPath="/lead/team"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/team"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <TeamDirectoryPage portal="lead" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/employee/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <RoleOverview portal="employee" title="Employee Overview" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/clients"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <ClientsPage portal="admin" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/manager/clients"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <ClientsPage portal="manager" />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}