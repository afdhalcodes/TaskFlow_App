import { apiRequest } from './api';

export const resourceService = {
  getForNode: (nodeId) =>
    apiRequest(`/api/nodes/${nodeId}/resources`, {
      method: 'GET',
    }),

  addToNode: (nodeId, payload) =>
    apiRequest(`/api/nodes/${nodeId}/resources`, {
      method: 'POST',
      body: payload,
    }),

  getAccessLink: (resourceId, permission = 'VIEW') =>
    apiRequest(`/api/resources/${resourceId}/access?permission=${permission}`, {
      method: 'GET',
    }),

  update: (resourceId, payload) =>
    apiRequest(`/api/resources/${resourceId}`, {
      method: 'PUT',
      body: payload,
    }),

  remove: (resourceId) =>
    apiRequest(`/api/resources/${resourceId}`, {
      method: 'DELETE',
    }),

  getPermissions: (resourceId) =>
    apiRequest(`/api/resources/${resourceId}/permissions`, {
      method: 'GET',
    }),

  grantPermission: (resourceId, payload) =>
    apiRequest(`/api/resources/${resourceId}/permissions`, {
      method: 'POST',
      body: payload,
    }),

  removePermission: (resourceId, employeeId) =>
    apiRequest(`/api/resources/${resourceId}/permissions/${employeeId}`, {
      method: 'DELETE',
    }),
};