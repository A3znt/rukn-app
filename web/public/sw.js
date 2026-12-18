const CACHE = 'rukn-static-v11';
self.addEventListener('install', (event) => event.waitUntil(caches.open(CACHE).then((cache) => cache.add('/')).then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(Promise.all([
  caches.keys().then((keys) => Promise.all(keys.filter((key) => (key.startsWith('daftar-static-') || key.startsWith('rukn-static-')) && key !== CACHE).map((key) => caches.delete(key)))),
  self.clients.claim(),
])));
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/')));
    return;
  }
  event.respondWith((async () => {
    const asset = url.pathname.startsWith('/assets/');
    const usable = (response) => response?.ok && !response.headers.get('content-type')?.includes('text/html');
    const cache = await caches.open(CACHE).catch(() => null);
    const saved = await cache?.match(request).catch(() => null);
    if (usable(saved)) return saved;
    let response = await fetch(request);
    if (asset && (response.status === 404 || (response.ok && !usable(response)))) {
      response = await fetch(request, { cache: 'reload' });
    }
    // A storage quota failure must never prevent the app from opening.
    if (cache && usable(response)) await cache.put(request, response.clone()).catch(() => {});
    return response;
  })());
});
self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data?.json() || {}; } catch { /* Ignore malformed payloads. */ }
  const title = typeof message.title === 'string' ? message.title : 'تحديث من ركن';
  const body = typeof message.body === 'string' ? message.body : 'لديك تحديث جديد على طلبية.';
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: '/icon-192.png', badge: '/icon-192.png', tag: String(message.tag || 'rukn-update'),
    data: { noticeId: /^[a-f0-9]{64}$/.test(message.tag) ? message.tag : '' }, dir: 'rtl', lang: 'ar', renotify: true, vibrate: [180, 80, 180],
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const id=event.notification.data?.noticeId;
    const url=new URL('/?notifications=1',self.location.origin);
    if(/^[a-f0-9]{64}$/.test(id))url.hash=id;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) { await existing.focus(); await existing.navigate(url.href); }
    else await self.clients.openWindow(url.href);
  })());
});
