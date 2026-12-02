import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import AdminLayout from './components/AdminLayout';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, getHomePathForUser, useAuth } from './context/AuthContext';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import DepartmentsPage from './pages/admin/DepartmentsPage';
import EmployeesPage from './pages/admin/EmployeesPage';
import CampaignsPage from './pages/campaigns/CampaignsPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import ClientsPage from './pages/clients/ClientsPage';
import DeliverablesPage from './pages/deliverables/DeliverablesPage';
import LoginPage from './pages/LoginPage';
import ProjectsPage from './pages/projects/ProjectsPage';
import TasksPage from './pages/tasks/TasksPage';
import TeamDirectoryPage from './pages/team/TeamDirectoryPage';

function RoleOverview({
  portal,
  title,
  campaignsPath,
  projectsPath,
  deliverablesPath,
  tasksPath,
  teamPath,
}) {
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
          Active role: {(user?.roles || []).map((r) => r.replace('ROLE_', '')).join(', ')}
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {campaignsPath && (
            <Link
              to={campaignsPath}
              className="btn-secondary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Campaigns
            </Link>
          )}
          {projectsPath && (
            <Link
              to={projectsPath}
              className="btn-secondary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Projects
            </Link>
          )}
          {deliverablesPath && (
            <Link
              to={deliverablesPath}
              className="btn-secondary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Deliverables
            </Link>
          )}
          {tasksPath && (
            <Link
              to={tasksPath}
              className="btn-primary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Open Tasks
            </Link>
          )}
          {teamPath && (
            <Link
              to={teamPath}
              className="btn-secondary"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Open Team Directory
            </Link>
          )}
        </div>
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

          {/* ADMIN */}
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
            path="/admin/clients"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <ClientsPage portal="admin" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/campaigns"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <CampaignsPage portal="admin" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/projects"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <ProjectsPage portal="admin" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/deliverables"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <DeliverablesPage portal="admin" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/tasks"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <TasksPage portal="admin" />
              </ProtectedRoute>
            }
          />

          {/* MANAGER */}
          <Route
            path="/manager/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <RoleOverview
                  portal="manager"
                  title="Manager Overview"
                  campaignsPath="/manager/campaigns"
                  projectsPath="/manager/projects"
                  deliverablesPath="/manager/deliverables"
                  tasksPath="/manager/tasks"
                  teamPath="/manager/team"
                />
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
          <Route
            path="/manager/campaigns"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <CampaignsPage portal="manager" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/projects"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <ProjectsPage portal="manager" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/deliverables"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <DeliverablesPage portal="manager" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/tasks"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <TasksPage portal="manager" />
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

          {/* TEAM LEAD */}
          <Route
            path="/lead/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <RoleOverview
                  portal="lead"
                  title="Team Lead Overview"
                  campaignsPath="/lead/campaigns"
                  projectsPath="/lead/projects"
                  deliverablesPath="/lead/deliverables"
                  tasksPath="/lead/tasks"
                  teamPath="/lead/team"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/campaigns"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <CampaignsPage portal="lead" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/projects"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <ProjectsPage portal="lead" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/deliverables"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <DeliverablesPage portal="lead" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/tasks"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <TasksPage portal="lead" />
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

          {/* EMPLOYEE */}
          <Route
            path="/employee/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <RoleOverview
                  portal="employee"
                  title="Employee Overview"
                  campaignsPath="/employee/campaigns"
                  projectsPath="/employee/projects"
                  deliverablesPath="/employee/deliverables"
                  tasksPath="/employee/tasks"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/campaigns"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <CampaignsPage portal="employee" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/projects"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <ProjectsPage portal="employee" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/deliverables"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <DeliverablesPage portal="employee" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/tasks"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <TasksPage portal="employee" />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}