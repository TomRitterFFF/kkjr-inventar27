/*
 * Hält den Bestand frisch: fragt alle paar Sekunden „was ist neu seit …?“ und trägt vorher nach, was noch wartet. Den letzten Stand merkt
 * sich das Tablet, damit es auch ohne Internet weitergeht (Notbetrieb).
 */
import { useEffect, useState } from 'preact/hooks';
import { gleiche, istDose } from '../kern/farben.ts';
import { fachVon, platzAusCode, platzText, scanFormen, codeForm, type Lager } from '../kern/regeln.ts';
import { oeffnen, type Schluessel } from '../kern/schluessel.ts';
import { standLesen, standMerken, standVergessen } from './ablage.ts';
import type { Anleitung, Ausleihe, Bestandsantwort, Box, Druckauftrag, Eintrag, Gegenstand, Klaerung, Mitgliedermail, Packliste, Plan, Vormerkung, Wartezeiten } from './arten.ts';
import { druckerLesen, type Druckereinstellung } from '../geraet/etikettendrucker.ts';
import { lichtLesen, type Regallicht } from '../kern/regallicht.ts';
import { BEREICH, lesen, UEBEN } from './server.ts';
import { ueberlagern } from './ueberlagern.ts';
import { angekommene, beiAenderung, nachtragen, uebernommen, vergessen, wartende, type Eingereiht } from './warteschlange.ts';

export type { Lager } from '../kern/regeln.ts';
export type { Anleitung, Ausleihe, Box, Ding, Druckauftrag, Gegenstand, Klaerung, Packliste, Plan, Position, Raum, Stil, Verweis, Vormerkung, Wartezeiten } from './arten.ts';
export const WARTEZEITEN: Wartezeiten = { nachfrage: 5, ruhe: 5 };
export interface Lage {
  gegenstaende: Gegenstand[]; boxen: Map<number, Box>; lager: Lager; ausleihen: Ausleihe[]; packlisten: Packliste[]; anleitungen: Anleitung[]; vormerkungen: Vormerkung[]; klaerungen: Klaerung[];
  bilder: Record<string, string>; vertrag: string | null; plan: Plan | null; wartezeiten: Wartezeiten; mails: Mitgliedermail[]; druckauftraege: Druckauftrag[]; drucker: Druckereinstellung; /** Licht am Regal (WLED) */ licht: Regallicht; verbindung: 'laedt' | 'da' | 'weg'; zuletzt: Date | null;
  /** Buchungen dieses Geräts, die der Server noch nicht hat */
  wartend: Eingereiht[]; speicherVoll: boolean;
}
interface Roh { bereich: string; stand: string; gegenstaende: Map<number, Gegenstand>; boxen: Map<number, Box>; eintraege: Map<string, Eintrag>; bilder: Record<string, string>; vertrag: string | null; raumplan?: string | null; wartezeiten?: Wartezeiten | null; niimbot?: string | null; regallicht?: unknown; mails?: Mitgliedermail[]; lager: Lager; ausleihen: Ausleihe[] | null; zuletzt: number }

const ABSTAND = 4000;
const FACH = UEBEN ? 'ueben' : 'bestand';
const leererStand = (): Roh => ({ bereich: BEREICH, stand: '', gegenstaende: new Map(), boxen: new Map(), eintraege: new Map(), bilder: {}, vertrag: null, lager: { regale: [], orte: [] }, ausleihen: null, zuletzt: 0 });
let roh = leererStand();
let alsTablet = false; // nur Tablets merken sich den Stand
let mitAusleihen = false; // am Tablet immer, am Laptop oder Handy nur, solange dort die Ausleihe offen ist
let speicherVoll = false;
let lage: Lage = rechnen('laedt');
const hoerer = new Set<(l: Lage) => void>();
let uhr: ReturnType<typeof setTimeout> | undefined;
let laeuft: Promise<void> | null = null;

