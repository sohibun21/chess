// Service worker Chess Analyzer: aplikasi tetap bisa dibuka tanpa internet.
// Strategi: berkas aplikasi (HTML/CSS/JS/data) = JARINGAN DULU (selalu versi terbaru bila online, konsisten satu versi),
// jatuh ke cache bila offline. Berkas berat dan tidak berubah (mesin, pembukaan) = cache dulu.
const VERSION = 'chess-analyzer-v8';
const HEAVY = ['engine/stockfish-19-lite-single.wasm', 'engine/stockfish-19-lite-single.js', 'lib/openings.json'];
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/analysis.css',
  'js/version.js', 'js/app.js', 'js/core.js', 'js/engine.js', 'js/board.js', 'js/learn.js', 'js/endgames.js',
  'data/puzzles.json', 'lib/chess.js', ...HEAVY,
  ...['wK','wQ','wR','wB','wN','wP','bK','bQ','bR','bB','bN','bP'].map((p) => `pieces/${p}.svg`),
  'icons/192.png', 'icons/512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // cache:'reload' = lewati cache HTTP browser/CDN, ambil langsung dari server
    await Promise.all(ASSETS.map(async (u) => {
      const r = await fetch(new Request(u, { cache: 'reload' }));
      if (!r.ok) throw new Error('Gagal mengambil ' + u);
      await cache.put(u, r);
    }));
    await self.skipWaiting();
  })());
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
    if (heavy) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
    }
    try {
      const r = await fetch(new Request(req.url, { cache: 'no-cache' })); // selalu validasi ke server
      if (r.ok) cache.put(req, r.clone());
      return r;
    } catch {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') return (await cache.match('index.html')) || (await cache.match('./'));
      return Response.error();
    }
  })());
});
