// Service worker de Tym.
// - Precache del app shell (versión en el nombre del cache).
// - Stale-while-revalidate para archivos propios.
// - Nunca se cachean peticiones a Supabase: todo lo que no es del mismo origen va directo a la red.
const CACHE = 'tym-v16';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/config.js',
  './js/supabase.js',
  './js/supabase-lib.js',
  './js/pages.js',
  './js/invite.js',
  './js/dates.js',
  './js/scoring.js',
  './js/alerts.js',
  './js/copy.js',
  './js/taunts.js',
  './js/figure.js',
  './js/figure-picker.js',
  './js/activities.js',
  './js/activity-picker.js',
  './js/pauses.js',
  './js/calendar.js',
  './js/season.js',
  './js/account.js',
  './js/challenges.js',
  './js/coach.js',
  './js/kudos.js',
  './js/week-ui.js',
  './js/photos.js',
  './js/heic.js',
  './js/fx.js',
  './js/theme.js',
  './fonts/nunito-latin-wght-normal.woff2',
  './js/ui.js',
  './js/tabs.js',
  './js/share.js',
  './js/auth.js',
  './js/onboarding.js',
  './js/duel.js',
  './js/rivals.js',
  './js/standings.js',
  './js/dashboard.js',
  './js/messages.js',
  './js/storm.js',
  './js/push.js',
  './js/push-config.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache: 'reload' evita que el precache tome copias viejas del caché HTTP
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== 'tym-photos').map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // Supabase, Google: red directa

  // Navegaciones: servir el shell (index.html) para que la app cargue offline.
  const key = req.mode === 'navigate' ? './index.html' : req;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(key, { ignoreSearch: req.mode === 'navigate' });
      const network = fetch(req)
        .then((res) => {
          if (res.ok && res.type === 'basic') cache.put(key, res.clone());
          return res;
        })
        .catch(() => cached);
      if (cached) {
        event.waitUntil(network.catch(() => {}));
        return cached;
      }
      return network.then((res) => res || Response.error());
    }),
  );
});

// ---------- Notificaciones push ----------
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text() }; }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Tym', {
      body: data.body || '',
      icon: 'icons/icon-192.png',
      tag: data.tag || 'tym',
      renotify: true,
      data: { url: self.registration.scope },
    }),
  );
});

// Al tocar el aviso: enfocar la app si ya está abierta, o abrirla.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || self.registration.scope;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = wins.find((w) => w.url.startsWith(self.registration.scope));
    if (win) return win.focus();
    return self.clients.openWindow(url);
  })());
});
