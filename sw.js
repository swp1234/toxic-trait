const CACHE_NAME = 'toxic-trait-v14-answer-reading';
const ASSETS = [
  '/toxic-trait/',
  '/toxic-trait/index.html',
  '/toxic-trait/css/style.css',
  '/toxic-trait/js/verdict.js',
  '/toxic-trait/js/app.js',
  '/toxic-trait/js/i18n.js',
  '/toxic-trait/js/locales/ko.json',
  '/toxic-trait/js/locales/en.json',
  '/toxic-trait/js/locales/ja.json',
  '/toxic-trait/js/locales/zh.json',
  '/toxic-trait/js/locales/hi.json',
  '/toxic-trait/js/locales/ru.json',
  '/toxic-trait/js/locales/es.json',
  '/toxic-trait/js/locales/pt.json',
  '/toxic-trait/js/locales/id.json',
  '/toxic-trait/js/locales/tr.json',
  '/toxic-trait/js/locales/de.json',
  '/toxic-trait/js/locales/fr.json',
  '/toxic-trait/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName.startsWith('toxic-trait-') && cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
