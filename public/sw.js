// Minimal app-shell Service Worker for NoWait Clinic.
// Policy: Cache static app-shell assets only; NEVER cache API, RPC, auth, or tracking data.
const SHELL_CACHE = 'nowait-clinic-shell-v2';
// Resolve shell assets relative to the service worker scope so the same
// worker works at a domain root (Vercel) and under /ClinicToken/ (GitHub Pages).
const BASE_PATH = new URL('./', self.location.href).pathname;
const SHELL_ASSETS = [
  BASE_PATH,
  `${BASE_PATH}index.html`,
  `${BASE_PATH}manifest.webmanifest`,
  `${BASE_PATH}icon.svg`,
  `${BASE_PATH}icon-192.png`,
  `${BASE_PATH}icon-512.png`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== SHELL_CACHE).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept cross-origin requests (e.g. Supabase REST/RPC/Realtime/Auth) or API paths.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/rest/') || url.pathname.startsWith('/auth/') || url.pathname.startsWith('/rpc/')) {
    return;
  }

  // Navigation requests use network-first and fall back to cached app shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match(`${BASE_PATH}index.html`))
    );
    return;
  }

  // Static build assets (/assets/*, icons, manifest) use cache-first with network fallback.
  if (
    url.pathname.startsWith(`${BASE_PATH}assets/`) ||
    SHELL_ASSETS.includes(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
  }
});
