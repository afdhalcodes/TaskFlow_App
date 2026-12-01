import { apiRequest } from './api';

export const clientService = {
  getAll: () =>
    apiRequest('/api/clients', {
      method: 'GET',
    }),

  getById: (id) =>
    apiRequest(`/api/clients/${id}`, {
      method: 'GET',
    }),

  getManagers: () =>
    apiRequest('/api/clients/managers', {
      method: 'GET',
    }),

  create: (payload) =>
    apiRequest('/api/clients', {
      method: 'POST',
      body: payload,
    }),

  update: (id, payload) =>
    apiRequest(`/api/clients/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  updateStatus: (id, active) =>
    apiRequest(`/api/clients/${id}/status`, {
      method: 'PATCH',
      body: { active },
    }),

  reassignManager: (id, managerProfileId) =>
    apiRequest(`/api/clients/${id}/manager`, {
      method: 'PATCH',
      body: { managerProfileId },
    }),
};