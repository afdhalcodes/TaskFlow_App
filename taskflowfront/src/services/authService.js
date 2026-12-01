import { apiRequest, ensureCsrfToken } from './api';

export const authService = {
  initCsrf: () => ensureCsrfToken(),

  login: (identifier, password) =>
    apiRequest('/api/auth/login', {
      method: 'POST',
      body: { identifier, password },
    }),

 getSession: () =>
    apiRequest('/api/auth/session', {
      method: 'GET',
    }),

  getCurrentUser: () =>
    apiRequest('/api/auth/me', {
      method: 'GET',
    }),

  changePassword: (currentPassword, newPassword, confirmNewPassword) =>
    apiRequest('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword, confirmNewPassword },
    }),

  logout: () =>
    apiRequest('/api/auth/logout', {
      method: 'POST',
    }),
};