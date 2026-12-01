import { apiRequest } from './api';

export const campaignService = {
  getAll: (clientId) => {
    const qs = clientId ? `?clientId=${clientId}` : '';
    return apiRequest(`/api/campaigns${qs}`, { method: 'GET' });
  },

  getById: (id) =>
    apiRequest(`/api/campaigns/${id}`, { method: 'GET' }),

  create: (payload) =>
    apiRequest('/api/campaigns', {
      method: 'POST',
      body: payload,
    }),

  update: (id, payload) =>
    apiRequest(`/api/campaigns/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  updateStatus: (id, status) =>
    apiRequest(`/api/campaigns/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),

  reassignManager: (id, managerProfileId) =>
    apiRequest(`/api/campaigns/${id}/manager`, {
      method: 'PATCH',
      body: { managerProfileId },
    }),
};