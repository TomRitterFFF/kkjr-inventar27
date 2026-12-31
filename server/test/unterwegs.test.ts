/* Von unterwegs: Katalog für alle, reservieren mit Gruppen-Code. Hier ist niemand angemeldet, deshalb wird besonders geprüft, was NICHT geht */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import * as S from '../../kern/schluessel.ts';
import { alsDatei, einlesenVorbereiten, pruefen, zumOeffnen, type Kopie } from '../../importieren/sicherung.ts';
import { APP, auftrag, anmelden, einrichten, ruf, TABLET, TEAM, type Geraet, type Server } from './hilfe.ts';

const mails = path.join(mkdtempSync(path.join(os.tmpdir(), 'verleih-mails-')), 'mails.txt'); const B = 'bereich=probe'; const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const tag = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
let php: Server; let leitung: Geraet; let tablet: Geraet; let team: Geraet; let schloss: string; let papier: string; let gast = 0;
const CODE = 'TEST-AAAA';
/** Jede Anfrage von einem anderen Anschluss, außer es wird einer genannt */
const aussen = (weg: string, d?: unknown, von = `10.1.${++gast >> 8}.${gast & 255}`) => ruf(php.adresse, `${weg}?${B}`, d, { 'X-Test-Anschluss': von });
const bauen = async (mehr: object = {}, name = 'Kim Muster') => {
  const nr = auftrag(); const zeichen = randomBytes(20).toString('hex');
  return { zeichen, d: { auftrag: nr, code: CODE, von: tag(20), bis: tag(21), positionen: [{ gegenstand: 1, menge: 1 }], schein: hash(zeichen), geheim: await S.verschliessen({ name }, schloss, nr), ...mehr } };
};
const reservieren = async (mehr: object = {}) => { const { zeichen, d } = await bauen(mehr); return { zeichen, d, r: await aussen('POST v1/reservierungen', d) }; };
const gruppe = async (code: string, name = 'Jugendclub Nord') => { const nr = auftrag(); return (await team.ruf(`POST v1/gruppen?${B}`, { auftrag: nr, kennwert: hash(code.replace(/-/g, '')), geheim: await S.verschliessen({ name, code }, schloss, nr) })).o as { id: number; fassung: number }; };
const vormerkungen = async () => (await tablet.ruf(`GET v1/bestand?${B}`)).o.eintraege.filter((e: any) => e.art === 'vormerkung').map((e: any) => ({ ...e, o: JSON.parse(e.inhalt) }));
const frisch = async () => { await team.ruf(`POST v1/probe?${B}`, { umfang: 'klein' }); };

beforeAll(async () => {
  php = await phpStarten({ port: 8807, app: APP, version: 'test', mails });
  ({ leitung, schloss, papier } = await einrichten(php)); [tablet, team] = await Promise.all([anmelden(php.adresse, TABLET, 'Tablet'), anmelden(php.adresse, TEAM, 'Team')]);
  await frisch(); expect((await gruppe(CODE)).id).toBe(1);
});
afterAll(() => { const p = php?.probleme(); php?.ende(); expect(p).toEqual([]); });

