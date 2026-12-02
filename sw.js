// VERSION deve coincidere con TPS_DATA.versione, package.json e i ?v= in index.html
// (verificato dal test 'coerenza versione'). Gli asset sono precaricati con lo stesso
// parametro usato da index.html: un deploy cambia le URL, quindi il vecchio JS non puo'
// piu' essere servito insieme al nuovo HTML.
const VERSION = '0.3.8';
const CACHE = 'paris-v' + VERSION;
const ASSETS = [
  './', './index.html', './manifest.json',
  './tps-data.js?v=' + VERSION, './classifier.js?v=' + VERSION,
  './referto.js?v=' + VERSION, './app.js?v=' + VERSION,
  './icon-192.png', './icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('paris-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const isDoc = e.request.mode === 'navigate' || /\.html$/.test(new URL(e.request.url).pathname);
  if (isDoc) {
    e.respondWith(
      fetch(e.request)
        .then(r => {
          // Solo risposte valide in cache: una pagina d'errore non deve diventare la copia offline.
          if (r && r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
          return r;
        })
        .catch(() => caches.match(e.request).then(m => m || caches.match('./index.html')))
    );
  } else {
    // Stale-while-revalidate per gli asset (js/css/png): serve subito la copia in
    // cache ma scarica sempre l'aggiornamento in background, così una nuova versione
    // arriva al ricaricamento successivo senza dover bumpare CACHE ogni volta.
    e.respondWith(
      caches.match(e.request).then(cached => {
        const fresh = fetch(e.request).then(r => {
          if (r && r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
          return r;
        }).catch(() => cached);
        return cached || fresh;
      })
    );
  }
});
