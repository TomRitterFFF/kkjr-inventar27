/* Verlauf mit eigenen Einträgen, Auffüllen und Verbrauch */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import { pruefen } from '../../importieren/sicherung.ts';
import * as S from '../../kern/schluessel.ts';
import { anmelden, APP, auftrag, einrichten, ruf, TABLET, TEAM, type Geraet, type Server } from './hilfe.ts';

let php: Server; let team: Geraet; let tablet: Geraet; let schloss: string;
const tu = (g: Geraet, weg: string, d: object) => g.ruf(weg, { auftrag: auftrag(), ...d });
const verwaltung = async () => (await team.ruf('GET v1/verwaltung')).o;
const bestand = async () => (await team.ruf('GET v1/bestand')).o;
const leihen = async (gegenstand: number, menge: number) => { const nr = auftrag(); return tablet.ruf('POST v1/ausleihen', { auftrag: nr, positionen: [{ gegenstand, menge }], geheim: await S.verschliessen({ name: 'Kim' }, schloss, nr) }); };
beforeAll(async () => {
  php = await phpStarten({ port: 8809, app: APP, version: 'test' });
  ({ schloss } = await einrichten(php));
  [team, tablet] = await Promise.all([anmelden(php.adresse, TEAM, 'Laptop'), anmelden(php.adresse, TABLET, 'Tablet')]);
});
afterAll(() => { const p = php?.probleme(); php?.ende(); expect(p).toEqual([]); });

