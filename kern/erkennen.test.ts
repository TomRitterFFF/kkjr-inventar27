import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { erkennen, genauer } from './erkennen.ts';
import { dosen, doseName } from './medien.ts';

const alle = dosen(JSON.parse(readFileSync(new URL('../oeffentlich/farbtabellen.json', import.meta.url), 'utf8')));
const g = (id: number, name: string, code: string | null = null, mehr = {}, status = 'verfuegbar') => ({ id, name, code, mehr, status });
test('Schon Erfasstes: Bücher an der ISBN, Dosen an Code oder Namen, Filme am Namen', () => {
  const mitCode = alle.find((d) => d.ean)!; const eine = alle.find((d) => alle.filter((x) => doseName(x) === doseName(d)).length === 1)!;
  const l = erkennen([g(1, 'Momo', '9783522202558'), g(2, 'Irgendwas Buntes', mitCode.ean), g(3, doseName(eine).toUpperCase()), g(4, 'Shrek (DVD)'), g(5, 'Blu-ray: Ronja Räubertochter')], alle);
  expect(l.map((x) => [x.id, x.art])).toEqual([[1, 'buch'], [2, 'spray'], [3, 'spray'], [4, 'film'], [5, 'film']]);
  expect(l[3]).toMatchObject({ medium: 'DVD', titel: 'Shrek' }); expect(l[4]).toMatchObject({ medium: 'Blu-ray', titel: 'Ronja Räubertochter' });
});
test('Nicht erkannt wird, was schon eine Art hat, ausgemustert ist oder nur ein Gerät ist', () => {
  expect(erkennen([g(1, 'Momo', '9783522202558', { art: 'buch' }), g(2, 'Shrek DVD', null, {}, 'ausgemustert'), g(3, 'DVD-Player Sony'), g(4, 'DVD-Rohlinge'), g(5, 'Trommel', 'ART-0001'), g(6, 'DVD')], alle)).toEqual([]);
});
test('Ein Film wird nur übernommen, wenn der Titel genau einmal passt', () => {
  expect(genauer('Shrek', [{ titel: 'Shrek' }, { titel: 'Shrek 2' }])).toEqual({ titel: 'Shrek' }); expect(genauer('Das Boot', [{ titel: 'Das Boot' }, { titel: 'Das Boot' }])).toBe(null); expect(genauer('Shrek', [])).toBe(null);
});
