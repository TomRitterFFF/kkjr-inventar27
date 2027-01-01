/* Paket J auf dem Server: Rohdaten für die Auswertung, Monatsstände, Mails bei Ausleihe und Rückgabe, Wochenbericht, Protokoll, Vorschau */
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import * as S from '../../kern/schluessel.ts';
import { anmelden, APP, auftrag, einrichten, TABLET, TEAM, type Geraet, type Server } from './hilfe.ts';

const mails = path.join(mkdtempSync(path.join(os.tmpdir(), 'verleih-mails-')), 'mails.txt'); const AN = 'team@example.org';
let php: Server; let leitung: Geraet; let team: Geraet; let tablet: Geraet; let schloss: string;
const tu = (g: Geraet, weg: string, d: object) => g.ruf(weg, { auftrag: auftrag(), ...d });
/** Alle Mails seit dem letzten Mal. Sieht gleichzeitig nach, ob etwas Persönliches darin steht */
const neueMails = async () => { writeFileSync(mails, ''); await tablet.ruf('POST v1/melden', { version: 'x' }); const t = existsSync(mails) ? readFileSync(mails, 'utf8') : ''; expect(t).not.toMatch(/Muster|gerissen|Club 7/); return t.split(/^(?=To: )/m).filter((x) => x.startsWith('To: ')); };
const db = <T>(art: string, was: (d: DatabaseSync) => T): T => { const d = new DatabaseSync(path.join(php.daten, readdirSync(php.daten).find((x) => x.startsWith(`${art}-`) && x.endsWith('.sqlite'))!)); try { return was(d); } finally { d.close(); } };
const tag = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }); };
const merk = (aendern: (x: any) => void) => db('zugang', (d) => { const name = (d.prepare("SELECT name FROM merker WHERE name LIKE 'post_%' AND wert LIKE '%\"reihe\"%'").get() as any).name; const x = JSON.parse((d.prepare('SELECT wert FROM merker WHERE name = ?').get(name) as any).wert); aendern(x); d.prepare('UPDATE merker SET wert = ? WHERE name = ?').run(JSON.stringify(x), name); });
const ausleihen = async (positionen: object[], mehr: object = {}) => { const nr = auftrag(); const r = await tablet.ruf('POST v1/ausleihen', { auftrag: nr, positionen, geheim: await S.verschliessen({ name: 'Max Muster – Club 7' }, schloss, nr), ...mehr }); expect(r.s).toBe(201); return r.o; };
const zurueck = async (positionen: object[], meldung = false) => { const nr = auftrag(); const r = await tablet.ruf('POST v1/rueckgaben', { auftrag: nr, positionen, ...(meldung ? { kaputt: true, geheim: await S.verschliessen({ name: 'Max Muster', meldung_details: 'Fell gerissen' }, schloss, nr) } : {}) }); expect(r.s, JSON.stringify(r.o)).toBe(201); return r.o; };
const einstellen = (was: string[], zeit = 0) => leitung.ruf('POST v1/benachrichtigung', { an: [AN], was, zeit });
let box: number; let ball: number; let dose: number;

beforeAll(async () => {
  php = await phpStarten({ port: 8821, app: APP, version: 'test', mails }); ({ leitung, schloss } = await einrichten(php));
  [team, tablet] = await Promise.all([anmelden(php.adresse, TEAM, 'Laptop'), anmelden(php.adresse, TABLET, 'Tablet')]);
  box = (await tu(team, 'POST v1/boxen', { name: 'Spielekiste', code: 'neu' })).o.box.id; ball = (await tu(team, 'POST v1/gegenstaende', { name: 'Fußball', gesamtzahl: 4, box })).o.gegenstand.id;
  dose = (await tu(team, 'POST v1/gegenstaende', { name: 'Rote Dose', gesamtzahl: 6, mehr: { art: 'spray', verbrauch: true, farbe: { marke: 'montana', linie: 'Gold', code: 'R1', name: 'Rot', hex: '#e53935' } } })).o.gegenstand.id;
});
afterAll(() => { const p = php?.probleme(); php?.ende(); expect(p).toEqual([]); });

