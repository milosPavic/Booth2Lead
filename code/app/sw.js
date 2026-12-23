'use strict';
importScripts('../app/sync.js');
// The previous worker URL imports this file too. Both scopes cache the same shell.
const appRoot = new URL('../app/', self.location.href);
const shell = 'b2l-display-shell-80';
const home = new URL('./', self.location.href).pathname;
const files = [
  './',
  './manifest.webmanifest',
  './boot.js',
  './board.html',
  './board.js',
  './screens.js',
  '../display-ui.js',
  './startup.js',
  './staff.js',
  './record.js',
  './sync.js',
  './app.css',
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
  '../survey-fields.js',
  '../pages/survey.js',
  './survey-phone.js',
  '../pages/games.js',
  '../pages/activities.js',
  '../pages/leaderboard.js',
  '../pages/jigsaw.js',
  '../pages/twenty-one.js',
  '../idle-prompt.js',
  '../visitor.js',
  '../module-registry.js',
  '../visitor-modules.php',
  '../player.js',
  '../pdf-reader.js',
  '../style.css',
  '../pdf-assets.json',
  '../assets/icons.json',
  '../assets/inter.woff2',
  '../assets/inter-ext.woff2',
  '../assets/icon-192.png',
  '../assets/icon-512.png',
].map((path) => new URL(path, appRoot).href);

// Chrome may independently install a worker on navigation. Keep serving the
// complete saved app until this profile requests an update, even after a restart.
async function previousShell() {
  for (const name of (await caches.keys()).reverse()) {
    if (name !== shell && name.startsWith('b2l-display-shell-') &&
        await caches.match(files[0], { cacheName: name })) return name;
  }
}
let serving;
function servingShell() {
  return serving ??= (async () => {
    if (await caches.match(files[0], { cacheName: shell })) return shell;
    return await previousShell() || shell;
  })();
}
async function retirePreviousShell() {
  const current = await servingShell();
  for (const name of await caches.keys())
    if (name.startsWith('b2l-display-shell-') && name !== current) await caches.delete(name);
}
async function savedAppFile(request) {
  const cache = await caches.open(await servingShell());
  return await cache.match(request) || fetch(request);
}

// The launcher checks the complete shell. An explicit refresh also reloads
// same-revision edits. Cache.addAll commits the batch only after every fetch succeeds.
self.addEventListener('message', (e) => {
  const refresh = e.data === 'refresh-offline-app';
  const startup = e.data === 'check-startup-app';
  if ((!refresh && !startup && e.data !== 'check-offline-app') || !e.ports[0]) return;
  e.waitUntil((async () => {
    try {
      const active = await servingShell();
      const requested = refresh || startup ? shell : active;
      const cache = await caches.open(requested);
      const cached = new Set((await cache.keys()).map((entry) => entry.url));
      const needed = refresh ? files : files.filter((url) => !cached.has(url));
      if (needed.length && startup) e.ports[0].postMessage('updating-app');
      if (needed.length) await cache.addAll(needed.map((url) => new Request(url, { cache: 'reload' })));
      if (requested !== active) {
        serving = Promise.resolve(requested);
        await retirePreviousShell();
      }
      e.ports[0].postMessage(startup ? requested.replace('b2l-display-shell-', 'display-') : true);
    } catch {
      e.ports[0].postMessage(false);
    }
  })());
});
self.addEventListener('sync', (e) => {
  if (e.tag === 'b2l-send') e.waitUntil(Promise.all([BoothSync.flush(), BoothSync.retryReleases()]));
});
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const defer = self.registration.active && await BoothSync.updateOnStart() === false && await previousShell();
      if (!defer) {
        const cache = await caches.open(shell);
        await cache.addAll(files.map((url) => new Request(url, { cache: 'reload' })));
      }
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      await self.clients.claim();
      await retirePreviousShell();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  const req = e.request,
    url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (
    req.mode === 'navigate' &&
    url.pathname.startsWith(home) &&
    /^(?:index\.php|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/?)?$/i.test(url.pathname.slice(home.length))
  ) {
    e.respondWith(savedAppFile(files[0]));
  } else if (req.mode === 'navigate' && url.pathname === appRoot.pathname + 'board.html' && !url.search) {
    // The per-window fragment identifies a local channel, never a different shell asset.
    e.respondWith(savedAppFile(new URL('board.html', appRoot).href));
  } else if (url.searchParams.has('b2lShow')) {
    // Scoped URLs are local cache keys only. Never fall back to another show's copy.
    e.respondWith((async () => {
      const slug = url.searchParams.get('b2lShow');
      if (!/^[a-z0-9-]{1,64}$/.test(slug)) return new Response(null, { status: 400 });
      const cache = await caches.open(BoothSync.cacheName(slug));
      const hit = await cache.match(req.url);
      return hit ? rangeResponse(hit, req) : new Response(null, { status: 503 });
    })());
  } else if (req.cache === 'no-store') {
    // Authenticated downloads must reach the server, even with a legacy cache.
    return;
  } else if (files.includes(req.url)) {
    e.respondWith(savedAppFile(req));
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
