/*
 * Buchen, ohne je etwas zu verlieren: Jeder Auftrag wird erst fest auf dem Gerät gespeichert, dann gesendet, und erst nach der Antwort des
 * Servers wieder gelöscht. Kommt keine Antwort, wartet er und wird nachgetragen, auch nach einem Neustart. Die Auftragsnummer sorgt dafür,
 * dass er nur einmal zählt. Auf dem Gerät bleibt er liegen, bis auch der neue Stand gespeichert ist. Sonst wüsste das Tablet nach einem Neustart
 * ohne Internet nichts von der Buchung.
 */
import { warteFertig, warteLesen, warteMerken } from './ablage.ts';
import { buchungUmschliessen } from './schluesselwechsel.ts';
import { auftragSenden, KeineVerbindung, meinSchluessel, ServerAbsage, type Auftrag } from './server.ts';
import type { Wartend, Wirkung } from './ueberlagern.ts';

export interface Eingereiht extends Wartend, Auftrag { fehler?: string; erneutAb?: number }
export type Buchung<T> = { gebucht: true; antwort: T } | { gebucht: false };
const ERNEUT = 10 * 60 * 1000; // vom Server abgelehnt: nicht alle paar Sekunden wieder fragen
/** Ließ sich nicht speichern und nicht senden: Es ist nichts passiert */
export class SpeicherVoll extends Error { constructor() { super('Das ging gerade nicht: kein Internet, und der Speicher dieses Tablets ist voll. Sag bitte dem Team Bescheid.'); } }

let schlange: Eingereiht[] = [];
const unterwegs = new Set<number>(); // wird gerade zum ersten Mal gesendet, das Nachtragen lässt es in Ruhe
let hoerer: () => void = () => {};
export const beiAenderung = (f: () => void) => { hoerer = f; };
export const wartende = (): Eingereiht[] => schlange.filter((w) => !unterwegs.has(w.nr));
export const uhrzeit = (d = new Date()) => { const z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };

/** Beim Start: Was vor dem Neustart nicht fertig wurde, wartet noch */
export async function schlangeLaden(): Promise<void> {
  const da = await warteLesen<Eingereiht>();
  schlange = [...da.map(({ erneutAb: _, ...w }) => w), ...schlange.filter((w) => !da.some((x) => x.nr === w.nr))].sort((a, b) => a.nr - b.nr);
  hoerer();
}
const weg = async (w: Eingereiht) => { await warteFertig(w.nr).catch(() => undefined); schlange = schlange.filter((x) => x.nr !== w.nr); };
let angekommen: Eingereiht[] = []; // beim Server, aber noch nicht im Stand auf diesem Gerät. Bis dahin zählen sie hier mit
const da = (w: Eingereiht) => { schlange = schlange.filter((x) => x.nr !== w.nr); if (!angekommen.some((x) => x.nr === w.nr)) angekommen = [...angekommen, w]; };
export const angekommene = (): Eingereiht[] => angekommen;
/** Der neue Stand enthält sie */
export const uebernommen = (l: Eingereiht[]): void => { angekommen = angekommen.filter((w) => !l.includes(w)); };
/** Der neue Stand ist auch gespeichert */
export const vergessen = async (l: Eingereiht[]): Promise<void> => { for (const w of l) await warteFertig(w.nr); };

/** schnell: Der Server war eben schon nicht da, dann nicht lange warten lassen */
export async function buchen<T>(a: Auftrag, zeit: string, wirkung: Wirkung, schnell: boolean): Promise<Buchung<T>> {
  const w: Eingereiht = { ...a, nr: Math.max(Date.now(), (schlange.at(-1)?.nr ?? 0) + 1), zeit, wirkung };
  let fest = true;
  try { await warteMerken(w.nr, w); } catch { fest = false; }
  unterwegs.add(w.nr); schlange = [...schlange, w];
  try {
    if (wartende().length) await nachtragen().catch((e) => { if (e instanceof KeineVerbindung) throw e; }); // die Reihenfolge bleibt
    const antwort = await auftragSenden<T>(a, schnell ? 4000 : 8000, schnell ? [] : [700]);
    da(w);
    return { gebucht: true, antwort };
  } catch (e) {
    if (!(e instanceof KeineVerbindung)) { await weg(w); throw e; } // abgelehnt: nichts ist passiert
    if (!fest) try { await warteMerken(w.nr, w); } catch { await weg(w); throw new SpeicherVoll(); }
    return { gebucht: false };
  } finally { unterwegs.delete(w.nr); hoerer(); }
}

let laeuft: Promise<void> | null = null;
/** Trägt alles nach, der Reihe nach. Wirft KeineVerbindung, wenn der Server noch nicht wieder da ist */
export function nachtragen(): Promise<void> { laeuft ??= alles().finally(() => { laeuft = null; }); return laeuft; }
async function alles(): Promise<void> {
  for (const w of wartende()) {
    if ((w.erneutAb ?? 0) > Date.now()) continue;
    try {
      const mein = meinSchluessel(); const neu = mein && await buchungUmschliessen(w, mein); // der Schlüssel wurde gewechselt, während sie wartete
      if (neu) { await warteMerken(w.nr, { ...w, ...neu }); Object.assign(w, neu); }
      await auftragSenden({ ...w, weg: `${w.weg}&nachtrag=1` }, 12000, []); da(w);
    } catch (e) {
      if (e instanceof KeineVerbindung || (e instanceof ServerAbsage && e.status === 401)) throw e; // später noch einmal, nach dem Anmelden
      w.fehler = (e as Error).message; w.erneutAb = Date.now() + ERNEUT;
      await warteMerken(w.nr, w).catch(() => undefined);
    }
    hoerer();
  }
}
