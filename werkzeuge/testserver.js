// Testserver für den Selbsttest: liefert den Projektordner aus und wendet _headers an (wie Netlify).
// Aufruf: node testserver.js <port>
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const port = Number(process.argv[2] || 3399);
const typen = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};
const regeln = [];
let akt = null;
for (const z of fs.readFileSync(path.join(root, '_headers'), 'utf8').split(/\r?\n/)) {
  if (!z.trim() || z.trim().startsWith('#')) continue;
  if (!/^\s/.test(z)) { akt = { pfad: z.trim(), h: {} }; regeln.push(akt); continue; }
  const i = z.indexOf(':');
  akt.h[z.slice(0, i).trim()] = z.slice(i + 1).trim();
}
// nur hier am PC: die Test-Brücke der Fernverwaltung (werkzeuge/fern-testbruecke.js) und den Test-Spiegel (werkzeuge/spiegel, Port 8787) ansprechen dürfen
for (const r of regeln) {
  const c = r.h['Content-Security-Policy'];
  if (c) r.h['Content-Security-Policy'] = c.replace('connect-src ', 'connect-src http://localhost:8091 http://localhost:8787 http://localhost:8788 ');
}
const passt = (muster, p) => (muster.endsWith('*') ? p.startsWith(muster.slice(0, -1)) : muster === p);
const erlaubt = new Set(['index.html', 'einrichtung.js', 'themen.js', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'niimbluelib.min.js', 'fern.js', 'farbtabellen.js', 'qrcode.js', 'versand.js', 'raumplan.js', 'spiegel.js']);
// --bruchtest: Umschalter für Test-Datensätze einblenden (werkzeuge/bruchtest.js) – nur hier am PC, eigener Port = eigene Datenbank
const bruchtest = process.argv.includes('--bruchtest');
if (bruchtest) erlaubt.add('bruchtest.js');

http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  // wie Cloudflare Pages: /index.html wird auf / umgeleitet (der Service Worker muss damit klarkommen)
  if (url === '/index.html') { res.writeHead(308, { Location: '/' }); res.end(); return; }
  const datei = url === '/' ? 'index.html' : url.replace(/^\//, '');
  if (!erlaubt.has(datei)) { res.writeHead(404); res.end('404'); return; }
  const quelle = datei === 'bruchtest.js' ? path.join(__dirname, 'bruchtest.js') : path.join(root, datei);
  fs.readFile(quelle, (err, data) => {
    if (err) { res.writeHead(404); res.end('404'); return; }
    if (bruchtest && datei === 'index.html') { // nur das letzte </body> – das erste steht in einem Druck-Template im Skript
      const s = String(data);
      const i = s.lastIndexOf('</body>');
      data = Buffer.from(`${s.slice(0, i)}<script src="bruchtest.js"></script>\n${s.slice(i)}`);
    }
    const h = { 'Content-Type': typen[path.extname(datei)] || 'application/octet-stream' };
    for (const r of regeln) if (passt(r.pfad, url)) Object.assign(h, r.h);
    res.writeHead(200, h);
    res.end(data);
  });
}).listen(port, '127.0.0.1', () => console.log(`Testserver auf Port ${port}`));