describe('Reservieren', () => {
  test('Zwei wollen gleichzeitig das letzte Stück: genau einer bekommt es, der andere erfährt es', async () => {
    await frisch();
    const alle = await Promise.all((await Promise.all(Array.from({ length: 6 }, () => bauen()))).map(({ d }) => aussen('POST v1/reservierungen', d)));
    expect(alle.map((r) => r.s).sort()).toEqual([201, 409, 409, 409, 409, 409]);
    for (const r of alle.filter((x) => x.s === 409)) expect(r.o).toMatchObject({ art: 'nicht_frei', gegenstand: 1, frei: 0, fehler: '„Beamer“ ist in der Zeit nicht frei.' });
    expect((await vormerkungen()).filter((v: any) => v.o.schein)).toHaveLength(1);
  });
  test('Auch gegen das Tablet: Wer zuerst kommt, bekommt es', async () => {
    await frisch(); const { d } = await bauen(); const nr = auftrag();
    const [a, b] = await Promise.all([aussen('POST v1/reservierungen', d), tablet.ruf(`POST v1/vormerkungen?${B}`, { auftrag: nr, von: tag(21), bis: tag(23), positionen: d.positionen, geheim: await S.verschliessen({ name: 'x' }, schloss, nr) })]);
    expect([a.s, b.s].sort()).toEqual([201, 409]);
  });
  test('Dieselbe Anfrage noch einmal zählt nur einmal', async () => {
    await frisch(); const { d } = await bauen();
    expect((await aussen('POST v1/reservierungen', d)).s).toBe(201); expect((await aussen('POST v1/reservierungen', d)).o).toMatchObject({ ok: true, wiederholt: true });
    expect((await vormerkungen()).filter((v: any) => v.o.schein)).toHaveLength(1);
  });
  test('Der eigene Link zeigt Zeitraum und Gegenstände und sagt ab, ohne Namen', async () => {
    await frisch(); const { zeichen, r } = await reservieren({ positionen: [{ gegenstand: 2, menge: 3 }] }); expect(r.s).toBe(201);
    const a = await aussen('POST v1/reservierung', { zeichen });
    expect(a.o).toEqual({ von: tag(20), bis: tag(21), status: 'aktiv', positionen: [{ id: 2, name: 'Fußball', menge: 3 }], selbst: false, grund: null, geaendert: [], geaendertAm: null });
    expect((await aussen('POST v1/reservierung', { zeichen: 'x'.repeat(40) })).s).toBe(404);
    const v = (await vormerkungen()).find((x: any) => x.o.schein); expect((await aussen('POST v1/reservierung', { zeichen: v.o.schein })).s).toBe(404); // was auf dem Server liegt, öffnet nichts
    const ab = { auftrag: auftrag(), zeichen };
    expect((await aussen('POST v1/reservierung-absagen', ab)).s).toBe(200); expect((await aussen('POST v1/reservierung-absagen', ab)).o.wiederholt).toBe(true);
    expect((await aussen('POST v1/reservierung', { zeichen })).o).toMatchObject({ status: 'storniert', selbst: true });
    expect((await aussen('POST v1/reservierung-absagen', { auftrag: auftrag(), zeichen })).o.art).toBe('schon_erledigt');
    expect((await aussen('GET v1/katalog')).o.gegenstaende.find((g: any) => g.id === 2).vor).toEqual([]);
  });
  test('Nur mit gültigem Code, verschlüsseltem Namen und in den Grenzen', async () => {
    await frisch(); const art = async (m: object) => (await reservieren(m)).r.o.art;
    expect(await art({ code: 'FALSCH' })).toBe('code_falsch'); expect(await art({ code: '' })).toBe('code_falsch');
    expect(await art({ geheim: 'Kim Muster' })).toBe('geheim'); expect(await art({ name: 'Kim' })).toBe('unbekanntes_feld'); expect(await art({ schein: 'abc' })).toBe('schein');
    const fremd = await S.paarNeu(); expect(await art({ geheim: await S.verschliessen({ name: 'x' }, fremd.schloss, 'y') })).toBe('schloss_alt');
    expect(await art({ bis: tag(60) })).toBe('zu_lang'); expect(await art({ von: tag(200), bis: tag(200) })).toBe('zu_frueh'); expect(await art({ von: tag(-1) })).toBe('datum_vorbei'); expect(await art({ positionen: [] })).toBe('leer');
    expect((await vormerkungen()).filter((v: any) => v.o.schein)).toEqual([]);
    expect((await reservieren({ code: ' test aaaa ' })).r.s).toBe(201); // Schreibweise ist egal
  });
  test('Höchstens zehn offene je Code, und ein Anschluss wird gebremst', async () => {
    await frisch(); await gruppe('ZEHN-ZEHN'); const eins = (n: number, code = 'ZEHN-ZEHN') => reservieren({ code, von: tag(n), bis: tag(n) });
    for (let i = 1; i <= 10; i++) expect((await eins(i)).r.s).toBe(201);
    expect((await eins(11)).r.o.art).toBe('zu_viele_offen'); expect((await eins(12, CODE)).r.s).toBe(201);
    let letzte; for (let i = 0; i < 11; i++) letzte = await aussen('POST v1/reservierungen', (await bauen({ code: 'FALSCH' })).d, '10.9.9.9');
    expect(letzte!.s).toBe(429); expect((await aussen('GET v1/katalog', undefined, '10.9.9.9')).s).toBe(200); // ansehen geht weiter
  });
});