function rechnen(verbindung: Lage['verbindung']): Lage {
  const eintraege = <T,>(art: Eintrag['art']): T[] => [...roh.eintraege.values()].filter((e) => e.art === art && !e.geloescht).map((e) => ({ ...JSON.parse(e.inhalt), id: e.id, fassung: e.fassung, geheim: e.geheim, zu: e.art === 'anleitung' ? JSON.parse(e.inhalt).zu : e.zu ?? `${e.art}:${e.id}` }));
  const hier = (w: Eingereiht) => w.weg.includes(`bereich=${BEREICH}`); const wartend = wartende().filter(hier); // Geübtes und Echtes nie vermischen
  const x = ueberlagern([...roh.gegenstaende.values()], roh.ausleihen ?? [], [...angekommene().filter(hier), ...wartend]);
  return {
    gegenstaende: x.gegenstaende.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })), ausleihen: x.ausleihen, boxen: roh.boxen, lager: roh.lager, bilder: roh.bilder, vertrag: roh.vertrag, plan: planLesen(roh.raumplan, roh.lager), wartezeiten: { ...WARTEZEITEN, ...roh.wartezeiten },
    packlisten: eintraege<Packliste>('packliste'), anleitungen: eintraege<Anleitung>('anleitung'), vormerkungen: eintraege<Vormerkung>('vormerkung').filter((v) => v.status === 'aktiv'), klaerungen: eintraege<Klaerung>('klaerung').filter((k) => !k.erledigt_am), druckauftraege: eintraege<Druckauftrag>('druckauftrag'), drucker: druckerLesen(roh.niimbot), licht: lichtLesen(roh.regallicht), mails: roh.mails ?? [],
    verbindung, zuletzt: roh.zuletzt ? new Date(roh.zuletzt) : null, wartend, speicherVoll,
  };
}
/** null, wenn noch nichts gezeichnet ist */
export function planLesen(t: string | null | undefined, lager: Lager): Plan | null {
  try { let p = JSON.parse(t ?? 'null') as Partial<Plan> | string | null; if (typeof p === 'string') p = JSON.parse(p) as Partial<Plan>; const x = { raeume: p?.raeume ?? [], dinge: (p?.dinge ?? []).map((d) => ({ ...d, name: d.name || (d.art === 'regal' ? lager.regale : d.art === 'ort' ? lager.orte : []).find((x) => x.id === d.bezug)?.name || '' })) }; return x.raeume.length || x.dinge.length ? x : null; } catch { return null; }
}
const melden = () => { for (const h of hoerer) h(lage); };
beiAenderung(() => { lage = rechnen(lage.verbindung); melden(); });

