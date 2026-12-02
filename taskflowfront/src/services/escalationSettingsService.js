import { apiRequest } from './api';

export const escalationSettingsService = {
  get: () =>
    apiRequest('/api/settings/escalation', {
      method: 'GET',
    }),

  update: (payload) =>
    apiRequest('/api/settings/escalation', {
      method: 'PUT',
      body: payload,
    }),
};