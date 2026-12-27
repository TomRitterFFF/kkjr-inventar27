/* Wer die frühere App unter dieser Adresse schon offen hatte, bekommt trotzdem die neue. Seine Daten im Browser bleiben. */
import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { expect, test } from 'vitest';

// Verhält sich wie der Zwischenspeicher der früheren App: liefert immer die eigene Kopie
const ALT = `self.addEventListener('install', (e) => e.waitUntil(caches.open('kkjr-inventar-v126').then((c) => c.addAll(['./']))));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))));`;
test('die neue App erscheint, die alten Daten bleiben', async () => {
  let neu = false;
  const s = http.createServer((q, r) => {
    const sw = q.url === '/sw.js';
    r.writeHead(200, { 'Content-Type': sw ? 'text/javascript' : 'text/html; charset=utf-8', 'Cache-Control': 'max-age=600' }); // wie GitHub Pages
    r.end(sw ? (neu ? readFileSync(path.resolve(import.meta.dirname, '../start/sw.js'), 'utf8').replace("'__DATEIEN__'", "'./'") : ALT) : `<!doctype html><h1>${neu ? 'neu' : 'alt'}</h1>`);
  });
  await new Promise<void>((ok) => { s.listen(0, 'localhost', ok); });
  const b = await chromium.launch();
  try {
    const p = await b.newPage(); const adresse = `http://localhost:${(s.address() as { port: number }).port}/`;
    await p.goto(adresse);
    await p.evaluate(async () => {
      await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise((ok) => { navigator.serviceWorker.oncontrollerchange = ok; });
      await new Promise((ok) => { const a = indexedDB.open('bestand', 1); a.onupgradeneeded = () => a.result.createObjectStore('x').put('bleibt', 1); a.onsuccess = () => { a.result.close(); ok(0); }; });
    });
    neu = true;
    await p.goto(adresse);
    await p.getByText('neu').waitFor({ timeout: 10000 });
    expect(await p.evaluate(async () => ({ sw: (await navigator.serviceWorker.getRegistrations()).length, speicher: await caches.keys() }))).toEqual({ sw: 1, speicher: ['verleih-app-__FASSUNG__'] }); // der Dienst der neuen App hat den alten abgelöst
    expect(await p.evaluate(() => new Promise((ok) => { const a = indexedDB.open('bestand'); a.onsuccess = () => { const g = a.result.transaction('x').objectStore('x').get(1); g.onsuccess = () => ok(g.result); }; }))).toBe('bleibt');
  } finally { await b.close(); s.close(); }
});
