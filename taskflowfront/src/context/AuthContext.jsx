import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function getPrimaryRole(roles = []) {
  if (roles.includes('ROLE_ADMIN')) return 'ROLE_ADMIN';
  if (roles.includes('ROLE_MANAGER')) return 'ROLE_MANAGER';
  if (roles.includes('ROLE_TEAM_LEAD')) return 'ROLE_TEAM_LEAD';
  if (roles.includes('ROLE_EMPLOYEE')) return 'ROLE_EMPLOYEE';
  return null;
}

export function getHomePathForUser(user) {
  if (!user) return '/login';
  if (user.mustChangePassword) return '/change-password';

  switch (getPrimaryRole(user.roles)) {
    case 'ROLE_ADMIN':
      return '/admin/dashboard';
    case 'ROLE_MANAGER':
      return '/manager/dashboard';
    case 'ROLE_TEAM_LEAD':
      return '/lead/dashboard';
    case 'ROLE_EMPLOYEE':
    default:
      return '/employee/dashboard';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

    const refreshUser = useCallback(async () => {
    try {
      const session = await authService.getSession();
      const current = session?.authenticated ? session.user : null;
      setUser(current);
      return current;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    authService.initCsrf().catch(() => {});
    refreshUser();
  }, [refreshUser]);

  const login = async (identifier, password, { requireAdmin = false } = {}) => {
    const authUser = await authService.login(identifier.trim(), password);

    if (requireAdmin && !authUser.roles?.includes('ROLE_ADMIN')) {
      try {
        await authService.logout();
      } catch {
        // Ignore cleanup failure
      }
      setUser(null);
      throw new Error(
        'Access denied: Admin privileges are required for the Admin Portal. Please use Team Login.'
      );
    }

    setUser(authUser);
    return authUser;
  };

  const changePassword = async (currentPassword, newPassword, confirmNewPassword) => {
    const result = await authService.changePassword(
      currentPassword,
      newPassword,
      confirmNewPassword
    );
    const updatedUser = await refreshUser();
    return { result, user: updatedUser };
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: Boolean(user?.roles?.includes('ROLE_ADMIN')),
        login,
        logout,
        changePassword,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}