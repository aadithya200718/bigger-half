// Network first, so updates show up at once; the cache is only for being offline.
const CACHE = 'bigger-half-1';
const FILES = ['./', 'style.css', 'icon.svg', 'manifest.webmanifest', 'fonts/bagel-fat-one.woff2', 'fonts/familjen-grotesk.woff2',
  ...['app', 'demo', 'segment', 'solver', 'stage', 'worker'].map((f) => `js/${f}.js`)];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener('activate', (e) => e.waitUntil(clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
