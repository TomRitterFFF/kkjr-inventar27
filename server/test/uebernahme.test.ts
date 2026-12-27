/* Übernahme aus der bisherigen App gegen den echten Server: Die Muster-Sicherung muss genau das Muster-Ergebnis liefern */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { sicherungLesen } from '../../importieren/alt.ts';
import { ERGEBNIS, muster, MUSTER, notfallkopie, PAPIER } from '../../importieren/hilfe.ts';
import { vorbereiten } from '../../importieren/uebernehmen.ts';
import { oeffnen, verschliessen } from '../../kern/schluessel.ts';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import { anmelden, APP, auftrag, einrichten, TABLET, TEAM, type Geraet, type Server } from './hilfe.ts';

let php: Server; let leitung: Geraet; let tablet: Geraet; let team: Geraet; let schloss: string;
beforeAll(async () => {
  php = await phpStarten({ port: 8797, app: APP, version: 'test' });
  ({ leitung, schloss } = await einrichten(php));
  [tablet, team] = await Promise.all([anmelden(php.adresse, TABLET, 'Tablet'), anmelden(php.adresse, TEAM, 'Laptop')]);
});
afterAll(() => { const p = php?.probleme() ?? []; php?.ende(); expect(p).toEqual([]); });

const B = 'bereich=probe';
const senden = async (d: object | string, papier = '') => {
  const v = await vorbereiten(await sicherungLesen(typeof d === 'string' ? d : JSON.stringify(d), papier), schloss, {
    foto: async (b) => (await leitung.ruf(`POST v1/fotos?${B}`, b)).o.foto ?? null,
    teil: async (nr, b) => { const r = await leitung.ruf(`POST v1/uebernahme/${nr}?${B}`, b); if (r.s !== 201) throw new Error(JSON.stringify(r.o)); },
  }, () => {});
  return { v, r: await leitung.ruf(`POST v1/uebernahme?${B}`, { auftrag: auftrag(), teile: v.teile }) };
};
const db = <T = any>(sql: string): T[] => {
  const d = new DatabaseSync(path.join(php.daten, readdirSync(php.daten).find((x) => /^bestand-probe-.*\.sqlite$/.test(x))!), { readOnly: true });
  try { return d.prepare(sql).all() as T[]; } finally { d.close(); }
};
const bestand = async () => (await tablet.ruf(`GET v1/bestand?${B}`)).o;
const ART: Record<string, string> = { gegenstand: 'artikel', packliste: 'paket' };

/** Dieselben Fragen, die erzeugen.js der bisherigen App gestellt hat, an den neuen Server */
async function ergebnis() {
  const codes = Object.keys(ERGEBNIS.scans); const b = await bestand();
  const { treffer } = (await tablet.ruf(`POST v1/nachschlagen?${B}`, { codes })).o;
  const zahl = (t: string, wo = '1') => db(`SELECT COUNT(*) AS n FROM ${t} WHERE ${wo}`)[0].n;
  const eintraege = (art: string) => zahl('eintraege', `art = '${art}'`);
  const naechster = (p: string) => { const n = db(`SELECT form FROM codes WHERE form LIKE '${p}-%'`).map((x) => Number(x.form.slice(p.length + 1))); return `${p}-${String(Math.max(0, ...n) + 1).padStart(4, '0')}`; };
  return {
    anzahl: { euroboxen: zahl('boxen'), artikel: zahl('gegenstaende'), vorgaenge: zahl('vorgaenge'), vorgang_positionen: zahl('positionen'), foerderer: eintraege('mittelgeber'), vormerkungen: eintraege('vormerkung'), pakete: eintraege('packliste'), inventuren: eintraege('inventur'), anleitungen: eintraege('anleitung') },
    scans: Object.fromEntries(treffer.map((t: any) => [t.code, t.art === null ? { fehler: 404 } : t.art === 'platz' ? { typ: 'platz', platz: t.platz, text: t.name } : { typ: ART[t.art] ?? t.art, id: t.id, name: t.name }])),
    lager: b.lager,
    raumplan: JSON.parse(db("SELECT inhalt FROM einstellungen WHERE name = 'raumplan'")[0].inhalt),
    plaetze: [...b.boxen.map((x: any) => [`box:${x.id}`, x.platz]), ...b.gegenstaende.map((x: any) => [`artikel:${x.id}`, x.platz])],
    bestand: b.gegenstaende.sort((x: any, y: any) => x.name.localeCompare(y.name, 'de', { sensitivity: 'base' })).map((g: any) => ({ id: g.id, gesamt: g.gesamtzahl, ausgeliehen: g.ausgeliehen, verfuegbar: g.frei })),
    fotos: db('SELECT name FROM bilder ORDER BY name').map((x) => x.name),
    naechste_codes: { box: naechster('BOX'), artikel: naechster('ART'), paket: naechster('PAKET') },
  };
}