function einordnen<S, T extends { geloescht: boolean }>(alt: Map<S, T>, neu: T[], alles: boolean, schluessel: (x: T) => S): Map<S, T> {
  const m = alles ? new Map<S, T>() : new Map(alt);
  for (const x of neu) if (x.geloescht) m.delete(schluessel(x)); else m.set(schluessel(x), x);
  return m;
}
const merken = (fertig: Eingereiht[]) => { if (!alsTablet) void vergessen(fertig).catch(() => undefined); else void standMerken(FACH, roh).then(() => { speicherVoll = false; return vergessen(fertig); }).catch(() => { speicherVoll = true; }); };
let gemerkt = 0;
async function holen(): Promise<void> {
  try {
    await nachtragen(); const fertig = angekommene(); // sind schon beim Server, also im Stand, der jetzt kommt
    const a = await lesen<Bestandsantwort>(`bestand?seit=${encodeURIComponent(roh.stand)}`);
    const neu = !a.unveraendert;
    const ausleihen = mitAusleihen && (neu || !roh.ausleihen) ? (await lesen<{ ausleihen: Ausleihe[] }>('ausleihen')).ausleihen : roh.ausleihen; // erst wenn beides da ist, gilt der neue Stand
    if (neu) roh = {
      ...roh, stand: a.stand, gegenstaende: einordnen(roh.gegenstaende, a.gegenstaende, a.alles, (x) => x.id), boxen: einordnen(roh.boxen, a.boxen, a.alles, (x) => x.id), eintraege: einordnen(roh.eintraege, a.eintraege, a.alles, (x) => `${x.art}:${x.id}`),
      bilder: Object.fromEntries(Object.entries(a.alles ? a.bilder : { ...roh.bilder, ...a.bilder }).filter((x): x is [string, string] => !!x[1])), vertrag: a.vertrag === undefined ? roh.vertrag : a.vertrag, ...(a.lager ? { lager: a.lager } : {}), ...(a.raumplan !== undefined ? { raumplan: a.raumplan } : {}), ...(a.wartezeiten !== undefined ? { wartezeiten: a.wartezeiten } : {}), ...(a.regallicht !== undefined ? { regallicht: a.regallicht } : {}), ...(a.niimbot !== undefined ? { niimbot: a.niimbot } : {}),
    };
    const mails = a.mails ?? []; const andere = mails.join() !== (roh.mails ?? []).join(); // gehört nicht zum Bestand und kommt deshalb immer mit
    roh = { ...roh, mails, ausleihen, zuletzt: Date.now() }; uebernommen(fertig);
    if (mitAusleihen && !ausleihen) return; // eben erst geöffnet: Die nächste Abfrage bringt die Ausleihen mit, vorher gilt der Stand nicht als da
    if (neu || fertig.length || Date.now() - gemerkt > 60000) { gemerkt = Date.now(); merken(fertig); }
    lage = neu || andere || fertig.length || lage.verbindung !== 'da' || lage.wartend.length ? rechnen('da') : { ...lage, zuletzt: new Date(roh.zuletzt) };
  } catch { lage = { ...lage, verbindung: 'weg' }; }
  melden();
}
/** Sofort nachsehen, z. B. nach einer Buchung */
export function auffrischen(): Promise<void> {
  clearTimeout(uhr);
  laeuft ??= holen().finally(() => { laeuft = null; clearTimeout(uhr); if (hoerer.size) uhr = setTimeout(() => { if (document.hidden && !wartende().length) uhr = setTimeout(auffrischen, ABSTAND); else void auffrischen(); }, ABSTAND); });
  return laeuft;
}
/** Nach einer eigenen Änderung: Eine Abfrage, die schon unterwegs war, kennt sie noch nicht */
export const nachladen = async (): Promise<void> => { if (laeuft) await laeuft; await auffrischen(); };
/** Vor dem ersten Bild am Tablet: mit dem letzten Stand anfangen, falls gerade kein Internet da ist */
export async function standLaden(tablet: boolean): Promise<void> {
  alsTablet = mitAusleihen = tablet;
  if (!tablet) return;
  const da = await standLesen<Roh>(FACH).catch(() => undefined);
  if (da && da.bereich === BEREICH && da.eintraege && !roh.stand) { roh = da; lage = rechnen('laedt'); }
}
/** Die Ausleihe am Laptop oder Handy öffnen und schließen. Bis die Ausleihen da sind, wartet die Seite wie nach der ersten Anmeldung */
export function ausleiheOffen(an: boolean): void {
  if (alsTablet || mitAusleihen === an) return;
  mitAusleihen = an; roh = { ...roh, ausleihen: null }; lage = { ...rechnen(an ? 'laedt' : lage.verbindung), ...(an ? { zuletzt: null } : {}) }; melden();
  if (an) void nachladen();
}
export function bestandVergessen(): void { roh = leererStand(); offeneNamen.clear(); lage = rechnen('laedt'); void standVergessen().catch(() => undefined); }
export function useBestand(): Lage {
  const [l, setzen] = useState(lage);
  useEffect(() => { hoerer.add(setzen); setzen(lage); void auffrischen(); return () => { hoerer.delete(setzen); if (!hoerer.size) clearTimeout(uhr); }; }, []);
  return l;
}

