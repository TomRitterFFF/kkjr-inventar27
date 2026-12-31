/* Wie viel sollte mindestens da sein? Ein Vorschlag aus dem, was wirklich aufgebraucht wurde */
export interface Verbrauch { id: number; menge: number; mal: number; seit: string }
export const tageSeit = (seit: string, heute: string) => Math.round((Date.parse(`${heute}T12:00:00Z`) - Date.parse(`${seit}T12:00:00Z`)) / 86400000);
/** monate: so lange soll der Vorrat reichen. Ein einzelnes Projekt sagt nichts über den Bedarf, und wenige Tage werden nicht hochgerechnet */
export function mindestVorschlag(v: Verbrauch | undefined, monate: number, heute: string): number | null {
  if (!v || v.mal < 2 || v.menge < 1) return null;
  return Math.max(1, Math.ceil((v.menge / Math.max(30, tageSeit(v.seit, heute))) * 30 * monate));
}
