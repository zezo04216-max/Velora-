self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  // Keep pushes plain: no links, no phone numbers, short text (links/numbers in push text trip Chrome's "suspicious notification" warning).
  const clean = (t) => String(t || '').replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/\+?\d[\d\s-]{7,}\d/g, '').replace(/\s+/g, ' ').trim();
  const text = clean((d.title ? d.title + (d.body ? ': ' : '') : '') + (d.body || ''));
  e.waitUntil(self.registration.showNotification('Velora | فيلورا', { body: text.length > 110 ? text.slice(0, 107) + '...' : text, icon: '/pwa-192x192.png', badge: '/pwa-192x192.png', dir: 'rtl', lang: 'ar', data: { url: d.url || '/' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
