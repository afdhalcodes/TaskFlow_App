import { apiRequest } from './api';
import { emitNotificationsUpdated } from './notificationService';

export const profileRequestService = {
  submitChangeRequest: async (payload) => {
    const res = await apiRequest('/api/profile-requests', {
      method: 'POST',
      body: payload,
    });
    emitNotificationsUpdated();
    return res;
  },

  getMyRequests: () =>
    apiRequest('/api/profile-requests/my', {
      method: 'GET',
    }),

  getPendingRequests: () =>
    apiRequest('/api/profile-requests/pending', {
      method: 'GET',
    }),

  reviewRequest: async (id, payload) => {
    const res = await apiRequest(`/api/profile-requests/${id}/review`, {
      method: 'POST',
      body: payload,
    });
    emitNotificationsUpdated();
    return res;
  },
};