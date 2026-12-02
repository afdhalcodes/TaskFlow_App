import { apiRequest } from './api';

export const deliverableService = {
  getAll: ({ parentNodeId, clientId } = {}) => {
    const params = new URLSearchParams();
    if (parentNodeId) params.set('parentNodeId', parentNodeId);
    if (clientId) params.set('clientId', clientId);
    const qs = params.toString();
    return apiRequest(`/api/deliverables${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },

  getById: (id) =>
    apiRequest(`/api/deliverables/${id}`, { method: 'GET' }),

  create: (payload) =>
    apiRequest('/api/deliverables', {
      method: 'POST',
      body: payload,
    }),

  update: (id, payload) =>
    apiRequest(`/api/deliverables/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  updateStatus: (id, status) =>
    apiRequest(`/api/deliverables/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),

  reassignManager: (id, managerProfileId) =>
    apiRequest(`/api/deliverables/${id}/manager`, {
      method: 'PATCH',
      body: { managerProfileId },
    }),
};