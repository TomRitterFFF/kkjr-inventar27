/*
 * KKJR Inventar – Selbsttest für Linux und Cloud-Sitzungen (ohne PowerShell)
 *
 * Macht dasselbe wie Selbsttest.cmd / selbsttest.ps1: Testserver starten, Chromium ohne Fenster mit leerem
 * Testprofil, dann die Prüfschritte aus selbsttest.js der Reihe nach. Bricht beim ersten Fehler ab (Rückgabewert 1).
 *
 * Die Reihenfolge der Schritte steht nur in selbsttest.ps1 und wird von dort gelesen. Neue Schritte also wie gewohnt
 * in selbsttest.js und selbsttest.ps1 eintragen, hier ist nichts zu tun.
 *
 * Aufruf:  node werkzeuge/selbsttest-linux.js
 * Braucht Node.js und Playwright mit Chromium (in Claude-Cloud-Sitzungen vorinstalliert).
 * Anderer Browser:  CHROMIUM_PFAD=/pfad/zu/chromium node werkzeuge/selbsttest-linux.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const werkzeuge = __dirname;
const port = 3399;
const basis = `http://127.0.0.1:${port}`;
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const gruen = (t) => `\x1b[32m${t}\x1b[0m`;
const rot = (t) => `\x1b[31m${t}\x1b[0m`;

let playwright;
try { playwright = require('playwright'); } catch {
  console.log(rot('Selbsttest: Playwright nicht gefunden (npm install -g playwright).'));
  process.exit(1);
}

/** Ablauf aus selbsttest.ps1 lesen: Lade-, Schritt- und Server-Stopp-Zeilen zwischen "Emulation" und "bestanden". */
function ablaufLesen() {
  const ps = fs.readFileSync(path.join(werkzeuge, 'selbsttest.ps1'), 'utf8');
  const start = ps.indexOf('Emulation.setDeviceMetricsOverride');
  const ende = ps.indexOf("'Selbsttest bestanden.'");
  if (start < 0 || ende < 0) throw new Error('Ablauf in selbsttest.ps1 nicht gefunden');
  const ablauf = [];
  for (const zeile of ps.slice(start, ende).split('\n')) {
    const re = /Lade '([^']*)'|Schritt '((?:[^']|'')*)' '([^']+)'|Server-Stopp/g;
    let m;
    while ((m = re.exec(zeile))) {
      if (m[1] !== undefined) ablauf.push({ art: 'lade', pfad: m[1] });
      else if (m[3]) ablauf.push({ art: 'schritt', titel: m[2].replace(/''/g, "'"), name: m[3] });
      else ablauf.push({ art: 'stopp' });
    }
  }
  if (!ablauf.some((a) => a.art === 'schritt')) throw new Error('Keine Prüfschritte in selbsttest.ps1 gefunden');
  return ablauf;
}

async function main() {
  const ablauf = ablaufLesen();
  const testlib = fs.readFileSync(path.join(werkzeuge, 'selbsttest.js'), 'utf8');
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'kkjr-selbsttest-'));
  let server = null;
  let context = null;
  let ergebnis = 0;

  const serverStopp = () => { if (server && server.exitCode === null) server.kill('SIGKILL'); };

  console.log('');
  console.log('\x1b[36mSelbsttest Inventar (Linux)\x1b[0m');
  try {
    server = spawn(process.execPath, [path.join(werkzeuge, 'testserver.js'), String(port)], { stdio: 'ignore' });
    await warte(800);

    const optionen = { headless: true, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, args: ['--no-first-run', '--no-default-browser-check'] };
    if (process.env.CHROMIUM_PFAD) optionen.executablePath = process.env.CHROMIUM_PFAD;
    context = await playwright.chromium.launchPersistentContext(profil, optionen);
    const page = context.pages()[0] || await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.enable');
    // Tablet-Größe (10,1 Zoll quer: 1280×800 Punkte)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

    for (const s of ablauf) {
      if (s.art === 'stopp') { serverStopp(); continue; }
      if (s.art === 'lade') {
        await cdp.send('Page.navigate', { url: basis + s.pfad }).catch(() => {});
        await warte(2500);
        continue;
      }
      const js = `${testlib}\n(async () => { try { const info = await __T.${s.name}(); const f = __T.fehler(); return JSON.stringify(f.length ? { ok: false, info: f.join(' | ') } : { ok: true, info }); } catch (e) { return JSON.stringify({ ok: false, info: e.message + ' | ' + __T.fehler().join(' | ') }); } })()`;
      let r;
      try {
        const a = await cdp.send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
        if (a.exceptionDetails) r = { ok: false, info: (a.exceptionDetails.exception && a.exceptionDetails.exception.description) || a.exceptionDetails.text };
        else if (a.result.value == null) r = { ok: false, info: `Keine Antwort vom Browser: ${JSON.stringify(a)}` };
        else r = JSON.parse(a.result.value);
      } catch (e) { r = { ok: false, info: `Browser-Fehler: ${e.message}` }; }
      if (r.ok) console.log(gruen(`  OK    ${s.titel.padEnd(34)} ${r.info ?? ''}`));
      else { console.log(rot(`  FEHLER ${s.titel.padEnd(33)} ${r.info}`)); throw new Error(`Selbsttest fehlgeschlagen: ${s.titel}`); }
    }
    console.log('');
    console.log(gruen('Selbsttest bestanden.'));
  } catch (e) {
    console.log('');
    console.log(rot(e.message));
    ergebnis = 1;
  } finally {
    serverStopp();
    if (context) await context.close().catch(() => {});
    fs.rmSync(profil, { recursive: true, force: true });
  }
  process.exit(ergebnis);
}

main();
