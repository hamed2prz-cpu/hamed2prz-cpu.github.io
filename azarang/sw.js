const CACHE = 'azarang-v1';
const CORE = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'fonts/Vazirmatn.woff2',
  'vendor/three.module.min.js', 'vendor/addons/loaders/GLTFLoader.js', 'vendor/addons/utils/BufferGeometryUtils.js',
  'js/main.js', 'js/config.js', 'js/save.js', 'js/audio.js', 'js/input.js', 'js/mats.js', 'js/dragon.js', 'js/creatures.js', 'js/world.js', 'js/fx.js', 'js/ui.js',
  'img/forest_env.jpg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
const AUDIO = Array.from({ length: 14 }, (_, i) => `audio/p${String(i + 1).padStart(2, '0')}.mp3`);
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(async c => { await c.addAll(CORE); await Promise.all(AUDIO.map(u => c.add(u).catch(() => {}))); }).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(res => {
    if (res.ok && new URL(e.request.url).origin === location.origin) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return res;
  }).catch(() => caches.match('index.html'))));
});
