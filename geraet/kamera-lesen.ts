/* Liest Strichcodes aus dem Kamerabild: „Code 128“ von unseren Etiketten und die Nummer auf Büchern und Dosen (EAN). Nötig fürs iPhone, dort kann es der Browser nicht selbst */
import { auslesen, BREITEN, ENDE, START_B, START_C } from './strichcode.ts';

/** Breiten der Striche und Lücken in Bildpunkten. Gerade Stellen sind schwarz, die Lücke vor dem ersten Strich steht in rand */
function striche(h: ArrayLike<number>): { b: number[]; rand: number } {
  const n = h.length; const w = Math.max(12, Math.round(n / 24)); const d = new Float32Array(n);
  for (let i = 0; i < n; i += 4) { // Schwelle aus der Umgebung, damit Schatten nicht stören
    let min = 255; let max = 0; for (let j = Math.max(0, i - w); j < Math.min(n, i + w); j++) { const v = h[j]!; if (v < min) min = v; if (v > max) max = v; }
    for (let j = i; j < Math.min(n, i + 4); j++) d[j] = max - min < 40 ? 1 : h[j]! - (min + max) / 2;
  }
  const b: number[] = []; let letzte = 0; let rand = -1; let schwarz = false;
  for (let i = 1; i < n; i++) if ((d[i]! < 0) !== schwarz) {
    const wo = d[i - 1] === d[i] ? i : i - 1 + d[i - 1]! / (d[i - 1]! - d[i]!); // Kante zwischen zwei Bildpunkten
    if (rand < 0) rand = wo; else b.push(wo - letzte);
    letzte = wo; schwarz = !schwarz;
  }
  return { b, rand };
}
/** Wie weit liegen Breiten und Muster auseinander? Abstände gleicher Kanten zählen mehr, denn bei unscharfem Bild werden alle Striche gleich viel dicker */
function abstand(b: number[], i: number, muster: string, breite: number): number {
  let summe = 0; for (let k = 0; k < muster.length; k++) summe += b[i + k]!;
  const f = breite / summe; let s = 0;
  for (let k = 0; k < muster.length; k++) { s += 0.3 * Math.abs(b[i + k]! * f - Number(muster[k])); if (k) s += Math.abs((b[i + k - 1]! + b[i + k]!) * f - Number(muster[k - 1]) - Number(muster[k])); }
  return s;
}
function naechster(b: number[], i: number, muster: string[], breite: number, grenze: number): number {
  let n = -1; let klein = grenze; muster.forEach((m, k) => { if (m.length < 7) { const x = abstand(b, i, m, breite); if (x < klein) { klein = x; n = k; } } });
  return n;
}
const breiteVon = (b: number[], i: number, n: number) => { let s = 0; for (let k = 0; k < n; k++) s += b[i + k]!; return s; };

function code128(b: number[], i: number, davor: number): string | null {
  if (i + 25 > b.length || davor < (breiteVon(b, i, 6) / 11) * 4) return null;
  const start = naechster(b, i, BREITEN, 11, 2.2); if (start !== START_B && start !== START_C) return null;
  const l: number[] = []; let vorher = breiteVon(b, i, 6);
  for (let j = i; j + 6 < b.length; j += 6) {
    const jetzt = breiteVon(b, j, 6); if (Math.abs(jetzt - vorher) > vorher * 0.25) return null; vorher = jetzt;
    if (l.length && abstand(b, j, BREITEN[ENDE]!, 13) < 2.4) return auslesen([...l, ...BREITEN[ENDE]!].map(Number)); // die Prüfziffer muss stimmen
    const z = naechster(b, j, BREITEN, 11, 2.2); if (z < 0 || l.length > 260) return null;
    l.push(...[...BREITEN[z]!].map(Number));
  }
  return null;
}
const ZIFFERN = '3211 2221 2122 1411 1132 1231 1114 1312 1213 3112'.split(' '); const GEDREHT = ZIFFERN.map((z) => [...z].reverse().join(''));
const ERSTE = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
function ean13(b: number[], i: number, davor: number): string | null {
  if (i + 59 > b.length) return null;
  const punkt = breiteVon(b, i, 59) / 95; if (davor < punkt * 4) return null;
  for (const k of [0, 1, 2, 27, 28, 29, 30, 31, 56, 57, 58]) if (b[i + k]! < punkt * 0.4 || b[i + k]! > punkt * 1.8) return null;
  let t = ''; let art = '';
  for (let z = 0; z < 12; z++) {
    const j = i + 3 + z * 4 + (z > 5 ? 5 : 0); const n = naechster(b, j, z > 5 ? ZIFFERN : [...ZIFFERN, ...GEDREHT], 7, 1.7); if (n < 0) return null;
    t += n % 10; if (z < 6) art += n > 9 ? 'G' : 'L';
  }
  const erste = ERSTE.indexOf(art); if (erste < 0) return null;
  t = erste + t; return [...t].reduce((s, x, k) => s + Number(x) * (k % 2 ? 3 : 1), 0) % 10 ? null : t.replace(/^0/, ''); // zwölfstellig wie beim Handscanner
}
/** Eine Bildzeile, Helligkeit 0 bis 255. Liest auch, wenn das Etikett auf dem Kopf steht */
export function zeileLesen(h: ArrayLike<number>): string | null {
  for (const x of [h, Array.from(h).reverse()]) {
    const { b, rand } = striche(x);
    for (let i = 0; i < b.length; i += 2) { const davor = i ? b[i - 1]! : rand; const t = code128(b, i, davor) ?? ean13(b, i, davor); if (t) return t; }
  }
  return null;
}
/** Tastet das Bild in Streifen ab, waagerecht und senkrecht. Erst wenn zwei Streifen dasselbe sagen, gilt es */
export function bildLesen(d: Uint8ClampedArray, breite: number, hoehe: number): string | null {
  const gesehen = new Set<string>();
  for (const [lang, quer, schritt, sprung] of [[breite, hoehe, 1, breite], [hoehe, breite, breite, 1]] as const) for (let s = 1; s < 24; s++) {
    const mitte = Math.floor((quer * s) / 24); const h = new Float32Array(lang);
    for (const v of [-1, 0, 1]) for (let i = 0; i < lang; i++) { const p = (i * schritt + (mitte + v) * sprung) * 4; h[i]! += (d[p]! * 0.3 + d[p + 1]! * 0.59 + d[p + 2]! * 0.11) / 3; }
    const t = zeileLesen(h); if (!t) continue;
    if (gesehen.has(t)) return t; gesehen.add(t);
  }
  return null;
}
