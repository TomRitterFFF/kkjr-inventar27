/*
 * Startet die App ohne Internet. Beim Bauen trägt vite.config.ts Fassung und Dateien ein. Hier liegen nur Programmdateien und Fotos,
 * Buchungen und Bestand stehen in der Datenbank des Browsers.
 * Räumt außerdem die frühere App (Version 2) aus Browsern, die sie unter dieser Adresse schon einmal offen hatten. Ihre Daten bleiben.
 */
const FASSUNG = '__FASSUNG__'; const DATEIEN = ['__DATEIEN__'];
const FOTOS = 'verleih-fotos'; const APP = 'verleih-app-'; const ALT = /^kkjr-inventar-v|^verleih-inventar-v/;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  await (await caches.open(APP + FASSUNG)).addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const alle = await caches.keys(); const alt = alle.filter((k) => ALT.test(k));
  // Die vorige Fassung bleibt liegen: Eine noch offene Seite holt daraus ihre Dateien
  const eigene = alle.filter((k) => k.startsWith(APP) && k !== APP + FASSUNG).slice(0, -1);
  for (const k of [...alt, ...eigene]) await caches.delete(k);
  await self.clients.claim();
  if (alt.length) for (const f of await self.clients.matchAll({ type: 'window' })) f.navigate(f.url).catch(() => {});
})()));

/** Frisch aus dem Netz, damit eine neue Fassung sofort gilt. Klemmt das Netz, nach vier Sekunden die gespeicherte */
async function seite(anfrage) {
  try { const r = await fetch(anfrage, { cache: 'no-store', signal: AbortSignal.timeout(4000) }); if (r.ok) return r; } catch { /* ohne Internet */ }
  return (await caches.match('./', { cacheName: APP + FASSUNG })) || Response.error();
}
async function foto(anfrage) {
  const lager = await caches.open(FOTOS); const da = await lager.match(anfrage);
  if (da) return da;
  const r = await fetch(anfrage);
  if (r.ok) await lager.put(anfrage, r.clone()).catch(() => {});
  return r;
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'cors' && /\/v1\/fotos\/[a-f0-9]{64}$/.test(u.pathname)) return e.respondWith(foto(e.request));
  if (u.origin !== location.origin || (e.request.cache === 'reload' && e.request.mode !== 'navigate')) return; // der Wächter holt beschädigte Dateien frisch aus dem Netz
  if (e.request.mode === 'navigate') return e.respondWith(seite(e.request));
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
