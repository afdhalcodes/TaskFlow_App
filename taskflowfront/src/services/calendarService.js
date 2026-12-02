import { apiRequest } from './api';

export const calendarService = {
  getDeadlines: ({
    type,
    clientId,
    ownerProfileId,
    status,
    overdueOnly,
    startDate,
    endDate,
  } = {}) => {
    const params = new URLSearchParams();
    if (type && type !== 'ALL') params.set('type', type);
    if (clientId && clientId !== 'ALL') params.set('clientId', clientId);
    if (ownerProfileId && ownerProfileId !== 'ALL') {
      params.set('ownerProfileId', ownerProfileId);
    }
    if (status && status !== 'ALL') params.set('status', status);
    if (overdueOnly) params.set('overdueOnly', 'true');
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);

    const qs = params.toString();
    return apiRequest(`/api/calendar/deadlines${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  },
};