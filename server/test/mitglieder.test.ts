/* Paket L: Mails an Mitglieder. Die Adresse darf nach Versand, Fehlschlag oder Rückgabe nirgends mehr stehen */
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import * as S from '../../kern/schluessel.ts';
import { anmelden, APP, auftrag, einrichten, TABLET, TEAM, type Geraet, type Server } from './hilfe.ts';

const mails = path.join(mkdtempSync(path.join(os.tmpdir(), 'verleih-mails-')), 'mails.txt'); const AN = 'kim.beispiel@example.org';
let php: Server; let leitung: Geraet; let team: Geraet; let tablet: Geraet; let schloss: string; let ball: number;
const tu = (g: Geraet, weg: string, d: object) => g.ruf(weg, { auftrag: auftrag(), ...d });
const tag = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }); };
const text = () => (existsSync(mails) ? readFileSync(mails, 'utf8') : ''); const leeren = () => writeFileSync(mails, '');
const db = <T>(art: string, was: (d: DatabaseSync) => T): T => { const d = new DatabaseSync(path.join(php.daten, readdirSync(php.daten).find((x) => x.startsWith(`${art}-`) && x.endsWith('.sqlite'))!)); try { return was(d); } finally { d.close(); } };
/** In welchen Dateien auf dem Server steht die Adresse? Auch Gelöschtes zählt, solange es nicht überschrieben ist */
const fundorte = (o = php.daten): string[] => readdirSync(o).flatMap((x) => { const p = path.join(o, x); return statSync(p).isDirectory() ? fundorte(p) : readFileSync(p).includes(AN) ? [x.replace(/-.*/, '')] : []; });
const leihen = async (bis: string | null) => { const nr = auftrag(); const r = await tablet.ruf('POST v1/ausleihen', { auftrag: nr, positionen: [{ gegenstand: ball, menge: 1 }], ...(bis ? { rueckgabeGeplant: bis } : {}), geheim: await S.verschliessen({ name: 'Kim Muster' }, schloss, nr) }); expect(r.s, JSON.stringify(r.o)).toBe(201); return { nr, id: db('bestand', (d) => (d.prepare('SELECT id FROM vorgaenge WHERE auftrag = ?').get(nr) as any).id as number) }; };
/** Der Test darf nicht davon abhängen, wann er läuft. Deshalb stellt er in seiner eigenen Kopie des Servers ein, wann Mails rausgehen */
const uhrzeiten = (ab: number, bis: number) => { const p = path.join(php.ordner, 'programm', readdirSync(path.join(php.ordner, 'programm'))[0]!, 'Mitglieder.php'); const t = readFileSync(p, 'utf8').replace(/AB_UHR = \d+/, `AB_UHR = ${ab}`).replace(/BIS_UHR = \d+/, `BIS_UHR = ${bis}`); expect(t).toContain(`BIS_UHR = ${bis};`); writeFileSync(p, t); };
const melden = () => tablet.ruf('POST v1/melden', { version: 'x' });
const an = (mitglieder: string[]) => leitung.ruf('POST v1/benachrichtigung', { an: [], was: [], zeit: 7, mitglieder });

beforeAll(async () => {
  php = await phpStarten({ port: 8824, app: APP, version: 'test', mails, frisch: true }); ({ leitung, schloss } = await einrichten(php)); [team, tablet] = await Promise.all([anmelden(php.adresse, TEAM, 'Laptop'), anmelden(php.adresse, TABLET, 'Tablet')]);
  ball = (await tu(team, 'POST v1/gegenstaende', { name: 'Fußball', gesamtzahl: 40 })).o.gegenstand.id; await tu(team, 'POST v1/gegenstaende', { name: 'Nur fürs Team', gesamtzahl: 1, unterwegs: false });
});
afterAll(() => { const p = php?.probleme(); php?.ende(); expect(p).toEqual([]); });

