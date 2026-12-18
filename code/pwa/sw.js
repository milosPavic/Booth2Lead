'use strict';
importScripts('./sync.js');
const shell = 'b2l-display-shell-20';
const files = [
  './',
  './manifest.webmanifest',
  './boot.js',
  './record.js',
  './sync.js',
  './pwa.css',
  '../touch-keys.css',
  '../touch-keys.js',
  './qrcode.js',
  '../business-card.js',
  './phone-entry.js',
  '../navigation.js',
  '../pages/attract.js',
  '../pages/welcome.js',
  '../collection-tree.js',
  '../pages/gallery.js',
  '../pages/products.js',
  '../pages/survey.js',
  '../pages/games.js',
  '../pages/jigsaw.js',
  '../pages/twenty-one.js',
  '../idle-prompt.js',
  '../visitor.js',
  '../player.js',
  '../pdf-reader.js',
  '../style.css',
  '../pdf-assets.json',
  '../assets/icons.json',
  '../assets/inter.woff2',
  '../assets/inter-ext.woff2',
  '../assets/icon-192.png',
  '../assets/icon-512.png',
].map((path) => new URL(path, self.location.href).href);

self.addEventListener('sync', (e) => {
  if (e.tag === 'b2l-send') e.waitUntil(BoothSync.flush());
});
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(shell);
      await cache.addAll(files.map((url) => new Request(url, { cache: 'reload' })));
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const name of await caches.keys())
        if (name.startsWith('b2l-display-shell-') && name !== shell) await caches.delete(name);
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  const req = e.request,
    url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (
    req.mode === 'navigate' &&
    (url.pathname === new URL('./', location.href).pathname ||
      url.pathname === new URL('./index.php', location.href).pathname)
  ) {
    e.respondWith(caches.open(shell).then(async (cache) => (await cache.match(files[0])) || fetch(req)));
  } else if (files.includes(req.url)) {
    e.respondWith(caches.open(shell).then(async (cache) => (await cache.match(req)) || fetch(req)));
  } else if (url.searchParams.has('file') || url.pathname.includes('/assets/')) {
    e.respondWith(
      (async () => {
        const cache = await caches.open('b2l-kiosk-v1');
        const hit = await cache.match(req.url);
        return hit ? rangeResponse(hit, req) : fetch(req);
      })(),
    );
  }
});
async function rangeResponse(hit, r) {
  const range = r.headers.get('Range')?.match(/^bytes=(\d+)-(\d*)$/);
  if (!range) return hit;
  const buf = await hit.blob(),
    a = +range[1],
    b = range[2] ? Math.min(+range[2], buf.size - 1) : buf.size - 1;
  if (a > b) return new Response(null, { status: 416 });
  return new Response(buf.slice(a, b + 1), {
    status: 206,
    headers: {
      'Content-Type': buf.type,
      'Content-Length': String(b - a + 1),
      'Content-Range': 'bytes ' + a + '-' + b + '/' + buf.size,
      'Accept-Ranges': 'bytes',
    },
  });
}
