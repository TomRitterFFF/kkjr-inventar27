import { expect, test } from 'vitest';
import { einsetzen, gleich, zusammenfuehren } from './zusammen.ts';

test('Verschiedene Angaben: beides bleibt', () => {
  expect(zusammenfuehren({ name: 'Frisbee', zahl: '3', platz: '' }, { name: 'Frisbee', zahl: '9', platz: '' }, { name: 'Frisbee rot', zahl: '3', platz: '' })).toEqual({ ergebnis: { name: 'Frisbee rot', zahl: '9', platz: '' }, strittig: [] });
});
test('Dieselbe Angabe: das Gespeicherte gilt, das eigene lässt sich wieder einsetzen', () => {
  const z = zusammenfuehren({ zahl: '3' }, { zahl: '9' }, { zahl: '5' }); expect(z).toEqual({ ergebnis: { zahl: '5' }, strittig: [{ pfad: ['zahl'], meins: '9' }] });
  expect(einsetzen(z.ergebnis, z.strittig[0]!)).toEqual({ zahl: '9' });
  expect(zusammenfuehren({ zahl: '3' }, { zahl: '9' }, { zahl: '9' }).strittig).toEqual([]);
});
test('Listen gehen Eintrag für Eintrag', () => {
  const a = [{ typ: 'box', id: 1 }, { typ: 'artikel', id: 1, menge: 1 }, { typ: 'artikel', id: 2, menge: 1 }];
  const m = [a[0], { ...a[1], menge: 4 }, a[2], { typ: 'artikel', id: 7, menge: 1 }]; const n = [a[0], a[1], { typ: 'artikel', id: 8, menge: 2 }]; // ich: Menge und einer dazu. Die anderen: einer weg, einer dazu
  expect(zusammenfuehren(a, m, n)).toEqual({ ergebnis: [a[0], { ...a[1], menge: 4 }, { typ: 'artikel', id: 7, menge: 1 }, { typ: 'artikel', id: 8, menge: 2 }], strittig: [] });
});
test('Verschachteltes wie der Raumplan; Entfernt gegen Geändert ist strittig', () => {
  const r = (x: number, y = 0) => ({ raeume: [{ id: 'a', name: 'Lager', x, y }], dinge: [{ id: 'k', x: 1 }] });
  expect(zusammenfuehren(r(0), r(5), r(0, 7))).toEqual({ ergebnis: r(5, 7), strittig: [] });
  const weg = { raeume: r(0).raeume, dinge: [] as { id: string; x: number }[] }; const z = zusammenfuehren(r(0), weg, { ...r(0), dinge: [{ id: 'k', x: 2 }] });
  expect(z.ergebnis.dinge).toEqual([{ id: 'k', x: 2 }]); expect(z.strittig).toEqual([{ pfad: ['dinge', ':k'], meins: undefined }]); expect(einsetzen(z.ergebnis, z.strittig[0]!).dinge).toEqual([]);
  expect(einsetzen({ zeichen: ['laut'] }, { pfad: ['zeichen', 'schwer'], meins: 'schwer' })).toEqual({ zeichen: ['laut', 'schwer'] });
});
test('gleich', () => { expect(gleich({ a: 1, b: undefined }, { a: 1 })).toBe(true); expect(gleich([1, 2], [2, 1])).toBe(false); expect(gleich({ a: [{ b: 1 }] }, { a: [{ b: 1 }] })).toBe(true); expect(gleich(null, {})).toBe(false); });
