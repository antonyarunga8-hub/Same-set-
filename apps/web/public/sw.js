// App shell offline, network first for pages. API responses are never cached: they are private.
const CACHE = 'same-set-v2';
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(['/', '/manifest.webmanifest', '/favicon.svg']))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate')
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          if (r.ok) {
            const c = r.clone();
            caches.open(CACHE).then((x) => x.put('/', c));
          }
          return r;
        })
        .catch(() => caches.match('/')),
    );
  else if (u.pathname.startsWith('/assets/'))
    e.respondWith(
      caches.match(e.request).then(
        (h) =>
          h ||
          fetch(e.request).then((r) => {
            if (r.ok) {
              const c = r.clone();
              caches.open(CACHE).then((x) => x.put(e.request, c));
            }
            return r;
          }),
      ),
    );
});
self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data.json().data || {};
  } catch {
    return;
  }
  if (d.title)
    e.waitUntil(
      self.registration.showNotification(d.title, { body: d.body, icon: '/icon-192.png', data: { link: d.link } }),
    );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const l = e.notification.data?.link || '/app';
  e.waitUntil(self.clients.openWindow(l.startsWith('/') && !l.startsWith('//') ? l : '/app'));
});
