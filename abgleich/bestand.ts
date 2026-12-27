/* Hält den Bestand frisch: fragt alle paar Sekunden „was ist neu seit …?“. Kein Zwischenspeicher auf dem Gerät, der kommt mit dem Notbetrieb (Stufe 4). */
import { useEffect, useState } from 'preact/hooks';
import { platzText, type Lager, type Status } from '../kern/regeln.ts';
import { lesen } from './server.ts';

export interface Gegenstand { id: number; code: string | null; name: string; gesamtzahl: number; ausgeliehen: number; frei: number; box: number | null; platz: string | null; status: Status; beschreibung: string | null; foto: string | null; unterwegs: boolean; gesperrt: boolean; fassung: number; geloescht: boolean }
export interface Box { id: number; code: string; name: string; platz: string | null; fassung: number; geloescht: boolean }
interface Antwort { stand: string; unveraendert?: true; alles?: boolean; gegenstaende?: Gegenstand[]; boxen?: Box[]; lager?: Lager }
export interface Lage { gegenstaende: Gegenstand[]; boxen: Map<number, Box>; lager: Lager; verbindung: 'laedt' | 'da' | 'weg'; zuletzt: Date | null }

const ABSTAND = 4000;
let stand = '';
let gegenstaende = new Map<number, Gegenstand>();
let boxen = new Map<number, Box>();
const OHNE_LAGER: Lager = { regale: [], orte: [] };
let lage: Lage = { gegenstaende: [], boxen, lager: OHNE_LAGER, verbindung: 'laedt', zuletzt: null };
const hoerer = new Set<(l: Lage) => void>();
let uhr: ReturnType<typeof setTimeout> | undefined;
let laeuft: Promise<void> | null = null;

function einordnen<T extends { id: number; geloescht: boolean }>(alt: Map<number, T>, neu: T[], alles: boolean): Map<number, T> {
  const m = alles ? new Map<number, T>() : new Map(alt);
  for (const x of neu) if (x.geloescht) m.delete(x.id); else m.set(x.id, x);
  return m;
}
async function holen(): Promise<void> {
  try {
    const a = await lesen<Antwort>(`bestand?seit=${encodeURIComponent(stand)}`);
    if (!a.unveraendert) {
      gegenstaende = einordnen(gegenstaende, a.gegenstaende!, a.alles!);
      boxen = einordnen(boxen, a.boxen!, a.alles!);
      stand = a.stand;
      lage = { ...lage, gegenstaende: [...gegenstaende.values()].sort((x, y) => x.name.localeCompare(y.name, 'de', { numeric: true })), boxen, ...(a.lager ? { lager: a.lager } : {}) };
    }
    lage = { ...lage, verbindung: 'da', zuletzt: new Date() };
  } catch { lage = { ...lage, verbindung: 'weg' }; }
  for (const h of hoerer) h(lage);
}
/** Sofort nachsehen, z. B. nach einer Buchung */
export function auffrischen(): Promise<void> {
  clearTimeout(uhr);
  laeuft ??= holen().finally(() => { laeuft = null; clearTimeout(uhr); if (hoerer.size) uhr = setTimeout(() => { if (document.hidden) uhr = setTimeout(auffrischen, ABSTAND); else void auffrischen(); }, ABSTAND); });
  return laeuft;
}
export function bestandVergessen(): void { stand = ''; gegenstaende = new Map(); boxen = new Map(); lage = { gegenstaende: [], boxen, lager: OHNE_LAGER, verbindung: 'laedt', zuletzt: null }; }
export function useBestand(): Lage {
  const [l, setzen] = useState(lage);
  useEffect(() => { hoerer.add(setzen); void auffrischen(); return () => { hoerer.delete(setzen); if (!hoerer.size) clearTimeout(uhr); }; }, []);
  return l;
}
/** Wo etwas liegt. In einer Box gilt der Platz der Box */
export const woLiegt = (g: Gegenstand, l: Lage): string => { const p = g.box ? l.boxen.get(g.box)?.platz : g.platz; return (p && platzText(p, l.lager)) || 'kein Platz eingetragen'; };
