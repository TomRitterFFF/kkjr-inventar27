/* Spraydosen: Farben erkennen, zusammenfassen und verteilen */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { abstand, aehnliche, enthaelt, familie, farblich, farbworte, gleiche, inhaltText, verteilen, zusammen, type Dosending } from './farben.ts';
import { bestellnummer, dosen, doseImBestand } from './medien.ts';

const dose = (id: number, name: string, hex: string | null, code: string | null = null, linie = 'Montana GOLD 400ml'): Dosending => ({ id, name, art: 'spray', hex, dose: { marke: 'montana', linie, code, name } });
const ball: Dosending = { id: 99, name: 'Ball', art: null, hex: null, dose: null };

test('Farbfamilien: jede Farbe der echten Tabelle hat eine, typische stimmen', () => {
  expect(['#e53935', '#fb8c00', '#ffee00', '#00612f', '#00acc1', '#6598c6', '#8e24aa', '#ec407a', '#8d6e63', '#111111', '#ffffff', '#f7bfc1', '#792b3e'].map(familie)).toEqual(['rot', 'orange', 'gelb', 'gruen', 'tuerkis', 'blau', 'lila', 'pink', 'braun', 'grau', 'weiss', 'pink', 'rot']);
  expect([familie(null), familie('rot'), familie('#abc')]).toEqual([null, null, 'blau']);
  const t = dosen(JSON.parse(readFileSync(new URL('../oeffentlich/farbtabellen.json', import.meta.url), 'utf8'))); expect(t.filter((d) => d.hex && !familie(d.hex))).toEqual([]);
});
test('Gleiche Farbe in zwei Boxen ist eine, andere Größe oder anderer Gegenstand nicht', () => {
  const l = [dose(1, 'Baby Blue', '#6fc8e6', 'G5020'), ball, dose(2, 'Baby Blau', '#6fc8e7', 'g 5020'), dose(3, 'Baby Blue', '#6fc8e6', 'G5020', 'Montana BLACK 150ml'), { ...ball, id: 98 }];
  expect(zusammen(l).map((x) => x.map((g) => g.id))).toEqual([[1, 2], [99], [3], [98]]);
  expect(zusammen([dose(1, 'Rot', '#C62828'), dose(2, 'Rot', '#c62828'), dose(3, 'Rot', '#c62829')]).map((x) => x.length)).toEqual([2, 1]); // ohne Farbnummer zählen Farbton und Name
});
test('Sortieren, ähnliche Farben und Suchwörter', () => {
  const l = [dose(1, 'Night Blue', '#0b2a5b', '1'), dose(2, 'Baby Blue', '#6fc8e6', '2'), dose(3, 'Blood', '#af151a', '3'), dose(4, 'Ohne', null, '4'), dose(5, 'Denim', '#6598c6', '5')];
  expect(farblich(l).map((g) => g.id)).toEqual([3, 2, 5, 1, 4]);
  expect(aehnliche(l[4]!, [...l, ball]).map((g) => g.id)).toEqual([2, 1]); expect(aehnliche(l[3]!, l)).toEqual([]); expect(abstand('#000', '#000')).toBe(0); expect(abstand('#000', '#fff')).toBeCloseTo(100, 0);
  const sucht = (w: string) => l.filter((g) => enthaelt(w, g.name, farbworte(g))).map((g) => g.id);
  expect([sucht('blau'), sucht('hellblau'), sucht('dunkelblau'), sucht('rot'), sucht('montana baby'), sucht('graffiti').length]).toEqual([[1, 2, 5], [2], [1], [3], [2], 5]); expect(farbworte(ball)).toBe('');
  expect(farbworte(dose(1, 'x', '#111111'))).toContain('schwarz'); expect(farbworte(dose(1, 'x', '#ffffff'))).toContain('weiss');
});
test('Verteilen auf mehrere Boxen', () => {
  const d = (jetzt: number[], frei: number[]) => frei.map((f, i) => ({ id: i + 1, jetzt: jetzt[i]!, frei: f }));
  expect(verteilen(1, d([0, 0], [2, 5]))).toEqual({ 1: 0, 2: 1 }); expect(verteilen(6, d([0, 5], [2, 5]))).toEqual({ 1: 1, 2: 5 }); expect(verteilen(5, d([1, 5], [2, 5]))).toEqual({ 1: 0, 2: 5 });
  expect(verteilen(0, d([2, 5], [2, 5]))).toEqual({ 1: 0, 2: 0 }); expect(verteilen(9, d([0, 0], [2, 5]))).toEqual({ 1: 2, 2: 5 }); expect(verteilen(3, d([3, 0], [1, 5]))).toEqual({ 1: 1, 2: 2 }); // aus der ersten Box ist inzwischen etwas weg
});
test('Gleiche Farbnummer, andere Marke: zwei verschiedene Dosen', () => {
  const a = dose(1, 'Rot', '#f00', '3000'); const b = { ...a, id: 2, dose: { ...a.dose, marke: 'andere' } }; expect(gleiche(a, [a, b])).toEqual([a]); expect(zusammen([a, b])).toEqual([[a], [b]]);
});
test('Boxinhalt in einer Zeile', () => {
  expect(inhaltText([ball, dose(1, 'Rot', '#f00')])).toBe('Ball, Rot'); expect(inhaltText([dose(1, 'Rot', '#f00'), ball, dose(2, 'Blau', '#00f'), dose(3, 'Blau', '#00f')])).toBe('Spraydosen in 2 Farben, Ball'); expect(inhaltText([1, 2, 3, 4].map((id) => ({ ...ball, id })), 3)).toBe('Ball, Ball und 2 mehr');
});
test('Strichcode des Herstellers findet die Dose im Bestand, die Nachkaufliste kennt die Nummern', () => {
  const alle = dosen(JSON.parse(readFileSync(new URL('../oeffentlich/farbtabellen.json', import.meta.url), 'utf8')));
  const baby = { ...dose(7, 'Meine Dose', '#6fc8e6', 'G5020', 'Montana GOLD 400ml - Colors') }; const klein = dose(8, 'Klein', '#6fc8e6', 'G5020', 'Andere Linie');
  expect(doseImBestand(alle, '4048500284823', [klein, baby]).map((g) => g.id)).toEqual([7]); expect(doseImBestand(alle, '4048500284823', [ball])).toEqual([]); expect(doseImBestand(alle, '9783161484100', [baby])).toEqual([]);
  expect(doseImBestand(alle, '4048500284823', [klein]).map((g) => g.id)).toEqual([8]); // selbst eingetragene Linie: Marke und Farbnummer genügen
  expect(bestellnummer(alle, baby.dose!, null)).toEqual({ ean: '4048500284823', nummer: '284823' }); expect(bestellnummer(alle, { marke: 'andere' }, '9783161484100')).toEqual({ ean: '9783161484100', nummer: '' }); expect(bestellnummer([], {}, 'ART-0001')).toEqual({ ean: '', nummer: '' });
  const loop = alle.find((d) => d.marke === 'loop' && /^LP-\d{3}$/.test(d.code ?? ''))!; const e = bestellnummer(alle, loop, null).ean; expect(e).toMatch(/^80210250[08]\d{4}$/);
});
