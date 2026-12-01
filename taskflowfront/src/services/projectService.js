import { apiRequest } from './api';

export const projectService = {
  getAll: (clientId) => {
    const qs = clientId ? `?clientId=${clientId}` : '';
    return apiRequest(`/api/projects${qs}`, { method: 'GET' });
  },

  getById: (id) =>
    apiRequest(`/api/projects/${id}`, { method: 'GET' }),

  create: (payload) =>
    apiRequest('/api/projects', {
      method: 'POST',
      body: payload,
    }),

  update: (id, payload) =>
    apiRequest(`/api/projects/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  updateStatus: (id, status) =>
    apiRequest(`/api/projects/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),

  reassignManager: (id, managerProfileId) =>
    apiRequest(`/api/projects/${id}/manager`, {
      method: 'PATCH',
      body: { managerProfileId },
    }),
};