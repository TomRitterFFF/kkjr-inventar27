/* Notbetrieb: Der letzte Stand vom Server, dazu alles, was dieses Gerät noch nicht übertragen konnte. Reine Rechnung, ohne Speicher und Netz */
import { verfuegbar } from '../kern/regeln.ts';
import type { Fehlteil } from '../kern/regeln.ts';
import type { Ausleihe, Gegenstand } from './arten.ts';

/** Was eine wartende Buchung am Bestand ändert */
export type Wirkung =
  | { art: 'ausleihe'; bis: string | null; geheim: string; boxen?: number[]; nicht_dabei?: Fehlteil[]; positionen: { gegenstand: number; name: string; menge: number }[] }
  | { art: 'rueckgabe'; positionen: { position: number; ausleihe: string; gegenstand: number | null; menge: number; verbraucht: number }[] };
export interface Wartend { nr: number; nummer: string; zeit: string; wirkung: Wirkung }

export function ueberlagern(gegenstaende: Gegenstand[], ausleihen: Ausleihe[], wartend: Wartend[]): { gegenstaende: Gegenstand[]; ausleihen: Ausleihe[] } {
  if (!wartend.length) return { gegenstaende, ausleihen };
  const weg = new Map<number, number>(); const verbraucht = new Map<number, number>();
  const dazu = (m: Map<number, number>, id: number | null, n: number) => { if (id) m.set(id, (m.get(id) ?? 0) + n); };
  let liste = ausleihen.map((a) => ({ ...a, positionen: a.positionen.map((p) => ({ ...p })) }));
  for (const w of [...wartend].sort((a, b) => a.nr - b.nr)) {
    if (w.wirkung.art === 'ausleihe') {
      if (liste.some((a) => a.auftrag === w.nummer)) continue; // ist doch angekommen
      liste.push({ id: -w.nr, auftrag: w.nummer, datum: w.zeit, status: 'offen', rueckgabe_geplant: w.wirkung.bis, geheim: w.wirkung.geheim, boxen: w.wirkung.boxen ?? [], nicht_dabei: w.wirkung.nicht_dabei ?? [], positionen: w.wirkung.positionen.map((p, i) => ({ id: -(w.nr * 1000 + i), ...p, menge_zurueck: 0 })) });
      for (const p of w.wirkung.positionen) dazu(weg, p.gegenstand, p.menge);
    } else for (const p of w.wirkung.positionen) {
      const ziel = liste.find((a) => a.auftrag === p.ausleihe)?.positionen.find((x) => x.id === p.position || (p.position < 0 && x.gegenstand === p.gegenstand));
      if (!ziel) continue; // schon zurück
      const n = Math.min(p.menge + p.verbraucht, ziel.menge - ziel.menge_zurueck);
      ziel.menge_zurueck += n;
      dazu(weg, p.gegenstand, -n); dazu(verbraucht, p.gegenstand, p.verbraucht);
    }
  }
  liste = liste.filter((a) => a.positionen.some((p) => p.menge > p.menge_zurueck));
  return {
    ausleihen: liste,
    gegenstaende: gegenstaende.map((g) => {
      if (!weg.has(g.id) && !verbraucht.has(g.id)) return g;
      const x = { ...g, ausgeliehen: Math.max(0, g.ausgeliehen + (weg.get(g.id) ?? 0)), gesamtzahl: Math.max(0, g.gesamtzahl - (verbraucht.get(g.id) ?? 0)) };
      return { ...x, frei: verfuegbar(x) };
    }),
  };
}
