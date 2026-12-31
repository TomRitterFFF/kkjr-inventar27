/* Strichcode „Code 128“, wie auf den vorhandenen Etiketten. Breiten der Striche und Lücken je Zeichen, abwechselnd schwarz und weiß */
export const BREITEN = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');
export const START_B = 104; export const START_C = 105; const ZU_B = 100; const ZU_C = 99; export const ENDE = 106;

/** Liefert die Breiten der Reihe nach, der erste Wert ist schwarz. Nur druckbare ASCII-Zeichen */
export function code128(text: string): number[] {
  if (!/^[ -~]{1,40}$/.test(text)) throw new Error('Dieser Code lässt sich nicht als Strichcode drucken.');
  // Zwei Ziffern passen in ein Zeichen (Satz C). Das macht die Striche breiter und den Code leichter lesbar
  const werte: number[] = []; let c = false; let i = 0;
  while (i < text.length) {
    const n = /^\d*/.exec(text.slice(i))![0].length;
    if (!c && n >= (i === 0 || i + n === text.length ? 4 : 6) && n % 2 === 0) { werte.push(i ? ZU_C : START_C); c = true; }
    else if (c && n < 2) { werte.push(ZU_B); c = false; }
    else if (!i) werte.push(START_B);
    if (c) { werte.push(Number(text.slice(i, i + 2))); i += 2; } else werte.push(text.charCodeAt(i++) - 32);
  }
  const pruef = werte.reduce((s, w, i) => s + w * Math.max(1, i), 0) % 103;
  return [...werte, pruef, ENDE].flatMap((w) => [...BREITEN[w]!].map(Number));
}
/** Gegenprobe: Breiten zurück in Text, wie es ein Scanner macht. null, wenn etwas nicht stimmt */
export function auslesen(b: number[]): string | null {
  const w: number[] = [];
  for (let i = 0; i < b.length - 7; i += 6) { const n = BREITEN.indexOf(b.slice(i, i + 6).join('')); if (n < 0) return null; w.push(n); }
  if (b.slice(-7).join('') !== BREITEN[ENDE] || w.length < 3) return null;
  const pruef = w.pop()!; if (w.reduce((s, x, i) => s + x * Math.max(1, i), 0) % 103 !== pruef) return null;
  let c = w[0] === START_C; let t = '';
  for (const x of w.slice(1)) { if (c ? x === ZU_B : x === ZU_C) c = !c; else t += c ? String(x).padStart(2, '0') : String.fromCharCode(x + 32); }
  return t;
}
export const laenge = (b: number[]) => b.reduce((s, x) => s + x, 0);

/** Zeichnet den Code mittig in ganzen Punkten: Nur so sind die Striche scharf und lesbar */
export function codeZeichnen(x: CanvasRenderingContext2D, text: string, mitte: number, oben: number, breite: number, hoehe: number): void {
  const b = code128(text);
  const punkt = Math.floor(breite / (laenge(b) + 20)); // 10 Punkte Ruhe an jeder Seite
  if (punkt < 1) throw new Error('Der Code ist zu lang für dieses Etikett.');
  let l = Math.round(mitte - (laenge(b) * punkt) / 2);
  b.forEach((n, i) => { if (i % 2 === 0) x.fillRect(l, oben, n * punkt, hoehe); l += n * punkt; });
}
