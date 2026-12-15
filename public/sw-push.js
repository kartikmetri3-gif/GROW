/* eslint-disable no-restricted-globals */
// GROW Background Timer & Web Push Service Worker Extension

const swTimers = new Map();

function buildNotificationPayload(data) {
  return {
    body: data.body || 'Your study block finished. Return to GROW to save your XP.',
    icon: '/pwa-192x192.png?v=2',
    badge: '/pwa-192x192.png?v=2',
    tag: data.tag || 'grow-timer-done',
    renotify: true,
    requireInteraction: data.tag !== 'grow-timer-live',
    vibrate: [200, 100, 200],
    data: {
      url: data.url || '/',
    },
  };
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'GROW Study Timer',
    body: 'Focus session update.',
    tag: 'grow-timer-done',
    url: '/',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const txt = event.data.text();
      if (txt) payload.body = txt;
    }
  }

  event.waitUntil(
    self.registration.showNotification(
      payload.title,
      buildNotificationPayload(payload)
    )
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'SCHEDULE_TIMER' && msg.id && typeof msg.fireAtMs === 'number') {
    const existing = swTimers.get(msg.id);
    if (existing) {
      clearTimeout(existing);
      swTimers.delete(msg.id);
    }

    const delayMs = msg.fireAtMs - Date.now();
    if (delayMs <= 0) return;

    // Use native OS Notification Triggers API if supported by the browser
    if (
      typeof self.TimestampTrigger === 'function' &&
      'showTrigger' in Notification.prototype
    ) {
      const options = buildNotificationPayload(msg);
      options.showTrigger = new self.TimestampTrigger(msg.fireAtMs);
      event.waitUntil(self.registration.showNotification(msg.title, options));
      return;
    }

    // Fallback in-SW timer (works for shorter durations or when SW stays alive)
    if (delayMs <= 4 * 60 * 60 * 1000) {
      const handle = setTimeout(() => {
        swTimers.delete(msg.id);
        self.registration.showNotification(msg.title, buildNotificationPayload(msg));
      }, delayMs);
      swTimers.set(msg.id, handle);
    }
  }

  if (msg.type === 'CANCEL_TIMER' && msg.id) {
    const existing = swTimers.get(msg.id);
    if (existing) {
      clearTimeout(existing);
      swTimers.delete(msg.id);
    }
    event.waitUntil(
      self.registration
        .getNotifications({ tag: msg.tag || 'grow-timer-done', includeTriggered: true })
        .then((list) => {
          list.forEach((n) => n.close());
        })
        .catch(() => {})
    );
  }
});