test('Muster-Sicherung ergibt genau das Muster-Ergebnis', async () => {
  await leitung.ruf(`POST v1/probe?${B}`, { umfang: 'gross' }); // vorher liegt schon etwas anderes da
  const { v, r } = await senden(MUSTER);
  expect(r).toMatchObject({ s: 200, o: { anzahl: { boxen: 5, gegenstaende: 19, vorgaenge: 2, positionen: 3 } } });
  expect(v.hinweise.liste).toEqual([]);
  expect(await ergebnis()).toEqual(ERGEBNIS);
});

test('Namen, Unterschrift und Notizen liegen nur verschlüsselt auf dem Server, Tablets können sie öffnen', async () => {
  const dateien = readdirSync(php.daten, { recursive: true }).map((d) => path.join(php.daten, String(d))).filter((d) => statSync(d).isFile());
  const alles = Buffer.concat(dateien.map((d) => readFileSync(d))); const m = muster();
  for (const t of ['Jugendclub Muster', 'Mehr Spiele für draußen', 'JA-2025-017', m.fotos.find((f: any) => f.id.startsWith('unterschrift')).data.slice(30, 90)]) expect(alles.includes(t), t).toBe(false);
  expect(alles.includes('Bierzeltgarnitur')).toBe(true); // die Suche selbst funktioniert
  const [a] = (await tablet.ruf(`GET v1/ausleihen?${B}`)).o.ausleihen;
  expect(await oeffnen(a.geheim, tablet.schluessel!, a.auftrag)).toEqual({ name: 'Jugendclub Muster', unterschrift: m.vorgaenge[0].unterschrift });
  const [v] = db("SELECT * FROM eintraege WHERE art = 'vormerkung'");
  expect(await oeffnen(v.geheim, tablet.schluessel!, v.zu)).toEqual({ name: 'Jugendclub Muster' });
  await expect(oeffnen(v.geheim, tablet.schluessel!, 'vormerkung:2')).rejects.toThrow(); // lässt sich nicht an etwas anderes hängen
  const [u] = db("SELECT * FROM bilder WHERE name = 'unterschrift:1'");
  expect([u.foto, (await oeffnen<any>(u.geheim, tablet.schluessel!, 'bild:unterschrift:1')).bild]).toEqual([null, m.fotos[2].data]);
  expect((await tablet.ruf(`GET v1/katalog?${B}`)).o.art).toBe('katalog_zu'); // echte Daten zeigt der Katalog erst nach Freigabe
});