test('Ausgeschaltet geht nichts, und das Tablet erfährt, was eingeschaltet ist', async () => {
  const { nr } = await leihen(tag(5)); expect((await tu(tablet, 'POST v1/erinnerung', { ausleihe: nr, an: AN })).s).toBe(403); expect((await tu(tablet, 'POST v1/katalogmail', { an: AN })).s).toBe(403);
  expect((await tablet.ruf('GET v1/bestand?seit=')).o.mails).toEqual([]); await an(['erinnerung', 'katalog', 'quatsch']); const b = (await tablet.ruf('GET v1/bestand?seit=')).o; expect(b.mails).toEqual(['erinnerung', 'katalog']); expect((await tablet.ruf(`GET v1/bestand?seit=${encodeURIComponent(b.stand)}`)).o.mails).toEqual(['erinnerung', 'katalog']);
  await leitung.ruf('POST v1/benachrichtigung', { an: [], was: [], zeit: 7 }); expect((await leitung.ruf('GET v1/benachrichtigung')).o.mitglieder).toEqual(['erinnerung', 'katalog']); // eine ältere App schaltet nichts ab
});
test('Erinnerung: Adresse nur in der eigenen Datei, bei Rückgabe sofort überall weg', async () => {
  const { nr } = await leihen(tag(5)); const d = { auftrag: auftrag(), ausleihe: nr, an: AN };
  for (const falsch of ['kim', 'kim@', `${AN}\nBcc: x@example.org`, `${AN},x@example.org`]) expect((await tu(tablet, 'POST v1/erinnerung', { ausleihe: nr, an: falsch })).s).toBe(400);
  expect((await tablet.ruf('POST v1/erinnerung', d)).s).toBe(201); expect((await tablet.ruf('POST v1/erinnerung', d)).s).toBe(201); expect(db('erinnerungen', (x) => (x.prepare('SELECT COUNT(*) AS n FROM erinnerungen').get() as any).n)).toBe(1);
  leeren(); await melden(); expect(text()).toBe(''); await team.ruf('GET v1/verwaltung'); expect(fundorte()).toEqual(['erinnerungen']);
  const kopie = await tablet.ruf('GET v1/sicherung'); expect(JSON.stringify(kopie.o)).not.toContain(AN); expect(JSON.stringify((await leitung.ruf('GET v1/benachrichtigung')).o)).not.toContain(AN);
  const p = db('bestand', (x) => (x.prepare('SELECT p.id FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang WHERE v.auftrag = ?').get(nr) as any).id); expect((await tablet.ruf('POST v1/rueckgaben', { auftrag: auftrag(), positionen: [{ position: p, menge: 1 }] })).s).toBe(201);
  expect(fundorte()).toEqual([]); await melden(); expect(text()).toBe('');
});
test('Einen Tag vorher kommt genau eine Mail, ohne Namen, und die Adresse ist weg', async () => {
  const { nr, id } = await leihen(tag(1)); expect((await tu(tablet, 'POST v1/erinnerung', { ausleihe: nr, an: AN })).s).toBe(201); leeren();
  uhrzeiten(24, 24); await melden(); expect(text()).toBe(''); expect(fundorte()).toEqual(['erinnerungen']); // nachts
  uhrzeiten(0, 24); await Promise.all([melden(), melden(), melden()]);
  const t = text(); expect(t.match(/^To: /gm)).toHaveLength(1); expect(t).toContain(AN); expect(t).toContain(`Ausleihe Nr. ${id}`); expect(t).not.toMatch(/Muster|Fußball/); expect(fundorte()).toEqual([]);
  expect((await leitung.ruf('GET v1/benachrichtigung')).o.protokoll[0].art).toBe('erinnerung');
});
test('Nur für eine gerade gemachte Ausleihe mit Rückgabetag', async () => {
  const ohne = await leihen(null); const alt = await leihen(tag(5)); db('bestand', (x) => x.prepare("UPDATE vorgaenge SET datum = '2026-01-01 10:00:00' WHERE id = ?").run(alt.id));
  for (const nr of [ohne.nr, alt.nr, auftrag()]) expect((await tu(tablet, 'POST v1/erinnerung', { ausleihe: nr, an: AN })).s).toBe(409);
});
test('Katalog: kommt sofort, zählt einmal, ohne Verstecktes, und die Adresse wird nie gespeichert', async () => {
  leeren(); const d = { auftrag: auftrag(), an: AN }; expect((await tablet.ruf('POST v1/katalogmail', d)).s).toBe(201); expect((await tablet.ruf('POST v1/katalogmail', d)).s).toBe(201);
  const t = text(); expect(t.match(/^To: /gm)).toHaveLength(1); expect(t).toContain('- Fußball, 40 Stück'); expect(t).not.toContain('Nur fürs Team'); expect(fundorte()).toEqual([]);
  expect((await leitung.ruf('GET v1/benachrichtigung-vorschau?art=katalog')).o.text).toContain('Fußball'); expect((await leitung.ruf('GET v1/benachrichtigung-vorschau?art=erinnerung')).o.text).toContain('Ausleihe Nr.');
  let s = 201; for (let i = 0; i < 25 && s === 201; i++) s = (await tu(tablet, 'POST v1/katalogmail', { an: AN })).s; expect(s).toBe(429);
});
