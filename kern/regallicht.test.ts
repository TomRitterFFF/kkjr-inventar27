import { describe, expect, test } from 'vitest';
import { abschnitte, KEIN_LICHT, letzte, lichtLesen, type Lichtband, type Regallicht } from './regallicht.ts';

const lager = { regale: [{ id: 'A', name: 'Regal A', ebenen: 4 }, { id: 'G', name: 'Graffitiregal', ebenen: 7, faecher: 8 }], orte: [{ id: 'o1', name: 'Garage' }] };
const band = (x: Partial<Lichtband>): Lichtband => ({ id: 'b1', regal: 'G', geraet: 'l1', art: 'ebenen', erste: 1, leds: 40, luecke: 0, von: 1, bis: 7, rechts: false, wechsel: false, ...x });
const mit = (...baender: Lichtband[]): Regallicht => ({ ...KEIN_LICHT, geraete: [{ id: 'l1', name: 'Eins', adresse: '192.168.1.50' }, { id: 'l2', name: 'Zwei', adresse: '192.168.1.51' }], baender });
const wo = (l: Regallicht, p: string) => abschnitte(l, lager, p).map((x) => [x.geraet, x.von, x.bis]);

describe('Welche Lämpchen gehören zum Platz?', () => {
  test('Fach, Ebene, ganzes Regal', () => {
    const l = mit(band({}));
    expect(wo(l, 'R:G:1:1')).toEqual([['l1', 0, 5]]); expect(wo(l, 'R:G:1:8')).toEqual([['l1', 35, 40]]); expect(wo(l, 'R:G:3:5')).toEqual([['l1', 100, 105]]);
    expect(wo(l, 'R:G:3')).toEqual([['l1', 80, 120]]); expect(wo(l, 'R:G')).toHaveLength(7);
  });
  test('Band läuft von oben, fängt rechts an, hin und her, mit Lücke', () => {
    expect(wo(mit(band({ von: 7, bis: 1 })), 'R:G:7:1')).toEqual([['l1', 0, 5]]); expect(wo(mit(band({ von: 7, bis: 1 })), 'R:G:1:1')).toEqual([['l1', 240, 245]]);
    expect(wo(mit(band({ rechts: true })), 'R:G:1:1')).toEqual([['l1', 35, 40]]);
    const s = mit(band({ wechsel: true, luecke: 3, erste: 11 })); expect(wo(s, 'R:G:1:1')).toEqual([['l1', 10, 15]]); expect(wo(s, 'R:G:2:1')).toEqual([['l1', 88, 93]]); expect(wo(s, 'R:G:3:1')).toEqual([['l1', 96, 101]]);
    expect(letzte(band({ luecke: 3, erste: 11 }))).toBe(308);
  });
  test('Geht es nicht auf, bleibt kein Fach dunkel und keins leuchtet doppelt', () => {
    for (const leds of [8, 9, 13, 37, 60]) { const l = mit(band({ leds })); const alle = lager.regale[1]!.faecher!; const f = Array.from({ length: alle }, (_, i) => wo(l, `R:G:1:${i + 1}`)[0]!); f.forEach((x, i) => { expect(x[2]).toBeGreaterThan(x[1] as number); if (i) expect(x[1]).toBe(f[i - 1]![2]); }); expect(f.at(-1)![2]).toBe(leds); }
  });
  test('Mehrere Geräte an einem Regal, ein Licht fürs ganze Regal', () => {
    const l = mit(band({ von: 1, bis: 3 }), band({ id: 'b2', geraet: 'l2', von: 4, bis: 7 }), band({ id: 'b3', regal: 'A', geraet: 'l2', art: 'regal', erste: 200, leds: 10 }));
    expect(wo(l, 'R:G:2:1')).toEqual([['l1', 40, 45]]); expect(wo(l, 'R:G:5:1')).toEqual([['l2', 40, 45]]); expect(wo(l, 'R:A:3')).toEqual([['l2', 199, 209]]);
  });
  test('Kein Licht: Ort, fremdes Regal, Ebene ohne Band, kein Platz', () => {
    const l = mit(band({ von: 1, bis: 3 })); for (const p of ['O:o1', 'R:Z:1', 'R:G:4:1', 'R:A:1', '']) expect(wo(l, p)).toEqual([]);
  });
  test('Unlesbares schaltet nur das Licht aus', () => {
    for (const x of [null, 'quatsch', 7, [], { geraete: 'x', baender: {} }, { geraete: [{ id: 'l1', name: 'x', adresse: 'boese.example' }], baender: [band({})] }]) expect(lichtLesen(x)).toEqual(KEIN_LICHT);
    expect(lichtLesen(mit(band({}))).baender).toHaveLength(1);
  });
});
