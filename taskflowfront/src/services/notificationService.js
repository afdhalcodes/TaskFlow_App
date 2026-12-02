import { API_BASE_URL, apiRequest } from './api';

export const NOTIFICATIONS_UPDATED_EVENT = 'taskflow:notifications-updated';

export function emitNotificationsUpdated() {
  window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
}

const subscribers = new Set();
let activeEventSource = null;
let lastUnreadCounts = null;

function openSharedStream() {
  if (activeEventSource || typeof EventSource === 'undefined') {
    return;
  }

  const es = new EventSource(`${API_BASE_URL}/api/notifications/stream`, {
    withCredentials: true,
  });

  es.addEventListener('notification', (event) => {
    try {
      const payload = JSON.parse(event.data);
      for (const sub of subscribers) {
        sub.onNotification?.(payload);
      }
      emitNotificationsUpdated();
    } catch {
      // Ignore malformed SSE payload
    }
  });

  es.addEventListener('unread-count', (event) => {
    try {
      const payload = JSON.parse(event.data);
      lastUnreadCounts = payload;
      for (const sub of subscribers) {
        sub.onUnreadCount?.(payload);
      }
    } catch {
      // Ignore malformed SSE payload
    }
  });

  es.onerror = () => {
    // Browser EventSource automatically handles exponential/timed reconnection.
    // If auth expired (e.g. closed permanently), clean up.
    if (es.readyState === EventSource.CLOSED) {
      activeEventSource = null;
    }
  };

  activeEventSource = es;
}

function closeSharedStreamIfUnused() {
  if (subscribers.size === 0 && activeEventSource) {
    activeEventSource.close();
    activeEventSource = null;
    lastUnreadCounts = null;
  }
}

/**
 * Subscribe to live SSE notification events for the authenticated session.
 * Returns an unsubscribe cleanup function.
 */
export function subscribeToNotificationStream({ onNotification, onUnreadCount } = {}) {
  const subscriber = { onNotification, onUnreadCount };
  subscribers.add(subscriber);
  openSharedStream();

  if (lastUnreadCounts && onUnreadCount) {
    onUnreadCount(lastUnreadCounts);
  }

  return () => {
    subscribers.delete(subscriber);
    closeSharedStreamIfUnused();
  };
}

export const notificationService = {
  getAll: (unreadOnly = false) =>
    apiRequest(`/api/notifications?unreadOnly=${unreadOnly ? 'true' : 'false'}`, {
      method: 'GET',
    }),

  getUnreadCount: () =>
    apiRequest('/api/notifications/unread-count', {
      method: 'GET',
    }),

  markAsRead: async (id) => {
    const res = await apiRequest(`/api/notifications/${id}/read`, {
      method: 'PATCH',
    });
    emitNotificationsUpdated();
    return res;
  },

  markAllAsRead: async () => {
    const res = await apiRequest('/api/notifications/read-all', {
      method: 'PATCH',
    });
    emitNotificationsUpdated();
    return res;
  },
};