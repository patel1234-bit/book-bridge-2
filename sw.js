/**
 * BookBridge Service Worker
 * Network-first for HTML/JS/CSS to avoid stale code; bypasses API, WS, and Media routes
 */

const CACHE_NAME = 'bookbridge-v2.5';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/browse.html',
  '/sell.html',
  '/exchange.html',
  '/donate.html',
  '/about.html',
  '/contact.html',
  '/dashboard.html',
  '/login.html',
  '/register.html',
  '/forgot-password.html',
  '/style.css',
  '/browse_css/browse-books.css',
  '/js/database.js',
  '/js/api.js',
  '/js/live-stats.js',
  '/js/chat.js',
  '/js/app.js',
  '/browse_js/browse-books.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch(() => {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) return caches.delete(key);
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const reqUrl = new URL(e.request.url);
  if (
    reqUrl.origin !== self.location.origin ||
    reqUrl.pathname.startsWith('/api/') ||
    reqUrl.pathname.startsWith('/ws/') ||
    reqUrl.pathname.startsWith('/media/') ||
    reqUrl.pathname.startsWith('/socket.io/')
  ) {
    return;
  }

  // Network-first strategy so code & HTML updates reflect immediately while offline fallback remains intact
  e.respondWith(
    fetch(e.request)
      .then((response) => {
        if (response && response.status === 200) {
          const cacheCopy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, cacheCopy));
        }
        return response;
      })
      .catch(() => caches.match(e.request))
  );
});
