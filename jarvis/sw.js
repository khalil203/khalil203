// App shell: network-first (always fresh from GitHub), cached copy only when offline.
// Big libraries and AI models (face, hands, fonts): cache-first, so JARVIS opens fast after the first visit.
const C = 'jarvis-v67', CDN = 'jarvis-cdn-v1';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'ai-studio.js', 'tools.js', 'core.js', 'ext.js', 'files.js', 'cloud.js', 'builtin.js', 'builtin-worker.js', 'learn.js', 'lock.js', 'agents.js', 'autonomy.js', 'devices.js', 'hud.js', 'face-guard.js', 'skills-catalog.json', 'vision.js', 'voice-hd.js', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'version.json'];
const CDN_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('jarvis-') && k !== C && k !== CDN).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (CDN_HOSTS.includes(u.hostname)) {
    e.respondWith(caches.open(CDN).then(async c => {
      const hit = await c.match(e.request); if (hit) return hit;
      const r = await fetch(e.request); if (r.ok && (r.type === 'cors' || r.type === 'basic')) c.put(e.request, r.clone()); return r;
    }));
    return;
  }
  if (u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
