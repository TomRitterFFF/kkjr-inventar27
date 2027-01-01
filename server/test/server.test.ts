import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import { antworten, faelle } from '../../kern/faelle.ts';
import * as S from '../../kern/schluessel.ts';
import { anmelden, APP, auftrag, einrichten, LEITUNG, ruf, TABLET, TEAM, type Geraet, type Server } from './hilfe.ts';

let php: Server; let leitung: Geraet; let t1: Geraet; let t2: Geraet; let team: Geraet; let schloss: string;
const geheim = (nr: string, name = 'Jugendclub Muster') => S.verschliessen({ name }, schloss, nr);
const leihen = async (g: Geraet, positionen: unknown, mehr: object = {}) => { const nr = auftrag(); return g.ruf('POST v1/ausleihen', { auftrag: nr, positionen, geheim: await geheim(nr), ...mehr }); };
const neu = async (d: object) => (await team.ruf('POST v1/gegenstaende', { auftrag: auftrag(), code: 'neu', ...d })).o.gegenstand;
const holen = async (id: number) => (await team.ruf('GET v1/bestand')).o.gegenstaende.find((g: any) => g.id === id);

beforeAll(async () => {
  php = await phpStarten({ port: 8791, app: APP, version: 'test' });
  ({ leitung, schloss } = await einrichten(php));
  [t1, t2, team] = await Promise.all([anmelden(php.adresse, TABLET, 'Tablet Eingang'), anmelden(php.adresse, TABLET, 'Tablet Lager'), anmelden(php.adresse, TEAM, 'Laptop')]);
});
afterAll(() => { const p = php?.probleme(); php?.ende(); expect(p).toEqual([]); });

test('Server und Geräte beantworten alle gemeinsamen Prüffälle gleich', () => {
  const vomServer = JSON.parse(execFileSync(process.env.PHP || 'php', [path.join(import.meta.dirname, 'faelle.php')]).toString());
  const { naechsterCode, ...rest } = vomServer;
  expect(rest).toEqual(JSON.parse(JSON.stringify(antworten())));
  expect(naechsterCode).toEqual(faelle.naechsterCode.map((f) => ({ ergebnis: f.ergebnis })));
});

describe('Das letzte Stück', () => {
  test('Zwei Tablets buchen gleichzeitig: genau eines bekommt es (25 Runden)', async () => {
    for (let runde = 0; runde < 25; runde++) {
      const g = await neu({ name: `Beamer ${runde}`, gesamtzahl: 1 });
      const [a, b] = await Promise.all([leihen(t1, [{ gegenstand: g.id, menge: 1 }]), leihen(t2, [{ gegenstand: g.id, menge: 1 }])]);
      expect([a.s, b.s].sort()).toEqual([201, 409]);
      const verlierer = a.s === 409 ? a : b;
      expect(verlierer.o).toMatchObject({ art: 'nicht_frei', gegenstand: g.id, frei: 0, fehler: `„Beamer ${runde}“ ist leider nicht mehr frei.` });
      expect(await holen(g.id)).toMatchObject({ ausgeliehen: 1, frei: 0 });
    }
  });
  test('30 Anfragen auf 5 Stück: genau 5 gelingen', async () => {
    const g = await neu({ name: 'Frisbee', gesamtzahl: 5 });
    const r = await Promise.all(Array.from({ length: 30 }, (_, i) => leihen(i % 2 ? t1 : t2, [{ gegenstand: g.id, menge: 1 }])));
    expect(r.filter((x) => x.s === 201)).toHaveLength(5);
    expect(r.filter((x) => x.s === 409)).toHaveLength(25);
    expect(await holen(g.id)).toMatchObject({ ausgeliehen: 5, frei: 0 });
  });
});

