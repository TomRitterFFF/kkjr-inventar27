/* Stufe 5 auf dem Server: verwalten, PIN am Tablet, Kopien und Zurückholen, Mails ohne Namen */
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import * as S from '../../kern/schluessel.ts';
import { alsDatei, einlesenVorbereiten, pruefen, zumOeffnen, type Kopie } from '../../importieren/sicherung.ts';
import { anmelden, APP, auftrag, einrichten, ruf, TABLET, TEAM, type Geraet, type Server } from './hilfe.ts';

const ordner = mkdtempSync(path.join(os.tmpdir(), 'verleih-mails-')); const mails = path.join(ordner, 'mails.txt');
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
let php: Server; let leitung: Geraet; let team: Geraet; let tablet: Geraet; let schloss: string; let papier: string;
const tu = (g: Geraet, weg: string, d: object) => g.ruf(weg, { auftrag: auftrag(), ...d });
const verwaltung = async () => (await team.ruf('GET v1/verwaltung')).o;
const bestand = async () => (await team.ruf('GET v1/bestand')).o;
const mailText = () => (existsSync(mails) ? readFileSync(mails, 'utf8') : '');

beforeAll(async () => {
  php = await phpStarten({ port: 8803, app: APP, version: 'test', mails });
  ({ leitung, schloss, papier } = await einrichten(php));
  [team, tablet] = await Promise.all([anmelden(php.adresse, TEAM, 'Laptop'), anmelden(php.adresse, TABLET, 'Tablet')]);
  await tu(team, 'PUT v1/einstellungen', { name: 'lager', fassung: 0, inhalt: { regale: [{ id: 'A', name: 'Regal A', ebenen: 5 }], orte: [{ id: 'o1', name: 'Garage' }] } });
});
afterAll(() => { const p = php?.probleme(); php?.ende(); expect(p).toEqual([]); });

