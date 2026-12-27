import { expect, test } from 'vitest';
import { inhalt, sicherungLesen } from './alt.ts';
import { MUSTER, muster, notfallkopie, PAPIER } from './hilfe.ts';
import { umwandeln } from './umwandeln.ts';

const lesen = (d: object) => sicherungLesen(JSON.stringify(d));
const texte = (h: { liste: { text: string; beispiele: string[] }[] }) => h.liste.map((x) => `${x.text}: ${x.beispiele.join(', ')}`).join('\n');
const finde = (e: ReturnType<typeof umwandeln>, tabelle: string, id: number) => e.neu.find((n) => n.tabelle === tabelle && n.werte.id === id)!;

test('Ansicht vor dem Übernehmen', async () => {
  const a = await sicherungLesen(MUSTER);
  expect(inhalt(a)).toEqual({ stand: '2026-12-27T15:02:08.926Z', boxen: 5, gegenstaende: 19, stueck: 80, packlisten: 1, regale: ['Regal A (5 Ebenen)', 'Regal B (5 Ebenen)', 'Kellerregal (3 Ebenen)'], orte: ['Garage', 'Küchentisch'], raeume: 4,
    ausleihen: 1, offen: 1, rueckgaben: 1, vormerkungen: 1, inventuren: 1, mittelgeber: 2, anleitungen: 1, wuensche: 1, fotos: 2, unterschriften: 1 });
  expect(a.hinweise.liste).toEqual([]);
  expect(umwandeln(a, new Map(a.fotos.map((f) => [f.name, 'x']))).hinweise.liste).toEqual([]); // eine heile Sicherung ergibt einen leeren Bericht
});

test('Notfall-Kopie: nur mit dem richtigen Wiederherstellungsschlüssel, Inhalt wie die normale Sicherung', async () => {
  const k = await notfallkopie(muster());
  await expect(sicherungLesen(k)).rejects.toMatchObject({ brauchtSchluessel: true });
  await expect(sicherungLesen(k, 'ABCD')).rejects.toThrow('32 Zeichen');
  await expect(sicherungLesen(k, PAPIER.replace('A', 'B'))).rejects.toThrow('passt nicht');
  const [a, b] = [await sicherungLesen(k, PAPIER.toLowerCase().replace(/-/g, ' ')), await sicherungLesen(MUSTER)];
  expect({ ...a, hinweise: 0 }).toEqual({ ...b, hinweise: 0 });
  expect(a.hinweise.liste).toEqual([]);
  const o = JSON.parse(k);
  expect(texte((await sicherungLesen(JSON.stringify({ ...o, fotos: { f0: o.fotos.f0 } }), PAPIER)).hinweise)).toContain('Fotos fehlen');
  expect(texte((await sicherungLesen(JSON.stringify({ ...o, schloss: JSON.parse(await notfallkopie(muster())).schloss }), PAPIER)).hinweise)).toContain('Das Schloss in der Notfall-Kopie gehört nicht');
  await expect(sicherungLesen(JSON.stringify({ ...o, daten: o.daten.slice(0, -8) + 'AAAAAAA=' }), PAPIER)).rejects.toThrow('beschädigt');
});

test('Ältere Sicherungen ohne neuere Bereiche, falsche Dateien', async () => {
  const { euroboxen, artikel, vorgaenge, vorgang_positionen } = muster();
  const a = await lesen({ euroboxen, artikel, vorgaenge, vorgang_positionen });
  expect(texte(a.hinweise)).toMatch(/keine Fotos[^]*keine Regale/);
  expect(a.lager.regale.map((r) => r.id)).toEqual(['A', 'B']);
  expect(inhalt(a)).toMatchObject({ boxen: 5, gegenstaende: 19, vormerkungen: 0, fotos: 0, stand: null });
  expect(texte(umwandeln(a, new Map()).hinweise)).toContain('Kellerkiste'); // das Kellerregal kennt die alte Datei nicht
  for (const d of ['', '{', '[]', 'null', '{"artikel":[]}']) await expect(sicherungLesen(d)).rejects.toThrow('keine Sicherung');
  const frueher = muster(); frueher.artikel[16].lagerort = 'Regal B 4'; frueher.artikel[17].lagerort = 'hinterm Schrank';
  const e = umwandeln(await lesen(frueher), new Map());
  expect(finde(e, 'gegenstaende', 17).werte.platz).toBe('R:B:4');
  expect(finde(e, 'gegenstaende', 18)).toMatchObject({ werte: { platz: null }, geheim: { lagerort: 'hinterm Schrank' } });
});

test('Fremde Texte und Bilder werden entschärft, halbe Zeichen ersetzt', async () => {
  const d = muster();
  d.artikel[0].name = '<img src=x onerror=alert(1)> \ud83d'; d.artikel[0].art = '"><script>'; d.artikel[0].farbe = { hex: 'red;background:url(x)', name: 'Rot' };
  d.fotos.push({ id: 'artikel:2', data: 'data:image/svg+xml;base64,PHN2Zz4=' }, { id: 'artikel:3', data: 'javascript:alert(1)' });
  const text = JSON.stringify(d).replace('[{', '[{"__proto__":{"boese":1},');
  const a = await sicherungLesen(text); const x = finde(umwandeln(a, new Map()), 'gegenstaende', 1);
  expect(x.werte.name).toBe('<img src=x onerror=alert(1)> \ufffd'); // Namen bleiben wörtlich, die Anzeige macht nie HTML daraus
  expect(x.offen!.inhalt).toMatchObject({ art: '”›‹script›', farbe: { hex: null, name: 'Rot' } });
  expect(a.fotos).toHaveLength(3);
  expect(JSON.stringify(a.tabellen)).not.toContain('boese');
  expect(texte(a.hinweise)).toContain('artikel:2, artikel:3');
});