test('Danach geht es normal weiter: zurückgeben, neue Nummern, Prüfsperre', async () => {
  expect((await tablet.ruf(`POST v1/rueckgaben?${B}`, { auftrag: auftrag(), positionen: [{ position: 1, menge: 1 }] })).s).toBe(201);
  const neu = (await team.ruf(`POST v1/gegenstaende?${B}`, { auftrag: auftrag(), name: 'Neu', code: 'neu' })).o.gegenstand;
  expect(neu.code).toBe('ART-0008'); expect(neu.id).toBeGreaterThan(19);
  const d = muster(); d.euroboxen[2].pruefungen = [{ id: 'x', bezeichnung: 'Elektroprüfung', faellig: '2020-01-01', sperren: true }];
  expect((await senden(d)).r.s).toBe(200);
  const g = (await bestand()).gegenstaende.find((x: any) => x.name === 'Funkmikrofon');
  expect([g.gesperrt, g.frei]).toEqual([true, 0]);
  const nr = auftrag();
  expect((await tablet.ruf(`POST v1/ausleihen?${B}`, { auftrag: nr, positionen: [{ gegenstand: g.id, menge: 1 }], geheim: await verschliessen({ name: 'x' }, schloss, nr) })).o.fehler).toContain('muss erst geprüft werden');
});

test('Beliebig oft wiederholbar, auch aus der Notfall-Kopie, doppelt gesendet zählt einmal', async () => {
  const { r } = await senden(await notfallkopie(muster()), PAPIER);
  expect(r.s).toBe(200);
  expect(await ergebnis()).toEqual(ERGEBNIS);
  const v = await vorbereiten(await sicherungLesen(MUSTER), schloss, { foto: async (b) => (await leitung.ruf(`POST v1/fotos?${B}`, b)).o.foto, teil: async (nr, b) => void (await leitung.ruf(`POST v1/uebernahme/${nr}?${B}`, b)) }, () => {});
  const d = { auftrag: auftrag(), teile: v.teile };
  const eins = await leitung.ruf(`POST v1/uebernahme?${B}`, d); const { stand } = await bestand();
  const zwei = await leitung.ruf(`POST v1/uebernahme?${B}`, d); // die erste Antwort kam nicht an
  expect(zwei.o).toEqual({ ...eins.o, wiederholt: true });
  expect((await bestand()).stand).toBe(stand);
  expect(readdirSync(path.join(php.daten, 'uebernahme-probe'))).toEqual([]);
  expect(readdirSync(path.join(php.daten, 'staende')).filter((x) => x.startsWith('bestand-probe-vor-uebernahme')).length).toBeGreaterThan(2);
});

test('Alles oder nichts: Bei jedem Fehler bleibt der alte Stand', async () => {
  const vorher = [await ergebnis(), (await bestand()).stand];
  const teil = async (zeilen: unknown[]) => { const b = new TextEncoder().encode(JSON.stringify(zeilen)); const nr = Buffer.from(await crypto.subtle.digest('SHA-256', b)).toString('hex'); expect((await leitung.ruf(`POST v1/uebernahme/${nr}?${B}`, b)).s).toBe(201); return nr; };
  const box = ['boxen', { id: 1, code: 'BOX-0001', name: 'Kiste' }];
  const faelle: [string, unknown[]][] = [
    ['abweichung', [box, ['soll', { code: 'BOX-0001', ist: 'box:2' }]]], ['abweichung', [box, ['soll', { tabelle: 'gegenstaende', ist: 1 }]]],
    ['code_vergeben', [box, ['boxen', { id: 2, code: 'box-0001', name: 'Noch eine' }]]], ['verweis', [box, ['gegenstaende', { id: 1, name: 'Ball', gesamtzahl: 1, box: 7 }]]],
    ['zeile', [box, ['gegenstaende', { id: 1, name: 'Ball', gesamtzahl: 1, status: 'weg' }]]], ['zeile', [box, box]], ['zeile', [['boxen', { id: 0, code: 'x', name: 'x' }]]],
    ['klartext', [box, ['vorgaenge', { id: 1, art: 'ausleihe', datum: '', status: 'offen', mehr: '{"a":[{"person":"Kim"}]}' }]]], ['geheim', [['boxen', { id: 1, code: 'x', name: 'x', geheim: 'Kim' }]]],
    ['unbekanntes_feld', [['boxen', { id: 1, code: 'x', name: 'x', person: 'Kim' }]]], ['teil', [['merker', { name: 'katalog' }]]], ['foto', [['bilder', { name: 'artikel:1', foto: 'a'.repeat(64) }]]],
  ];
  for (const [art, zeilen] of faelle) { const r = await leitung.ruf(`POST v1/uebernahme?${B}`, { auftrag: auftrag(), teile: [await teil(zeilen)] }); expect([r.o.art, r.s < 500], JSON.stringify(r.o)).toEqual([art, true]); }
  const da = await teil([box]);
  expect((await leitung.ruf(`POST v1/uebernahme?${B}`, { auftrag: auftrag(), teile: [da, 'b'.repeat(64)] })).o.art).toBe('teil'); // Verbindung brach ab, ein Teil fehlt
  expect((await leitung.ruf(`POST v1/uebernahme/${'c'.repeat(64)}?${B}`, new TextEncoder().encode('[]'))).o.art).toBe('teil'); // unterwegs beschädigt
  expect([await ergebnis(), (await bestand()).stand]).toEqual(vorher);
  for (const g of [tablet, team]) { expect((await g.ruf(`POST v1/uebernahme/${da}?${B}`, new TextEncoder().encode('[]'))).s).toBe(403); expect((await g.ruf(`POST v1/uebernahme?${B}`, { auftrag: auftrag(), teile: [da] })).s).toBe(403); }
});

