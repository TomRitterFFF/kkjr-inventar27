/* Paket K auf dem Server: Etiketten vom Laptop ans Tablet, Einstellungen des Druckers */
import { afterAll, beforeAll, expect, test } from 'vitest';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import { anmelden, APP, auftrag, einrichten, TABLET, TEAM, type Geraet, type Server } from './hilfe.ts';

let php: Server; let team: Geraet; let tablet: Geraet; let box: number; let ball: number;
const tu = (g: Geraet, weg: string, d: object) => g.ruf(weg, { auftrag: auftrag(), ...d });
const wartend = async (seit = '') => (await tablet.ruf(`GET v1/bestand?seit=${encodeURIComponent(seit)}`)).o.eintraege.filter((e: any) => e.art === 'druckauftrag');
beforeAll(async () => {
  php = await phpStarten({ port: 8823, app: APP, version: 'test' }); await einrichten(php); [team, tablet] = await Promise.all([anmelden(php.adresse, TEAM, 'Laptop'), anmelden(php.adresse, TABLET, 'Tablet')]);
  box = (await tu(team, 'POST v1/boxen', { name: 'Spielekiste', code: 'neu' })).o.box.id; ball = (await tu(team, 'POST v1/gegenstaende', { name: 'Fußball', gesamtzahl: 4, box })).o.gegenstand.id;
});
afterAll(() => { const p = php?.probleme(); php?.ende(); expect(p).toEqual([]); });
const AUFTRAG = () => ({ format: 'niimbot-50x30', kopfzeile: 'Eigentum', praefix: 'Gefördert durch:', name: true, je: 2, stuecke: [{ key: `b${box}`, titel: 'Spielekiste', code: 'BOX-0001', inhalt: '4 × Fußball' }, { key: `g${ball}`, titel: 'Fußball', code: 'ART-0001' }, { key: 'R:A:1', titel: 'Regal A', code: 'P-A-1' }] });

test('Der Laptop schickt, das Tablet meldet Stück für Stück fertig, auch ohne PIN', async () => {
  const nr = auftrag(); const a = await team.ruf('POST v1/druckauftraege', { auftrag: nr, ...AUFTRAG() }); expect(a.s, JSON.stringify(a.o)).toBe(201); expect((await team.ruf('POST v1/druckauftraege', { auftrag: nr, ...AUFTRAG() })).o.id).toBe(a.o.id); // zweimal geschickt zählt einmal
  const l = await wartend(); expect(l.length).toBe(1); expect(JSON.parse(l[0].inhalt)).toMatchObject({ je: 2, format: 'niimbot-50x30', stuecke: [{ key: `b${box}`, inhalt: '4 × Fußball' }, {}, {}] });
  const stand = (await tablet.ruf('GET v1/bestand?seit=')).o.stand;
  expect((await tu(tablet, 'POST v1/gedruckt', { id: a.o.id, stuecke: [`b${box}`] })).s).toBe(200); const rest = await wartend(stand); expect(JSON.parse(rest[0].inhalt).stuecke.map((s: any) => s.key)).toEqual([`g${ball}`, 'R:A:1']);
  const v = (await team.ruf('GET v1/verwaltung')).o; expect(JSON.parse(v.boxen.find((x: any) => x.id === box).mehr).etikett_am).toMatch(/^20/); expect(JSON.parse(v.gegenstaende.find((x: any) => x.id === ball).mehr).etikett_am).toBeUndefined(); expect(v.eintraege.some((e: any) => e.art === 'druckauftrag')).toBe(false);
  await tu(tablet, 'POST v1/gedruckt', { id: a.o.id, stuecke: [`g${ball}`, 'R:A:1'], verworfen: true }); expect(await wartend()).toEqual([]); expect((await wartend(stand))[0].geloescht).toBe(true);
  expect(JSON.parse((await team.ruf('GET v1/verwaltung')).o.gegenstaende.find((x: any) => x.id === ball).mehr).etikett_am).toBeUndefined(); // verworfen ist nicht gedruckt
  expect((await tu(tablet, 'POST v1/gedruckt', { id: a.o.id, stuecke: ['x'] })).s).toBe(200); // schon weg, kein Fehler
});
test('Schicken darf nur das Team, und nur was lesbar ist', async () => {
  expect((await tu(tablet, 'POST v1/druckauftraege', AUFTRAG())).s).toBe(403);
  for (const d of [{ stuecke: [] }, { stuecke: [{ key: 'b1' }] }, { stuecke: [{ key: 'b1', code: 'X', person: 'Max' }] }, { je: 50, stuecke: Array.from({ length: 11 }, (_, i) => ({ key: `g${i}`, code: 'X' })) }]) expect((await tu(team, 'POST v1/druckauftraege', { ...AUFTRAG(), ...d })).s).toBe(400);
  for (let i = 0; i < 20; i++) expect((await tu(team, 'POST v1/druckauftraege', AUFTRAG())).s).toBe(201); expect((await tu(team, 'POST v1/druckauftraege', AUFTRAG())).s).toBe(409);
});
test('Einstellungen des Druckers: Grenzen, und das Tablet bekommt sie', async () => {
  for (const inhalt of [{ dichte: 6 }, { dichte: 0 }, { versatz: 49 }, { richtung: 'oben' }, { geheimnis: 'x' }]) expect((await tu(team, 'PUT v1/einstellungen', { name: 'niimbot', fassung: 0, inhalt })).s, JSON.stringify(inhalt)).toBe(400);
  const inhalt = { dichte: 5, richtung: 'auto', verfahren: 'auto', art: 1, versatz: -8, autoFern: true }; const stand = (await tablet.ruf('GET v1/bestand?seit=')).o.stand;
  expect((await tu(team, 'PUT v1/einstellungen', { name: 'niimbot', fassung: 0, inhalt })).s).toBe(200); expect(JSON.parse((await tablet.ruf(`GET v1/bestand?seit=${encodeURIComponent(stand)}`)).o.niimbot)).toEqual(inhalt);
});
