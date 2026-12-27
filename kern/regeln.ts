/*
 * Regeln der Ausleihe für die Geräte. Entscheiden tut der Server (server/programm/Regeln.php), hier wird nur vorab geprüft,
 * damit Fehler sofort auffallen. Beide müssen kern/prueffaelle/regeln.json erfüllen. Neue Regel = neuer Prüffall dort.
 */
export type Status = 'verfuegbar' | 'defekt' | 'ausgemustert';
export interface Bestandszahl { name: string; gesamtzahl: number; ausgeliehen: number; status: Status }
export interface OffenePosition { vorgang: number; name: string; menge: number; menge_zurueck: number }

export class Absage extends Error {
  constructor(public art: string, text: string, public mehr: Record<string, unknown> = {}) { super(text); }
}
const HOECHSTMENGE = 100000;
const zahl = (v: unknown): number | null => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1000000 ? (v as number) : null);

/** Verfügbar wird immer berechnet, nie gespeichert */
export const verfuegbar = (g: Bestandszahl): number => (g.status === 'verfuegbar' ? Math.max(0, g.gesamtzahl - g.ausgeliehen) : 0);

const noch = (n: number) => (n === 1 ? 'ist nur noch 1' : `sind nur noch ${n}`);

function mengen(positionen: unknown, schluessel: 'gegenstand' | 'position'): Map<number, number> {
  if (!Array.isArray(positionen) || !positionen.length) throw new Absage('leer', schluessel === 'gegenstand' ? 'Du hast noch nichts ausgewählt.' : 'Stell ein, wie viele Stück du zurückgibst.');
  if (positionen.length > 500) throw new Absage('zu_viele', 'Das sind zu viele auf einmal.');
  const m = new Map<number, number>();
  for (const p of positionen) {
    const id = zahl(p?.[schluessel]);
    const n = zahl(p?.menge);
    if (!id || !n || n > HOECHSTMENGE) throw new Absage('menge', 'Eine Menge stimmt nicht.');
    m.set(id, (m.get(id) ?? 0) + n);
  }
  return m;
}

export function ausleihe(positionen: unknown, bestand: Map<number, Bestandszahl>): Map<number, number> {
  const m = mengen(positionen, 'gegenstand');
  for (const [id, n] of m) {
    const g = bestand.get(id);
    if (!g) throw new Absage('gibt_es_nicht', 'Einen Gegenstand gibt es nicht mehr. Fang bitte noch einmal an.', { gegenstand: id });
    if (g.status !== 'verfuegbar') throw new Absage('nicht_ausleihbar', `„${g.name}“ ist ${g.status === 'defekt' ? 'gerade kaputt' : 'nicht mehr im Verleih'}.`, { gegenstand: id });
    const frei = verfuegbar(g);
    if (n > frei) throw new Absage('nicht_frei', frei ? `Von „${g.name}“ ${noch(frei)} Stück frei.` : `„${g.name}“ ist leider nicht mehr frei.`, { gegenstand: id, frei });
  }
  return m;
}

export function rueckgabe(positionen: unknown, offen: Map<number, OffenePosition>): { mengen: Map<number, number>; status: Map<number, 'teilweise' | 'abgeschlossen'> } {
  const m = mengen(positionen, 'position');
  const rest = new Map<number, number>();
  for (const [id, n] of m) {
    const p = offen.get(id);
    if (!p) throw new Absage('gibt_es_nicht', 'Diese Ausleihe gibt es nicht.', { position: id });
    const da = p.menge - p.menge_zurueck;
    if (n > da) throw new Absage('schon_zurueck', da ? `Von „${p.name}“ ${noch(da)} Stück ausgeliehen.` : `„${p.name}“ ist schon zurückgegeben.`, { position: id, offen: da });
    rest.set(p.vorgang, 0);
  }
  for (const [id, p] of offen) if (rest.has(p.vorgang)) rest.set(p.vorgang, rest.get(p.vorgang)! + p.menge - p.menge_zurueck - (m.get(id) ?? 0));
  return { mengen: m, status: new Map([...rest].map(([v, r]) => [v, r > 0 ? 'teilweise' : 'abgeschlossen'])) };
}

/** Die Gesamtzahl darf nicht unter die ausgeliehene Menge fallen */
export function gesamtzahl(neu: unknown, ausgeliehen: number): number {
  const n = zahl(neu);
  if (n === null || n > HOECHSTMENGE) throw new Absage('menge', 'Die Anzahl stimmt nicht.');
  if (n < ausgeliehen) throw new Absage('noch_ausgeliehen', `Es sind gerade ${ausgeliehen} Stück ausgeliehen. Weniger geht nicht.`, { ausgeliehen });
  return n;
}

/** Vergleichsform eines Codes: Groß- und Kleinschreibung ist egal */
export const codeForm = (code: string): string => code.trim().toUpperCase();
export function code(roh: string): string {
  const c = roh.trim();
  if (!c || [...c].length > 128 || /[\x00-\x1f\x7f]/.test(c)) throw new Absage('code', 'Dieser Barcode geht nicht.');
  if (codeForm(c).startsWith('PLATZ-')) throw new Absage('code_platz', 'Codes mit „PLATZ-“ gehören zu den Regalen. Nehmt bitte einen anderen.');
  return c;
}