// ---------- Nachsehen, auch ohne Internet ----------
/** Der Platz eines Gegenstands. In einer Box gilt der Platz der Box */
export const platzVon = (g: Pick<Gegenstand, 'box' | 'platz'>, l: Lage): string | null => (g.box ? l.boxen.get(g.box)?.platz : g.platz) ?? null;
/** Alle Plätze eines Gegenstands. Mehrere gibt es nur in Regalen mit Fächern */
export const plaetzeVon = (g: Pick<Gegenstand, 'box' | 'platz' | 'auch'>, l: Lage): string[] => [platzVon(g, l), ...(g.box ? [] : g.auch ?? [])].filter((p): p is string => !!p);
const nachPlatz = (a: string, b: string) => a.localeCompare(b, 'de', { numeric: true });
/** Wo steht diese Farbe überall? Auch die Fächer anderer Einträge derselben Marke und Farbnummer zählen. frei: nur, wo noch eine Dose da ist */
export function faecherVon(g: Gegenstand, l: Lage, frei = false): string[] {
  if (g.box || !istDose(g) || !fachVon(g.platz)) return plaetzeVon(g, l);
  return [...new Set(gleiche(g, l.gegenstaende).filter((x) => x.id === g.id || (!x.box && fachVon(x.platz) && x.status !== 'ausgemustert' && (!frei || x.frei))).flatMap((x) => plaetzeVon(x, l)))].sort(nachPlatz);
}
const KEIN_PLATZ = 'kein Platz eingetragen';
/** „Graffitiregal · Ebene 1, Fach 2 oder Ebene 3, Fach 5“. Ein Regal steht nur beim ersten seiner Fächer */
export function orteText(plaetze: string[], l: Lage, wort = 'oder', hoechstens = 3): string {
  let davor = ''; const alle = [...plaetze].sort(nachPlatz); const kurz = alle.length > hoechstens ? alle.slice(0, hoechstens - 1) : alle;
  const t = kurz.map((p) => { const f = fachVon(p); const text = platzText(p, l.lager); const ohne = f && f.regal === davor; davor = f?.regal ?? ''; return text && ohne ? text.slice(text.lastIndexOf(' · ') + 3) : text; }).filter(Boolean);
  if (alle.length > kurz.length) return `${t.join(', ')} ${wort} ${alle.length - kurz.length} weitere Fächer`;
  return t.length ? [t.slice(0, -1).join(', '), t.at(-1)].filter(Boolean).join(` ${wort} `) : KEIN_PLATZ;
}
/** „Regal A · Ebene 3 (links hinten)“. Ohne Platz im Regal gilt der Zusatz allein, z. B. „hinter der Tür“ */
export const mitZusatz = (text: string, g: Pick<Gegenstand, 'box' | 'zusatz'>, l: Lage): string => { const z = g.box ? l.boxen.get(g.box)?.zusatz : g.zusatz; return !z ? text : text === KEIN_PLATZ ? z : `${text} (${z})`; };
export const woLiegt = (g: Pick<Gegenstand, 'box' | 'platz' | 'auch' | 'zusatz'>, l: Lage, wort = 'oder'): string => mitZusatz(orteText(plaetzeVon(g, l), l, wort), g, l);
export type Fund = { art: 'platz'; platz: string } | { art: 'box'; box: Box } | { art: 'gegenstand'; gegenstand: Gegenstand } | { art: 'packliste'; packliste: Packliste } | null;
/** Was gehört dazu? Bei einer Box der Inhalt, bei einer Packliste alles, was darauf steht */
export const dingeVon = (f: Fund, l: Lage): Gegenstand[] => {
  if (f?.art === 'gegenstand') return gleiche(f.gegenstand, l.gegenstaende);
  if (f?.art === 'box') return l.gegenstaende.filter((g) => g.box === f.box.id);
  return f?.art === 'packliste' ? l.gegenstaende.filter((g) => f.packliste.eintraege?.some((e) => (e.typ === 'box' ? e.id === g.box : e.id === g.id))) : [];
};
/** Wann kommt etwas davon zurück? Der früheste geplante Tag je Gegenstand, Überfälliges zählt nicht */
export function rueckgabetage(l: Pick<Lage, 'ausleihen'>, heute: string): Map<number, string> {
  const m = new Map<number, string>();
  for (const a of l.ausleihen) { const t = a.rueckgabe_geplant; if (t && t >= heute) for (const p of a.positionen) if (p.gegenstand && p.menge > p.menge_zurueck && t < (m.get(p.gegenstand) ?? '9999')) m.set(p.gegenstand, t); }
  return m;
}
export const nameVonFund = (f: Fund): string => (f?.art === 'box' ? f.box.name : f?.art === 'gegenstand' ? f.gegenstand.name : f?.art === 'packliste' ? f.packliste.name : '');
/** Was steckt hinter dem gescannten Code? Dieselbe Reihenfolge wie auf dem Server: Ein Platz geht vor */
export function finden(code: string, l: Lage): Fund {
  for (const form of scanFormen(code)) {
    const platz = platzAusCode(form, l.lager); if (platz) return { art: 'platz', platz };
    const box = [...l.boxen.values()].find((b) => codeForm(b.code) === form); if (box) return { art: 'box', box };
    const gegenstand = l.gegenstaende.find((g) => g.code && codeForm(g.code) === form); if (gegenstand) return { art: 'gegenstand', gegenstand };
    const packliste = l.packlisten.find((p) => p.barcode && codeForm(p.barcode) === form); if (packliste) return { art: 'packliste', packliste };
  }
  return null;
}

