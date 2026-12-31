import { expect, test } from 'vitest';
import { bildLesen, zeileLesen } from './kamera-lesen.ts';
import { code128 } from './strichcode.ts';

/** Malt eine Zeile, wie eine Kamera sie sieht: krumme Punktgröße, unscharf, Schatten, Rauschen */
function zeile(b: number[], punkt: number, laenge: number, { unscharf = 1, rausch = 12, dicker = 0, start = 60 } = {}): Float32Array {
  const fein = 8; const roh = new Float32Array(laenge * fein).fill(230); let x = start; let z = 7;
  b.forEach((n, i) => { if (i % 2 === 0) for (let k = Math.round((x - dicker) * fein); k < (x + n * punkt + dicker) * fein; k++) if (k >= 0 && k < roh.length) roh[k] = 25; x += n * punkt; });
  return Float32Array.from({ length: laenge }, (_, i) => { let s = 0; let m = 0; const r = Math.ceil(unscharf * fein); for (let k = -r; k <= r + fein; k++) { const v = roh[i * fein + k]; if (v !== undefined) { s += v; m++; } } z = (z * 16807) % 2147483647; return Math.max(0, Math.min(255, (s / m) * (0.55 + (0.4 * i) / laenge) + (z / 2147483647 - 0.5) * rausch)); });
}
const EAN = (t: string) => { const L = '3211 2221 2122 1411 1132 1231 1114 1312 1213 3112'.split(' '); const art = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][Number(t[0])]!; const z = (i: number) => L[Number(t[i])]!; return `111${[0, 1, 2, 3, 4, 5].map((i) => (art[i] === 'G' ? [...z(i + 1)].reverse().join('') : z(i + 1))).join('')}11111${[7, 8, 9, 10, 11, 12].map(z).join('')}111`.split('').map(Number); };

test('Etiketten in vielen Größen, unscharf, mit Schatten und Rauschen, auch auf dem Kopf', () => {
  for (const t of ['ART-0001', 'BOX-0042', 'PLATZ-A3', 'PAKET-0001', '4006381333931']) for (const p of [2.1, 2.7, 3.4, 5.3]) {
    const h = zeile(code128(t), p, 1280); expect(zeileLesen(h), `${t} ${p}`).toBe(t); expect(zeileLesen([...h].reverse()), `${t} ${p} Kopf`).toBe(t);
    if (p > 3) expect(zeileLesen(zeile(code128(t), p, 1280, { dicker: p * 0.2 })), `${t} ${p} dicker`).toBe(t);
  }
});
test('Nummern auf Büchern und Dosen', () => { for (const [t, soll] of [['9783161484100', '9783161484100'], ['4006381333931', '4006381333931'], ['0012345678905', '012345678905']] as const) for (const p of [2.3, 3.7, 6]) expect(zeileLesen(zeile(EAN(t), p, 1280)), `${t} ${p}`).toBe(soll); });
test('Kein Code: lieber nichts als etwas Falsches', () => {
  let z = 99; const zufall = () => { z = (z * 16807) % 2147483647; return z / 2147483647; };
  for (let n = 0; n < 400; n++) expect(zeileLesen(zeile(Array.from({ length: 121 }, () => 1 + Math.floor(zufall() * 4)), 3, 1280))).toBeNull();
  const kaputt = code128('ART-0001'); kaputt.splice(12, 6, ...code128('XYZ-0001').slice(12, 18)); // ein Zeichen vertauscht: die Prüfziffer merkt es
  expect(zeileLesen(zeile(kaputt, 4, 1280))).toBeNull();
});
test('Ganzes Bild, quer und hochkant', () => {
  const b = 640; const h = 480; const z = zeile(code128('BOX-0007'), 2.6, 480, { start: 40 });
  for (const quer of [true, false]) { const d = new Uint8ClampedArray(b * h * 4).fill(200); for (let i = 0; i < 480; i++) for (let k = 150; k < 330; k++) { const p = (quer ? k * b + i : i * b + k) * 4; d[p] = d[p + 1] = d[p + 2] = z[i]!; } expect(bildLesen(d, b, h)).toBe('BOX-0007'); }
  expect(bildLesen(new Uint8ClampedArray(b * h * 4).fill(120), b, h)).toBeNull();
});