describe('Katalog', () => {
  test('Zeigt, was wann frei ist, aber nichts Vertrauliches', async () => {
    await frisch(); const nr = auftrag();
    await tablet.ruf(`POST v1/ausleihen?${B}`, { auftrag: nr, positionen: [{ gegenstand: 2, menge: 2 }], rueckgabeGeplant: tag(3), geheim: await S.verschliessen({ name: 'Geheime Person' }, schloss, nr) });
    const { o } = await aussen('GET v1/katalog');
    // Die Kennung im Stand ist gewürfelt und enthält manchmal zufällig „549“. Deshalb eigens geprüft
    expect(o.stand).toMatch(/^[0-9a-f]+\.\d+\.\d{4}-\d\d-\d\d$/); const t = JSON.stringify({ ...o, stand: '' });
    expect(o.gegenstaende.find((g: any) => g.id === 2).weg).toEqual([{ menge: 2, bis: tag(3) }]); expect(o.gegenstaende.find((g: any) => g.id === 6).vor).toEqual([{ menge: 1, von: tag(5), bis: tag(7) }]);
    expect(Object.keys(o).sort()).toEqual(['boxen', 'gegenstaende', 'kontakt', 'stand']); expect(Object.keys(o.boxen[0]).sort()).toEqual(['foto', 'id', 'name']);
    for (const x of ['G1.', 'ART-', 'BOX-', 'R:A', 'preis', '549', 'Beispiel-Stiftung', nr]) expect(t, x).not.toContain(x);
  });
  test('Ausgeblendetes sieht und reserviert niemand', async () => {
    await frisch(); const g = (await tablet.ruf(`GET v1/bestand?${B}`)).o.gegenstaende.find((x: any) => x.id === 1);
    expect((await team.ruf(`PUT v1/gegenstaende/1?${B}`, { auftrag: auftrag(), fassung: g.fassung, unterwegs: false })).s).toBe(200);
    expect(JSON.stringify((await aussen('GET v1/katalog')).o)).not.toContain('Beamer');
    const { r } = await reservieren(); expect(r.s).toBeGreaterThanOrEqual(400); expect(r.o.fehler).not.toContain('Beamer');
  });
  test('Freigeben und schließen darf nur die Leitung. Zu heißt zu, der eigene Link geht weiter', async () => {
    await frisch(); const { zeichen } = await reservieren(); const setzen = (g: Geraet, d: object) => g.ruf(`POST v1/katalog?${B}`, { auftrag: auftrag(), kontakt: 'Fragen? Kommt vorbei.', ...d });
    const { unterwegs: { fassung } } = (await leitung.ruf(`GET v1/verwaltung?${B}`)).o;
    expect((await setzen(team, { offen: false, fassung })).s).toBe(403); expect((await setzen(leitung, { offen: false, fassung: fassung + 5 })).o.art).toBe('veraltet');
    expect((await setzen(leitung, { offen: false, fassung })).s).toBe(200);
    expect((await aussen('GET v1/katalog')).o.art).toBe('katalog_zu'); expect((await reservieren({ von: tag(30), bis: tag(30) })).r.o.art).toBe('katalog_zu'); expect((await aussen('POST v1/reservierung', { zeichen })).s).toBe(200);
    await setzen(leitung, { offen: true, fassung: fassung + 1 }); expect((await aussen('GET v1/katalog')).o.kontakt).toBe('Fragen? Kommt vorbei.');
    expect((await ruf(php.adresse, 'GET v1/katalog')).o.art).toBe('katalog_zu'); // der echte bleibt zu, bis ihn jemand freigibt
  });
});