describe('Bestand verwalten', () => {
  test('Wartezeiten: Grenzen, und jedes Tablet erfährt es', async () => {
    const { stand } = await bestand(); expect((await bestand()).wartezeiten).toBe(null); const setzen = (inhalt: object, fassung = 0) => tu(team, 'PUT v1/einstellungen', { name: 'wartezeiten', fassung, inhalt });
    for (const falsch of [{ nachfrage: 0, ruhe: 5 }, { nachfrage: 31, ruhe: 5 }, { nachfrage: 5, ruhe: 121 }, { nachfrage: 5 }, { nachfrage: 5, ruhe: 5, notiz: 'x' }]) expect((await setzen(falsch)).s).toBe(400);
    expect((await tu(tablet, 'PUT v1/einstellungen', { name: 'wartezeiten', fassung: 0, inhalt: { nachfrage: 3, ruhe: 0 } })).s).toBe(403);
    expect(await setzen({ nachfrage: 3, ruhe: 0 })).toMatchObject({ s: 200, o: { fassung: 1 } }); expect((await tablet.ruf(`GET v1/bestand?seit=${stand}`)).o.wartezeiten).toEqual({ nachfrage: 3, ruhe: 0 });
    expect((await setzen({ nachfrage: 4, ruhe: 0 })).s).toBe(409);
  });
  test('Licht am Regal: nur Adressen im eigenen WLAN, und jedes Tablet erfährt es', async () => {
    const { stand, regallicht } = await bestand(); expect(regallicht).toBe(null); const setzen = (inhalt: object, fassung = 0, wer = team) => tu(wer, 'PUT v1/einstellungen', { name: 'regallicht', fassung, inhalt });
    const g = { id: 'l1', name: 'Licht 1', adresse: '192.168.1.50' }; const b = { id: 'b1', regal: 'A', geraet: 'l1', art: 'ebenen', erste: 1, leds: 30, luecke: 0, von: 1, bis: 5, rechts: false, wechsel: true };
    for (const falsch of [{ geraete: [{ ...g, adresse: '8.8.8.8' }] }, { geraete: [{ ...g, adresse: 'wled.local' }] }, { geraete: [{ ...g, name: '' }] }, { geraete: [g, g] }, { geraete: [{ ...g, notiz: 'x' }] }, { baender: [b] }, { geraete: [g], baender: [{ ...b, leds: 0 }] }, { geraete: [g], baender: [{ ...b, erste: 5000 }] }, { geraete: [g], baender: [{ ...b, regal: '' }] }, { hell: 0 }, { hell: 256 }, { holen: 'rot' }]) expect((await setzen(falsch)).s, JSON.stringify(falsch)).toBe(400);
    expect((await setzen({ geraete: [g] }, 0, tablet)).s).toBe(403);
    expect(await setzen({ geraete: [{ ...g, adresse: ' http://192.168.1.50/ ' }], baender: [b], hell: 120, holen: '#00c8b4', weg: '#ff3c28' })).toMatchObject({ s: 200, o: { fassung: 1 } });
    expect((await tablet.ruf(`GET v1/bestand?seit=${stand}`)).o.regallicht).toEqual({ geraete: [g], baender: [b], hell: 120, holen: '#00c8b4', weg: '#ff3c28' });
    expect((await setzen({ geraete: [], baender: [] }, 1)).s).toBe(200); expect((await bestand()).regallicht).toEqual({ geraete: [], baender: [] });
  });
  test('Box mit Prüftermin sperrt ihren Inhalt, volle Box lässt sich nicht löschen', async () => {
    const b = await tu(team, 'POST v1/boxen', { name: 'Kletterkiste', platz: 'R:A:2', mehr: { pruefungen: [{ id: 'p1', bezeichnung: 'Sichtprüfung', faellig: '2020-01-01', sperren: true }] } });
    expect(b).toMatchObject({ s: 201, o: { box: { code: 'BOX-0001' } } });
    const g = (await tu(team, 'POST v1/gegenstaende', { name: 'Seil', code: 'neu', box: b.o.box.id })).o.gegenstand;
    expect(g).toMatchObject({ gesperrt: true, frei: 0, code: 'ART-0001' });
    expect(await tu(team, 'POST v1/loeschen', { art: 'box', id: b.o.box.id, fassung: 1 })).toMatchObject({ s: 409, o: { art: 'nicht_leer' } });
    expect(await tu(team, `PUT v1/boxen/${b.o.box.id}`, { fassung: 7, name: 'X' })).toMatchObject({ s: 409, o: { art: 'veraltet' } });
    const { stand } = await bestand();
    expect((await tu(team, `PUT v1/boxen/${b.o.box.id}`, { fassung: 1, mehr: { pruefungen: null } })).s).toBe(200);
    expect((await team.ruf(`GET v1/bestand?seit=${stand}`)).o.gegenstaende).toMatchObject([{ id: g.id, gesperrt: false, frei: 1 }]);
    expect((await tu(team, 'POST v1/umraeumen', { platz: 'O:o1', gegenstaende: [g.id] })).o).toMatchObject({ anzahl: 1, wohin: 'Garage' });
    expect((await tu(team, 'POST v1/loeschen', { art: 'box', id: b.o.box.id, fassung: 2 })).s).toBe(200);
    expect((await team.ruf('POST v1/nachschlagen', { codes: ['BOX-0001'] })).o.treffer[0].art).toBe(null);
    expect((await team.ruf(`GET v1/historie?art=gegenstand&id=${g.id}`)).o.historie.map((h: any) => h.was)).toEqual(['Umgeräumt: → Garage', 'Angelegt']);
  });
  test('Wo genau: steht im Bestand, gilt nach dem Umräumen nicht mehr, auch nicht der verschlüsselte Zusatz von früher', async () => {
    const mehr = async (art: 'boxen' | 'gegenstaende', id: number) => JSON.parse((await verwaltung())[art].find((x: any) => x.id === id).mehr);
    const b = (await tu(team, 'POST v1/boxen', { name: 'Zeltkiste', platz: 'R:A:2', mehr: { platz_zusatz: 'links hinten' } })).o.box; const zusatz = async () => (await bestand()).boxen.find((x: any) => x.id === b.id).zusatz;
    expect(await zusatz()).toBe('links hinten');
    await tu(team, 'POST v1/umraeumen', { platz: 'R:A:2', boxen: [b.id] }); expect(await zusatz()).toBe('links hinten'); // liegt noch da
    await tu(team, 'POST v1/umraeumen', { platz: 'R:A:3', boxen: [b.id] }); expect(await zusatz()).toBe(null); expect((await mehr('boxen', b.id)).platz_zusatz).toBe('');
    const g = (await tu(team, 'POST v1/gegenstaende', { name: 'Leiter', code: 'neu', platz: 'O:o1', mehr: { platz_zusatz: 'hinter der Tür' } })).o.gegenstand; expect(g.zusatz).toBe('hinter der Tür');
    expect((await tu(team, `PUT v1/gegenstaende/${g.id}`, { fassung: g.fassung, platz: 'R:A:1', mehr: { platz_zusatz: 'oben drauf' } })).o.gegenstand.zusatz).toBe('oben drauf'); // Platz und Zusatz zusammen geändert
    expect((await tu(team, `PUT v1/gegenstaende/${g.id}`, { fassung: g.fassung + 1, platz: 'R:A:2' })).o.gegenstand.zusatz).toBe(null);
    const ohne = (await tu(team, 'POST v1/gegenstaende', { name: 'Eimer', code: 'neu', platz: 'O:o1' })).o.gegenstand; await tu(team, 'POST v1/umraeumen', { platz: 'R:A:1', gegenstaende: [ohne.id] }); expect(await mehr('gegenstaende', ohne.id)).toEqual({});
    for (const [art, id] of [['box', b.id], ['gegenstand', g.id], ['gegenstand', ohne.id]] as const) await tu(team, 'POST v1/loeschen', { art, id, fassung: (await verwaltung())[art === 'box' ? 'boxen' : 'gegenstaende'].find((x: any) => x.id === id).fassung });
  });
  test('Umräumen zurücknehmen: alles wieder am alten Platz, aber nur solange niemand etwas geändert hat', async () => {
    const neu = async (d: object) => (await tu(team, 'POST v1/gegenstaende', { code: 'neu', ...d })).o.gegenstand; const b = (await tu(team, 'POST v1/boxen', { name: 'Rückkiste', platz: 'R:A:2', mehr: { platz_zusatz: 'links hinten' } })).o.box;
    const [inBox, amPlatz, schonDa] = [await neu({ name: 'Rück 1', box: b.id }), await neu({ name: 'Rück 2', platz: 'R:A:1', mehr: { platz_zusatz: 'ganz oben' } }), await neu({ name: 'Rück 3', platz: 'O:o1' })];
    const lage = async () => { const x = await bestand(); const g = (id: number) => { const y = x.gegenstaende.find((z: any) => z.id === id); return [y.box, y.platz, y.zusatz]; }; const k = x.boxen.find((z: any) => z.id === b.id); return [g(inBox.id), g(amPlatz.id), g(schonDa.id), [k.platz, k.zusatz]]; };
    const vorher = await lage(); const a = (await tu(team, 'POST v1/umraeumen', { platz: 'O:o1', boxen: [b.id], gegenstaende: [inBox.id, amPlatz.id, schonDa.id] })).o; expect(await lage()).toEqual([[null, 'O:o1', null], [null, 'O:o1', null], [null, 'O:o1', null], ['O:o1', null]]);
    expect((await tu(tablet, 'POST v1/zurueckraeumen', { teile: a.vorher })).s).toBe(403); expect((await tu(team, 'POST v1/zurueckraeumen', { teile: [] })).s).toBe(400);
    expect(await tu(team, 'POST v1/zurueckraeumen', { teile: a.vorher })).toMatchObject({ s: 200 }); expect(await lage()).toEqual(vorher);
    expect((await team.ruf(`GET v1/historie?art=gegenstand&id=${inBox.id}`)).o.historie[0].was).toBe('Umräumen zurückgenommen: → Box „Rückkiste“');
    expect(await tu(team, 'POST v1/zurueckraeumen', { teile: a.vorher })).toMatchObject({ s: 409, o: { art: 'veraltet' } }); // zweimal geht nicht
    const c = (await tu(team, 'POST v1/umraeumen', { platz: 'R:A:3', gegenstaende: [inBox.id, amPlatz.id] })).o; const g = (await bestand()).gegenstaende.find((x: any) => x.id === amPlatz.id); await tu(team, `PUT v1/gegenstaende/${g.id}`, { fassung: g.fassung, name: 'Rück 2 neu' });
    expect((await tu(team, 'POST v1/zurueckraeumen', { teile: c.vorher })).s).toBe(409); expect((await lage())[0]).toEqual([null, 'R:A:3', null]); // alles oder nichts
    for (const id of [inBox.id, amPlatz.id, schonDa.id]) await tu(team, 'POST v1/loeschen', { art: 'gegenstand', id, fassung: (await verwaltung()).gegenstaende.find((x: any) => x.id === id).fassung });
    await tu(team, 'POST v1/loeschen', { art: 'box', id: b.id, fassung: (await verwaltung()).boxen.find((x: any) => x.id === b.id).fassung });
  });
  test('Ein Wunsch wird geplant oder abgelehnt und bekommt eine Notiz, die nur mit Schlüssel lesbar ist', async () => {
    const nr = auftrag(); const { wunsch } = (await tablet.ruf('POST v1/wuensche', { auftrag: nr, art: 'buch', geheim: await S.verschliessen({ text: 'Mehr Comics' }, schloss, nr) })).o; const w = async () => (await verwaltung()).eintraege.find((x: any) => x.art === 'wunsch' && x.id === wunsch); const stand = async () => JSON.parse((await w()).inhalt);
    expect((await tu(team, 'POST v1/erledigt', { art: 'wunsch', id: wunsch, status: 'vielleicht' })).s).toBe(400);
    expect((await tu(team, 'POST v1/erledigt', { art: 'wunsch', id: wunsch, status: 'geplant' })).s).toBe(200); expect(await stand()).toMatchObject({ status: 'geplant', erledigt_am: null });
    const alt = await w(); const mit = async (fassung: number) => { const n = auftrag(); return team.ruf('POST v1/erledigt', { auftrag: n, art: 'wunsch', id: wunsch, status: 'abgelehnt', fassung, geheim: await S.verschliessen({ text: 'Mehr Comics', notiz: 'zu teuer' }, schloss, n) }); };
    expect(await mit(alt.fassung - 1)).toMatchObject({ s: 409, o: { art: 'veraltet' } }); expect((await mit(alt.fassung)).s).toBe(200);
    const jetzt = await w(); expect((await stand()).status).toBe('abgelehnt'); expect((await stand()).erledigt_am).toBeTruthy(); expect(jetzt.zu).not.toBe(alt.zu); expect(jetzt.inhalt).not.toContain('teuer');
    expect((await tu(team, 'POST v1/erledigt', { art: 'wunsch', id: wunsch, status: 'offen', geheim: 'zu teuer', fassung: jetzt.fassung })).s).toBe(400);
    await tu(team, 'POST v1/loeschen', { art: 'wunsch', id: wunsch, fassung: jetzt.fassung });
  });
  test('Ob Ebene 1 oben oder unten ist, bleibt gespeichert', async () => {
    const lager = async () => { const l = (await verwaltung()).einstellungen.find((e: any) => e.name === 'lager'); return { fassung: l.fassung, inhalt: JSON.parse(l.inhalt) }; }; const vorher = await lager();
    expect((await tu(team, 'PUT v1/einstellungen', { name: 'lager', ...vorher, inhalt: { ...vorher.inhalt, ebene1: 'oben' } })).s).toBe(200); expect((await lager()).inhalt.ebene1).toBe('oben');
    const jetzt = await lager(); await tu(team, 'PUT v1/einstellungen', { name: 'lager', ...jetzt, inhalt: { ...jetzt.inhalt, ebene1: 'mitte' } }); expect((await lager()).inhalt.ebene1).toBe('oben');
  });
  test('Eine Farbe in mehreren Fächern: derselbe Code, eine Gesamtzahl', async () => {
    const lager = async (faecher: number) => { const l = (await verwaltung()).einstellungen.find((e: any) => e.name === 'lager'); const fassung = l.fassung; const inhalt = JSON.parse(l.inhalt); return tu(team, 'PUT v1/einstellungen', { name: 'lager', fassung, inhalt: { ...inhalt, regale: [...inhalt.regale.filter((x: any) => x.id !== 'G'), { id: 'G', name: 'Graffitiregal', ebenen: 7, faecher }] } }); };
    expect((await lager(8)).s).toBe(200);
    const { id } = (await tu(team, 'POST v1/gegenstaende', { name: 'Dose Rot', code: 'neu', gesamtzahl: 9, platz: 'R:G:1:1', mehr: { art: 'spray', mindestbestand: 2 } })).o.gegenstand; const raeumen = (platz: string, wie?: string) => tu(team, 'POST v1/umraeumen', { platz, gegenstaende: [id], ...(wie ? { wie } : {}) });
    const jetzt = async () => { const g = (await bestand()).gegenstaende.find((x: any) => x.id === id); return [g.platz, ...g.auch]; };
    expect((await raeumen('R:G:3:8', 'dazu')).s).toBe(200); await raeumen('R:G:2:4', 'dazu'); await raeumen('R:G:3:8', 'dazu'); expect(await jetzt()).toEqual(['R:G:1:1', 'R:G:3:8', 'R:G:2:4']);
    expect(await lager(7)).toMatchObject({ s: 409, o: { fehler: expect.stringContaining('Ebene 3, Fach 8') } }); // auch ein weiteres Fach ist belegt
    const { fassung } = (await bestand()).gegenstaende.find((x: any) => x.id === id); expect((await tu(team, `PUT v1/gegenstaende/${id}`, { fassung, name: 'Dose Rot 2', platz: 'R:G:1:1', mehr: { mindestbestand: 3 } })).s).toBe(200); expect(await jetzt()).toHaveLength(3); // andere Angaben ändern lässt die Fächer stehen
    expect(await tu(team, `PUT v1/gegenstaende/${id}`, { fassung: fassung + 1, mehr: { weitere_plaetze: ['R:X:1'] } })).toMatchObject({ s: 400 });
    await raeumen('R:G:1:1', 'weg'); expect(await jetzt()).toEqual(['R:G:3:8', 'R:G:2:4']); await raeumen('R:G:2:4', 'weg'); expect(await raeumen('R:G:3:8', 'weg')).toMatchObject({ s: 409, o: { art: 'letztes_fach' } });
    expect(await raeumen('O:o1', 'dazu')).toMatchObject({ s: 400, o: { art: 'kein_fach' } }); expect(await raeumen('R:G:1:1', 'quer')).toMatchObject({ s: 400 });
    await raeumen('R:G:1:2', 'dazu'); await raeumen('O:o1'); expect(await jetzt()).toEqual(['O:o1']); // umräumen heißt: nur noch dort
    await raeumen('R:G:1:2', 'dazu'); expect(await jetzt()).toEqual(['R:G:1:2']); expect((await team.ruf(`GET v1/historie?art=gegenstand&id=${id}`)).o.historie.map((h: any) => h.was)).toContain('Steht jetzt auch hier: Graffitiregal · Ebene 3, Fach 8');
    expect((await tu(team, 'POST v1/loeschen', { art: 'gegenstand', id, fassung: (await bestand()).gegenstaende.find((x: any) => x.id === id).fassung })).s).toBe(200);
  });
  test('Weitere Angaben: nur bekannte, Notizen nur verschlüsselt', async () => {
    const nr = auftrag();
    const r = await team.ruf('POST v1/gegenstaende', { auftrag: nr, name: 'Roman', code: '9783161484100', mehr: { art: 'buch', buch: { isbn: '9783161484100', autoren: 'Beispiel', seiten: 12 }, preis: 9.5, mindestbestand: 2 }, geheim: await S.verschliessen({ anmerkungen: 'von Frau Muster geschenkt' }, schloss, nr) });
    expect(r.o.gegenstand).toMatchObject({ art: 'buch', autoren: 'Beispiel' });
    const v = (await verwaltung()).gegenstaende.find((x: any) => x.id === r.o.gegenstand.id);
    expect(JSON.parse(v.mehr)).toMatchObject({ preis: 9.5, mindestbestand: 2 });
    expect(await S.oeffnen(v.geheim, leitung.schluessel!, v.zu)).toEqual({ anmerkungen: 'von Frau Muster geschenkt' });
    for (const mehr of [{ anmerkungen: 'offen' }, { buch: { widmung: 'für Anna' } }, { preis: 'viel' }, { art: 'auto' }]) expect((await tu(team, 'POST v1/gegenstaende', { name: 'X', mehr })).s).toBe(400);
    expect(await tu(team, 'POST v1/gegenstaende', { name: 'X', geheim: 'Klartext' })).toMatchObject({ s: 400, o: { art: 'geheim' } });
  });
  test('Ausgeliehenes lässt sich weder löschen noch ausmustern', async () => {
    const g = (await tu(team, 'POST v1/gegenstaende', { name: 'Trommel', code: 'neu' })).o.gegenstand; const nr = auftrag();
    const a = await tablet.ruf('POST v1/ausleihen', { auftrag: nr, positionen: [{ gegenstand: g.id, menge: 1 }], rueckgabeGeplant: '2099-01-01', geheim: await S.verschliessen({ name: 'Jugendclub Muster' }, schloss, nr) });
    expect(await tu(team, 'POST v1/loeschen', { art: 'gegenstand', id: g.id, fassung: 1 })).toMatchObject({ s: 409, o: { art: 'noch_ausgeliehen' } });
    expect(await tu(team, `PUT v1/gegenstaende/${g.id}`, { fassung: 1, status: 'ausgemustert' })).toMatchObject({ s: 409, o: { art: 'noch_ausgeliehen' } });
    expect((await tu(team, 'POST v1/verlaengern', { vorgang: a.o.vorgang, bis: '2099-02-01' })).s).toBe(200);
    expect((await verwaltung()).ausleihen).toMatchObject([{ rueckgabe_geplant: '2099-02-01' }]);
  });
  test('Regale: belegte bleiben, verwechselbare Kennungen gehen nicht', async () => {
    const l = (await verwaltung()).einstellungen.find((e: any) => e.name === 'lager'); const lager = JSON.parse(l.inhalt);
    const speichern = (inhalt: object) => tu(team, 'PUT v1/einstellungen', { name: 'lager', fassung: l.fassung, inhalt });
    expect(await speichern({ ...lager, orte: [] })).toMatchObject({ s: 409, o: { art: 'noch_belegt' } });
    expect(await speichern({ ...lager, regale: [{ ...lager.regale[0], ebenen: 12 }, { id: 'A1', name: 'Neu', ebenen: 2 }] })).toMatchObject({ s: 409, o: { art: 'verwechselbar' } });
    expect((await speichern({ ...lager, regale: [...lager.regale, { id: 'B', name: 'Regal B', ebenen: 3 }] })).s).toBe(200);
    expect((await team.ruf('POST v1/nachschlagen', { codes: ['PLATZ-B3'] })).o.treffer[0].name).toBe('Regal B · Ebene 3');
  });
  test('Packliste, Mittelgeber, Inventur und Anleitung', async () => {
    const p = await tu(team, 'POST v1/eintraege', { art: 'packliste', inhalt: { name: 'Zeltlager', eintraege: [{ typ: 'artikel', id: 1, menge: 1 }] } });
    expect((await team.ruf('POST v1/nachschlagen', { codes: ['PAKET-0001'] })).o.treffer[0]).toMatchObject({ art: 'packliste', id: p.o.id, name: 'Zeltlager' });
    expect((await tu(team, `PUT v1/eintraege/${p.o.id}`, { art: 'packliste', fassung: 1, inhalt: { beschreibung: 'für den Sommer' } })).s).toBe(200);
    expect(JSON.parse((await bestand()).eintraege.find((e: any) => e.art === 'packliste').inhalt)).toMatchObject({ name: 'Zeltlager', beschreibung: 'für den Sommer', barcode: 'PAKET-0001' });
    const m = await tu(team, 'POST v1/eintraege', { art: 'mittelgeber', inhalt: { name: 'Landkreis', zweckbindung_bis: '2030-12-31' } });
    const g = (await tu(team, 'POST v1/gegenstaende', { name: 'Zelt', mehr: { foerderer_id: m.o.id } })).o.gegenstand; expect(g.name).toBe('Zelt');
    expect(await tu(team, 'POST v1/loeschen', { art: 'mittelgeber', id: m.o.id, fassung: 1 })).toMatchObject({ s: 409, o: { art: 'nicht_leer' } });
    expect((await tu(team, 'POST v1/eintraege', { art: 'inventur', inhalt: { bereich: 'alle', status: 'laeuft' } })).s).toBe(201);
    expect((await tu(team, 'POST v1/eintraege', { art: 'inventur', inhalt: { bereich: 'alle', status: 'laeuft' } })).o.art).toBe('laeuft_schon');
    expect((await tu(team, 'POST v1/eintraege', { art: 'anleitung', inhalt: { titel: ' ' } })).s).toBe(400);
    expect((await tu(team, 'POST v1/eintraege', { art: 'vormerkung', inhalt: {} })).s).toBe(400);
  });
  test('Papier-Fotos einer Anleitung: ordnen und weglassen, auch die Tablets erfahren es', async () => {
    const foto = async (n: number) => { const r = await team.ruf('POST v1/fotos', new Uint8Array([...PNG, n])); return r.o.foto as string; }; const [a, b] = [await foto(1), await foto(2)]; expect(a).not.toBe(b);
    const n = (await tu(team, 'POST v1/eintraege', { art: 'anleitung', inhalt: { titel: 'Zelt' }, fotos: [a, b] })).o.id; const namen = (o: any) => Object.fromEntries(Object.entries(o.bilder).filter(([k]) => k.startsWith(`anleitung:${n}:`)));
    const vorher = await bestand(); expect(namen(vorher)).toEqual({ [`anleitung:${n}:0`]: a, [`anleitung:${n}:1`]: b });
    const aendern = (fassung: number, fotos?: unknown) => tu(team, `PUT v1/eintraege/${n}`, { art: 'anleitung', fassung, inhalt: { titel: 'Zelt' }, ...(fotos === undefined ? {} : { fotos }) });
    expect((await aendern(1, ['0'.repeat(64)])).s).toBe(400); expect((await aendern(1, 'x')).s).toBe(400); expect((await aendern(1)).s).toBe(200); expect(namen(await bestand())).toEqual(namen(vorher));
    expect((await aendern(2, [b])).s).toBe(200); expect(namen(await bestand())).toEqual({ [`anleitung:${n}:0`]: b }); expect(namen((await tablet.ruf(`GET v1/bestand?seit=${vorher.stand}`)).o)).toEqual({ [`anleitung:${n}:0`]: b, [`anleitung:${n}:1`]: null });
    expect((await aendern(3, [])).s).toBe(200); expect(namen(await bestand())).toEqual({});
  });
  test('Was keine Anleitung braucht', async () => {
    const setzen = (inhalt: unknown, fassung = 0, g = team) => tu(g, 'PUT v1/einstellungen', { name: 'anleitung_frei', fassung, inhalt }); for (const falsch of [['person:1'], [1], 'box:1', { a: 'box:1' }]) expect((await setzen(falsch)).s).toBe(400);
    expect((await setzen(['box:1'], 0, tablet)).s).toBe(403); expect((await setzen(['box:1', 'artikel:2', 'box:1'])).s).toBe(200); const e = (await verwaltung()).einstellungen.find((x: any) => x.name === 'anleitung_frei'); expect(JSON.parse(e.inhalt)).toEqual(['box:1', 'artikel:2']); expect((await setzen([], 1)).s).toBe(200);
  });
  test('Zu zweit zählen: jeder schickt nur seine Zahlen, Widersprüche überschreiben nichts', async () => {
    const lauf = async () => { const e = (await verwaltung()).eintraege.find((x: any) => x.art === 'inventur'); return { ...e, ...JSON.parse(e.inhalt) }; };
    const i = await lauf(); const z = (g: Geraet, gezaehlt: unknown) => tu(g, 'POST v1/zaehlen', { inventur: i.id, gezaehlt });
    expect((await z(team, [{ id: 1, menge: 3, vorher: null }])).o.anders).toEqual([]);
    expect((await z(leitung, [{ id: 2, menge: 5, vorher: null }, { id: 1, menge: 3, vorher: null }])).o.anders).toEqual([]); // gleich gezählt ist kein Widerspruch
    expect((await z(leitung, [{ id: 1, menge: 4, vorher: null }, { id: 3, menge: 1, vorher: null }])).o.anders).toEqual([{ id: 1, menge: 3 }]);
    expect((await lauf()).gezaehlt).toEqual([{ id: 1, menge: 3 }, { id: 2, menge: 5 }, { id: 3, menge: 1 }]);
    expect((await z(leitung, [{ id: 1, menge: 4, vorher: 3 }])).o.anders).toEqual([]);
    for (const falsch of [[], 'x', [{ id: 1 }], [{ id: 1, menge: -1 }], [{ id: 1, menge: 2, vorher: 'x' }]]) expect((await z(team, falsch)).s).toBe(400);
    expect((await tu(tablet, 'POST v1/zaehlen', { inventur: i.id, gezaehlt: [{ id: 1, menge: 1 }] })).s).toBe(403);
    const ende = (fassung: number) => tu(team, `PUT v1/eintraege/${i.id}`, { art: 'inventur', fassung, inhalt: { status: 'abgeschlossen' } });
    expect((await ende(i.fassung)).o.art).toBe('veraltet'); expect((await ende((await lauf()).fassung)).s).toBe(200);
    expect(await z(team, [{ id: 2, menge: 1, vorher: 5 }])).toMatchObject({ s: 409, o: { art: 'abgeschlossen' } }); expect((await lauf()).gezaehlt).toHaveLength(3);
  });
  test('Statistik zählt ohne Namen', async () => {
    const s = (await team.ruf('GET v1/statistik?von=2020-01-01&bis=2099-12-31')).o;
    expect(s.zahlen).toMatchObject({ ausleihen: 1, stueck: 1, schaeden: 0 }); expect(s.beliebt[0].name).toBe('Trommel'); expect(JSON.stringify(s)).not.toContain('geheim');
  });
});