describe('Buchen', () => {
  test('Ganz oder gar nicht: fehlt eines, wird nichts gebucht', async () => {
    const [a, b] = [await neu({ name: 'Ball', gesamtzahl: 3 }), await neu({ name: 'Netz', gesamtzahl: 1, status: 'defekt' })];
    expect(await leihen(t1, [{ gegenstand: a.id, menge: 2 }, { gegenstand: b.id, menge: 1 }])).toMatchObject({ s: 409, o: { art: 'nicht_ausleihbar' } });
    expect((await holen(a.id)).ausgeliehen).toBe(0);
  });
  test('Derselbe Auftrag zählt nur einmal, auch wenn er fünfmal gleichzeitig ankommt', async () => {
    const g = await neu({ name: 'Seil', gesamtzahl: 10 });
    const nr = auftrag();
    const d = { auftrag: nr, positionen: [{ gegenstand: g.id, menge: 2 }], geheim: await geheim(nr) };
    const r = await Promise.all(Array.from({ length: 5 }, () => t1.ruf('POST v1/ausleihen', d)));
    expect(r.map((x) => x.s)).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(r.map((x) => x.o.vorgang)).size).toBe(1);
    expect((await holen(g.id)).ausgeliehen).toBe(2);
    expect(await t1.ruf('POST v1/ausleihen', { ...d, positionen: [{ gegenstand: g.id, menge: 1 }] })).toMatchObject({ s: 409, o: { art: 'auftrag_vergeben' } });
    expect((await t2.ruf('POST v1/ausleihen', d)).s).toBe(409);
  });
  test('Ausgeliehen an Tablet 1, zurückgegeben an Tablet 2, in zwei Teilen; Name dort lesbar, auf dem Server nicht', async () => {
    const g = await neu({ name: 'Pavillon', gesamtzahl: 3 });
    const nr = auftrag();
    await t1.ruf('POST v1/ausleihen', { auftrag: nr, positionen: [{ gegenstand: g.id, menge: 3 }], geheim: await geheim(nr, 'Geheime Gruppe Zebra'), rueckgabeGeplant: '2099-01-31' });
    const offen = async () => (await t2.ruf('GET v1/ausleihen')).o.ausleihen.find((a: any) => a.auftrag === nr);
    const a = await offen();
    expect(await S.oeffnen(a.geheim, t2.schluessel!, a.auftrag)).toEqual({ name: 'Geheime Gruppe Zebra' });
    expect(a).toMatchObject({ status: 'offen', rueckgabe_geplant: '2099-01-31' });
    const position = a.positionen[0].id;
    const zurueck = (menge: number) => t2.ruf('POST v1/rueckgaben', { auftrag: auftrag(), positionen: [{ position, menge }] });
    expect((await zurueck(1)).s).toBe(201);
    expect((await offen()).status).toBe('teilweise');
    expect((await holen(g.id)).frei).toBe(1);
    expect(await zurueck(3)).toMatchObject({ s: 409, o: { art: 'schon_zurueck', offen: 2 } });
    // beide Tablets geben gleichzeitig dieselben zwei zurück
    const r = await Promise.all([zurueck(2), t1.ruf('POST v1/rueckgaben', { auftrag: auftrag(), positionen: [{ position, menge: 2 }] })]);
    expect(r.map((x) => x.s).sort()).toEqual([201, 409]);
    expect(await offen()).toBeUndefined();
    expect(await holen(g.id)).toMatchObject({ ausgeliehen: 0, frei: 3 });
    for (const d of readdirSync(php.daten).filter((x) => x.endsWith('.sqlite'))) expect(readFileSync(path.join(php.daten, d)).includes('Zebra')).toBe(false);
  });
  test('Ein Name im Klartext wird abgelehnt', async () => {
    const g = await neu({ name: 'Kiste' });
    const p = [{ gegenstand: g.id, menge: 1 }];
    expect(await t1.ruf('POST v1/ausleihen', { auftrag: auftrag(), positionen: p, geheim: 'Jugendclub Muster' })).toMatchObject({ s: 400, o: { art: 'geheim' } });
    expect(await leihen(t1, p, { name: 'Jugendclub Muster' })).toMatchObject({ s: 400, o: { art: 'unbekanntes_feld' } });
    const fremd = await S.paarNeu();
    expect(await t1.ruf('POST v1/ausleihen', { auftrag: auftrag(), positionen: p, geheim: await S.verschliessen({}, fremd.schloss, 'x') })).toMatchObject({ s: 409, o: { art: 'schloss_alt' } });
    expect(await leihen(t1, p, { rueckgabeGeplant: '2020-01-01' })).toMatchObject({ s: 400, o: { art: 'datum_vorbei' } });
    expect(await leihen(t1, p, { rueckgabeGeplant: '2099-02-30' })).toMatchObject({ s: 400, o: { art: 'datum' } });
  });
});

