/* Strichcode „Code 128“, wie auf den vorhandenen Etiketten. Breiten der Striche und Lücken je Zeichen, abwechselnd schwarz und weiß */
const BREITEN = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');
const START_B = 104; const ENDE = 106;

/** Liefert die Breiten der Reihe nach, der erste Wert ist schwarz. Nur druckbare ASCII-Zeichen */
export function code128(text: string): number[] {
  if (!/^[ -~]{1,40}$/.test(text)) throw new Error('Dieser Code lässt sich nicht als Strichcode drucken.');
  const werte = [...text].map((z) => z.charCodeAt(0) - 32);
  const pruef = werte.reduce((s, w, i) => s + w * (i + 1), START_B) % 103;
  return [START_B, ...werte, pruef, ENDE].flatMap((w) => [...BREITEN[w]!].map(Number));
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
