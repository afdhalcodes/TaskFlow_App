import { apiRequest } from './api';

export const departmentService = {
  getAll: () =>
    apiRequest('/api/departments', {
      method: 'GET',
    }),

  getById: (id) =>
    apiRequest(`/api/departments/${id}`, {
      method: 'GET',
    }),

  create: (departmentName, description) =>
    apiRequest('/api/departments', {
      method: 'POST',
      body: { departmentName, description },
    }),

  update: (id, departmentName, description) =>
    apiRequest(`/api/departments/${id}`, {
      method: 'PUT',
      body: { departmentName, description },
    }),

  updateStatus: (id, active) =>
    apiRequest(`/api/departments/${id}/status`, {
      method: 'PATCH',
      body: { active },
    }),

  updateHead: (id, employeeId) =>
    apiRequest(`/api/departments/${id}/head`, {
      method: 'PATCH',
      body: { employeeId },
    }),
};