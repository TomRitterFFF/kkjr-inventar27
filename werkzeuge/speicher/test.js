/*
 * Ganzer Ablauf mit echtem PHP: einrichten → Tablet anmelden → sichern → online ansehen → auf leerem Gerät wiederherstellen,
 * dazu Angriffe von außen. Aufruf: node werkzeuge/speicher/test.js   (braucht php mit pdo_sqlite und Playwright)
 */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const APP = 'http://127.0.0.1:3402';
const S = 'http://localhost:8788';
const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'inventar-speicher-'));
const w = (ms) => new Promise((r) => setTimeout(r, ms));
let schlecht = 0;
const pruef = (ok, was) => { console.log(`${ok ? 'OK    ' : 'FEHLER'} ${was}`); if (!ok) schlecht++; };
const ruf = async (m, p, d, t, kopf = {}) => {
  const r = await fetch(S + p, { method: m, body: d === undefined ? undefined : typeof d === 'object' && !(d instanceof Uint8Array) ? JSON.stringify(d) : d, headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}), ...kopf } });
  return { s: r.status, o: await r.clone().json().catch(() => null), h: r.headers };
};
const LP = 'leitung-passwort-1';
const TP = 'tablet-passwort-22';

(async () => {
  const kinder = [
    spawn('php', ['-S', 'localhost:8788', '-t', path.join(__dirname, 'hochladen'), path.join(__dirname, 'hochladen', 'index.php')], { env: { ...process.env, SPEICHER_ORDNER: ordner, SPEICHER_APP: APP, PHP_CLI_SERVER_WORKERS: '4' }, stdio: ['ignore', 'ignore', 'pipe'] }),
    spawn('node', [path.join(__dirname, '..', 'testserver.js'), '3402'], { stdio: 'ignore' }),
  ];
  let protokoll = '';
  kinder[0].stderr.on('data', (d) => { protokoll += d; });
  const browser = await chromium.launch();
  try {
    await w(1200);
    // ---------- Einrichten ----------
    const c = await browser.newContext({ acceptDownloads: true });
    const p = await c.newPage();
    const fehler = [];
    p.on('pageerror', (e) => fehler.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d/.test(m.text()) && fehler.push(m.text()));
    p.on('dialog', (d) => d.accept());
    await p.goto(`${S}/`);
    await p.waitForSelector('#einrichten:not([hidden])');
    pruef((await ruf('PUT', '/v1/einrichten', { code: 'FALSCH' })).s === 401, 'Einrichten ohne Code vom Webspace abgewiesen');
    pruef((await ruf('PUT', '/v1/anmelden', {}, 'a'.repeat(64))).s === 503, 'Vor dem Einrichten geht nichts');
    await p.fill('[name=code]', fs.readFileSync(path.join(ordner, 'EINRICHTUNGSCODE.txt'), 'utf8').trim());
    await p.fill('[name=leitungPasswort]', LP);
    await p.fill('[name=tabletPasswort]', TP);
    await p.click('#einrichten button');
    await p.waitForSelector('#neu:not([hidden])');
    const rs = await p.textContent('#schluessel');
    await p.fill('#ende', rs.slice(-4));
    await p.click('#neu button:not(.zweit)');
    await p.waitForSelector('#anmelden:not([hidden])');
    pruef(!fs.existsSync(path.join(ordner, 'EINRICHTUNGSCODE.txt')), 'Eingerichtet, Code verfällt');
    pruef((await ruf('PUT', '/v1/einrichten', { code: 'x' })).s === 409, 'Zweites Einrichten abgewiesen');

    // ---------- Tablet ----------
    const tc = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await tc.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), (r) => r.abort()); // Test bleibt auf diesem Rechner
    const t = await tc.newPage();
    t.on('pageerror', (e) => !/'waiting'/.test(e.message) /* Service Worker ist im Test aus */ && fehler.push(`Tablet: ${e.message}`));
    await t.goto(APP);
    await t.waitForFunction(() => typeof Inventar !== 'undefined' && document.querySelector('.home, [data-action]'));
    await w(800);
    const an = await t.evaluate(async ([S2, TP2]) => {
      await Inventar.testdatenLaden();
      const a = Speicher.alle('artikel')[0];
      await Speicher.schreiben([{ store: 'artikel', put: { ...a, name: 'Testding <b>& "Co"' } }]);
      await Speicher.fotoSetzen(`artikel:${a.id}`, `data:image/png;base64,${btoa('foto'.repeat(100))}`);
      localStorage.setItem('kkjr-speicher-test', S2);
      localStorage.setItem('kkjr-spiegel-test', S2); // nie die echte Online-Sicherung ansprechen
      await Module.schalten('spiegel', true);
      const m = Module.schnittstelle('spiegel')._test;
      let falsch = '';
      try { await m.anmelden('tablet', 'falsch-falsch-falsch'); } catch (e) { falsch = e.message; }
      await m.anmelden('Tablet', TP2);
      for (let i = 0; i < 60 && !m.status().zeit; i++) await new Promise((r) => setTimeout(r, 200));
      const jetzt = Inventar.exportJson();
      return { falsch, status: m.status(), token: JSON.parse(localStorage.getItem(m.ABLAGE)).token, person: jetzt.vorgaenge[0].person, jetzt };
    }, [S, TP]);
    pruef(/stimmt nicht/.test(an.falsch), 'Tablet: falsches Passwort abgewiesen');
    pruef(an.status.ok === true && an.status.fotosOffen === 0, `Tablet angemeldet und alles gesichert (${an.status.fehler || 'ok'})`);
    const dateien = fs.readdirSync(ordner, { recursive: true }).map((f) => path.join(ordner, String(f))).filter((f) => fs.statSync(f).isFile());
    const roh = dateien.map((f) => fs.readFileSync(f, 'latin1')).join('|');
    pruef(![an.person, 'Testding', TP, LP, an.token, rs, rs.replace(/-/g, '')].some((x) => roh.includes(Buffer.from(x).toString('latin1'))), 'Auf dem Webspace steht nichts im Klartext');

    // ---------- Ansehen ----------
    await p.fill('[name=benutzer]', 'leitung');
    await p.fill('[name=passwort]', LP);
    await p.click('#anmelden button');
    await p.waitForSelector('#oeffnen:not([hidden])');
    await p.fill('#rs', 'ABCD'.repeat(8));
    await p.click('#oeffnen button');
    await p.waitForFunction(() => /passt nicht/.test(document.querySelector('#meldung').textContent));
    pruef(true, 'Falscher Wiederherstellungsschlüssel abgewiesen');
    await p.fill('#rs', rs);
    await p.click('#oeffnen button');
    await p.waitForSelector('#daten:not([hidden])');
    pruef((await p.textContent('#tabelle')).includes(an.person), 'Ausleihen online zu sehen');
    if (process.env.BILD) await p.screenshot({ path: process.env.BILD });
    await p.click('[data-blatt=gegenstaende]');
    await p.fill('#suche', 'testding');
    pruef(await p.locator('#tabelle tbody tr').count() === 1 && (await p.textContent('#tabelle')).includes('Testding <b>& "Co"'), 'Suche findet den Gegenstand, Sonderzeichen harmlos');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#datei')]);
    const datei = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    const gleich = ['euroboxen', 'artikel', 'vorgaenge', 'vorgang_positionen', 'vormerkungen', 'pakete', 'fotos'].filter((k) => JSON.stringify(datei[k]) !== JSON.stringify(an.jetzt[k]));
    pruef(!gleich.length, `Zurückgeholte Daten sind gleich ${gleich}`);
    const nc = await browser.newContext({ serviceWorkers: 'block' });
    const n = await nc.newPage();
    await n.goto(APP);
    await w(1500);
    const wieder = await n.evaluate(async (d) => { await Inventar.importJson(d); return JSON.stringify(Inventar.exportJson().artikel); }, datei);
    pruef(wieder === JSON.stringify(an.jetzt.artikel), 'Leeres Gerät wiederhergestellt');

    // ---------- Angriffe ----------
    const fremd = 'b'.repeat(64);
    const paket = new Uint8Array(200); paket.set(Buffer.from('KKJR2'));
    pruef((await ruf('PUT', '/v1/stand', paket, fremd)).s === 401 && (await ruf('PUT', '/v1/melden', {}, fremd)).s === 401, 'Fremdes Gerät ohne Anmeldung abgewiesen');
    pruef((await ruf('GET', '/v1/uebersicht')).s === 401 && (await ruf('GET', '/v1/uebersicht', undefined, an.token)).s === 401, 'Tablet-Zugang öffnet die Leitungs-Seite nicht');
    const geraet = fs.readdirSync(ordner).find((x) => /^[a-f0-9]{32}$/.test(x));
    pruef((await ruf('GET', `/v1/lesen/${geraet}/stand/x`)).s === 401, 'Lesen ohne Anmeldung abgewiesen');
    const db = fs.readdirSync(ordner).find((x) => x.endsWith('.sqlite'));
    const wege = [`/daten/${db}`, '/daten/', '/einstellungen.php', '/..%2f..%2fdaten', `/v1/stand/..%2f..%2f${db}`];
    const auf = [];
    for (const x of wege) { const r = await fetch(S + x, { headers: { Authorization: `Bearer ${an.token}` } }); if (r.status === 200) auf.push(x); }
    pruef(!auf.length, `Datenbank und Einstellungen nicht abrufbar ${auf}`);
    pruef((await ruf('PUT', '/v1/stand', new Uint8Array(200), an.token)).s === 400, 'Unverschlüsselte Daten abgewiesen');
    pruef((await ruf('PUT', '/v1/stand', paket, an.token)).s === 429, 'Dauerfeuer gebremst');
    pruef(!(await ruf('GET', '/v1', undefined, null, { Origin: 'https://boese.example' })).h.get('access-control-allow-origin')
      && (await ruf('GET', '/v1', undefined, null, { Origin: APP })).h.get('access-control-allow-origin') === APP, 'Nur eure App-Adresse darf zugreifen');
    const sql = await ruf('PUT', '/v1/leitung', { benutzer: "' OR 1=1 --", passwort: "' OR 1=1 --" });
    pruef(sql.s === 401, 'SQL-Einschleusung wirkungslos');
    // Neues Gerät übernimmt, altes ist ersetzt; dann sperren
    const neu = await ruf('PUT', '/v1/anmelden', { benutzer: 'tablet', passwort: TP, geraet: '<img src=x>' }, 'c'.repeat(64));
    pruef(neu.o.zustand === 'frei' && (await ruf('PUT', '/v1/stand', paket, an.token)).s === 409, 'Ersatzgerät übernimmt, das alte darf nichts mehr ablegen');
    const sitzung = (await ruf('PUT', '/v1/leitung', { benutzer: 'leitung', passwort: LP })).o.sitzung;
    const ueber = (await ruf('GET', '/v1/uebersicht', undefined, sitzung)).o;
    const neuId = ueber.geraete.find((g) => g.zustand === 'frei').id;
    await ruf('PUT', `/v1/sperren/${neuId}`, {}, sitzung);
    pruef((await ruf('PUT', '/v1/stand', paket, 'c'.repeat(64))).s === 403 && !JSON.stringify(ueber).includes('$2y$'), 'Gesperrtes Gerät ausgeschlossen, keine Passwort-Prüfwerte in der Übersicht');
    pruef((await ruf('PUT', '/v1/passwort', { konto: 'tablet', neu: 'ein-neues-passwort', eigenes: 'falsch' }, sitzung)).s === 401
      && (await ruf('PUT', '/v1/passwort', { konto: 'tablet', neu: 'ein-neues-passwort', eigenes: LP }, sitzung)).s === 200
      && (await ruf('PUT', '/v1/anmelden', { benutzer: 'tablet', passwort: TP }, 'd'.repeat(64))).s === 401, 'Passwort ändern nur mit Leitungs-Passwort, altes gilt nicht mehr');
    await ruf('PUT', '/v1/abmelden', {}, sitzung);
    pruef((await ruf('GET', '/v1/uebersicht', undefined, sitzung)).s === 401, 'Abmelden beendet die Sitzung');
    const versuche = await Promise.all(Array.from({ length: 16 }, () => ruf('PUT', '/v1/leitung', { benutzer: 'leitung', passwort: 'raten-raten-raten' })));
    pruef(versuche.filter((x) => x.s === 401).length <= 10 && (await ruf('PUT', '/v1/leitung', { benutzer: 'leitung', passwort: LP })).s === 429, 'Passwort-Raten wird nach 10 Versuchen gesperrt');
    pruef(!fehler.length, `Keine Fehler auf den Seiten ${fehler.join(' | ')}`);
    const php = protokoll.split('\n').filter((z) => /Online-Speicher:|PHP (Warning|Fatal|Notice|Deprecated)/.test(z));
    pruef(!php.length, `Keine PHP-Fehler ${php.join(' | ')}`);
  } catch (e) {
    schlecht++;
    console.log('FEHLER', e.message, protokoll.slice(-600));
  } finally {
    await browser.close();
    kinder.forEach((k) => k.kill());
    fs.rmSync(ordner, { recursive: true, force: true });
  }
  console.log(schlecht ? `\n${schlecht} Prüfungen fehlgeschlagen.` : '\nOnline-Speicher bestanden.');
  process.exit(schlecht ? 1 : 0);
})();
