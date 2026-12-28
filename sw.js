// Service worker Chess Analyzer: aplikasi tetap bisa dibuka tanpa internet.
const VERSION = 'chess-analyzer-v7';
const HEAVY = ['engine/stockfish-19-lite-single.wasm', 'engine/stockfish-19-lite-single.js', 'lib/openings.json'];
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/analysis.css',
  'js/app.js', 'js/core.js', 'js/engine.js', 'js/board.js', 'js/learn.js', 'js/endgames.js', 'data/puzzles.json', 'lib/chess.js', ...HEAVY,
  ...['wK','wQ','wR','wB','wN','wP','bK','bQ','bR','bB','bN','bP'].map((p) => `pieces/${p}.svg`),
  'icons/192.png', 'icons/512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // Lichess dll: langsung ke jaringan
  const heavy = HEAVY.some((h) => url.pathname.endsWith(h));
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then((r) => { if (r.ok) cache.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { if (!heavy) e.waitUntil(net); return hit; } // berkas ringan: segarkan di latar belakang
    return (await net) || (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
  })());
});
