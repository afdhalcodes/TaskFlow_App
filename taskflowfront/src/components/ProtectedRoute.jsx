import { Navigate, useLocation } from 'react-router-dom';
import { getHomePathForUser, useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="auth-loading">
        <div className="spinner" />
        <p>Verifying session...</p>
      </div>
    );
  }

  if (!user) {
    const loginPath = location.pathname.startsWith('/admin') ? '/admin/login' : '/login';
    return <Navigate to={loginPath} state={{ from: location }} replace />;
  }

  // Enforce backend SecurityConfiguration rule: mustChangePassword blocks all other endpoints
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  if (!user.mustChangePassword && location.pathname === '/change-password') {
    return <Navigate to={getHomePathForUser(user)} replace />;
  }

  if (allowedRoles?.length) {
    const hasAccess = user.roles?.some((role) => allowedRoles.includes(role));
    if (!hasAccess) {
      return <Navigate to={getHomePathForUser(user)} replace />;
    }
  }

  return children;
}