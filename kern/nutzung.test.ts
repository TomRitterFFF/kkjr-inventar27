import { expect, test } from 'vitest';
import { auslastung, farbmonate, gruppen, gruppeVon, monateVon, nutzung, type NAusleihe, type NDing, type NPosition } from './nutzung.ts';

const p = (gegenstand: number | null, menge: number, zurueck: [string, number][], x: Partial<NPosition> = {}): NPosition => ({ gegenstand, name: `Ding ${gegenstand ?? 'weg'}`, menge, zurueck, offen: menge - zurueck.reduce((n, [, m]) => n + m, 0), ...x });
const a = (datum: string, positionen: NPosition[], x: Partial<NAusleihe> = {}): NAusleihe => ({ zu: datum, datum, offen: positionen.some((y) => y.offen > 0), geplant: null, geheim: null, boxen: [], pakete: [], positionen, ...x });
const dinge = new Map<number, NDing>([[1, { gesamtzahl: 2, box: 7, mittelgeber: 3 }], [2, { gesamtzahl: 10, verbrauch: true, box: null }]]);

test('Gruppe aus dem Namen', () => {
  expect(['Max – Jugendfeuerwehr', 'Max Muster - Club 7', 'Lea/Pfadfinder', 'Jugendclub  Nord', 'Anna-Lena', ' ', null].map(gruppeVon)).toEqual(['Jugendfeuerwehr', 'Club 7', 'Pfadfinder', 'Jugendclub Nord', 'Anna-Lena', 'Ohne Angabe', 'Ohne Angabe']);
});
test('Dauer, Pünktlichkeit, Auslastung: Abholtag und Rückgabetag zählen mit', () => {
  const n = nutzung({ ausleihen: [a('2030-01-01', [p(1, 2, [['2030-01-05', 2]])], { geplant: '2030-01-05', boxen: [7], pakete: [{ id: 1, name: 'Fest' }] }), a('2030-01-07', [p(1, 1, [['2030-01-08', 1]]), p(2, 3, [['2030-01-08', 3]])], { geplant: '2030-01-07' })] }, dinge, '2030-01-01', '2030-01-10', '2030-02-01');
  expect(n).toMatchObject({ tage: 10, ausleihen: 2, stueck: 6, ausleihtage: 7, dauer: 3.5, mitTermin: 2, puenktlich: 50, wochentage: [1, 1, 0, 0, 0, 0, 0] });
  // 2 Stück × 5 Tage + 1 Stück × 2 Tage = 12 von 20 möglichen Stück-Tagen
  expect(n.teile[0]).toMatchObject({ id: 1, ausleihen: 2, stueck: 3, tage: 7, dauer: 3.5, auslastung: 60 }); expect(n.teile[1]).toMatchObject({ id: 2, auslastung: null }); expect(auslastung(n).map((x) => x.id)).toEqual([1]);
  expect(n.boxen).toEqual([{ id: 7, ausleihen: 2, ganz: 1 }]); expect(n.pakete).toEqual([{ name: 'Fest', ausleihen: 1 }]); expect(n.geber).toEqual([{ id: 0, ausleihen: 1, stueck: 3, tage: 2 }, { id: 3, ausleihen: 2, stueck: 3, tage: 7 }].sort((x, y) => y.ausleihen - x.ausleihen));
});
test('Was vorher begann, zählt nur mit seinen Tagen im Zeitraum. Offenes läuft bis heute', () => {
  const n = nutzung({ ausleihen: [a('2029-12-20', [p(1, 1, [['2030-01-03', 1]])]), a('2030-01-10', [p(1, 1, [])], { geplant: '2030-01-11' }), a('2029-11-01', [p(1, 1, [['2029-11-02', 1]])])] }, dinge, '2030-01-01', '2030-12-31', '2030-01-12');
  expect(n).toMatchObject({ tage: 12, ausleihen: 1, stueck: 1, ausleihtage: 6, dauer: 3, mitTermin: 0, puenktlich: null }); expect(n.teile[0]!.auslastung).toBe(25); expect(n.monate).toEqual([{ monat: '2030-01', ausleihen: 1, stueck: 1 }]);
});
test('Ohne Ausleihen und mit einem Zeitraum in der Zukunft', () => {
  expect(nutzung({ ausleihen: [] }, dinge, null, '2030-01-12', '2030-01-12')).toMatchObject({ ausleihen: 0, dauer: 0, puenktlich: null, teile: [] });
  expect(nutzung({ ausleihen: [] }, dinge, '2031-01-01', '2031-02-01', '2030-01-12')).toMatchObject({ ausleihen: 0, monate: [] });
  expect(monateVon('2029-11-30', '2030-02-01')).toEqual(['2029-11', '2029-12', '2030-01', '2030-02']);
});
test('Gruppen: Groß und klein ist gleich, zum ersten Mal nur ohne frühere Ausleihe', () => {
  const g = gruppen({ ausleihen: [a('2030-01-01', [p(1, 2, [])], { zu: 'x' }), a('2030-01-02', [p(1, 1, [])], { zu: 'y' }), a('2030-01-03', [p(1, 1, [])], { zu: 'z' }), a('2029-01-03', [p(1, 1, [])], { zu: 'x' }), a('2030-01-04', [p(1, 1, [])], { zu: null })] }, new Map([['x', 'Max – Club 7'], ['y', 'Lea – club 7'], ['z', 'Pfadfinder']]), ['Ole – Pfadfinder'], '2030-01-01', '2030-12-31');
  expect(g).toEqual([{ name: 'Club 7', ausleihen: 2, stueck: 3, personen: 2, neu: true }, { name: 'Ohne Angabe', ausleihen: 1, stueck: 1, personen: 0, neu: false }, { name: 'Pfadfinder', ausleihen: 1, stueck: 1, personen: 1, neu: false }]);
});
test('Farben je Monat: gleiche Farbe aus zwei Fächern ist eine, Monatsstand nur, wo es einen gibt', () => {
  const rot = { marke: 'montana', linie: 'Gold', code: 'R1', name: 'Rot', hex: '#e53935' }; const blau = { ...rot, code: 'B1', name: 'Blau', hex: '#1e63d6' };
  const f = farbmonate({ ausleihen: [a('2030-01-31', [p(1, 2, []), p(2, 1, []), p(3, 4, []), p(9, 1, [])]), a('2030-03-01', [p(1, 1, []), p(3, 1, [])])], verbrauch: [{ gegenstand: null, name: 'Alte Dose', menge: 3, am: '2030-02-02', farbe: blau }, { gegenstand: 1, name: '', menge: 1, am: '2031-01-01' }], farben: { 1: rot, 2: rot, 3: blau }, staende: [{ monat: '2030-02', je: {}, familien: { rot: 5 } }] }, '2030-01-01', '2030-03-31');
  const r = f.familien.find((x) => x.id === 'rot')!; expect([r.ausgeliehen, r.verbraucht, r.da]).toEqual([[3, 0, 1], [0, 0, 0], [null, 5, null]]);
  const b = f.familien.find((x) => x.id === 'blau')!; expect([b.ausgeliehen, b.verbraucht, b.da]).toEqual([[4, 0, 1], [0, 3, 0], [null, 0, null]]);
  expect(f.dosen.map((x) => [x.name, x.ausgeliehen, x.verbraucht])).toEqual([['B1 Blau', 5, 3], ['R1 Rot', 4, 0]]); expect(f.paare).toMatchObject([{ mal: 2 }]);
});