describe('Verwaltung', () => {
  test('Gruppen-Codes: anlegen, umbenennen, sperren. Der Server kennt Code und Namen nicht', async () => {
    const g = await gruppe('GRUP-PEXX', 'Kita Sonne'); const lesen = async () => (await team.ruf(`GET v1/verwaltung?${B}`)).o.unterwegs.gruppen.find((x: any) => x.id === g.id);
    const a = await lesen(); expect(JSON.stringify(a)).not.toMatch(/Sonne|GRUP|kennwert/); expect(await S.oeffnen(a.geheim, leitung.schluessel!, a.zu)).toEqual({ name: 'Kita Sonne', code: 'GRUP-PEXX' });
    expect((await tablet.ruf(`POST v1/gruppen?${B}`, { auftrag: auftrag() })).s).toBe(403);
    const { r } = await reservieren({ code: 'GRUP-PEXX', von: tag(40), bis: tag(40) }); expect(r.s).toBe(201);
    const nr = auftrag(); expect((await team.ruf(`PUT v1/gruppen/${g.id}?${B}`, { auftrag: nr, fassung: 1, gesperrt: true, geheim: await S.verschliessen({ name: 'Kita Mond', code: 'GRUP-PEXX' }, schloss, nr) })).s).toBe(200);
    const b = await lesen(); expect(b).toMatchObject({ gesperrt: true, fassung: 2 }); expect(await S.oeffnen(b.geheim, leitung.schluessel!, b.zu)).toMatchObject({ name: 'Kita Mond' });
    expect((await reservieren({ code: 'GRUP-PEXX', von: tag(41), bis: tag(41) })).r.o.art).toBe('code_falsch'); expect((await reservieren({ von: tag(41), bis: tag(41) })).r.s).toBe(201); // andere Codes gelten weiter
    expect((await team.ruf(`PUT v1/gruppen/${g.id}?${B}`, { auftrag: auftrag(), fassung: 1, gesperrt: false })).o.art).toBe('veraltet');
  });
  test('Ändern und absagen: Es steht unter dem eigenen Link, mit Grund', async () => {
    await frisch(); const { zeichen } = await reservieren({ positionen: [{ gegenstand: 2, menge: 3 }, { gegenstand: 1, menge: 1 }] }); const v = (await vormerkungen()).find((x: any) => x.o.schein);
    const aendern = (d: object) => team.ruf(`PUT v1/vormerkungen/${v.id}?${B}`, { auftrag: auftrag(), fassung: v.fassung, von: tag(20), bis: tag(21), positionen: [{ gegenstand: 2, menge: 4 }, { gegenstand: 1, menge: 0 }], ...d });
    expect((await aendern({ positionen: [{ gegenstand: 2, menge: 5 }] })).o).toMatchObject({ art: 'nicht_frei', frei: 4 }); expect((await aendern({ positionen: [{ gegenstand: 2, menge: 0 }] })).o.art).toBe('leer'); expect((await aendern({ fassung: 99 })).o.art).toBe('veraltet');
    expect((await aendern({ bis: tag(22) })).s).toBe(200); // die eigene Menge steht sich nicht selbst im Weg
    expect((await aussen('POST v1/reservierung', { zeichen })).o).toMatchObject({ bis: tag(22), positionen: [{ name: 'Fußball', menge: 4 }], geaendert: ['zeit', 'menge'] });
    expect((await team.ruf(`POST v1/absagen?${B}`, { auftrag: auftrag(), vormerkung: v.id, grund: 'gebraucht' })).s).toBe(200);
    expect((await aussen('POST v1/reservierung', { zeichen })).o).toMatchObject({ status: 'storniert', selbst: false, grund: 'gebraucht' }); expect((await aendern({ fassung: v.fassung + 2 })).o.art).toBe('schon_erledigt');
  });
  test('Löschfrist: 30 Tage nach dem letzten Tag ist die Reservierung samt Namen weg, andere Vormerkungen bleiben', async () => {
    await frisch(); await reservieren(); await reservieren({ positionen: [{ gegenstand: 2, menge: 1 }] }); await php.db('bestand-probe', `UPDATE eintraege SET inhalt = json_set(inhalt, '$.von', '${tag(-40)}', '$.bis', '${tag(-31)}') WHERE art = 'vormerkung' AND id IN (1, 2)`); await php.db('bestand-probe', "DELETE FROM merker WHERE name = 'aufgeraeumt'");
    const { stand } = (await tablet.ruf(`GET v1/bestand?${B}`)).o;
    await tablet.ruf(`POST v1/melden?${B}`, { version: 'x', speicherFrei: 1, wartend: 0 });
    expect(await php.db('bestand-probe', "SELECT id, geloescht, inhalt = '{}' AS leer, geheim IS NULL AS ohne FROM eintraege WHERE art = 'vormerkung' ORDER BY id")).toEqual([{ id: 1, geloescht: 0, leer: 0, ohne: 1 }, { id: 2, geloescht: 1, leer: 1, ohne: 1 }, { id: 3, geloescht: 0, leer: 0, ohne: 0 }]);
    expect((await tablet.ruf(`GET v1/bestand?${B}&seit=${stand}`)).o.eintraege).toMatchObject([{ art: 'vormerkung', id: 2, geloescht: true }]); // auch die Tablets vergessen sie
  });
  test('Eine Kopie enthält die Reservierungen. Auf einem neuen Server geht der eigene Link weiter', async () => {
    await frisch(); const { zeichen, r } = await reservieren(); expect(r.s).toBe(201); await reservieren({ positionen: [{ gegenstand: 2, menge: 1 }] });
    await php.db('bestand-probe', `UPDATE eintraege SET inhalt = json_set(inhalt, '$.bis', '${tag(-31)}') WHERE art = 'vormerkung' AND id = 3`); await php.db('bestand-probe', "DELETE FROM merker WHERE name = 'aufgeraeumt'"); await tablet.ruf(`POST v1/melden?${B}`, { version: 'x' }); // eine davon ist schon gelöscht
    const k = await pruefen((await tablet.ruf(`GET v1/sicherung?${B}`)).o, tablet.schluessel!); expect(JSON.stringify(k)).not.toContain('Kim Muster');
    const datei = JSON.parse(await (await alsDatei(k, async () => new Uint8Array(), () => {})).text()) as Kopie; const neu = await phpStarten({ port: 8808, app: APP, version: 'test' });
    try {
      const n = await einrichten(neu); const alt = await zumOeffnen(datei, n.leitung.schluessel!, papier);
      const teile = await einlesenVorbereiten(datei, alt, n.schloss, { foto: async () => '', teil: async (nr, b) => { expect((await n.leitung.ruf(`POST v1/uebernahme/${nr}?${B}`, b)).s).toBe(201); } }, () => {});
      const e = await n.leitung.ruf(`POST v1/uebernahme?${B}`, { auftrag: auftrag(), teile }); expect(e.s, JSON.stringify(e.o)).toBe(200);
      expect((await ruf(neu.adresse, `POST v1/reservierung?${B}`, { zeichen })).o).toMatchObject({ status: 'aktiv', positionen: [{ name: 'Beamer', menge: 1 }] });
      const v = (await n.leitung.ruf(`GET v1/bestand?${B}`)).o.eintraege.find((x: any) => JSON.parse(x.inhalt).schein); expect(await S.oeffnen(v.geheim, n.leitung.schluessel!, v.zu)).toEqual({ name: 'Kim Muster' });
    } finally { neu.ende(); }
  });
  test('Mail ans Team bei einer neuen Reservierung, ohne Namen. Vormerkungen am Tablet zählen nicht mit', async () => {
    await frisch(); const melden = () => tablet.ruf(`POST v1/melden?${B}`, { version: 'x' }); const text = () => (existsSync(mails) ? readFileSync(mails, 'utf8') : '');
    expect((await leitung.ruf(`POST v1/benachrichtigung?${B}`, { an: ['team@example.org'], was: ['reservierung'] })).s).toBe(200); await melden();
    const nr = auftrag(); await tablet.ruf(`POST v1/vormerkungen?${B}`, { auftrag: nr, von: tag(40), bis: tag(40), positionen: [{ gegenstand: 2, menge: 1 }], geheim: await S.verschliessen({ name: 'x' }, schloss, nr) }); await melden(); expect(text()).toBe('');
    expect((await reservieren()).r.s).toBe(201); await melden(); await melden();
    expect(text().match(/^To: /gm)).toHaveLength(1); expect(text()).toContain('1 neue Reservierung von unterwegs'); expect(text()).not.toMatch(/Kim|Muster|Beamer|Nord/);
  });
});
