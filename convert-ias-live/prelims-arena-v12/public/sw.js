'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => e.waitUntil(fetch('/api/my/nudge', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((m) => {
  m = m && m.title ? m : { title: 'Prelims Arena', body: 'Your cards and today’s test are waiting.', url: '/' };
  return self.registration.showNotification(m.title, { body: m.body, icon: '/icon-192.png', badge: '/icon-192.png', tag: 'arena', renotify: true, data: { url: m.url || '/' } });
})));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data && e.notification.data.url || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => { const c = l.find((x) => 'navigate' in x && !x.url.includes('/c/')); return c ? c.focus().then((w) => w.navigate(url)) : self.clients.openWindow(url); }));
});
