/* Inventur mit Fundort, Bericht für später und Mittelgeber für viele Einträge auf einmal */
import { afterAll, beforeAll, expect, test } from 'vitest';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import { anmelden, APP, auftrag, einrichten, TABLET, TEAM, type Geraet, type Server } from './hilfe.ts';

let php: Server; let team: Geraet; let tablet: Geraet;
const tu = (g: Geraet, weg: string, d: object) => g.ruf(weg, { auftrag: auftrag(), ...d });
const eintrag = async (id: number) => { const e = (await team.ruf('GET v1/verwaltung')).o.eintraege.find((x: any) => x.art !== 'mittelgeber' && x.id === id); return { ...e, ...JSON.parse(e.inhalt) }; };
const mehr = async (art: 'boxen' | 'gegenstaende', id: number) => { const x = (await team.ruf('GET v1/verwaltung')).o[art].find((y: any) => y.id === id); return { ...JSON.parse(x.mehr), fassung: x.fassung }; };
const ding = async (name: string, d: object = {}) => (await tu(team, 'POST v1/gegenstaende', { name, ...d })).o.gegenstand.id as number;
beforeAll(async () => {
  php = await phpStarten({ port: 8817, app: APP, version: 'test' }); await einrichten(php);
  [team, tablet] = await Promise.all([anmelden(php.adresse, TEAM, 'Laptop'), anmelden(php.adresse, TABLET, 'Tablet')]);
  const l = (await team.ruf('GET v1/verwaltung')).o.einstellungen.find((x: any) => x.name === 'lager');
  expect((await tu(team, 'PUT v1/einstellungen', { name: 'lager', fassung: l?.fassung ?? 0, inhalt: { regale: [{ id: 'K', name: 'Regal K', ebenen: 3 }], orte: [] } })).s).toBe(200);
});
afterAll(() => { const p = php?.probleme(); php?.ende(); expect(p).toEqual([]); });

