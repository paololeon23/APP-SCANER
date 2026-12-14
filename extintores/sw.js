const CACHE_NAME = 'qberries-extintores-v94';
const ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/pdf.js',
  './js/formatos-spec.js',
  './js/formatos-catalog.js',
  './js/formatos-ui.js',
  './js/formatos-pdf.js',
  './js/data-extintores.js',
  './vendor/jspdf.umd.min.js',
  './vendor/pdf.min.js',
  './vendor/pdf.worker.min.js',
  './version.json',
  './manifest.webmanifest',
  './assets/logo-qberries.png',
  './assets/logo-formato.png',
  './assets/arandano.png',
  './assets/extintor.png',
  './assets/extintor-formato.png',
  './assets/splash-ssoma.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-180.png'
];

function isNetworkFirst(url) {
  return /\/version\.json(?:$|\?)/.test(url)
    || /\/js\/data-extintores\.js(?:$|\?)/.test(url)
    || /\/js\/app\.js(?:$|\?)/.test(url)
    || /\/js\/pdf\.js(?:$|\?)/.test(url)
    || /\/js\/formatos-(?:spec|catalog|ui|pdf)\.js(?:$|\?)/.test(url)
    || /\/css\/styles\.css(?:$|\?)/.test(url)
    || /\/index\.html(?:$|\?)/.test(url)
    || /\/manifest\.webmanifest(?:$|\?)/.test(url)
    || /\/extintores\/?$/.test(url);
}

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
  const url = event.request.url;

  if (isNetworkFirst(url)) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  const isAsset = /\.(?:png|jpe?g|webp|gif|svg|ico|woff2?|ttf|css|js|json|webmanifest)(?:$|\?)/i.test(url);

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
        .catch(() => {
          // Nunca servir HTML como imagen/asset (rompe el splash)
          if (isAsset) return Response.error();
          return caches.match('./index.html');
        })
    )
  );
});

/** Notificaciones locales PWA (sin Firebase / sin push server). */
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type !== 'NOTIFY') return;
  event.waitUntil(
    self.registration.showNotification(data.title || 'QBerries', {
      body: data.body || '',
      icon: data.icon || './assets/logo-qberries.png',
      badge: './assets/logo-qberries.png',
      tag: data.tag || `qb-ext-${Date.now()}`,
      renotify: true
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
    })
  );
});
