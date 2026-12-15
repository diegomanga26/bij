// Guarda los archivos de la app para que abra sin señal.
// Con internet siempre usa la versión más nueva; sin internet, la última guardada.
const V = 'bij-v12';
const ARCHIVOS = ['./', './index.html', './app.js', './core.js', './store.js', './supa.js', './config.js',
  './vendor/supabase.js', './manifest.webmanifest', './icono-180.png', './icono-192.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(ARCHIVOS))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return; // Supabase y fuentes: siempre a la red
  e.respondWith(fetch(e.request, { cache: 'no-cache' }) // siempre pregunta al servidor si hay versión nueva
    .then((r) => { if (r.ok) { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
