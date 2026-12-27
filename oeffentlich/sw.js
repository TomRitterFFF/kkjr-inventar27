/*
 * Räumt die frühere App (Version 2) aus Browsern, die sie unter dieser Adresse schon einmal offen hatten. Sie hielt ihre Dateien im
 * Zwischenspeicher fest und würde sonst statt der neuen App erscheinen. Gelöscht werden nur Programmdateien, nie die Datenbank des Geräts.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (/^kkjr-inventar-v|^verleih-inventar-v/.test(k)) await caches.delete(k);
  await self.registration.unregister();
  for (const f of await self.clients.matchAll({ type: 'window' })) f.navigate(f.url).catch(() => {});
})()));
