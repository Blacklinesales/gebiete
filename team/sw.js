// Offline-Speicher für den Teambereich
const V = 'bl-team-v2';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'config.js', 'daten.js', 'logo-weiss.png', 'logo-schwarz.png', 'icon-192.png', 'icon-512.png', 'anleitung.html', 'manifest.webmanifest',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js'];
const TILES = 'bl-tiles-v1', TILE_MAX = 4000;
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== TILES).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
async function trim() { const c = await caches.open(TILES); const ks = await c.keys(); for (let i = 0; i < ks.length - TILE_MAX; i++) await c.delete(ks[i]); }
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname.endsWith('supabase.co')) return;                       // Datenbank immer live
  if (u.pathname.endsWith('version.json')) return;                      // Versionsprüfung immer live
  if (/tile\.openstreetmap\.org|arcgisonline\.com/.test(u.hostname)) {   // Kartenkacheln: einmal gesehen, offline da
    e.respondWith(caches.open(TILES).then(async c => { const hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok || r.type === 'opaque') { c.put(e.request, r.clone()); trim(); } return r; }));
    return;
  }
  if (/\.json$/.test(u.pathname) || u.hostname === location.hostname || /cdnjs|jsdelivr|fonts\.(googleapis|gstatic)/.test(u.hostname)) {
    // erst Netz, bei Offline aus dem Speicher
    e.respondWith(fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
  }
});
