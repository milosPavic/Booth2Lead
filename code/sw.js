// One-time retirement of legacy workers that were registered at the editor root.
// The new worker is scoped to /pwa/. Preserve the existing IndexedDB queue.
self.addEventListener('install', (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister()));
