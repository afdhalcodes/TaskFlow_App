import { apiRequest } from './api';

export const submissionService = {
  getForTask: (taskId) =>
    apiRequest(`/api/tasks/${taskId}/submissions`, {
      method: 'GET',
    }),

  submitWork: (taskId, payload) =>
    apiRequest(`/api/tasks/${taskId}/submissions`, {
      method: 'POST',
      body: payload,
    }),

  review: (taskId, submissionId, payload) =>
    apiRequest(`/api/tasks/${taskId}/submissions/${submissionId}/review`, {
      method: 'PATCH',
      body: payload,
    }),
};