describe('PIN am Tablet', () => {
  test('Ohne PIN nur Kiosk, mit PIN Verwaltung, aber nie Leitung', async () => {
    expect((await tablet.ruf('GET v1/verwaltung')).s).toBe(403);
    expect(await tablet.ruf('POST v1/freigabe', { pin: '4071' })).toMatchObject({ s: 409, o: { art: 'pin_fehlt' } });
    expect((await team.ruf('POST v1/pin', { pin: '4071' })).s).toBe(403);
    expect((await leitung.ruf('POST v1/pin', { pin: '1234' })).o.art).toBe('pin');
    expect((await leitung.ruf('POST v1/pin', { pin: '4071' })).s).toBe(200);
    const f = (await tablet.ruf('POST v1/freigabe', { pin: '4071' })).o.freigabe;
    const mit = (g: Geraet, weg: string, d?: object) => ruf(php.adresse, weg, d, { Authorization: `Bearer ${g.zugang}`, 'X-Freigabe': f });
    expect((await mit(tablet, 'GET v1/verwaltung')).s).toBe(200);
    expect((await mit(tablet, 'GET v1/konten')).s).toBe(403);
    const anderes = await anmelden(php.adresse, TABLET, 'Tablet 2');
    expect((await mit(anderes, 'GET v1/verwaltung')).s).toBe(403); // gilt nur für das eine Tablet
    await mit(tablet, 'POST v1/freigabe-ende', {});
    expect(await mit(tablet, 'GET v1/verwaltung')).toMatchObject({ s: 403, o: { art: 'pin_noetig' } });
    for (let i = 0; i < 5; i++) expect((await tablet.ruf('POST v1/freigabe', { pin: '0000' })).s).toBe(401);
    expect(await tablet.ruf('POST v1/freigabe', { pin: '4071' })).toMatchObject({ s: 429, o: { art: 'pause' } }); // auch die richtige hilft jetzt nicht
    expect((await anderes.ruf('POST v1/freigabe', { pin: '4071' })).s).toBe(200);
  });
});

