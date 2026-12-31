/* Bücher, Filme, Dosen, Anleitungen, Inventur und Tabellen */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { fett, zerlegen } from './anleitung.ts';
import { altBericht, amPlatz, auswerten, berichtszeile, imBereich, kuerzen, lagWoanders, urteil } from './inventur.ts';
import { summen } from './inventarliste.ts';
import { buchSuchen, dosen, dosenSuchen, doseZuCode, filmSuchen, isbn } from './medien.ts';
import { alsTabelle } from './tabelle.ts';

describe('Bücher', () => {
  test('ISBN erkennen, auch alt und mit Preis dahinter', () => {
    expect([isbn('978-3-16-148410-0'), isbn('316148410X'), isbn('978316148410012345'), isbn('9783161484101'), isbn('BOX-0001')]).toEqual(['9783161484100', '9783161484100', '9783161484100', null, null]);
  });
  const dnb = '<r><dc:title>Das Spiel : ein Beispiel / Kim Muster</dc:title><dc:creator>Muster, Kim [Verfasser]</dc:creator><dc:creator>Tausch, Alex [Übersetzer]</dc:creator><dc:publisher>Berlin : Beispielverlag</dc:publisher><dc:date>2019</dc:date><dc:language>ger</dc:language><dc:format>212 S.</dc:format></r>';
  test('Deutsche Nationalbibliothek geht vor, andere ergänzen, eine Störung stört nicht', async () => {
    const f = await buchSuchen('9783161484100', async (u) => { if (u.includes('dnb.de')) return dnb; if (u.includes('openlibrary')) throw new Error('weg'); return JSON.stringify({ items: [{ volumeInfo: { title: 'Anders', description: '<b>Schön</b> &amp; gut' } }] }); });
    expect(f).toMatchObject({ name: 'Das Spiel – ein Beispiel', buch: { autoren: 'Kim Muster', verlag: 'Beispielverlag', jahr: '2019', seiten: 212, sprache: 'Deutsch', beschreibung: 'Schön & gut' } });
  });
  test('Nicht gefunden ist etwas anderes als nicht erreichbar', async () => {
    expect(await buchSuchen('9783161484100', async (u) => (u.includes('dnb') ? '<r/>' : '{}'))).toBeNull();
    await expect(buchSuchen('9783161484100', async () => { throw new Error('x'); })).rejects.toThrow('antworten gerade nicht');
  });
});
test('Filme: FSK und Laufzeit', async () => {
  const v = (value: string) => ({ value });
  const r = await filmSuchen('Der Film [DVD]', async (u) => { expect(decodeURIComponent(u)).toContain('mwapi:search "Der Film"'); return JSON.stringify({ results: { bindings: [{ item: v('http://x/Q5'), titel: v('Der Film'), jahr: v('2001'), dauer: v('97.0'), fsk: v('FSK 12'), serie: v('0') }] } }); });
  expect(r).toEqual([{ titel: 'Der Film', seite: '', film: { jahr: '2001', fsk: 12, dauer: 97, wikidata: 'Q5' } }]);
});
test('Dosen: Strichcode und Suche in der echten Farbtabelle', () => {
  const alle = dosen(JSON.parse(readFileSync(new URL('../oeffentlich/farbtabellen.json', import.meta.url), 'utf8')));
  expect(alle.length).toBeGreaterThan(800);
  expect(doseZuCode(alle, '4048500418440')).toMatchObject({ marke: 'montana', code: 'EC5010', name: 'Gentian Blue' });
  const loop = alle.find((d) => d.marke === 'loop' && /^LP-\d{3}$/.test(d.code ?? '') && !/MAXI/i.test(d.linie!))!; const roh = `802102500${loop.code!.slice(3)}`;
  const ean = [...'0123456789'].map((z) => roh + z).find((z) => doseZuCode(alle, z))!; expect(doseZuCode(alle, ean)?.code).toBe(loop.code);
  expect(dosenSuchen(alle, 'ec 5010')[0]?.name).toBe('Gentian Blue'); expect(doseZuCode(alle, '9783161484100')).toBeNull();
});
test('Anleitung: dieselbe Schreibweise wie bisher', () => {
  expect(zerlegen('# Aufbau\n1. **Gestänge** auslegen\n[Bild:ab12]\n2. Dach drauf\n\n! Nicht bei Wind\nTipp: Zu zweit\n- Heringe\n- Hammer\n[ ] Sandsäcke\nEin Satz\nnoch einer\n\nNeuer\n---\n[Verkabelung]\nPult -> Box: XLR\n[/Verkabelung]')).toEqual([
    { art: 'titel', text: 'Aufbau' }, { art: 'schritte', ab: 1, punkte: [{ text: '**Gestänge** auslegen', bild: 'ab12' }, { text: 'Dach drauf' }] }, { art: 'achtung', text: 'Nicht bei Wind' }, { art: 'tipp', text: 'Zu zweit' },
    { art: 'punkte', punkte: [{ text: 'Heringe' }, { text: 'Hammer' }] }, { art: 'haken', punkte: [{ text: 'Sandsäcke' }] }, { art: 'absatz', text: 'Ein Satz\nnoch einer' }, { art: 'absatz', text: 'Neuer' }, { art: 'linie' }, { art: 'kabel', punkte: [{ text: 'Pult → Box: XLR' }] }]);
  expect(fett('a **b** c')).toEqual(['a ', 'b', ' c']);
});
test('Inventur: Ausgeliehenes fehlt nicht', () => {
  const d = [{ id: 1, name: 'Ball', gesamtzahl: 4, ausgeliehen: 1, platz: 'R:A:1' }, { id: 2, name: 'Seil', gesamtzahl: 2, ausgeliehen: 2, platz: null }, { id: 3, name: 'Zelt', gesamtzahl: 1, ausgeliehen: 0, platz: null }, { id: 4, name: 'Netz', gesamtzahl: 3, ausgeliehen: 0, platz: null }];
  const r = auswerten(d, new Map([[1, 3], [4, 2]]));
  expect([r.gezaehlt, r.richtig, r.verliehen, r.offen.map((x) => x.id), r.abweichungen]).toEqual([2, 1, 3, [3], [{ id: 4, name: 'Netz', soll: 3, ist: 2 }]]);
  expect([imBereich('R:A', 'R:A:3', null), imBereich('R:A', 'R:A1:3', null), imBereich('R:A:3', 'R:A:3', null), imBereich('box:5', 'R:A:3', 5), imBereich('alle', null, null)]).toEqual([true, false, true, true, true]);
});
test('Inventur: Wo lag es? Etiketten für die ganze Ebene und für ein Fach passen zusammen', () => {
  expect([amPlatz(['R:G:3:5'], 'R:G:3'), amPlatz(['R:G:3'], 'R:G:3:5'), amPlatz(['R:G:1:1', 'R:G:3:5'], 'R:G:3:5'), amPlatz(['R:G:3:5'], 'R:G:3:4'), amPlatz(['R:A:1'], 'R:A:10'), amPlatz([], 'R:A:1')]).toEqual([true, true, true, false, false, false]);
  const d = [{ id: 1, box: null, soll: ['R:A:1'] }, { id: 2, box: 7, soll: ['R:A:1'] }, { id: 3, box: 7, soll: ['R:A:1'] }, { id: 4, box: null, soll: [] }, { id: 5, box: null, soll: ['R:A:1'] }];
  // Box 7 stand auf Ebene 2: Ihr Inhalt ist damit richtig. Nummer 3 lag aber einzeln auf Ebene 3
  expect(lagWoanders(d, new Map([[1, 'R:A:1'], [2, 'R:A:2'], [3, 'R:A:3'], [4, 'R:A:1']]), new Map([[7, 'R:A:2']])).map((g) => g.id)).toEqual([3, 4]);
});
test('Inventurbericht: Urteil je Zeile, auch aus der bisherigen App', () => {
  const t = { id: 1, name: 'Ball' };
  expect([{ ...t, soll: 4, ist: 4 }, { ...t, soll: 4, ist: 3 }, { ...t, soll: 4, ist: 1 }, { ...t, soll: 1, ist: 3 }, { ...t, soll: 2 }, { ...t, soll: 0, weg: 2 }, { ...t, ist: 2 }, { ...t, soll: 1, ist: 1, platz: 'A', fund: 'B' }, { ...t, soll: 1, ist: 1, fund: 'B' }, { ...t, art: 'box' as const, platz: 'A', fund: 'B' }].map(urteil))
    .toEqual(['stimmt', 'es fehlt 1', 'es fehlen 3', '2 mehr als erwartet', 'nicht gezählt', 'ausgeliehen', 'gezählt', 'stimmt, lag woanders', 'stimmt, hatte keinen Platz', 'stand woanders']);
  expect(berichtszeile({ ...t, soll: 0, ist: 0 })).toMatchObject({ soll: '0', ist: '0', gut: true });
  const viele = [...Array(2500)].map((_, id) => ({ id, name: 'x', soll: 1, ist: id === 2400 ? 0 : 1 })); expect(kuerzen(viele)).toHaveLength(2000); expect(kuerzen(viele)[0]!.id).toBe(2400);
  expect(altBericht({ funde: [{ typ: 'artikel', id: 3, menge: 2 }], ergebnis: { zeilen: [{ typ: 'artikel', id: 3, name: 'Seil', barcode: 'ART-0003', soll_text: 'Regal A', ist_text: 'Regal B', status: 'falsch', info: 'nur 2 von 3 Stück gezählt' }, { typ: 'box', id: 1, name: 'Kiste', status: 'ok' }] } }))
    .toEqual([{ name: 'Seil', code: 'ART-0003', platz: 'Regal A', fund: 'Regal B', soll: '', ist: '2', ergebnis: 'lag woanders · nur 2 von 3 Stück gezählt', gut: false }, { name: 'Kiste', code: '', platz: '', fund: '', soll: '', ist: '', ergebnis: 'gefunden', gut: true }]);
  expect([altBericht(undefined), altBericht({ ergebnis: null }), altBericht({ ergebnis: {} })]).toEqual([null, null, null]);
});
test('Inventarliste: Summen in Cent, Boxen ohne Preis', () => {
  const p = { code: '', name: 'x', platz: '', zustand: '' };
  expect(summen([{ ...p, box: true, anzahl: 1 }, { ...p, anzahl: 3, preis: 0.1 }, { ...p, anzahl: 2, preis: 19.99, weg: true }, { ...p, anzahl: 5 }])).toEqual({ stueck: 10, wert: 40.28, ohnePreis: 1, weg: 2 });
});
test('Tabelle: Namen werden nie zu Rechnungen', () => {
  expect(alsTabelle(['Name', 'Preis'], [['=1+1', 9.5], ['-Kiste; "groß"', null], ['Ball', true]])).toBe('\uFEFFName;Preis\r\n\'=1+1;9,5\r\n"\'-Kiste; ""groß""";\r\nBall;ja\r\n');
});