test('Einstellungen: Der Leihvertrag kommt verschlüsselt an, leere stören nicht', async () => {
  const d = muster(); d.einstellungen.push({ schluessel: 'vertrag', wert: '{"kopfzeile":"Kim","aktiv":true}' }, { schluessel: 'anleitung_frei', wert: 'null' }, { schluessel: 'thema', wert: 'kkjr' }, { schluessel: 'neu', wert: null });
  expect((await senden(d)).r).toMatchObject({ s: 200 });
  const [v] = db("SELECT * FROM einstellungen WHERE name = 'vertrag'");
  expect([v.inhalt, await oeffnen(v.geheim, tablet.schluessel!, 'einstellung:vertrag')]).toEqual(['null', { wert: { kopfzeile: 'Kim', aktiv: true } }]);
  expect((await senden(MUSTER)).r.s).toBe(200);
});

test('Große, unordentliche Sicherung', async () => {
  const d = muster(); let n = 0; const wuerfel = (k: number) => (n = (n * 1103515245 + 12345) % 2147483648) % k;
  for (let i = 100; i < 1300; i++) d.artikel.push({ id: i, name: `Teil ${i} 🎈`, barcode: wuerfel(3) ? `ART-${1000 + i}` : null, gesamtzahl: 50 + wuerfel(9), eurobox_id: wuerfel(2) ? 1 + wuerfel(5) : null, status: 'verfuegbar', historie: [{ text: 'x'.repeat(300) }] });
  for (let i = 100; i < 2100; i++) { d.vorgaenge.push({ id: i, typ: 'ausleihe', person: `Gruppe ${i}`, datum: '2026-01-01 10:00:00', status: 'offen' }); d.vorgang_positionen.push({ id: i, vorgang_id: i, artikel_id: 100 + wuerfel(1250), artikel_name: 'Teil', menge: 1 + wuerfel(3), menge_zurueck: wuerfel(2) }); }
  const start = performance.now(); const { v, r } = await senden(d);
  expect(r).toMatchObject({ s: 200, o: { anzahl: { gegenstaende: 1219, vorgaenge: 2002 } } });
  expect(v.teile.length).toBeGreaterThan(3);
  expect(performance.now() - start).toBeLessThan(25000);
  expect((await senden(MUSTER)).r.s).toBe(200);
  expect(await ergebnis()).toEqual(ERGEBNIS);
});
