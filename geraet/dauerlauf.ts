/*
 * Dauerlauf: Die App notiert alle 30 Sekunden, dass sie noch da ist. Fehlt beim nächsten Start Zeit, war dazwischen etwas:
 * Tablet neu gestartet, App abgestürzt oder von jemandem geschlossen. Was es war, weiß nur, wer davorsteht, deshalb fragt die Seite.
 */
export type Grund = 'offen' | 'geraet' | 'app' | 'wir' | 'unklar';
export interface Ausfall { von: number; bis: number; grund: Grund; akku: number | null; laedt: boolean | null }
export interface Lauf { seit: number; letzter: number; ausfaelle: Ausfall[]; pausen: number; laengstePause: number; proben: number; fehler: number; programmfehler: number; akku: number | null; laedt: boolean | null }
export const TAKT = 30_000; export const ZIEL_TAGE = 7;
const PAUSE_AB = 150_000; // Chrome bremst im Hintergrund auf einen Takt je Minute, das zählt noch nicht
const TAG = 86_400_000;

export const beginnen = (jetzt: number): Lauf => ({ seit: jetzt, letzter: jetzt, ausfaelle: [], pausen: 0, laengstePause: 0, proben: 0, fehler: 0, programmfehler: 0, akku: null, laedt: null });
/** Lebenszeichen. War die App da, aber lange still, hat das Tablet geschlafen oder etwas anderes war vorn */
export function schlag(l: Lauf, jetzt: number): Lauf {
  const luecke = Math.max(0, jetzt - l.letzter);
  return { ...l, letzter: jetzt, ...(luecke > PAUSE_AB ? { pausen: l.pausen + 1, laengstePause: Math.max(l.laengstePause, luecke) } : {}) };
}
/** Die App startet, obwohl der Dauerlauf noch lief */
export const wiederDa = (l: Lauf, jetzt: number): Lauf => ({ ...l, letzter: jetzt, ausfaelle: [...l.ausfaelle, { von: l.letzter, bis: Math.max(l.letzter, jetzt), grund: 'offen' as const, akku: l.akku, laedt: l.laedt }].slice(-100) });
export const beantworten = (l: Lauf, von: number, grund: Grund): Lauf => ({ ...l, ausfaelle: l.ausfaelle.map((a) => (a.von === von ? { ...a, grund } : a)) });
export const tage = (l: Lauf) => Math.min(ZIEL_TAGE, Math.floor((l.letzter - l.seit) / TAG));
export const vonSelbst = (l: Lauf) => l.ausfaelle.filter((a) => a.grund === 'geraet' || a.grund === 'app').length;
export function urteil(l: Lauf): 'laeuft' | 'frage' | 'gut' | 'schlecht' {
  if (l.ausfaelle.some((a) => a.grund === 'offen')) return 'frage';
  if (tage(l) < ZIEL_TAGE) return 'laeuft';
  return l.ausfaelle.some((a) => a.grund !== 'wir') ? 'schlecht' : 'gut';
}
