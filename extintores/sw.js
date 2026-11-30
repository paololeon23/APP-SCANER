const CACHE_NAME = 'qberries-extintores-v12';
const ASSETS = [
  './',
  './index.html',
  './instalar.html',
  './css/styles.css',
  './js/app.js',
  './js/pdf.js',
  './js/data-extintores.js',
  './manifest.webmanifest',
  './assets/logo-qberries.png',
  './assets/arandano.png',
  './assets/extintor.png',
  './assets/qr-instalar.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) =>
      cached ||
      fetch(event.request)
        .then((response) => {
          if (response.ok && new URL(event.request.url).origin === self.location.origin) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    )
  );
});
