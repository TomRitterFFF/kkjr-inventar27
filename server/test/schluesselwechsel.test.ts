/* Stufe 8 auf dem Server: neuer Schlüssel nach einem Diebstahl, danach alte Tagesstände und wartende Buchungen. Dazu die Liste der Generalprobe */
import { afterAll, beforeAll, expect, test } from 'vitest';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import * as S from '../../kern/schluessel.ts';
import { anmelden, APP, auftrag, einrichten, LEITUNG, ruf, TABLET, TEAM, type Geraet, type Server } from './hilfe.ts';

const B = 'bereich=probe'; let php: Server; let leitung: Geraet; let tablet: Geraet; let team: Geraet; let alt: S.Schluessel; let papier: string; let papierNeu = '';
const TABELLEN = ['boxen', 'gegenstaende', 'vorgaenge', 'positionen', 'eintraege', 'einstellungen', 'bilder', 'gruppen'];
beforeAll(async () => {
  php = await phpStarten({ port: 8811, app: APP, version: 'test' }); let e = await einrichten(php); leitung = e.leitung; papier = e.papier;
  [tablet, team] = await Promise.all([anmelden(php.adresse, TABLET, 'Tablet'), anmelden(php.adresse, TEAM, 'Laptop')]); alt = leitung.schluessel!;
  await leitung.ruf(`POST v1/probe?${B}`, { umfang: 'klein' });
});
afterAll(() => { const p = php.probleme(); php.ende(); expect(p).toEqual([]); });

const leihen = async (wer: Geraet, name: string, schluessel: S.Schluessel, nr = auftrag(), mehr = '', gegenstand = 7) => ({ nr, r: await wer.ruf(`POST v1/ausleihen?${B}${mehr}`, { auftrag: nr, zeit: '2026-12-31 10:00:00', positionen: [{ gegenstand, menge: 1 }], rueckgabeGeplant: null, geheim: await S.verschliessen({ name }, schluessel.schloss, nr) }) });
const offen = async (wer: Geraet) => (await wer.ruf(`GET v1/ausleihen?${B}`)).o.ausleihen as { auftrag: string; geheim: string | null }[];
const nameVon = async (wer: Geraet, nr: string) => { const a = (await offen(wer)).find((x) => x.auftrag === nr)!; return S.oeffnen<{ name: string }>(a.geheim!, wer.schluessel!, nr); };
const fremd = async (kennung: string) => { let n = 0; for (const b of ['echt', 'probe']) for (const t of TABELLEN) n += Number((await php.db(`bestand-${b}`, `SELECT COUNT(*) AS n FROM ${t} WHERE geheim IS NOT NULL AND substr(geheim, 4, 16) <> '${kennung}'`))[0]!.n); return n; };
const beweis = async (passwort = LEITUNG.passwort) => S.ausPasswort(LEITUNG.name, passwort, (await ruf(php.adresse, 'GET v1')).o.salz);

/** Wie abgleich/schluesselwechsel.ts: abholen, neu verschlüsseln, ablegen */
async function ablegen(oeffner: S.Schluessel, schloss: string, bereiche = ['echt', 'probe'], nurFremd = '') {
  for (const b of bereiche) for (const t of TABELLEN) for (let ab: number | null = 0; ab !== null;) {
    const { o } = await leitung.ruf(`GET v1/schluesselteile?bereich=${b}&tabelle=${t}&ab=${ab}${nurFremd}`); const teile: Record<string, string> = {};
    for (const x of o.teile) teile[await S.pruefwert(x.geheim)] = await S.verschliessen(await S.oeffnen(x.geheim, oeffner, x.zu), schloss, x.zu);
    if (o.teile.length) expect((await leitung.ruf('POST v1/schluesselteile', { teile })).s).toBe(200);
    ab = o.weiter;
  }
}
const privat = async () => { const a = await beweis(); return S.tresorOeffnen((await leitung.ruf('POST v1/tresor', { eigenerBeweis: a.beweis })).o.tresor, a.tresorSchluessel); };
let alterAuftrag = '';