test('Nichts verschwindet still: Unbekanntes ist verschlüsselt aufgehoben und steht im Bericht', async () => {
  const d = muster();
  d.artikel[0].geheimnis = 'Schlüssel hat Kim'; d.artikel[0].pruefungen[0].wer = 'Kim'; d.zettel = [{ text: 'Kim anrufen' }];
  d.einstellungen.push({ schluessel: 'neu', wert: '"von Kim"' }, { schluessel: 'admin_pin', wert: '1234' }, { schluessel: 'vertrag', wert: '{"kopfzeile":"Kim"}' });
  d.vorgaenge.push({ id: 9, typ: 'tausch', person: 'Kim' }); d.vorgang_positionen.push({ id: 9, vorgang_id: 77, artikel_id: 1, artikel_name: 'Fußball', menge: 1, menge_zurueck: 0 });
  d.vorgaenge[0].bemerkung = 'Kim holt ab'; d.vorgaenge[1].meldung_details = [{ typ: 'artikel', id: 1, name: 'Fußball', kaputt: 'Kim war das', fehlt: [] }];
  d.artikel[1].historie = [{ id: 'x', text: 'Kim hat repariert' }]; d.euroboxen[0].anmerkungen = 'Kim fragen'; d.foerderer[0].ansprechpartner = 'Kim'; d.vormerkungen[0].bemerkung = 'Kim'; d.euroboxen.push({ id: 1, name: 'Kim doppelt' });
  const e = umwandeln(await lesen(d), new Map());
  const offen = JSON.stringify(e.neu.map(({ geheim: _, ...n }) => n));
  expect(offen).not.toMatch(/Kim|Jugendclub|Mehr Spiele/);
  const geheim = JSON.stringify(e.neu.map((n) => n.geheim));
  expect(geheim.match(/Kim/g)).toHaveLength(13);
  expect(JSON.stringify(e.neu)).not.toContain('1234"');
  const t = texte(e.hinweise);
  for (const x of ['gegenstand: geheimnis', 'zettel', 'neu', 'admin_pin', 'unbekannter Art', 'die es nicht mehr gibt', 'ohne gültige Nummer']) expect(t).toContain(x);
  expect(t).not.toContain('Kim');
});

test('Unstimmige Daten: Codes doppelt, Verweise ins Leere, unmögliche Zahlen', async () => {
  const d = muster();
  d.artikel[1].barcode = 'box-0001'; d.artikel[3].barcode = 'PLATZ-A3'; d.euroboxen[4].barcode = null; d.pakete[0].barcode = 'ART-0001';
  d.artikel[5].eurobox_id = 99; d.artikel[6].platz = 'R:A:1'; d.euroboxen[1].platz = 'R:Z:1'; d.artikel[7].gesamtzahl = 1; d.artikel[8].gesamtzahl = -3; d.artikel[9].status = 'weg'; d.vorgang_positionen[0].menge_zurueck = 5;
  d.einstellungen[0].wert = JSON.stringify({ regale: [{ id: 'A', name: 'Regal A', ebenen: 12 }, { id: 'A1', name: 'Regal A1', ebenen: 2 }, { id: 'B', name: 'B', ebenen: 0 }], orte: [] });
  const e = umwandeln(await lesen(d), new Map()); const t = texte(e.hinweise);
  expect([2, 4].map((i) => finde(e, 'gegenstaende', i)).map((x) => [x.werte.code, (x.geheim as any).barcode_alt])).toEqual([[null, 'box-0001'], [null, 'PLATZ-A3']]);
  expect(finde(e, 'boxen', 5).werte.code).toBe('BOX-0005');
  expect(finde(e, 'gegenstaende', 6).werte.box).toBeNull();
  expect(finde(e, 'gegenstaende', 7)).toMatchObject({ werte: { box: 2, platz: null }, geheim: { platz_alt: 'R:A:1' } });
  expect(finde(e, 'boxen', 2).werte.platz).toBeNull();
  expect(finde(e, 'gegenstaende', 9)).toMatchObject({ werte: { gesamtzahl: 0 }, geheim: { zahl_alt: { gesamtzahl: -3 } } });
  expect(finde(e, 'gegenstaende', 10).werte.status).toBe('defekt');
  expect(finde(e, 'positionen', 1).werte).toMatchObject({ menge: 2, menge_zurueck: 2 });
  for (const x of ['PLATZ-A12 meint Regal A · Ebene 12, nicht Regal A1 · Ebene 2', 'Sommerfest: ART-0001', 'Ein Regal oder Ort war unvollständig', 'Mehr ausgeliehen als vorhanden']) expect(t).toContain(x);
});