test('Uhrzeit: nur volle Stunden, ohne Angabe bleibt sie, am Anfang 7 Uhr', async () => {
  expect((await leitung.ruf('GET v1/benachrichtigung')).o).toEqual({ an: [], was: [], zeit: 7, mitglieder: [], protokoll: [] });
  for (const zeit of [24, -1, 7.5, '8', null].slice(0, 4)) expect((await leitung.ruf('POST v1/benachrichtigung', { an: [AN], was: [], zeit })).s).toBe(400);
  expect((await einstellen([], 9)).o.zeit).toBe(9); expect((await leitung.ruf('POST v1/benachrichtigung', { an: [AN], was: [] })).o.zeit).toBe(9);
});
test('Mail bei jeder Ausleihe und Rückgabe: Nummer, Tage und Gegenstände, aber kein Name', async () => {
  await ausleihen([{ gegenstand: ball, menge: 1 }]); await einstellen(['ausleihe', 'rueckgabe']); expect(await neueMails()).toEqual([]); // was vorher war, kommt nicht
  const a = await ausleihen([{ gegenstand: ball, menge: 3 }, { gegenstand: dose, menge: 3 }], { rueckgabeGeplant: tag(3), boxen: [box] }); const [m, ...rest] = await neueMails(); expect(rest).toEqual([]);
  expect(m).toContain(`To: ${AN}`); for (const t of [`Ausleihe Nr. ${a.vorgang}\n`, 'Zurück bis: ', 'Ganze Box: Spielekiste', '- 3 × Fußball', '- 3 × Rote Dose', 'keine Namen']) expect(m).toContain(t);
  expect(await neueMails()).toEqual([]);
  const p = (await team.ruf('GET v1/verwaltung')).o.ausleihen.find((x: any) => x.id === a.vorgang).positionen;
  await zurueck([{ position: p[0].id, menge: 1 }], true); const [r] = await neueMails(); for (const t of [`Zu Ausleihe: Nr. ${a.vorgang}`, 'Zurück: 1 Stück', 'Dabei wurde etwas gemeldet', '- 1 × Fußball', 'Noch nicht zurück:\n- 2 × Fußball\n- 3 × Rote Dose']) expect(r).toContain(t);
  await zurueck([{ position: p[0].id, menge: 1 }]); await zurueck([{ position: p[0].id, menge: 1 }, { position: p[1].id, menge: 2, verbraucht: 1 }]); const zwei = await neueMails(); expect(zwei).toHaveLength(1); expect(zwei[0]).toContain('- 2 × Rote Dose, 1 aufgebraucht'); expect(zwei[0]).toContain('Damit ist alles zurück.');
});
test('Wochenbericht: montags, einmal, auch wenn am Montag kein Gerät an war', async () => {
  await einstellen(['woche']); expect(await neueMails()).toEqual([]);
  db('bestand', (d) => { d.exec(`UPDATE vorgaenge SET datum = '${tag(-3)} 10:00:00' WHERE id <= 2`); });
  merk((x) => { x.woche = '2020-01'; }); const [w, ...rest] = await neueMails(); expect(rest).toEqual([]); for (const t of ['2 Ausleihen mit 7 Stück', 'Fußball: 2-mal, 4 Stück', 'ist 1 Ausleihe offen', 'keine Namen']) expect(w).toContain(t); expect(await neueMails()).toEqual([]);
});
test('Protokoll ohne Adressen, Vorschau ohne Versand, beides nur für die Leitung', async () => {
  await einstellen(['ausleihe']); writeFileSync(mails, '');
  for (const art of ['meldung', 'wunsch', 'reservierung', 'ausleihe', 'rueckgabe', 'taeglich', 'woche']) { const v = await leitung.ruf(`GET v1/benachrichtigung-vorschau?art=${art}`); expect(v.s, art).toBe(200); expect(v.o.text.length, art).toBeGreaterThan(40); expect(JSON.stringify(v.o)).not.toMatch(/Muster|gerissen/); }
  expect(readFileSync(mails, 'utf8')).toBe(''); expect((await leitung.ruf('GET v1/benachrichtigung-vorschau?art=x')).s).toBe(400); expect((await team.ruf('GET v1/benachrichtigung-vorschau?art=woche')).s).toBe(403);
  const { protokoll } = (await leitung.ruf('GET v1/benachrichtigung')).o; expect(protokoll.map((x: any) => x.art)).toEqual(['woche', 'rueckgabe', 'rueckgabe', 'ausleihe']); expect(protokoll[1].betreff).toMatch(/2 neue Rückgaben$/); expect(protokoll.every((x: any) => x.ok === true && x.zeit)).toBe(true); expect(JSON.stringify(protokoll)).not.toContain('@');
});
test('Rohdaten der Auswertung: berührte Ausleihen, Rückgabetage, Farben, Verbrauch, Namen nur verschlüsselt', async () => {
  const d = (await team.ruf(`GET v1/nutzung?von=${tag(0)}&bis=${tag(0)}`)).o; expect(d.ausleihen).toHaveLength(2); // die offene und die, die heute zurückkam
  expect(d.ausleihen[1]).toMatchObject({ datum: tag(-3), offen: false, geplant: tag(3), boxen: [box], positionen: [{ gegenstand: ball, menge: 3, offen: 0, zurueck: [[tag(0), 1], [tag(0), 1], [tag(0), 1]] }, { gegenstand: dose, zurueck: [[tag(0), 3]] }] });
  expect(d.ausleihen[1].geheim).toMatch(/^.{40,}$/); expect(JSON.stringify(d)).not.toContain('Muster'); expect(d.farben[dose]).toMatchObject({ code: 'R1', hex: '#e53935' }); expect(d.verbrauch).toEqual([{ gegenstand: dose, name: 'Rote Dose', menge: 1, am: tag(0) }]);
  expect((await team.ruf('GET v1/nutzung?von=2020-01-01&bis=2020-12-31')).o.ausleihen).toEqual([]); expect((await tablet.ruf('GET v1/nutzung')).s).toBe(403);
  expect((await team.ruf(`GET v1/namen?vor=${tag(0)}`)).o.namen).toHaveLength(2); expect((await team.ruf(`GET v1/namen?vor=${tag(-3)}`)).o.namen).toEqual([]); expect((await tablet.ruf(`GET v1/namen?vor=${tag(0)}`)).s).toBe(403); expect((await tablet.ruf('GET v1/namen')).s).toBe(200);
});
test('Gelöschte Dosen behalten ihre Farbe, auch in Ausleihen aus der früheren App', async () => {
  db('bestand', (d) => { d.exec(`UPDATE positionen SET gegenstand = NULL, mehr = '{"merkmal":{"art":"spray","code":"B1","hex":"#1e63d6"}}' WHERE vorgang = 2 AND gegenstand = ${dose}; UPDATE positionen SET gegenstand = NULL WHERE vorgang != 2 AND gegenstand = ${dose}`); });
  const d = (await team.ruf('GET v1/nutzung')).o; expect(d.ausleihen[1].positionen[1]).toMatchObject({ gegenstand: null, farbe: { code: 'B1', hex: '#1e63d6' } }); expect(d.verbrauch[0]).toMatchObject({ gegenstand: null, farbe: { code: 'B1' } });
});
test('Monatsstand: einmal im Monat, alte Stände bleiben', async () => {
  const jetzt = tag(0).slice(0, 7); db('bestand', (d) => { d.exec(`INSERT INTO einstellungen (name, inhalt, stand) VALUES ('statistik:2026-11', '{"zeit":"x","je":{"spray":{"eintraege":3,"stueck":9}},"familien":{"rot":9}}', 1)`); });
  await tablet.ruf('POST v1/melden', { version: 'x' }); const { staende } = (await team.ruf('GET v1/nutzung')).o; expect(staende.map((x: any) => x.monat)).toEqual(['2026-11', jetzt].sort()); expect(staende.find((x: any) => x.monat === '2026-11').familien).toEqual({ rot: 9 });
  expect(staende.find((x: any) => x.monat === jetzt)).toMatchObject({ je: { ausstattung: { eintraege: 1, stueck: 4 }, spray: { eintraege: 1 } }, familien: { rot: 6 } }); // vom Anfang, obwohl jetzt nur noch 5 da sind
});
