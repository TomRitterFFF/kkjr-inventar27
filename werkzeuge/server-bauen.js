/*
 * Packt den Server so, wie er auf den Webspace kommt. Entwicklung, Tests und Veröffentlichen benutzen genau dieses Ergebnis.
 * Aufruf: node werkzeuge/server-bauen.js <Ordner> <Adresse des Servers ohne https://> <Adresse der App> [weitere App-Adressen …]
 */
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Fassung = Versionsnummer + Stand im Git: So liegt nie Neues unter einem alten Namen */
export function fassung() {
  const v = JSON.parse(readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version;
  try { return `${v}-${execFileSync('git', ['rev-parse', '--short=10', 'HEAD'], { cwd: wurzel, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()}`; } catch { return v; }
}

export function serverBauen(ziel, adresse, appAdressen, version = fassung()) {
  if (!/^[a-z0-9.-]+$/.test(adresse)) throw new Error(`Die Adresse des Servers stimmt nicht: „${adresse}“ (ohne https:// und ohne Schrägstrich)`);
  for (const a of appAdressen) if (!/^https?:\/\/[a-z0-9.:-]+$/.test(a)) throw new Error(`Die Adresse der App stimmt nicht: „${a}“ (mit https://, ohne Schrägstrich am Ende)`);
  if (!appAdressen.length) throw new Error('Die Adresse der App fehlt.');
  const programm = path.join(ziel, 'programm', version);
  mkdirSync(programm, { recursive: true });
  cpSync(path.join(wurzel, 'server/programm'), programm, { recursive: true });
  for (const d of ['index.php', '.htaccess']) cpSync(path.join(wurzel, 'server', d), path.join(ziel, d));
  writeFileSync(path.join(programm, 'einstellungen.php'), `<?php\n// Beim Veröffentlichen erzeugt. Keine Passwörter\nreturn ['app_adressen' => [${appAdressen.map((a) => `'${a}'`).join(', ')}], 'adresse' => '${adresse}'];\n`);
  writeFileSync(path.join(ziel, 'aktuell.txt'), `${version}\n`);
  return version;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [ziel, adresse, ...apps] = process.argv.slice(2);
  if (!ziel || !adresse) { console.error('Aufruf: node werkzeuge/server-bauen.js <Ordner> <Server-Adresse> <App-Adresse …>'); process.exit(1); }
  console.log(`Server ${serverBauen(path.resolve(ziel), adresse, apps)} liegt in ${ziel}`);
}
