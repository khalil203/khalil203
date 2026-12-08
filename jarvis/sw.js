// Network-first app shell: always fresh from GitHub (revalidated, never stale HTTP cache); cached copy only when offline.
const C = 'jarvis-v39', SHELL = ['./', 'index.html', 'style.css', 'app.js', 'tools.js', 'core.js', 'ext.js', 'files.js', 'cloud.js', 'builtin.js', 'builtin-worker.js', 'learn.js', 'lock.js', 'icon-192.png', 'icon-512.png', 'vision.js', 'voice-hd.js', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('jarvis-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
