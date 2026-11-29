// オフラインでも遊べるようにするサービスワーカー
// 方針：まずネットから取りにいき（更新がすぐ届く）、つながらないときは保存しておいた分を使う
// ファイルを足したら FILES にも足す（tests/pwa_test.py が抜けを確認する）
const CACHE = 'mecha-td-v2';
const FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'src/audio/sound.js',
  'src/config.js',
  'src/data/cards.js',
  'src/data/events.js',
  'src/data/frames.js',
  'src/data/parts.js',
  'src/data/research.js',
  'src/data/stage1.js',
  'src/game/battle.js',
  'src/game/effects.js',
  'src/game/enemies.js',
  'src/game/loadout.js',
  'src/game/player.js',
  'src/game/stageArt.js',
  'src/game/testRange.js',
  'src/game/turrets.js',
  'src/gfx/font.js',
  'src/gfx/pixel.js',
  'src/gfx/sprites.js',
  'src/input/input.js',
  'src/main.js',
  'src/run/run.js',
  'src/save.js',
  'src/ui/controls.js',
  'src/ui/garage.js',
  'src/ui/run-ui.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r ?? caches.match('index.html'))),
  );
});
