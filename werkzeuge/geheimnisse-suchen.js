/*
 * Sucht vor jedem Veröffentlichen nach Dingen, die nie ins öffentliche Projekt gehören: Schlüssel, Passwörter, echte Sicherungen, Adressen von Menschen.
 * Aufruf: node werkzeuge/geheimnisse-suchen.js [weitere Ordner, zum Beispiel die fertig gebaute App]
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENDUNGEN = /\.(keystore|jks|p12|pfx|pem|key|sqlite|sqlite-\w+|db|env|bak|csv|zip)$|(^|\/)(\.env(\..+)?|EINRICHTUNGSCODE\.txt|SCHLUESSEL.*\.txt)$/i;
const MUSTER = [
  ['privater Schlüssel', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['GitHub-Schlüssel', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['Zugang zu einem Dienst', /\b(AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[abpr]-[0-9A-Za-z-]{10,}|sk-[A-Za-z0-9_-]{24,}|eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.)/],
  ['Adresse mit Passwort', /\b[a-z]{3,8}:\/\/[^\s/:@'"`${}]+:[^\s/@'"`${}]{4,}@/i],
  ['Passwort im Klartext', /\b(FTP_PASSWORT|LASTTEST_PASSWORT|SPIEGEL_CODE|CLOUDFLARE_API_TOKEN)\s*[:=]\s*["']?(?!\$|\?|…|process|passwort\b)[^\s"'$,;}]{6,}/],
  ['echte Sicherung', /"(euroboxen|vorgang_positionen)"\s*:\s*\[\s*\{/],
  ['verschlüsselter Name', /\bG1\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{120,}/],
  ['Mail-Adresse', /\b[a-z0-9._%+-]+@(?!example\.|beispiel\.|users\.noreply)[a-z0-9-]+(\.[a-z0-9-]+)*\.(de|com|net|org|eu|info)\b/i],
  ['Telefonnummer', /(\+49|\b0)[ ]?1[567]\d[ /-]?\d{3}[ ]?\d{4,5}\b/],
];
/** Erfundene Beispieldaten dürfen eine Sicherung enthalten, aber nur an dieser Stelle und nur ausdrücklich benannt */
const BEISPIEL = /^importieren\/muster\/muster-[a-z-]+\.json$/;

export function pruefen(name, inhalt) {
  const funde = [];
  if (ENDUNGEN.test(name)) funde.push(`${name}: diese Art Datei gehört nicht ins Projekt`);
  if (inhalt.length > 3e6) funde.push(`${name}: ungewöhnlich groß`);
  if (inhalt.includes(0)) return funde; // Bilder und Ähnliches
  inhalt.toString('utf8').split('\n').forEach((zeile, i) => {
    for (const [was, m] of MUSTER) if (m.test(zeile) && !(was === 'echte Sicherung' && BEISPIEL.test(name))) funde.push(`${name}:${i + 1}: ${was}`); // den Fund selbst nie ausgeben
  });
  return funde;
}
const alle = (o) => readdirSync(o, { recursive: true }).map((d) => path.join(o, String(d))).filter((d) => statSync(d).isFile());

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const wurzel = path.resolve(import.meta.dirname, '..');
  const dateien = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: wurzel }).toString().split('\0').filter(Boolean);
  const funde = [];
  let n = 0;
  const lesen = (name, ort) => { let d; try { d = readFileSync(ort); } catch { return; } n++; funde.push(...pruefen(name, d)); };
  for (const d of dateien) if (d !== 'package-lock.json') lesen(d, path.join(wurzel, d));
  for (const o of process.argv.slice(2)) for (const d of alle(path.resolve(o))) lesen(path.relative(wurzel, d), d);
  if (funde.length) { console.error(`Das darf so nicht veröffentlicht werden:\n${funde.join('\n')}`); process.exit(1); }
  console.log(`${n} Dateien geprüft: keine Geheimnisse gefunden.`);
}