const nachtragen = (g: Geraet, weg: string, d: object) => g.ruf(`POST v1/${weg}?nachtrag=1`, d);
const bestand = async () => (await t1.ruf('GET v1/bestand')).o;
const eintraege = async (art: string) => (await bestand()).eintraege.filter((e: any) => e.art === art).map((e: any) => ({ ...e, inhalt: JSON.parse(e.inhalt) }));

describe('Nachtragen nach einem Ausfall', () => {
  // In der App heißt der Weg …?bereich=probe&nachtrag=1. Hier ohne Bereich, deshalb steht er hinter einem anderen
  const weg = (w: string) => `POST v1/${w}?bereich=echt`;
  test('Kam der erste Versuch doch an, zählt das Nachtragen nicht noch einmal, auch von einem neu angemeldeten Tablet', async () => {
    const g = await neu({ name: 'Trommel', gesamtzahl: 3 }); const nr = auftrag();
    const d = { auftrag: nr, zeit: '2020-01-01 10:00:00', positionen: [{ gegenstand: g.id, menge: 1 }], geheim: await geheim(nr) };
    const eins = await t1.ruf(weg('ausleihen'), d);
    expect((await t1.ruf(`${weg('ausleihen')}&nachtrag=1`, d)).o).toEqual({ ...eins.o, wiederholt: true });
    expect((await t2.ruf(`${weg('ausleihen')}&nachtrag=1`, d)).o.vorgang).toBe(eins.o.vorgang);
    expect((await t2.ruf(weg('ausleihen'), d)).s).toBe(409);
    expect((await holen(g.id)).ausgeliehen).toBe(1);
  });
  test('Was jemand mitgenommen hat, geht vor: Es wird gebucht und steht unter „Zu klären“', async () => {
    const g = await neu({ name: 'Zeltlampe', gesamtzahl: 1 });
    await leihen(t2, [{ gegenstand: g.id, menge: 1 }]);
    const nr = auftrag(); const wann = new Date(Date.now() - 3600000).toLocaleString('sv-SE', { timeZone: 'Europe/Berlin' });
    const d = { auftrag: nr, zeit: wann, positionen: [{ gegenstand: g.id, menge: 1 }], geheim: await geheim(nr), rueckgabeGeplant: '2020-01-01' };
    const r = await nachtragen(t1, 'ausleihen', d);
    expect(r).toMatchObject({ s: 201, o: { stueck: 1 } }); expect(r.o.klaerung).toBeGreaterThan(0);
    expect(await holen(g.id)).toMatchObject({ ausgeliehen: 2, frei: 0 });
    const k = (await eintraege('klaerung')).find((e: any) => e.id === r.o.klaerung);
    expect(k.inhalt).toEqual({ was: 'ausleihe', vorgang: r.o.vorgang, zeit: wann, punkte: [{ art: 'nicht_frei', gegenstand: g.id, name: 'Zeltlampe', menge: 1 }] });
    expect((await t1.ruf('GET v1/ausleihen')).o.ausleihen.find((a: any) => a.auftrag === nr).datum).toBe(wann);
    expect((await t1.ruf(`POST v1/geklaert/${k.id}`, { auftrag: auftrag() })).s).toBe(403);
    expect((await team.ruf(`POST v1/geklaert/${k.id}`, { auftrag: auftrag() })).s).toBe(200);
    expect((await eintraege('klaerung')).some((e: any) => e.id === k.id)).toBe(false);
  });
  test('Während des Ausfalls ausgeliehen und zurückgebracht: Das Tablet nennt die Auftragsnummer', async () => {
    const g = await neu({ name: 'Megafon', gesamtzahl: 1 }); const nr = auftrag();
    await nachtragen(t1, 'ausleihen', { auftrag: nr, positionen: [{ gegenstand: g.id, menge: 1 }], geheim: await geheim(nr) });
    const zurueck = { positionen: [{ ausleihe: nr, gegenstand: g.id, menge: 1 }] };
    expect((await nachtragen(t1, 'rueckgaben', { auftrag: auftrag(), ...zurueck })).o).toMatchObject({ stueck: 1 });
    expect(await holen(g.id)).toMatchObject({ frei: 1 });
    // Ein anderes Tablet hat dieselbe Rückgabe auch notiert: zählt nicht doppelt
    const r = await nachtragen(t2, 'rueckgaben', { auftrag: auftrag(), ...zurueck });
    expect(r.o).toMatchObject({ stueck: 0, vorgang: null }); expect(r.o.klaerung).toBeGreaterThan(0);
    expect(await holen(g.id)).toMatchObject({ frei: 1, gesamtzahl: 1 });
  });
});

