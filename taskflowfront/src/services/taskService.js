import { apiRequest } from './api';

export const taskService = {
  getAll: ({ parentNodeId, clientId, status, priority, overdueOnly } = {}) => {
    const params = new URLSearchParams();
    if (parentNodeId) params.set('parentNodeId', parentNodeId);
    if (clientId) params.set('clientId', clientId);
    if (status && status !== 'ALL') params.set('status', status);
    if (priority && priority !== 'ALL') params.set('priority', priority);
    if (overdueOnly) params.set('overdueOnly', 'true');
    const qs = params.toString();
    return apiRequest(`/api/tasks${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },

  getMyTasks: ({ status, priority, overdueOnly } = {}) => {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.set('status', status);
    if (priority && priority !== 'ALL') params.set('priority', priority);
    if (overdueOnly) params.set('overdueOnly', 'true');
    const qs = params.toString();
    return apiRequest(`/api/tasks/my${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },

  getById: (id) =>
    apiRequest(`/api/tasks/${id}`, { method: 'GET' }),

  create: (payload) =>
    apiRequest('/api/tasks', {
      method: 'POST',
      body: payload,
    }),

  update: (id, payload) =>
    apiRequest(`/api/tasks/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  start: (id) =>
    apiRequest(`/api/tasks/${id}/start`, {
      method: 'PATCH',
    }),

  updateStatus: (id, status) =>
    apiRequest(`/api/tasks/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),

  updatePriority: (id, priority) =>
    apiRequest(`/api/tasks/${id}/priority`, {
      method: 'PATCH',
      body: { priority },
    }),

  reassign: (id, assignedToId) =>
    apiRequest(`/api/tasks/${id}/assign`, {
      method: 'PATCH',
      body: { assignedToId },
    }),
};