test('Der Wechsel tauscht alles auf einmal, und nichts, solange etwas fehlt', async () => {
  alterAuftrag = (await leihen(tablet, 'Kim Vorher', alt)).nr;
  const g = auftrag(); expect((await leitung.ruf(`POST v1/gruppen?${B}`, { auftrag: g, kennwert: await S.codeKennwert('ABCD-EFGH'), geheim: await S.verschliessen({ name: 'Nord', code: 'ABCD-EFGH' }, alt.schloss, g) })).s).toBe(201);
  const p = await privat(); const paar = await S.paarNeu(); const a = await beweis(); papierNeu = S.wiederherstellungNeu(); const kennungAlt = await S.kennung(alt.schloss);
  const neu = {
    schloss: paar.schloss, tresor: await S.tresorPacken(paar.privat, paar.schloss, a.tresorSchluessel), notTresor: await S.tresorPacken(paar.privat, paar.schloss, await S.ausWiederherstellung(papierNeu)), eigenerBeweis: a.beweis,
    alte: [{ kennung: kennungAlt, geheim: await S.verschliessen({ schloss: p.schloss, privat: S.zuB64(p.privat) }, paar.schloss, `schluessel:${kennungAlt}`) }],
  };
  // Nur die Leitung, nur mit dem eigenen Passwort, nur mit dem alten Schlüssel im Gepäck
  for (const wer of [tablet, team]) { expect((await wer.ruf('POST v1/schluesselwechsel', neu)).s).toBe(403); expect((await wer.ruf(`GET v1/schluesselteile?${B}&tabelle=vorgaenge`)).s).toBe(403); }
  expect(await leitung.ruf('POST v1/schluesselwechsel', { ...neu, eigenerBeweis: 'a'.repeat(64) })).toMatchObject({ s: 401, o: { art: 'falsch' } });
  expect((await leitung.ruf('POST v1/schluesselwechsel', { ...neu, alte: [] })).s).toBe(400);
  expect(await leitung.ruf('POST v1/schluesselwechsel', neu)).toMatchObject({ s: 409, o: { art: 'zwischendurch' } });
  await ablegen(alt, paar.schloss);
  const spaet = (await leihen(tablet, 'Robin Zwischendurch', alt)).nr; // während des Wechsels wird weiter gebucht
  expect(await leitung.ruf('POST v1/schluesselwechsel', neu)).toMatchObject({ s: 409, o: { art: 'zwischendurch' } });
  expect(await fremd(kennungAlt)).toBe(0); expect((await nameVon(tablet, spaet)).name).toBe('Robin Zwischendurch'); // nichts ist halb getauscht
  await ablegen(alt, paar.schloss); const r = await leitung.ruf('POST v1/schluesselwechsel', neu); expect(r.s, JSON.stringify(r.o)).toBe(200);
  expect(await fremd(await S.kennung(paar.schloss))).toBe(0); expect(await php.db('zugang', 'SELECT * FROM wechsel')).toEqual([]);
  await php.db('zugang', "UPDATE geraete SET seit = (SELECT wert FROM merker WHERE name = 'gewechselt') WHERE konto = 'team'"); // in derselben Sekunde angemeldet
  for (const wer of [leitung, tablet, team]) expect(await wer.ruf(`GET v1/bestand?${B}`)).toMatchObject({ s: 401, o: { art: 'anmelden', fehler: expect.stringContaining('gewechselt') } });
  leitung = await anmelden(php.adresse, LEITUNG, 'Laptop'); expect(leitung.schluessel!.schloss).toBe(paar.schloss);
  expect((await nameVon(leitung, alterAuftrag)).name).toBe('Kim Vorher'); expect((await nameVon(leitung, spaet)).name).toBe('Robin Zwischendurch');
  const v = (await leitung.ruf(`GET v1/verwaltung?${B}`)).o.unterwegs.gruppen[0]; expect(await S.oeffnen(v.geheim, leitung.schluessel!, v.zu)).toMatchObject({ name: 'Nord' });
  await expect(S.oeffnen(v.geheim, alt, v.zu)).rejects.toThrow(); // der gestohlene Schlüssel nützt nichts mehr
});

test('Wer Namen liest, braucht ein neues Passwort, alle anderen melden sich einfach neu an', async () => {
  await expect(anmelden(php.adresse, TABLET, 'Tablet')).rejects.toThrow(/stimmt nicht/);
  team = await anmelden(php.adresse, TEAM, 'Laptop');
  expect((await leitung.ruf('GET v1/konten')).o.konten).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'tablet', liestNamen: true, wartet: true }), expect.objectContaining({ name: 'team', liestNamen: false, wartet: false }), expect.objectContaining({ name: 'leitung', wartet: false })]));
  const p = await privat(); const x = await S.ausPasswort(TABLET.name, 'neues tablet passwort', (await ruf(php.adresse, 'GET v1')).o.salz);
  expect((await leitung.ruf('POST v1/passwort', { name: 'tablet', beweis: x.beweis, tresor: await S.tresorPacken(p.privat, p.schloss, x.tresorSchluessel), eigenerBeweis: (await beweis()).beweis })).s).toBe(200);
  tablet = await anmelden(php.adresse, { name: 'tablet', passwort: 'neues tablet passwort' }, 'Tablet'); expect((await nameVon(tablet, alterAuftrag)).name).toBe('Kim Vorher');
});

