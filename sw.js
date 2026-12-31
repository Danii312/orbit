// Guarda la app en el dispositivo para abrirla sin conexión. Con conexión usa siempre la última versión.
const CACHE = 'orbit-21';
const FILES = ['./', 'config.js', 'theme.js', 'styles.css', 'logic.js', 'export.js', 'records.js', 'drive.js', 'bank.js', 'tour.js', 'news.js', 'app.js', 'privacidad.html', 'condiciones.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-mask.png', 'icon-apple.png', 'manrope-400.woff2', 'manrope-600.woff2', 'manrope-700.woff2', 'manrope-800.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('orbit-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const home = new URL('./', location).pathname, key = u.pathname === home || u.pathname === home + 'index.html' ? './' : e.request;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) cache.put(key, r.clone()); return r; });
    net.catch(() => {});
    const slow = new Promise(r => setTimeout(r, 2500));
    try { const r = await Promise.race([net, slow]); if (r && r.ok) return r; } catch (x) {}
    return (await cache.match(key, { ignoreSearch: true })) || net;
  })());
});
