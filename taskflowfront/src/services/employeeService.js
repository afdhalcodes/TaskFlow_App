import { apiRequest } from './api';

export const employeeService = {
  getAll: (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.search?.trim()) params.set('search', filters.search.trim());
    if (filters.role && filters.role !== 'ALL') params.set('role', filters.role);
    if (filters.departmentId && filters.departmentId !== 'ALL') {
      params.set('departmentId', filters.departmentId);
    }
    if (filters.enabled !== undefined && filters.enabled !== 'ALL') {
      params.set('enabled', String(filters.enabled));
    }
    if (filters.reportsToId && filters.reportsToId !== 'ALL') {
      params.set('reportsToId', filters.reportsToId);
    }

    const qs = params.toString();
    return apiRequest(`/api/employees${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  },

  getMyProfile: () =>
    apiRequest('/api/employees/me', {
      method: 'GET',
    }),

  getAssignableLeads: () =>
    apiRequest('/api/employees/assignable-leads', {
      method: 'GET',
    }),

  getById: (id) =>
    apiRequest(`/api/employees/${id}`, {
      method: 'GET',
    }),

  create: (payload) =>
    apiRequest('/api/employees', {
      method: 'POST',
      body: payload,
    }),

  update: (id, payload) =>
    apiRequest(`/api/employees/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  updateStatus: (id, enabled) =>
    apiRequest(`/api/employees/${id}/status`, {
      method: 'PATCH',
      body: { enabled },
    }),
};