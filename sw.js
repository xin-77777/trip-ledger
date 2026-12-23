/* ==========================================================================
   旅遊換匯記帳 — Service Worker (Offline-First PWA Static Asset Cache)
   Note: activate only clears outdated Caches API entries; never touches
   localStorage or IndexedDB user data.
   ========================================================================== */

var CACHE_NAME = 'trip-ledger-v4';
var STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=4',
  './css/styles.css',
  './js/data.js',
  './js/storage.js',
  './js/rates.js',
  './js/ocr.js',
  './js/converter.js',
  './js/expenses.js',
  './js/app.js',
  './icons/icon.svg?v=4',
  './icons/icon-192.png?v=4',
  './icons/icon-512.png?v=4',
  './icons/icon-maskable-512.png?v=4',
  './icons/apple-touch-icon.png?v=4'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(STATIC_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return null;
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);

  // Never intercept Gemini API calls
  if (url.hostname === 'generativelanguage.googleapis.com') {
    return;
  }

  // Exchange rate API: network-first with cache fallback
  if (url.hostname === 'open.er-api.com') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var clone = res.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, clone);
          });
        }
        return res;
      }).catch(function () {
        return caches.match(req);
      })
    );
    return;
  }

  // Same-origin static assets: cache-first, update in background (stale-while-revalidate)
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        var fetchPromise = fetch(req).then(function (networkRes) {
          if (networkRes && networkRes.ok && networkRes.type === 'basic') {
            var clone = networkRes.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put(req, clone);
            });
          }
          return networkRes;
        }).catch(function () {
          return cached;
        });
        return cached || fetchPromise;
      })
    );
  }
});
