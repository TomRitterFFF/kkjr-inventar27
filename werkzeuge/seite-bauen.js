/*
 * Stellt die fertige Internetseite in einem neuen Ordner zusammen (für GitHub Pages).
 * Aufruf: node werkzeuge/seite-bauen.js <neuer Ordner>
 *
 * Genau die Dateien aus sw.js, dazu sw.js selbst und version.json. GitHub Pages wertet _headers nicht aus, deshalb kommt die
 * Sicherheitsregel (Content-Security-Policy) aus _headers hier in die Seite selbst, ergänzt um die eigene Online-Sicherung.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(root, d), 'utf8');
const stopp = (t) => { console.error(`ABGEBROCHEN: ${t}`); process.exit(1); };
const eins = (re, text, was) => { const m = re.exec(text); if (!m) stopp(`${was} nicht gefunden.`); return m[1]; };

if (!process.argv[2]) stopp('Bitte einen neuen Ordner angeben.');
const ziel = path.resolve(process.argv[2]);
if (fs.existsSync(ziel)) stopp(`${ziel} gibt es schon.`);

const sw = lies('sw.js');
const html = lies('index.html');
const version = eins(/const APP_VERSION = '([^']+)'/, html, 'APP_VERSION');
const cache = eins(/const CACHE = '([^']+)'/, sw, 'CACHE');
const dateien = [...eins(/const DATEIEN = \[([\s\S]*?)\];/, sw, 'DATEIEN').matchAll(/^\s*'([^']+)'/gm)].map((m) => m[1]).filter((d) => d !== './');

const fenster = {};
new Function('window', lies('einrichtung.js'))(fenster);
const dienste = [];
for (const n of ['spiegel', 'speicher']) {
  const a = fenster.KKJR_EINRICHTUNG[n] || '';
  if (a && !/^https:\/\/[a-z0-9.-]+(\/[a-z0-9._-]+)*$/.test(a)) stopp(`${n} in einrichtung.js muss so aussehen: https://name.beispiel.de (ohne Schrägstrich am Ende)`);
  if (a) dienste.push(new URL(a).origin);
}
const csp = eins(/Content-Security-Policy: (.+)/, lies('_headers'), 'Content-Security-Policy')
  .replace(/ frame-ancestors [^;]+;?/, '').replace('connect-src ', `connect-src ${dienste.join(' ')} `).replace(/ {2,}/g, ' ').trim().replace(/;$/, '');

// Neuerungen: „## 2.4.1“ + darunter je Zeile ein Punkt (wie veroeffentlichen.ps1)
const verlauf = [];
for (const z of lies('NEUERUNGEN.txt').split(/\r?\n/).map((x) => x.trim())) {
  const m = /^##\s*(\d+(?:\.\d+)*)$/.exec(z);
  if (m) verlauf.push({ version: m[1], neu: [] });
  else if (z && !z.startsWith('#') && verlauf.length) verlauf[verlauf.length - 1].neu.push(z);
}
const diese = verlauf.find((v) => v.version === version);
if (!diese || !diese.neu.length) stopp(`In NEUERUNGEN.txt fehlt der Abschnitt „## ${version}“.`);

fs.mkdirSync(ziel, { recursive: true });
for (const d of [...dateien, 'sw.js']) fs.copyFileSync(path.join(root, d), path.join(ziel, d));
const kopf = '<meta charset="utf-8">';
if (!html.includes(kopf)) stopp('Kopf der index.html hat sich geändert.');
fs.writeFileSync(path.join(ziel, 'index.html'), html.replace(kopf, `${kopf}\n  <meta http-equiv="Content-Security-Policy" content="${csp}">\n  <meta name="referrer" content="no-referrer">`));
fs.writeFileSync(path.join(ziel, 'version.json'), JSON.stringify({
  version, cache, veroeffentlicht: new Date().toISOString().slice(0, 19), neu: diese.neu, verlauf: verlauf.slice(0, 20), module: JSON.parse(lies('MODULE-NOTSCHALTER.json')),
}, null, 2));
console.log(`Version ${version}: ${dateien.length + 3} Dateien in ${ziel}`);
