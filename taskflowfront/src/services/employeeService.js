import { apiRequest } from './api';

export const employeeService = {
  getAll: () =>
    apiRequest('/api/employees', {
      method: 'GET',
    }),

  getById: (id) =>
    apiRequest(`/api/employees/${id}`, {
      method: 'GET',
    }),
};