/* Inventur: vergleicht, was gezählt wurde, mit dem, was laut Liste da sein müsste */
export interface Zaehlding { id: number; name: string; gesamtzahl: number; ausgeliehen: number; platz: string | null }
export interface Abweichung { id: number; name: string; soll: number; ist: number }
export interface Auswertung { gezaehlt: number; richtig: number; verliehen: number; offen: Zaehlding[]; abweichungen: Abweichung[] }

/** Was müsste im Regal liegen? Ausgeliehenes zählt nicht mit */
export const sollDa = (g: Pick<Zaehlding, 'gesamtzahl' | 'ausgeliehen'>): number => Math.max(0, g.gesamtzahl - g.ausgeliehen);
/** Gehört der Platz zum gezählten Bereich? „alle“, „R:A“ (ganzes Regal), „R:A:3“, „O:o1“, „box:5“ */
export const imBereich = (bereich: string, platz: string | null, box: number | null): boolean =>
  bereich === 'alle' || bereich === `box:${box}` || bereich === `B:${box}` || (platz !== null && (platz === bereich || platz.startsWith(`${bereich}:`)));

export function auswerten(dinge: Zaehlding[], gezaehlt: ReadonlyMap<number, number>): Auswertung {
  const r: Auswertung = { gezaehlt: 0, richtig: 0, verliehen: 0, offen: [], abweichungen: [] };
  for (const g of dinge) {
    const ist = gezaehlt.get(g.id); const soll = sollDa(g); r.verliehen += g.ausgeliehen;
    if (ist === undefined) { if (soll) r.offen.push(g); continue; } // Was ganz ausgeliehen ist, muss niemand suchen
    r.gezaehlt++;
    if (ist === soll) r.richtig++; else r.abweichungen.push({ id: g.id, name: g.name, soll, ist });
  }
  return r;
}
