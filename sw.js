// RentUp v2 — Service Worker
const CACHE_NAME = 'rentup-v45';
const ASSETS = [
  './',
  './index.html',
  './dashboard.html',
  './billing.html',
  './properties.html',
  './rooms.html',
  './settings.html',
  './tenant.html',
  './css/style.css?v=45',
  './css/onboarding.css?v=41',
  './js/theme-boot.js?v=43',
  './js/i18n.js?v=45',
  './js/api.js?v=44',
  './js/utils.js?v=45',
  './js/tinyasr-voice.js?v=45',
  './js/tinyasr-worker.js?v=45',
  './js/tinyasr-worklet.js?v=45',
  './js/fluid.js?v=36',
  './js/auth.js?v=44',
  './js/dashboard.js?v=36',
  './js/billing.js?v=36',
  './js/properties.js?v=36',
  './js/rooms.js?v=39',
  './js/settings.js?v=36',
  './js/tenant.js?v=40',
  './js/onboarding.js?v=41',
  './manifest.json',
  './icon.svg',
  './icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './apple-touch-icon-167.png',
  './apple-touch-icon-152.png',
  './apple-touch-icon-120.png',
  './favicon-32x32.png',
  './favicon-16x16.png',
  './favicon.ico',
  './fonts/NotoSansDevanagari-Regular.ttf',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
  ));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (!e.request.url.startsWith(self.location.origin)) return;
  if (e.request.url.includes('/api/')) return;
  if (e.request.headers.get('Authorization')) return;
  const reqUrl = new URL(e.request.url);
  if (reqUrl.searchParams.has('t')) {
    e.respondWith(fetch(e.request).catch(() => caches.match('./tenant.html')));
    return;
  }
  e.respondWith(
    fetch(e.request).then(res => {
      if (res && res.ok) {
        const clone = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
      }
      return res;
    }).catch(() => caches.match(e.request))
  );
});
