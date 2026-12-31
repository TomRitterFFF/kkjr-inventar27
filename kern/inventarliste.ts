/* Summen der Inventarliste für Mittelgeber */
/** box: Die Box selbst. Sie hat keinen Preis und zählt nicht als Stück. weg: ausgemustert */
export interface Posten { box?: boolean; code: string; name: string; platz: string; anzahl: number; gekauft?: string; preis?: number; zustand: string; weg?: boolean }
export interface Summen { stueck: number; wert: number; ohnePreis: number; weg: number }
export function summen(l: Posten[]): Summen {
  const dinge = l.filter((p) => !p.box); const zusammen = (x: Posten[], f: (p: Posten) => number) => x.reduce((n, p) => n + f(p), 0);
  return { stueck: zusammen(dinge, (p) => p.anzahl), wert: zusammen(dinge, (p) => Math.round((p.preis ?? 0) * 100) * p.anzahl) / 100, ohnePreis: dinge.filter((p) => p.preis === undefined).length, weg: zusammen(dinge.filter((p) => p.weg), (p) => p.anzahl) };
}