test('Verlauf: eigene Einträge nur verschlüsselt, Reparatur beim Abhaken, löschbar', async () => {
  const zu = auftrag(); const text = await S.verschliessen({ text: 'Kim hat das Kabel getauscht' }, schloss, zu); const g = (await tu(team, 'POST v1/gegenstaende', { name: 'Lampe', code: 'neu' })).o.gegenstand; const ziele = [{ art: 'gegenstand', id: g.id }];
  const lesen = async () => (await team.ruf(`GET v1/historie?art=gegenstand&id=${g.id}`)).o;
  expect((await tu(team, 'POST v1/notieren', { typ: 'notiz', ziele, geheim: 'offener Text' })).s).toBe(400); expect((await tu(team, 'POST v1/notieren', { typ: 'notiz', ziele })).s).toBe(400);
  expect((await tu(team, 'POST v1/notieren', { typ: 'quatsch', ziele, geheim: text })).o.art).toBe('typ'); expect((await tu(team, 'POST v1/notieren', { typ: 'notiz', ziele: [], geheim: text })).o.art).toBe('ziele'); expect((await tu(team, 'POST v1/notieren', { typ: 'notiz', ziele: [{ art: 'gegenstand', id: 99999 }], geheim: text })).s).toBe(404);
  expect((await tu(tablet, 'POST v1/notieren', { typ: 'notiz', ziele, geheim: text })).s).toBe(403);
  for (let i = 0; i < 2; i++) expect((await team.ruf('POST v1/notieren', { auftrag: zu, typ: 'repariert', ziele, geheim: text })).s).toBe(201); // zählt nur einmal
  const e = (await lesen()).eintraege; expect(e).toMatchObject([{ typ: 'repariert', zu, geheim: text }]); expect((await verwaltung()).eintraege.some((x: any) => x.art === 'verlauf')).toBe(false);
  // Schaden melden und abhaken
  const a = await leihen(g.id, 1); const p = (await verwaltung()).ausleihen.find((x: any) => x.id === a.o.vorgang).positionen[0].id;
  const n1 = auftrag(); expect((await tablet.ruf('POST v1/rueckgaben', { auftrag: n1, positionen: [{ position: p, menge: 1 }], kaputt: true, gemeldet: [{ gegenstand: g.id, kaputt: true, fehlt: false }], geheim: await S.verschliessen({ name: 'Kim', meldung_details: 'Lampe: kaputt – flackert' }, schloss, n1) })).s).toBe(201);
  const m = (await lesen()).meldungen; expect(m).toMatchObject([{ status: 'meldung_offen' }]);
  const n2 = auftrag(); expect((await team.ruf('POST v1/erledigt', { auftrag: n2, art: 'meldung', id: m[0].id, offen: false, ziele, geheim: await S.verschliessen({ text: 'neue Birne' }, schloss, n2) })).s).toBe(200);
  const jetzt = await lesen(); expect(jetzt.meldungen[0].status).toBe('abgeschlossen'); expect(jetzt.eintraege.map((x: any) => [x.typ, x.zu])).toEqual([['repariert', n2], ['repariert', zu]]);
  expect((await tu(team, 'POST v1/loeschen', { art: 'verlauf', id: e[0].id, fassung: 9 })).s).toBe(409); expect((await tu(team, 'POST v1/loeschen', { art: 'verlauf', id: e[0].id, fassung: e[0].fassung })).s).toBe(200); expect((await lesen()).eintraege).toHaveLength(1);
});
test('Auffüllen zählt dazu, Verbrauch kommt aus Rückgaben und Inventur', async () => {
  const g = (await tu(team, 'POST v1/gegenstaende', { name: 'Klebeband', code: 'neu', gesamtzahl: 10, mehr: { verbrauch: true } })).o.gegenstand; const nr = auftrag(); const da = async () => (await bestand()).gegenstaende.find((x: any) => x.id === g.id);
  for (let i = 0; i < 2; i++) expect((await team.ruf('POST v1/auffuellen', { auftrag: nr, gegenstaende: [{ id: g.id, dazu: 5 }] })).o.gegenstaende).toEqual([{ id: g.id, gesamtzahl: 15 }]); // derselbe Auftrag nur einmal
  expect((await da()).gesamtzahl).toBe(15); for (const dazu of [0, -3, '4', null]) expect((await tu(team, 'POST v1/auffuellen', { gegenstaende: [{ id: g.id, dazu }] })).s).toBe(400); expect((await tu(team, 'POST v1/auffuellen', { gegenstaende: [] })).s).toBe(400);
  const a = await leihen(g.id, 4); const p = (await verwaltung()).ausleihen.find((x: any) => x.id === a.o.vorgang).positionen[0].id;
  expect((await tu(tablet, 'POST v1/rueckgaben', { positionen: [{ position: p, menge: 1, verbraucht: 3 }] })).s).toBe(201);
  let x = await da(); expect(x.gesamtzahl).toBe(12); expect((await tu(team, `PUT v1/gegenstaende/${g.id}`, { fassung: x.fassung, gesamtzahl: 10, gezaehlt: true })).s).toBe(200);
  x = await da(); await tu(team, `PUT v1/gegenstaende/${g.id}`, { fassung: x.fassung, gesamtzahl: 2 }); // eine Berichtigung ist kein Verbrauch
  expect((await team.ruf('GET v1/verbrauch')).o.verbrauch.find((y: any) => y.id === g.id)).toMatchObject({ menge: 5, mal: 2 }); expect((await tablet.ruf('GET v1/verbrauch')).s).toBe(403);
  expect((await team.ruf(`GET v1/historie?art=gegenstand&id=${g.id}`)).o.historie.map((h: any) => h.was)).toEqual(['Anzahl geändert: 10 → 2', 'Gezählt: 12 → 10', 'Aufgefüllt: 10 → 15', 'Angelegt']);
});
test('Die Einträge gehören zur Sicherung und bleiben darin verschlüsselt', async () => {
  const k = await pruefen((await tablet.ruf('GET v1/sicherung')).o, tablet.schluessel!); expect(JSON.stringify(k)).not.toContain('neue Birne');
  const e = k.zeilen.filter(([t, z]) => t === 'eintraege' && z.art === 'verlauf' && !z.geloescht).map(([, z]) => z); expect(e).toHaveLength(1); expect(await S.oeffnen(e[0]!.geheim as string, tablet.schluessel!, e[0]!.zu as string)).toEqual({ text: 'neue Birne' });
});
test('Lange Texte kommen ganz an oder gar nicht, nie abgeschnitten', async () => {
  const g = (await tu(team, 'POST v1/gegenstaende', { name: 'Zelt', code: 'neu' })).o.gegenstand; const text = 'ä'.repeat(12000); const nr = auftrag(); const ziele = [{ art: 'gegenstand', id: g.id }];
  expect((await team.ruf('POST v1/notieren', { auftrag: nr, typ: 'notiz', ziele, geheim: await S.verschliessen({ text }, schloss, nr) })).s).toBe(201);
  const e = (await team.ruf(`GET v1/historie?art=gegenstand&id=${g.id}`)).o.eintraege[0]; expect(await S.oeffnen(e.geheim, tablet.schluessel!, e.zu)).toEqual({ text });
  expect((await tu(team, 'POST v1/notieren', { typ: 'notiz', ziele, geheim: await S.verschliessen({ text: 'x'.repeat(120000) }, schloss, auftrag()) })).o.art).toBe('zu_lang');
});
test('Jede Adresse der Schnittstelle verlangt eine Anmeldung und die richtige Rolle', async () => {
  const wege = [...readFileSync(new URL('../programm/Schnittstelle.php', import.meta.url), 'utf8').matchAll(/case '((?:GET|POST|PUT) v1\/[^']+)':([\s\S]*?)(?=\n\s*(?:case|\/\/|\}))/g)].map((m) => ({ weg: m[1]!, ab: /ich\('(\w+)'\)/.exec(m[2]!)?.[1] ?? 'alle' }));
  expect(wege.length).toBeGreaterThan(60); expect(wege.filter((w) => w.ab === 'alle').map((w) => w.weg)).toEqual(['GET v1/katalog', 'POST v1/reservierungen', 'POST v1/reservierung', 'POST v1/reservierung-absagen', 'GET v1/fotos/*']);
  for (const { weg, ab } of wege.filter((w) => w.ab !== 'alle')) {
    const p = weg.replace('*', weg.includes('uebernahme') ? 'a'.repeat(64) : '1'); const d = p.startsWith('GET') ? undefined : {};
    expect((await ruf(php.adresse, p, d)).s, `${weg} ohne Anmeldung`).toBe(401);
    if (ab !== 'tablet') expect((await tablet.ruf(p, d)).s, `${weg} mit Tablet`).toBe(403); if (ab === 'leitung') expect((await team.ruf(p, d)).s, `${weg} mit Team`).toBe(403);
  }
});
