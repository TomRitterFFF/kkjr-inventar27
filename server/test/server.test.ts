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
    expect((await t1.ruf(`GET v1/bestand?seit=${stand}`)).o).toEqual({ stand, unveraendert: true });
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
    expect((await team.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' })).o).toEqual({ gegenstaende: 14 });
    const nr = auftrag();
    expect((await t1.ruf('POST v1/ausleihen?bereich=probe', { auftrag: nr, positionen: [{ gegenstand: 1, menge: 1 }], geheim: await geheim(nr) })).s).toBe(201);
    expect((await t1.ruf('GET v1/bestand')).o).toEqual(vorher);
    const k = await ruf(php.adresse, 'GET v1/katalog?bereich=probe');
    expect(k.o.gegenstaende[0]).toEqual({ id: 1, name: 'Beamer', beschreibung: 'Für Filmabende, mit HDMI-Kabel.', foto: null, gesamtzahl: 1, frei: 0 });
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
