/* Rentit demo - offline app shell */
/* VERSION is the build id of this index.html (tools/build-pwa.js): every deploy gets a
   new cache name, and activate() deletes every other cache, so an old entry - including a
   404 cached by an earlier worker - cannot survive an update. */
const VERSION = '3d659d7b';
const CACHE = 'rentit-' + VERSION;
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './apple-touch-icon-180.png'
];

// only the app's own shell is ever stored: the page, the icons, the fonts, the face models
function isShellUrl(url) {
  const p = new URL(url).pathname;
  if (p.endsWith('/')) return true;
  if (p.indexOf('/models/') >= 0 || p.indexOf('/fonts/') >= 0) return true;
  return /\/(index\.html|manifest\.webmanifest|icon-\d+\.png|icon-\d+-maskable\.png|apple-touch-icon-\d+\.png)$/.test(p);
}

// a response may be stored only when it is a real, complete, same-origin shell response
function mayCache(req, res) {
  if (!res || !res.ok || res.status !== 200) return false;
  if (res.type !== 'basic') return false;
  if (new URL(req.url).origin !== self.location.origin) return false;
  return isShellUrl(req.url);
}

function put(req, res) {
  if (!mayCache(req, res)) return;
  const copy = res.clone();
  caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
}

// the page and the models are fetched fresh first, cache is only the offline fallback
function networkFirst(e) {
  return fetch(e.request).then((res) => {
    put(e.request, res);
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })
    .then((hit) => hit || caches.match('./index.html')));
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => fetch(u, { cache: 'reload' })
      .then((res) => { if (res && res.ok) return c.put(u, res); })
      .catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  const p = new URL(req.url).pathname;
  const fresh = req.mode === 'navigate' || p.endsWith('/') || p.indexOf('/index.html') >= 0 || p.indexOf('/models/') >= 0;
  if (fresh) { e.respondWith(networkFirst(e)); return; }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit && hit.ok) return hit;
      return fetch(req).then((res) => { put(req, res); return res; })
        .catch(() => caches.match('./index.html'));
    })
  );
});