describe('Mails ans Team', () => {
  test('Neue Meldung: genau eine Mail, ohne Namen und ohne Text', async () => {
    expect((await leitung.ruf('POST v1/benachrichtigung', { an: ['kein-at'], was: [] })).s).toBe(400);
    expect((await leitung.ruf('POST v1/benachrichtigung', { an: ["a@example.org\r\nBcc: b@example.org"], was: [] })).s).toBe(400);
    expect((await leitung.ruf('POST v1/benachrichtigung', { an: ['team@example.org'], was: ['meldung', 'wunsch'] })).s).toBe(200);
    expect((await team.ruf('GET v1/benachrichtigung')).s).toBe(403);
    await tablet.ruf('POST v1/melden', { version: 'x' });
    expect(mailText()).toBe('');
    const nr = auftrag(); const a = (await verwaltung()).ausleihen[0];
    expect((await tablet.ruf('POST v1/rueckgaben', { auftrag: nr, positionen: [{ position: a.positionen[0].id, menge: 1 }], kaputt: true, geheim: await S.verschliessen({ name: 'Jugendclub Muster', meldung_details: 'Fell gerissen' }, schloss, nr) })).s).toBe(201);
    await Promise.all([tablet.ruf('POST v1/melden', { version: 'x' }), team.ruf('POST v1/melden', { version: 'x' })]);
    await tablet.ruf('POST v1/melden', { version: 'x' });
    const t = mailText(); expect(t.match(/^To: /gm)).toHaveLength(1);
    expect(t).toContain('To: team@example.org'); expect(t).toContain('1 neue Meldung'); expect(t).not.toMatch(/Muster|gerissen|Trommel/);
    const m = (await verwaltung()).meldungen; expect(m).toHaveLength(1);
    const nur = async (n: string) => (await team.ruf(`GET v1/verlauf?nur=${n}`)).o.vorgaenge; expect((await nur('meldung')).map((x: any) => x.id)).toEqual([m[0].id]); expect((await nur('ausleihe')).every((x: any) => x.art === 'ausleihe')).toBe(true); expect((await nur('rueckgabe')).every((x: any) => x.art === 'rueckgabe')).toBe(true); expect((await nur('verbrauch')).every((x: any) => x.positionen.some((p: any) => p.verbraucht))).toBe(true);
    expect((await tu(team, 'POST v1/erledigt', { art: 'meldung', id: m[0].id })).s).toBe(200); expect((await verwaltung()).meldungen).toEqual([]);
  });
});

