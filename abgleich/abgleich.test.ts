import { expect, test } from 'vitest';
import type { Ausleihe, Gegenstand } from './arten.ts';
import { ueberlagern, type Wartend } from './ueberlagern.ts';
import { vorschlaege } from './bestand.ts';

const g = (x: Partial<Gegenstand> = {}): Gegenstand => ({ id: 1, code: null, name: 'Ball', gesamtzahl: 3, ausgeliehen: 0, frei: 3, box: null, platz: null, status: 'verfuegbar', beschreibung: null, foto: null, unterwegs: false, gesperrt: false, verbrauch: false, art: null, fsk: 0, hex: null, autoren: null, fassung: 1, geloescht: false, ...x });
const aus = (nr: number, nummer: string, menge: number): Wartend => ({ nr, nummer, zeit: '2030-05-01 10:00:00', wirkung: { art: 'ausleihe', bis: null, geheim: 'x', positionen: [{ gegenstand: 1, name: 'Ball', menge }] } });
const zurueck = (nr: number, ausleihe: string, position: number, menge: number, verbraucht = 0): Wartend => ({ nr, nummer: `r${nr}`, zeit: '', wirkung: { art: 'rueckgabe', positionen: [{ position, ausleihe, gegenstand: 1, menge, verbraucht }] } });
const echt = (): Ausleihe => ({ id: 7, auftrag: 'a', datum: '', status: 'offen', rueckgabe_geplant: null, geheim: null, positionen: [{ id: 70, gegenstand: 1, name: 'Ball', menge: 2, menge_zurueck: 0 }] });

test('Ohne Wartendes bleibt alles, wie es ist', () => { const l = [g()]; expect(ueberlagern(l, [], []).gegenstaende).toBe(l); });
test('Eine wartende Ausleihe zählt sofort und steht in der Liste', () => {
  const r = ueberlagern([g()], [], [aus(5, 'n', 2)]);
  expect(r.gegenstaende[0]).toMatchObject({ ausgeliehen: 2, frei: 1 });
  expect(r.ausleihen[0]).toMatchObject({ id: -5, auftrag: 'n' });
});
test('Kam sie doch schon an, zählt sie nicht doppelt', () => {
  const r = ueberlagern([g({ ausgeliehen: 2, frei: 1 })], [echt()], [aus(5, 'a', 2)]);
  expect(r.gegenstaende[0]).toMatchObject({ ausgeliehen: 2, frei: 1 }); expect(r.ausleihen).toHaveLength(1);
});
test('Ausgeliehen und zurückgebracht, beides noch nicht übertragen', () => {
  const r = ueberlagern([g()], [], [zurueck(6, 'n', -5000, 2), aus(5, 'n', 2)]); // die Reihenfolge der Liste ist egal
  expect(r.gegenstaende[0]).toMatchObject({ ausgeliehen: 0, frei: 3 }); expect(r.ausleihen).toEqual([]);
});
test('Teil einer bekannten Ausleihe zurück, der Rest aufgebraucht', () => {
  const a = echt(); const r = ueberlagern([g({ ausgeliehen: 2, frei: 1 })], [a], [zurueck(6, 'a', 70, 1, 1)]);
  expect(r.gegenstaende[0]).toMatchObject({ ausgeliehen: 0, gesamtzahl: 2, frei: 2 }); expect(r.ausleihen).toEqual([]);
  expect(a.positionen[0]!.menge_zurueck).toBe(0); // der letzte Stand vom Server bleibt unverändert
});
test('Frühere Namen erst ab zwei Buchstaben und nur am Wortanfang', () => {
  const alle = ['Jugendclub Nord', 'Pfadfinder Süd'].map((name) => ({ name, letzte: '', anzahl: 1 }));
  expect(vorschlaege(alle, 'J')).toEqual([]); expect(vorschlaege(alle, 'no').map((p) => p.name)).toEqual(['Jugendclub Nord']); expect(vorschlaege(alle, 'gend')).toEqual([]);
});
