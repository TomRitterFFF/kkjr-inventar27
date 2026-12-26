'use strict';
/* Service Worker: macht die App nach dem ersten Öffnen komplett offline-fähig.
   Updates: Eine neue Version (neuer CACHE-Name) wird im Hintergrund vollständig geladen und wartet dann,
   bis sie in der App freigegeben wird ("Jetzt aktualisieren" bzw. nachts automatisch, falls eingestellt).
   Bis dahin liefert der aktive Service Worker ausschließlich die Dateien SEINER Version aus – es gibt also nie
   eine Mischung aus alten und neuen Dateien. */
const CACHE = 'kkjr-inventar-v126';
// Die Startseite nur als './' – manche Hoster (z. B. Cloudflare Pages) leiten 'index.html' auf '/' um.
const DATEIEN = [
  './',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'niimbluelib.min.js', // direkter Druck auf dem Niimbot B1 – auch offline verfügbar
  'einrichtung.js', // diese Installation: Thema und Adressen
  'themen.js', // Themen: Name, Logo, Farben
  'fern.js', // Zusatz-Modul Fernverwaltung (wird nur geladen, wenn eingeschaltet)
  'farbtabellen.js', // Farben der Graffiti-Dosen (Montana, Loop, Molotow) – wird erst bei Bedarf geladen
  'qrcode.js', // QR-Code für den Ausleih-Beleg (Rückgabetermin) – wird erst bei Bedarf geladen
  'versand.js', // Zusatz-Modul Mail-Versand (wird nur geladen, wenn eingeschaltet)
  'raumplan.js', // Zusatz-Modul Raumplan (wird nur geladen, wenn eingeschaltet)
  'spiegel.js', // Zusatz-Modul Online-Sicherung (wird nur geladen, wenn eingeschaltet)
];

/** Umgeleitete Antworten (z. B. /index.html -> /) dürfen nicht an Seitenaufrufe zurückgegeben werden –
    deshalb als "saubere" Antwort ohne Umleitungs-Kennzeichen speichern. */
const sauber = async (r) => (r.redirected
  ? new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers })
  : r);

self.addEventListener('install', (e) => {
  // frisch vom Server holen (nicht aus dem Browser-Zwischenspeicher); kein skipWaiting -> wartet auf Freigabe
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(DATEIEN.map(async (u) => {
    const r = await fetch(new Request(u, { cache: 'reload' }));
    if (!r.ok) throw new Error(`${u}: ${r.status}`); // unvollständige Version nie aktivieren
    await c.put(u, await sauber(r));
  }))));
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.typ === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // Versionsinfo immer direkt vom Server
  if (url.pathname.includes('/app/')) return; // App-Download (APK) nicht über den Offline-Speicher
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(e.request, { ignoreSearch: true });
      if (cached) return cached;
      try {
        return await fetch(e.request);
      } catch (err) {
        // offline: Seitenaufrufe mit der App beantworten
        if (e.request.mode === 'navigate') return cache.match('./');
        throw err;
      }
    }),
  );
});