test('Fundort: kommt zur Zahl dazu, auch nachträglich, und nur echte Plätze', async () => {
  const a = await ding('Ball', { platz: 'R:K:1', gesamtzahl: 3 }); const b = (await tu(team, 'POST v1/boxen', { name: 'Kiste', platz: 'R:K:1' })).o.box.id;
  const i = (await tu(team, 'POST v1/eintraege', { art: 'inventur', inhalt: { bereich: 'R:K:1', status: 'laeuft' } })).o.id; const z = (d: object) => tu(team, 'POST v1/zaehlen', { inventur: i, ...d });
  expect((await z({ gezaehlt: [{ id: a, menge: 3, vorher: null }] })).o.anders).toEqual([]);
  expect((await z({ gezaehlt: [{ id: a, menge: 3, vorher: 3, platz: 'R:K:2' }] })).o.anders).toEqual([]); expect((await eintrag(i)).gezaehlt).toEqual([{ id: a, menge: 3, platz: 'R:K:2' }]);
  await z({ gezaehlt: [{ id: a, menge: 2, vorher: 3 }] }); expect((await eintrag(i)).gezaehlt).toEqual([{ id: a, menge: 2, platz: 'R:K:2' }]); // ohne Platz bleibt der Fundort
  expect((await z({ gezaehlt: [{ id: a, menge: 9, vorher: 7, platz: 'R:K:3' }] })).o.anders).toEqual([{ id: a, menge: 2 }]); expect((await eintrag(i)).gezaehlt[0].platz).toBe('R:K:2'); // Widerspruch ändert nichts
  await z({ gezaehlt: [{ id: a, menge: 2, vorher: 2, platz: null }] }); expect((await eintrag(i)).gezaehlt).toEqual([{ id: a, menge: 2 }]);
  expect((await z({ boxen: [{ id: b, platz: 'R:K:3' }] })).s).toBe(200); expect((await z({ boxen: [{ id: b, platz: 'R:K:2' }] })).s).toBe(200); expect((await eintrag(i)).boxen).toEqual([{ id: b, platz: 'R:K:2' }]);
  for (const falsch of [{ gezaehlt: [{ id: a, menge: 2, vorher: 2, platz: 'R:K:9' }] }, { boxen: [{ id: b, platz: 'R:X:1' }] }, { boxen: [{ id: 9999, platz: 'R:K:1' }] }]) expect((await z(falsch)).s).toBe(404);
  for (const falsch of [{}, { boxen: [] }, { boxen: [{ id: b }] }, { boxen: 'x' }, { boxen: ['x'] }, { gezaehlt: [7] }]) expect((await z(falsch)).s).toBe(400);
  // Abschließen mit Bericht
  const bericht = [{ id: a, name: 'Ball', platz: 'Regal K · Ebene 1', fund: 'Regal K · Ebene 2', soll: 3, ist: 2 }]; const zu = async (inhalt: object) => tu(team, `PUT v1/eintraege/${i}`, { art: 'inventur', fassung: (await eintrag(i)).fassung, inhalt });
  expect((await zu({ bericht: [{ id: a, name: 'Ball', wer: 'Kim' }] })).s).toBe(400);
  expect((await zu({ status: 'abgeschlossen', ergebnis: { gezaehlt: 1, richtig: 0, woanders: 1, verliehen: 0, fehlt: 1 }, bericht })).s).toBe(200);
  const e = await eintrag(i); expect(e.ergebnis.woanders).toBe(1); expect(e.inhalt).not.toContain('bericht'); // die große Liste bleibt schlank
  expect((await team.ruf(`GET v1/inventurbericht?id=${i}`)).o.bericht).toEqual(bericht); expect((await tablet.ruf(`GET v1/inventurbericht?id=${i}`)).s).toBe(403); expect((await team.ruf('GET v1/inventurbericht?id=999')).s).toBe(404);
});
test('Ein langer Bericht passt durch', async () => {
  const i = (await tu(team, 'POST v1/eintraege', { art: 'inventur', inhalt: { bereich: 'alle', status: 'laeuft' } })).o.id; expect((await team.ruf(`GET v1/inventurbericht?id=${i}`)).o.bericht).toBeNull();
  const bericht = [...Array(2000)].map((_, n) => ({ id: n + 1, name: `Gegenstand mit einem ziemlich langen Namen, Nummer ${n}`, code: `ART-${n}`, platz: 'Box „Spielekiste für draußen“, Regal K · Ebene 1', fund: 'Regal K · Ebene 2', soll: 10, ist: 9, weg: 1 }));
  expect((await tu(team, `PUT v1/eintraege/${i}`, { art: 'inventur', fassung: 1, inhalt: { status: 'abgeschlossen', bericht } })).s).toBe(200); expect((await team.ruf(`GET v1/inventurbericht?id=${i}`)).o.bericht).toHaveLength(2000);
});
test('Öffentlicher Katalog: viele auf einmal an oder aus', async () => {
  const [a, b] = [await ding('Lampe'), await ding('Leiter')]; const mal = (d: object, wer = team) => tu(wer, 'POST v1/oeffentlich', d); const sicht = async (id: number) => (await team.ruf('GET v1/bestand')).o.gegenstaende.find((g: any) => g.id === id);
  expect((await mal({ gegenstaende: [a, b], oeffentlich: false })).o.anzahl).toBe(2); expect(await sicht(a)).toMatchObject({ unterwegs: false, fassung: 2 });
  expect((await mal({ gegenstaende: [a, b], oeffentlich: false })).o.anzahl).toBe(0); expect((await mal({ gegenstaende: [b], oeffentlich: true })).o.anzahl).toBe(1); expect((await sicht(b)).unterwegs).toBe(true);
  expect((await mal({ gegenstaende: [a, 99999], oeffentlich: true })).s).toBe(404); expect((await sicht(a)).unterwegs).toBe(false); // ganz oder gar nicht
  expect((await mal({ gegenstaende: [a], oeffentlich: 1 })).s).toBe(400); expect((await mal({ gegenstaende: [], oeffentlich: true })).s).toBe(400); expect((await mal({ gegenstaende: [a], oeffentlich: true }, tablet)).s).toBe(403);
});
test('Mittelgeber für viele auf einmal', async () => {
  const m = (await tu(team, 'POST v1/eintraege', { art: 'mittelgeber', inhalt: { name: 'Landkreis' } })).o.id; const [a, b] = [await ding('Zelt', { mehr: { preis: 5 } }), await ding('Plane')]; const k = (await tu(team, 'POST v1/boxen', { name: 'Zeltkiste' })).o.box.id;
  expect((await tu(team, 'POST v1/zuordnen', { mittelgeber: m, gegenstaende: [a, b], boxen: [k] })).o.anzahl).toBe(3);
  expect(await mehr('gegenstaende', a)).toEqual({ preis: 5, foerderer_id: m, fassung: 2 }); expect(await mehr('boxen', k)).toMatchObject({ foerderer_id: m });
  expect((await tu(team, 'POST v1/zuordnen', { mittelgeber: m, gegenstaende: [a] })).o.anzahl).toBe(0); expect((await mehr('gegenstaende', a)).fassung).toBe(2); // steht schon da
  expect((await team.ruf(`GET v1/historie?art=gegenstand&id=${a}`)).o.historie[0].was).toBe('Mittelgeber: Landkreis');
  expect((await tu(team, 'POST v1/zuordnen', { mittelgeber: null, gegenstaende: [a] })).o.anzahl).toBe(1); expect(await mehr('gegenstaende', a)).toEqual({ preis: 5, fassung: 3 });
  // Gibt es eines nicht, ändert sich gar nichts
  expect((await tu(team, 'POST v1/zuordnen', { mittelgeber: m, gegenstaende: [a, 99999] })).s).toBe(404); expect((await mehr('gegenstaende', a)).fassung).toBe(3);
  expect((await tu(team, 'POST v1/zuordnen', { mittelgeber: 999, gegenstaende: [a] })).s).toBe(404); expect((await tu(team, 'POST v1/zuordnen', { gegenstaende: [a] })).s).toBe(400); expect((await tu(team, 'POST v1/zuordnen', { mittelgeber: m })).s).toBe(400); expect((await tu(tablet, 'POST v1/zuordnen', { mittelgeber: m, gegenstaende: [a] })).s).toBe(403);
});
