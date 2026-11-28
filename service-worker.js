const CACHE = 'sky-fight-v40-dai3d-ground';
const CORE = ['./', './index.html', './style.css', './main.js?v=41-canvas-align', './dai3d.js?v=41-canvas-align', './assets/DAI_animated.glb', './audio.js', './pwa.js', './manifest.webmanifest', './music/159_BPM130.mp3', './music/427_BPM190.mp3', './music/035_BPM60.mp3', './music/171_BPM75.mp3', './assets/kisachi.png', './assets/shinko.png', './assets/take.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('sky-fight-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if(event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).then(response => {
    if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
    return response;
  }).catch(() => caches.match(event.request).then(cached => cached || (event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
