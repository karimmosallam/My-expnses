/* مصاريفي service worker: opens from the cache (works offline). New files arrive all together when VERSION changes.
   Change VERSION every time you upload new files, so the phone picks up the update. */
const VERSION = 'masarefy-2026-12-17e';
const FILES = ['./', './index.html', './styles.css', './icons.js', './core.js', './app.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/maskable-512.png',
  './icons/logos/cib.png', './icons/logos/nbe.png', './icons/logos/bm.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
function refresh(req) {
  return fetch(req).then(res => {
    if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  });
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    if (hit) return hit;
    const net = refresh(req);
    if (req.mode === 'navigate') {
      const timeout = new Promise(r => setTimeout(() => r(null), 3000));
      return Promise.race([net.catch(() => null), timeout]).then(r => r || caches.match('./index.html'));
    }
    return net.catch(() => caches.match('./index.html'));
  }));
});