// ---------- Frühere Namen ----------
export interface Person { name: string; letzte: string; anzahl: number }
/** „vor 3 Wochen“ */
export function wieLange(d: string, jetzt = new Date()): string {
  const t = Math.round((new Date(`${jetzt.toLocaleDateString('sv-SE')}T12:00:00`).getTime() - new Date(`${d.slice(0, 10)}T12:00:00`).getTime()) / 86400000);
  return t <= 0 ? 'heute' : t === 1 ? 'gestern' : t < 14 ? `vor ${t} Tagen` : t < 60 ? `vor ${Math.round(t / 7)} Wochen` : t < 730 ? `vor ${Math.round(t / 30.4)} Monaten` : `vor ${Math.floor(t / 365)} Jahren`;
}
const offeneNamen = new Map<string, { name: string; datum: string }>();
/** Öffnet die Namen früherer Ausleihen auf diesem Gerät. Ohne Internet gelten die zuletzt geholten */
export async function personen(schluessel: Schluessel): Promise<Person[]> {
  type Zeile = { zu: string; geheim: string; datum: string };
  let liste: Zeile[];
  try { liste = (await lesen<{ namen: Zeile[] }>('namen')).namen; void standMerken('namen', liste).catch(() => undefined); } catch { liste = await standLesen<Zeile[]>('namen').catch(() => undefined) ?? []; }
  await Promise.all(liste.filter((z) => !offeneNamen.has(z.zu)).map(async (z) => { const x = await oeffnen<{ name?: string }>(z.geheim, schluessel, z.zu).catch(() => null); offeneNamen.set(z.zu, { name: x?.name?.trim().replace(/\s+/g, ' ') ?? '', datum: z.datum }); }));
  const m = new Map<string, Person>();
  for (const { name, datum } of [...offeneNamen.values()].filter((x) => x.name).sort((a, b) => a.datum.localeCompare(b.datum))) {
    const k = name.toLowerCase(); const da = m.get(k);
    m.set(k, { name: da && name === k ? da.name : name, letzte: datum, anzahl: (da?.anzahl ?? 0) + 1 }); // neueste Schreibweise, außer sie ist ganz klein geschrieben
  }
  return [...m.values()].sort((a, b) => b.letzte.localeCompare(a.letzte));
}
/** Erst ab zwei Buchstaben und nur am Wortanfang: So lässt sich nicht einfach nachlesen, wer schon alles da war */
export const vorschlaege = (alle: Person[], getippt: string): Person[] => {
  const t = getippt.trim().toLowerCase();
  return t.length < 2 ? [] : alle.filter((p) => p.name.toLowerCase().split(/[\s–—-]+/).some((w) => w.startsWith(t)) || p.name.toLowerCase().startsWith(t)).slice(0, 8);
};
