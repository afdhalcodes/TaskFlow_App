import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, getHomePathForUser, useAuth } from './context/AuthContext';
import AdminWorkspacePage from './pages/admin/AdminWorkspacePage';
import DepartmentsPage from './pages/admin/DepartmentsPage';
import EmployeesPage from './pages/admin/EmployeesPage';
import CalendarPage from './pages/calendar/CalendarPage';
import CampaignsPage from './pages/campaigns/CampaignsPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import ClientsPage from './pages/clients/ClientsPage';
import DeliverablesPage from './pages/deliverables/DeliverablesPage';
import EmployeeResourcesPage from './pages/employee/EmployeeResourcesPage';
import EmployeeWorkspacePage from './pages/employee/EmployeeWorkspacePage';
import TeamLeadWorkspacePage from './pages/lead/TeamLeadWorkspacePage';
import LoginPage from './pages/LoginPage';
import ManagerWorkspacePage from './pages/manager/ManagerWorkspacePage';
import NotificationsPage from './pages/notifications/NotificationsPage';
import ProfilePage from './pages/profile/ProfilePage';
import ProjectsPage from './pages/projects/ProjectsPage';
import TasksPage from './pages/tasks/TasksPage';
import TeamDirectoryPage from './pages/team/TeamDirectoryPage';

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
            path="/admin/workspace"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <AdminWorkspacePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/dashboard"
            element={<Navigate to="/admin/workspace" replace />}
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
          <Route
            path="/admin/calendar"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <CalendarPage portal="admin" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/notifications"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <NotificationsPage portal="admin" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/profile"
            element={
              <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                <ProfilePage portal="admin" />
              </ProtectedRoute>
            }
          />

          {/* MANAGER */}
          <Route
            path="/manager/workspace"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <ManagerWorkspacePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/dashboard"
            element={<Navigate to="/manager/workspace" replace />}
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
            path="/manager/calendar"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <CalendarPage portal="manager" />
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
            path="/manager/notifications"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <NotificationsPage portal="manager" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/profile"
            element={
              <ProtectedRoute allowedRoles={['ROLE_MANAGER']}>
                <ProfilePage portal="manager" />
              </ProtectedRoute>
            }
          />

          {/* TEAM LEAD */}
          <Route
            path="/lead/workspace"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <TeamLeadWorkspacePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/dashboard"
            element={<Navigate to="/lead/workspace" replace />}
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
            path="/lead/calendar"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <CalendarPage portal="lead" />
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
            path="/lead/notifications"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <NotificationsPage portal="lead" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lead/profile"
            element={
              <ProtectedRoute allowedRoles={['ROLE_TEAM_LEAD']}>
                <ProfilePage portal="lead" />
              </ProtectedRoute>
            }
          />

          {/* EMPLOYEE */}
          <Route
            path="/employee/workspace"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <EmployeeWorkspacePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/dashboard"
            element={<Navigate to="/employee/workspace" replace />}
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
          <Route
            path="/employee/resources"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <EmployeeResourcesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/calendar"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <CalendarPage portal="employee" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/notifications"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <NotificationsPage portal="employee" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/profile"
            element={
              <ProtectedRoute allowedRoles={['ROLE_EMPLOYEE']}>
                <ProfilePage portal="employee" />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}