test('Der neue Zettel öffnet neue Kopien, der alte die von früher', async () => {
  const k = (await leitung.ruf(`GET v1/sicherung?${B}`)).o; expect((await S.tresorOeffnen(k.notTresor, await S.ausWiederherstellung(papierNeu))).schloss).toBe(leitung.schluessel!.schloss);
  await expect(S.tresorOeffnen(k.notTresor, await S.ausWiederherstellung(papier))).rejects.toThrow();
});

test('Eine Buchung, die während des Wechsels wartete, zählt neu verschlüsselt genau einmal', async () => {
  const nr = auftrag(); expect(await (await leihen(tablet, 'Sam Wartend', alt, nr)).r).toMatchObject({ s: 409, o: { art: 'schloss_alt' } });
  const { o } = await tablet.ruf('GET v1/schluessel'); const k = o.alte[0]; const p = await S.oeffnen<{ schloss: string; privat: string }>(k.geheim, tablet.schluessel!, `schluessel:${k.kennung}`); // auch das Tablet kommt an den früheren Schlüssel
  expect((await S.schluesselLaden({ schloss: p.schloss, privat: S.vonB64(p.privat) })).schloss).toBe(alt.schloss);
  expect((await leihen(tablet, 'Sam Wartend', tablet.schluessel!, nr, '&nachtrag=1')).r.s).toBe(201);
  expect((await leihen(tablet, 'Sam Wartend', tablet.schluessel!, nr, '&nachtrag=1')).r.o.wiederholt).toBe(true); // Antwort verloren, noch einmal neu verschlüsselt
  expect((await leihen(tablet, 'Sam Wartend', tablet.schluessel!, nr, '&nachtrag=1', 3)).r).toMatchObject({ s: 409, o: { art: 'auftrag_vergeben' } }); // etwas anderes unter derselben Nummer geht nicht
  expect((await offen(tablet)).filter((a) => a.auftrag === nr)).toHaveLength(1);
});

test('Ein Tagesstand von vor dem Wechsel: Die Namen werden mit dem früheren Schlüssel wieder lesbar', async () => {
  const s = (await leitung.ruf(`GET v1/staende?${B}`)).o; expect(s.fremd).toBe(0);
  // Der Tagesstand von heute früh kennt noch keine Namen. Deshalb kommt hier ein alter Name von Hand hinein
  const alterName = await S.verschliessen({ name: 'Kim Vorher' }, alt.schloss, alterAuftrag); await php.db('bestand-probe', `UPDATE vorgaenge SET geheim = '${alterName}' WHERE auftrag = '${alterAuftrag}'`);
  expect((await leitung.ruf(`GET v1/staende?${B}`)).o.fremd).toBe(1);
  await ablegen(alt, leitung.schluessel!.schloss, ['probe'], '&fremd=1'); expect((await leitung.ruf(`POST v1/nachverschliessen?${B}`, { ohne: [] })).o).toEqual({ fehlt: 0, neu: 1 });
  expect((await leitung.ruf(`GET v1/staende?${B}`)).o.fremd).toBe(0); expect((await nameVon(tablet, alterAuftrag)).name).toBe('Kim Vorher');
});

test('Generalprobe: alle sehen dieselbe Liste, ein Fehler lässt die zwei Wochen neu beginnen, Übungsdaten löschen sie nicht', async () => {
  expect((await tablet.ruf('GET v1/generalprobe')).s).toBe(403); expect((await team.ruf('GET v1/generalprobe')).o).toMatchObject({ seit: null, faelle: {} });
  await team.ruf('POST v1/generalprobe', { fall: 'j-ausleihen', ergebnis: 'gut' }); await leitung.ruf('POST v1/generalprobe', { fall: 'n-strom', ergebnis: 'schlecht' });
  await leitung.ruf(`POST v1/probe?${B}`, { umfang: 'klein' }); const x = (await team.ruf('GET v1/generalprobe')).o;
  expect(x).toMatchObject({ seit: x.heute, fehler: x.heute, faelle: { 'j-ausleihen': { e: 'gut' }, 'n-strom': { e: 'schlecht' } } });
  expect((await team.ruf('POST v1/generalprobe', { fall: 'n-strom', ergebnis: null })).o.faelle).not.toHaveProperty('n-strom');
  for (const d of [{ fall: 'Kim war hier!', ergebnis: 'gut' }, { fall: 'j-box', ergebnis: 'vielleicht' }, { fall: 'j-box', ergebnis: 'gut', notiz: 'x' }]) expect((await team.ruf('POST v1/generalprobe', d)).s).toBe(400);
});