describe('Rückgabe mit Verbrauch und Meldung, Vormerken, Wünschen', () => {
  const P = 'bereich=probe';
  beforeAll(async () => { expect((await team.ruf(`POST v1/probe?${P}`, { umfang: 'klein' })).s).toBe(200); });
  const g = async (id: number) => (await t1.ruf(`GET v1/bestand?${P}`)).o.gegenstaende.find((x: any) => x.id === id);
  test('Aufgebrauchtes senkt den Bestand, die Meldung kommt nur verschlüsselt an', async () => {
    expect(await g(15)).toMatchObject({ name: 'Knete', verbrauch: true, gesamtzahl: 12 });
    expect(await g(18)).toMatchObject({ art: 'film', fsk: 12 });
    const nr = auftrag(); const b = 'unterschrift';
    const r = await t1.ruf(`POST v1/ausleihen?${P}`, { auftrag: nr, positionen: [{ gegenstand: 15, menge: 5 }], boxen: [3], packlisten: [1, 77], fsk: 12, geheim: await geheim(nr), [b]: await S.verschliessen({ striche: [[1, 2]] }, schloss, `bild:${b}:${nr}`) });
    expect(r.s).toBe(201);
    const [a] = (await t1.ruf(`GET v1/ausleihen?${P}`)).o.ausleihen; const zu = auftrag();
    const z = await t2.ruf(`POST v1/rueckgaben?${P}`, { auftrag: zu, positionen: [{ position: a.positionen[0].id, menge: 2, verbraucht: 3 }], kaputt: true, geheim: await S.verschliessen({ kaputt: 'Deckel fehlt' }, schloss, zu) });
    expect(z.o).toMatchObject({ stueck: 2, verbraucht: 3 });
    expect(await g(15)).toMatchObject({ gesamtzahl: 9, frei: 9, fassung: 2 });
    expect((await t2.ruf(`POST v1/rueckgaben?${P}`, { auftrag: auftrag(), positionen: [], kaputt: true, geheim: 'Deckel fehlt' })).o.art).toBe('geheim');
  });
  test('Ganze Box: Was fehlt, steht mit Grund bei der Ausleihe. Alles aufgebraucht schließt sie ab, Bitten und Schäden stehen je Gegenstand dabei', async () => {
    const leihen = async (positionen: object[], boxen: number[]) => { const nr = auftrag(); const r = await t1.ruf(`POST v1/ausleihen?${P}`, { auftrag: nr, positionen, boxen, geheim: await geheim(nr) }); expect(r.s).toBe(201); return (await t1.ruf(`GET v1/ausleihen?${P}`)).o.ausleihen.find((x: any) => x.auftrag === nr); };
    const a = await leihen([{ gegenstand: 2, menge: 1 }], []); const b = await leihen([{ gegenstand: 2, menge: 3 }, { gegenstand: 3, menge: 5 }], [1, 2]); // aus Box 2 geht doch nichts mit
    expect(a).toMatchObject({ boxen: [], nicht_dabei: [] }); expect(b.boxen).toEqual([1]);
    expect(b.nicht_dabei).toEqual([{ gegenstand: 2, name: 'Fußball', menge: 1, grund: 'verliehen' }, { gegenstand: 3, name: 'Frisbee', menge: 1, grund: 'weggelassen' }]);
    const k = await leihen([{ gegenstand: 15, menge: 2 }], []); const vorher = (await g(15)).gesamtzahl; const pos = (x: any, menge: number, verbraucht = 0) => ({ position: x.id, menge, verbraucht });
    const zu = auftrag(); const r = await t2.ruf(`POST v1/rueckgaben?${P}`, { auftrag: zu, positionen: [pos(a.positionen[0], 1), pos(b.positionen[0], 3), pos(b.positionen[1], 5), pos(k.positionen[0], 0, 2)], gemeldet: [{ gegenstand: 2, kaputt: true }, { gegenstand: 2, fehlt: true }, { gegenstand: 1, kaputt: true }, 'x'], bitten: ['reinigen', 'Freitext'], geheim: await S.verschliessen({ name: 'x' }, schloss, zu) });
    expect(r.o).toMatchObject({ stueck: 9, verbraucht: 2, ausleihen: { [a.id]: 'abgeschlossen', [b.id]: 'abgeschlossen', [k.id]: 'abgeschlossen' } }); expect((await g(15)).gesamtzahl).toBe(vorher - 2);
    const m = (await team.ruf(`GET v1/verwaltung?${P}`)).o.meldungen.find((x: any) => x.auftrag === zu); expect(JSON.parse(m.mehr)).toEqual({ defekt: 1, gemeldet: [{ gegenstand: 2, kaputt: true, fehlt: true }], bitten: ['reinigen'] });
  });
  test('Vormerken zählt mit, was in der Zeit schon weg ist', async () => {
    const tag = (n: number) => new Date(Date.now() + n * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const vor = async (d: object) => { const nr = auftrag(); return t1.ruf(`POST v1/vormerkungen?${P}`, { auftrag: nr, geheim: await geheim(nr, 'Kim'), ...d }); };
    // Übungsdaten: 1 von 2 Pavillons ist von Tag 5 bis 7 vorgemerkt
    expect((await vor({ von: tag(6), bis: tag(9), positionen: [{ gegenstand: 6, menge: 2 }] })).o).toMatchObject({ art: 'nicht_frei', frei: 1 });
    const r = await vor({ von: tag(6), bis: tag(9), positionen: [{ gegenstand: 6, menge: 1 }] });
    expect(r.s).toBe(201);
    expect((await vor({ von: tag(9), bis: tag(9), positionen: [{ gegenstand: 6, menge: 2 }] })).s).toBe(409);
    expect((await vor({ von: tag(10), positionen: [{ gegenstand: 6, menge: 2 }] })).s).toBe(201);
    expect((await vor({ von: tag(3), bis: tag(2), positionen: [{ gegenstand: 6, menge: 1 }] })).o.art).toBe('datum');
    expect((await vor({ von: tag(-1), positionen: [{ gegenstand: 6, menge: 1 }] })).o.art).toBe('datum_vorbei');
    const alle = async () => (await t1.ruf(`GET v1/bestand?${P}`)).o.eintraege.filter((e: any) => e.art === 'vormerkung');
    const e = (await alle()).find((x: any) => x.id === r.o.vormerkung);
    expect(e.inhalt).not.toContain('Kim'); expect(await S.oeffnen(e.geheim, t1.schluessel!, e.zu)).toEqual({ name: 'Kim' });
    const nr = auftrag(); // abholen
    expect((await t1.ruf(`POST v1/ausleihen?${P}`, { auftrag: nr, vormerkung: e.id, positionen: [{ gegenstand: 6, menge: 1 }], geheim: await geheim(nr) })).s).toBe(201);
    expect((await alle()).some((x: any) => x.id === e.id)).toBe(false);
  });
  test('Zwei Tablets merken gleichzeitig das Letzte vor: genau eines bekommt es', async () => {
    const r = await Promise.all([t1, t2].map(async (t) => { const nr = auftrag(); return t.ruf(`POST v1/vormerkungen?${P}`, { auftrag: nr, von: '2027-06-01', positionen: [{ gegenstand: 13, menge: 1 }], geheim: await geheim(nr) }); }));
    expect(r.map((x) => x.s).sort()).toEqual([201, 409]);
  });
  test('Wunsch mit Art und Farbe, der Text bleibt verschlüsselt', async () => {
    const senden = async (mehr: object) => { const nr = auftrag(); return t1.ruf(`POST v1/wuensche?${P}`, { auftrag: nr, geheim: await S.verschliessen({ text: 'Türkis' }, schloss, nr), ...mehr }); };
    expect((await senden({ art: 'farbe', hex: '#00acc1' })).s).toBe(201); expect((await senden({ art: 'anleitung' })).s).toBe(201);
    for (const falsch of [{ art: 'Türkis bitte' }, { art: 'farbe', hex: 'türkis' }, { text: 'offen' }]) expect((await senden(falsch)).s).toBe(400);
  });
  test('Wunsch und frühere Namen: nur verschlüsselt', async () => {
    const nr = auftrag();
    expect((await t1.ruf(`POST v1/wuensche?${P}`, { auftrag: nr, geheim: await S.verschliessen({ text: 'Mehr Bälle' }, schloss, nr) })).s).toBe(201);
    const { namen } = (await t1.ruf(`GET v1/namen?${P}`)).o;
    expect(await S.oeffnen(namen[0].geheim, t1.schluessel!, namen[0].zu)).toMatchObject({ name: 'Jugendclub Muster' });
    const { stand } = (await t1.ruf(`GET v1/ausleihen?${P}`)).o;
    expect((await t1.ruf(`GET v1/ausleihen?${P}&seit=${stand}`)).o).toEqual({ stand, unveraendert: true });
  });
});

describe('Verwalten', () => {
  test('Eine veraltete Änderung überschreibt nichts', async () => {
    const g = await neu({ name: 'Zelt', gesamtzahl: 2 });
    const aendern = (wer: Geraet, d: object) => wer.ruf(`PUT v1/gegenstaende/${g.id}`, { auftrag: auftrag(), fassung: g.fassung, ...d });
    const r = await Promise.all([aendern(team, { name: 'Zelt groß' }), aendern(leitung, { name: 'Zelt klein' })]);
    expect(r.map((x) => x.s).sort()).toEqual([200, 409]);
    const [gut, zuSpaet] = r[0]!.s === 200 ? r : [r[1]!, r[0]!];
    expect(zuSpaet!.o).toMatchObject({ art: 'veraltet', gegenstand: { name: gut!.o.gegenstand.name, fassung: 2 } });
    expect(await holen(g.id)).toMatchObject({ name: gut!.o.gegenstand.name, gesamtzahl: 2 }); // nicht genannte Felder bleiben
  });
  test('Nie weniger als ausgeliehen', async () => {
    const g = await neu({ name: 'Bank', gesamtzahl: 4 });
    await leihen(t1, [{ gegenstand: g.id, menge: 3 }]);
    expect(await team.ruf(`PUT v1/gegenstaende/${g.id}`, { auftrag: auftrag(), fassung: 1, gesamtzahl: 2 })).toMatchObject({ s: 409, o: { art: 'noch_ausgeliehen' } });
  });
  test('Barcodes sind eindeutig, neue vergibt der Server auch gleichzeitig nie doppelt', async () => {
    const viele = await Promise.all(Array.from({ length: 12 }, (_, i) => neu({ name: `Dose ${i}` })));
    expect(new Set(viele.map((g) => g.code)).size).toBe(12);
    const eigen = await neu({ name: 'Stift', code: 'Hersteller-77' });
    expect(eigen.code).toBe('Hersteller-77');
    expect(await team.ruf('POST v1/gegenstaende', { auftrag: auftrag(), name: 'Doppelt', code: 'HERSTELLER-77' })).toMatchObject({ s: 409, o: { art: 'code_vergeben' } });
    expect((await team.ruf('POST v1/gegenstaende', { auftrag: auftrag(), name: 'Regal', code: 'PLATZ-A3' })).o.art).toBe('code_platz');
  });
  test('Geräte holen nur, was neu ist', async () => {
    const { stand } = (await t1.ruf('GET v1/bestand')).o;
    expect((await t1.ruf(`GET v1/bestand?seit=${stand}`)).o).toEqual({ stand, unveraendert: true, mails: [] });
    const g = await neu({ name: 'Lampe' });
    await leihen(t2, [{ gegenstand: g.id, menge: 1 }]);
    const r = (await t1.ruf(`GET v1/bestand?seit=${stand}`)).o;
    expect(r.alles).toBe(false);
    expect(r.gegenstaende.map((x: any) => [x.id, x.frei])).toEqual([[g.id, 0]]);
    expect((await t1.ruf('GET v1/bestand?seit=fremdereihe.5')).o.alles).toBe(true); // Sicherung zurückgeholt: alles neu holen
  });
  test('Fotos: nur echte Bilder, öffentlich lesbar, unveränderlich', async () => {
    const bild = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
    const { foto } = (await team.ruf('POST v1/fotos', bild)).o;
    const r = await ruf(php.adresse, `GET v1/fotos/${foto}`);
    expect([r.s, r.h.get('content-type'), r.h.get('cache-control')]).toEqual([200, 'image/png', 'public, max-age=31536000, immutable']);
    expect((await team.ruf('POST v1/fotos', new TextEncoder().encode('<svg onload=alert(1)>'))).s).toBe(400);
    expect((await t1.ruf('POST v1/fotos', bild)).s).toBe(403);
  });
});

describe('Üben', () => {
  test('Übungsdaten sind getrennt, der Katalog zeigt nichts Internes', async () => {
    expect((await t1.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' })).s).toBe(403);
    expect((await team.ruf('POST v1/probe', { umfang: 'klein' })).s).toBe(403); // echte Daten lassen sich so nie leeren
    const vorher = (await t1.ruf('GET v1/bestand')).o;
    expect((await team.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' })).o).toEqual({ gegenstaende: 28 });
    const nr = auftrag();
    expect((await t1.ruf('POST v1/ausleihen?bereich=probe', { auftrag: nr, positionen: [{ gegenstand: 1, menge: 1 }], geheim: await geheim(nr) })).s).toBe(201);
    expect((await t1.ruf('GET v1/bestand')).o).toEqual(vorher);
    const k = await ruf(php.adresse, 'GET v1/katalog?bereich=probe');
    expect(k.o.gegenstaende[0]).toEqual({ id: 1, name: 'Beamer', beschreibung: 'Für Filmabende, mit HDMI-Kabel.', foto: null, gesamtzahl: 1, frei: 0, art: null, fsk: 0, hex: null, dose: null, autoren: null, box: null, pause: false, weg: [{ menge: 1, bis: null }], vor: [] });
    expect(k.o.gegenstaende.find((g: { id: number }) => g.id === 19)).toMatchObject({ name: 'Montana GOLD G5020 Baby Blue', hex: '#6fc8e6', dose: { marke: 'montana', linie: 'Montana GOLD 400ml - Colors', code: 'G5020', name: 'Baby Blue' } });
    expect((await ruf(php.adresse, 'GET v1/katalog')).s).toBe(404); // der echte ist noch nicht freigegeben
  });
});

describe('Sicherheit', () => {
  test('Ohne Anmeldung, mit falscher Anmeldung und ohne Erlaubnis geht nichts', async () => {
    for (const weg of ['GET v1/bestand', 'GET v1/ausleihen', 'POST v1/ausleihen', 'POST v1/gegenstaende', 'GET v1/status', 'GET v1/konten', 'GET v1/not-tresor']) {
      expect((await ruf(php.adresse, weg, weg.startsWith('GET') ? undefined : {})).s, weg).toBe(401);
      expect((await ruf(php.adresse, weg, weg.startsWith('GET') ? undefined : {}, { Authorization: `Bearer ${'a'.repeat(64)}` })).s, weg).toBe(401);
    }
    for (const weg of ['GET v1/status', 'GET v1/konten', 'POST v1/konten', 'POST v1/passwort', 'POST v1/tresor', 'POST v1/sperren', 'GET v1/not-tresor']) for (const g of [t1, team]) expect((await g.ruf(weg, weg.startsWith('GET') ? undefined : {})).s, weg).toBe(403);
    expect((await t1.ruf('POST v1/gegenstaende', { name: 'x' })).s).toBe(403);
  });
  test('ein neues Passwort braucht das eigene und darf den Schlüssel für Namen nicht verlieren', async () => {
    const { salz } = (await ruf(php.adresse, 'GET v1')).o;
    const [eigen, neu] = await Promise.all([S.ausPasswort(LEITUNG.name, LEITUNG.passwort, salz), S.ausPasswort(TABLET.name, 'ein ganz neues', salz)]);
    expect((await leitung.ruf('POST v1/passwort', { name: TABLET.name, beweis: neu.beweis, tresor: null, eigenerBeweis: neu.beweis })).s).toBe(401);
    expect((await leitung.ruf('POST v1/passwort', { name: TABLET.name, beweis: neu.beweis, tresor: null, eigenerBeweis: eigen.beweis })).s).toBe(400);
  });
  test('Nur von der eigenen App und nur unter der eigenen Adresse', async () => {
    expect((await ruf(php.adresse, 'GET v1', undefined, { Origin: 'https://boese.example' })).s).toBe(403);
    // Mit fremder Adresse in der Kopfzeile, wie über die Internetseite daneben. fetch erlaubt das nicht
    expect(await new Promise((ok, schlecht) => { http.get(`${php.adresse}/v1`, { headers: { Host: 'www.example.org' } }, (r) => { r.resume(); ok(r.statusCode); }).on('error', schlecht); })).toBe(403);
    expect((await ruf(php.adresse, 'GET v1')).h.get('access-control-allow-origin')).toBe(APP);
  });
  test('Einrichten geht nur einmal und nur mit dem Code vom Webspace', async () => {
    expect((await ruf(php.adresse, 'POST v1/einrichten', { code: 'x' })).s).toBe(409);
    expect(existsSync(path.join(php.daten, 'EINRICHTUNGSCODE.txt'))).toBe(false);
    const zweiter = await phpStarten({ port: 8792, app: APP, version: 'test' });
    try {
      await ruf(zweiter.adresse, 'GET v1');
      expect((await ruf(zweiter.adresse, 'POST v1/einrichten', { code: 'AAAA-BBBB-CCCC-DDDD-EEEE' })).s).toBe(401);
      expect((await ruf(zweiter.adresse, 'GET v1/bestand')).s).toBe(503);
    } finally { zweiter.ende(); }
  });
  test('Nach zehn falschen Passwörtern ist Pause, für andere Anschlüsse nicht', async () => {
    const versuch = (ip: string) => ruf(php.adresse, 'POST v1/anmelden', { name: 'leitung', beweis: 'b'.repeat(64) }, { 'X-Test-Anschluss': ip });
    const r = await Promise.all(Array.from({ length: 14 }, () => versuch('203.0.113.5')));
    expect(r.filter((x) => x.s === 401)).toHaveLength(10);
    expect(r.filter((x) => x.s === 429)).toHaveLength(4);
    expect((await versuch('203.0.113.6')).s).toBe(401);
    for (let i = 0; i < 10; i++) await versuch(`2001:db8::${i}`); // ein IPv6-Netz zählt als ein Anschluss
    expect((await versuch('2001:db8::ffff')).s).toBe(429);
  });
  test('Statusseite und gestohlenes Gerät', async () => {
    const weg = await anmelden(php.adresse, TABLET, 'Tablet gestohlen');
    await weg.ruf('POST v1/melden', { version: '0.1.0', speicherFrei: 2048, wartend: 3, probe: { teile: { scanner: 'gut', kamera: 'vielleicht', fremd: 'gut' }, neustart: 'getippt', modell: 'WILDE <b>', lauf: { tage: 3, geraet: 1, app: -1, notiz: 'Name' } } });
    const s = (await leitung.ruf('GET v1/status')).o;
    expect(s.geraete.find((g: any) => g.id === weg.geraet)).toMatchObject({ name: 'Tablet gestohlen', rolle: 'tablet', version: '0.1.0', lage: { speicherFrei: 2048, wartend: 3 } });
    expect(s.geraete.find((g: any) => g.id === weg.geraet).lage.probe).toEqual({ teile: { scanner: 'gut' }, neustart: 'getippt', modell: 'WILDE b', lauf: { tage: 3, geraet: 1, app: 0, wir: 0, offen: 0, pausen: 0, proben: 0, fehler: 0, programmfehler: 0 } });
    expect(JSON.stringify(s)).not.toContain('kennung');
    expect(s.sicherung).toMatch(/^\d{4}-/);
    expect((await leitung.ruf('POST v1/sperren', { geraet: weg.geraet })).s).toBe(200);
    expect(await weg.ruf('GET v1/bestand')).toMatchObject({ s: 401, o: { art: 'gesperrt' } });
    expect((await t1.ruf('GET v1/bestand')).s).toBe(200);
    expect((await leitung.ruf('POST v1/sperren', { geraet: leitung.geraet })).s).toBe(409);
  });
  test('Team ohne Schlüssel sieht Ausleihen, aber keine Namen', async () => {
    expect(team.schluessel).toBeUndefined();
    expect((await team.ruf('GET v1/ausleihen')).s).toBe(200);
  });
});