describe('Sicherung', () => {
  test('Kopie holen, prüfen, als Datei speichern und auf einem neuen Server mit dem Papier-Schlüssel einlesen', async () => {
    const foto = (await team.ruf('POST v1/fotos', PNG)).o.foto; await tu(team, 'POST v1/gegenstaende', { name: 'Mit Foto', foto });
    const roh = (await tablet.ruf('GET v1/sicherung')).o;
    expect(JSON.stringify(roh)).not.toContain('Jugendclub Muster');
    const k = await pruefen(roh, tablet.schluessel!); expect(k.fotos).toEqual([foto]);
    const kaputt = structuredClone(k); const v = kaputt.zeilen.find(([t]) => t === 'vorgaenge')![1]; v.geheim = `${String(v.geheim).slice(0, -6)}AAAAAA`;
    await expect(pruefen(kaputt, tablet.schluessel!)).rejects.toThrow('lässt sich nicht öffnen');
    await tablet.ruf('POST v1/melden', { version: 'x', kopie: '2026-01-02' }); expect((await verwaltung()).sicherung).toMatchObject({ kopie: '2026-01-02', pin: true });
    const datei = JSON.parse(await (await alsDatei(k, async () => PNG, () => {})).text()) as Kopie;

    const neu = await phpStarten({ port: 8804, app: APP, version: 'test' });
    try {
      const n = await einrichten(neu);
      await expect(zumOeffnen(datei, n.leitung.schluessel!, '')).rejects.toThrow('vom Papier');
      await expect(zumOeffnen(datei, n.leitung.schluessel!, 'FALSCH')).rejects.toThrow('passt nicht');
      const alt = await zumOeffnen(datei, n.leitung.schluessel!, papier.toLowerCase());
      const teile = await einlesenVorbereiten(datei, alt, n.schloss, { foto: async (b) => (await n.leitung.ruf('POST v1/fotos', b)).o.foto, teil: async (nr, b) => { expect((await n.leitung.ruf(`POST v1/uebernahme/${nr}`, b)).s).toBe(201); } }, () => {});
      const r = await tu(n.leitung, 'POST v1/uebernahme', { teile }); expect(r, JSON.stringify(r.o)).toMatchObject({ s: 200 });
      const ohne = (x: Kopie) => x.zeilen.map(([t, { geheim, ...z }]) => [t, z, !!geheim]);
      const dort = (await n.leitung.ruf('GET v1/sicherung')).o as Kopie; expect(ohne(dort)).toEqual(ohne(k)); expect(dort.fotos).toEqual([foto]);
      const a = dort.zeilen.find(([t, z]) => t === 'vorgaenge' && z.art === 'ausleihe')![1]; expect(await S.oeffnen(a.geheim as string, n.leitung.schluessel!, a.auftrag as string)).toEqual({ name: 'Jugendclub Muster' });
    } finally { neu.ende(); }
  });
  test('Tagesstand zurückholen: alles oder nichts, danach holen die Geräte alles neu', async () => {
    const s = (await leitung.ruf('GET v1/staende')).o.staende; expect(s).toHaveLength(1); expect((await team.ruf('GET v1/staende')).s).toBe(403);
    const { stand } = await bestand(); const nr = auftrag();
    const r = await leitung.ruf('POST v1/zurueckholen', { auftrag: nr, stand: s[0].zeit }); expect(r.s, JSON.stringify(r.o)).toBe(200);
    expect((await leitung.ruf('POST v1/zurueckholen', { auftrag: nr, stand: s[0].zeit })).o.wiederholt).toBe(true);
    const b = (await team.ruf(`GET v1/bestand?seit=${stand}`)).o; expect(b).toMatchObject({ alles: true, gegenstaende: [] }); // vor der ersten Änderung war noch nichts da
    expect(readdirSync(path.join(php.daten, 'staende')).filter((f) => f.includes('vor-zurueckholen'))).toHaveLength(1); // die Wiederholung legt keine zweite an
    const kopie = path.join(ordner, 'x.sqlite'); writeFileSync(kopie, readFileSync(path.join(php.daten, 'staende', readdirSync(path.join(php.daten, 'staende')).find((f) => f.includes('vor-zurueckholen'))!)));
    expect((new DatabaseSync(kopie).prepare('SELECT COUNT(*) AS n FROM gegenstaende').get() as { n: number }).n).toBeGreaterThan(3); // der Stand davor ist gesichert
  });
});
