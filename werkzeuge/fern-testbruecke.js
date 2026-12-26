'use strict';
/*
 * Test-Brücke für die Fernverwaltung am PC – spielt die Rolle des Servers in der Android-App (ab App 1.5.0):
 *   Port 8080  = „Laptop-Seite“: nimmt Browser-Anfragen an (wie der Server im Tablet)
 *   Port 8091  = „Tablet-Seite“: die Tablet-App im Browser holt dort die Anfragen ab (/abholen) und antwortet (/antwort)
 * Benutzung: node werkzeuge/fern-testbruecke.js
 *   Tablet-Tab (z. B. http://localhost:3000): localStorage['kkjr-fern-testbruecke'] = 'http://localhost:8091', Modul einschalten
 *   Laptop-Tab: http://localhost:8080
 * Nur zum Ausprobieren auf dem eigenen PC – im echten Betrieb übernimmt das die Android-App.
 */
const http = require('http');
const os = require('os');

const LAPTOP_PORT = Number(process.argv[2]) || 8080;
const BRUECKE_PORT = Number(process.argv[3]) || 8091;
const warteschlange = []; // Anfragen, die das Tablet noch nicht abgeholt hat
const abholer = []; // wartende /abholen-Aufrufe des Tablets
const offen = new Map(); // id -> { res, timer }
let naechsteId = 1;

function zustellen(anfrage) {
  const a = abholer.shift();
  if (a) { clearTimeout(a.timer); a.res.writeHead(200, kopf('application/json')); a.res.end(JSON.stringify(anfrage)); return; }
  warteschlange.push(anfrage);
}
const kopf = (typ) => ({ 'Content-Type': typ, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });

// --- Laptop-Seite ---
http.createServer((req, res) => {
  let body = '';
  req.setEncoding('utf8');
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    const id = naechsteId++;
    const h = {};
    for (const [k, v] of Object.entries(req.headers)) if (k.startsWith('x-fern-') || k === 'content-type') h[k] = v;
    const timer = setTimeout(() => { offen.delete(id); res.writeHead(504, kopf('text/plain')); res.end('Tablet antwortet nicht'); }, 40000);
    offen.set(id, { res, timer });
    zustellen({ typ: 'fern-anfrage', id, m: req.method, p: req.url, h, b: body });
  });
}).listen(LAPTOP_PORT, () => console.log(`Laptop-Seite:  http://localhost:${LAPTOP_PORT}`));

// --- Tablet-Seite ---
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...kopf('text/plain'), 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, POST' }); res.end(); return; }
  // WLAN-Adresse(n) dieses PCs – damit der Simulator „Laptop koppeln“ mit der echten Adresse zeigt
  // (so lässt sich auch mit einem zweiten Gerät im selben WLAN testen)
  if (req.url.startsWith('/info')) {
    const ips = Object.values(os.networkInterfaces()).flat()
      .filter((a) => a && a.family === 'IPv4' && !a.internal && /^(10|172\.(1[6-9]|2\d|3[01])|192\.168)\./.test(a.address)).map((a) => a.address);
    res.writeHead(200, kopf('application/json'));
    res.end(JSON.stringify({ ips, port: LAPTOP_PORT }));
    return;
  }
  if (req.url.startsWith('/abholen')) {
    const a = warteschlange.shift();
    if (a) { res.writeHead(200, kopf('application/json')); res.end(JSON.stringify(a)); return; }
    const weg = () => { const i = abholer.indexOf(eintrag); if (i >= 0) abholer.splice(i, 1); clearTimeout(eintrag.timer); };
    const eintrag = { res, timer: setTimeout(() => { weg(); res.writeHead(204, kopf('text/plain')); res.end(); }, 25000) };
    abholer.push(eintrag);
    res.on('close', () => { if (!res.writableEnded) weg(); }); // Tablet-Tab neu geladen: nicht an die tote Verbindung zustellen
    return;
  }
  if (req.url.startsWith('/antwort') && req.method === 'POST') {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      res.writeHead(204, kopf('text/plain'));
      res.end();
      let o;
      try { o = JSON.parse(body); } catch (e) { return; }
      const w = offen.get(o.id);
      if (!w) return;
      offen.delete(o.id);
      clearTimeout(w.timer);
      const daten = o.b64 ? Buffer.from(o.b || '', 'base64') : Buffer.from(o.b || '', 'utf8');
      w.res.writeHead(o.s || 200, { 'Content-Type': o.t || 'text/plain', 'Content-Length': daten.length, 'Cache-Control': 'no-store' });
      w.res.end(daten);
    });
    return;
  }
  res.writeHead(404, kopf('text/plain'));
  res.end();
}).listen(BRUECKE_PORT, () => console.log(`Tablet-Brücke: http://localhost:${BRUECKE_PORT}`));
