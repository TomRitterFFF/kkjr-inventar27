/* Alles, was nur die Verwaltung braucht. Geladen wird es erst dort und nur neu, wenn sich etwas geändert hat */
import { useEffect, useState } from 'preact/hooks';
import type { Buch, Farbe, Film } from '../kern/medien.ts';
import { oeffnen, type Schluessel } from '../kern/schluessel.ts';
import type { Anleitung, Ausleihe, Box, Gegenstand, Packliste, Plan, Position, Vormerkung } from './arten.ts';
import { nachladen, planLesen, useBestand, type Lage } from './bestand.ts';
import { lesen } from './server.ts';

export interface Prueftermin { id: string; bezeichnung: string; art?: string; faellig?: string; intervall_monate?: number; sperren?: boolean }
export interface Mehr { foerderer_id?: number; /** Leer: gilt nicht mehr, auch nicht der verschlüsselte Zusatz (lagerort) aus der früheren App */ platz_zusatz?: string; pruefungen?: Prueftermin[]; anschaffung?: string; preis?: number; verbrauch?: boolean; mindestbestand?: number; art?: 'buch' | 'spray' | 'film'; farbe?: Farbe; buch?: Buch; film?: Film; etikett_am?: string }
/** geheim ist an zu gebunden. Nur mit Schlüssel lesbar */
interface Zusatz { mehr: Mehr; geheim: string | null; zu: string }
export type VGegenstand = Gegenstand & Zusatz; export type VBox = Box & Zusatz;
interface Kopf { fassung: number; geheim: string | null; zu: string }
export type VPackliste = Packliste & Kopf & { etikett_am?: string }; export type VAnleitung = Anleitung & { fassung: number };
export interface Mittelgeber extends Kopf { id: number; name: string; jahr?: string; zweckbindung_bis?: string }
export interface Inventur extends Kopf { id: number; bereich: string; status?: string; start?: string; ende?: string; erstellt_am?: string; gezaehlt?: { id: number; menge: number; platz?: string }[]; boxen?: { id: number; platz: string }[]; ergebnis?: { gezaehlt?: number; richtig?: number; woanders?: number; verliehen?: number; fehlt?: number; /** nicht gezählt. Fehlt die Angabe, steckt die Zahl in „fehlt“ */ offen?: number } }
export interface Wunsch extends Kopf { id: number; zeit?: string; erstellt_am?: string; status?: string; erledigt_am?: string; /** Aus der früheren App: Gleiches wurde dort gezählt */ stimmen?: number; art?: string; hex?: string }
export interface Vorgang { id: number; art: 'ausleihe' | 'rueckgabe'; auftrag: string; datum: string; status: string; rueckgabe_geplant: string | null; geheim: string | null; mehr: string; positionen: Position[]; von?: { auftrag: string; geheim: string | null }[] }
export interface Gruppe { id: number; geheim: string; zu: string; gesperrt: boolean; seit: string; fassung: number }
/** Katalog für alle mit dem Link */
export interface Freigabe { offen: boolean; kontakt: string; fassung: number; gruppen: Gruppe[] }
export interface Einstellung { inhalt: unknown; geheim: string | null; fassung: number }
export interface Verwaltungslage {
  lage: Lage; da: boolean; gegenstaende: VGegenstand[]; boxen: VBox[]; packlisten: VPackliste[]; anleitungen: VAnleitung[]; mittelgeber: Mittelgeber[]; inventuren: Inventur[]; wuensche: Wunsch[]; vormerkungen: Vormerkung[];
  meldungen: Vorgang[]; ausleihen: Ausleihe[]; plan: Plan; unterwegs: Freigabe; einstellungen: Record<string, Einstellung | undefined>; sicherung: { tagesstand: string | null; kopie: string | null; pin: boolean };
}
interface Zeile { id: number; mehr: string; geheim: string | null; zu: string; fassung: number }
interface Antwort { stand: string; unveraendert?: true; sicherung: Verwaltungslage['sicherung']; gegenstaende: Zeile[]; boxen: Zeile[]; eintraege: { art: string; id: number; inhalt: string; geheim: string | null; zu: string | null; fassung: number }[]; unterwegs: Freigabe; einstellungen: { name: string; inhalt: string; geheim: string | null; fassung: number }[]; meldungen: Vorgang[]; ausleihen: Ausleihe[] }

let roh: Antwort | null = null; let laeuft: Promise<void> | null = null; const hoerer = new Set<() => void>();
async function holen(): Promise<void> {
  try { const a = await lesen<Antwort>(`verwaltung?seit=${encodeURIComponent(roh?.stand ?? '')}`); roh = a.unveraendert && roh ? { ...roh, sicherung: a.sicherung } : a; } catch { return; } // die Lage sagt schon, dass der Server fehlt
  for (const h of hoerer) h();
}
const auffrischen = () => (laeuft ??= holen().finally(() => { laeuft = null; }));
/** Nach einer eigenen Änderung: erst wenn beides neu da ist, geht es weiter */
export async function allesNachladen(): Promise<void> { await nachladen(); if (laeuft) await laeuft; await auffrischen(); }
export const verwaltungVergessen = () => { roh = null; };

const lesbar = <T,>(t: string): T => { try { const x = JSON.parse(t); return (typeof x === 'string' ? JSON.parse(x) : x) ?? {}; } catch { return {} as T; } };
function zusammen(lage: Lage): Verwaltungslage {
  const mehr = (l: Zeile[] | undefined) => new Map(l?.map((z) => [z.id, z]));
  const g = mehr(roh?.gegenstaende); const b = mehr(roh?.boxen);
  const zusatz = (z: Zeile | undefined, was: string, id: number, fassung: number) => ({ mehr: lesbar<Mehr>(z?.mehr ?? '{}'), geheim: z?.geheim ?? null, zu: z?.zu ?? `${was}:${id}`, fassung: z?.fassung ?? fassung }); // die Fassung gehört zu den Angaben, die im Formular stehen
  const e = <T,>(art: string): T[] => (roh?.eintraege ?? []).filter((x) => x.art === art).map((x) => ({ ...lesbar<object>(x.inhalt), id: x.id, geheim: x.geheim, ...(art === 'anleitung' ? {} : { zu: x.zu ?? `${art}:${x.id}` }), fassung: x.fassung }) as T);
  const einstellungen = Object.fromEntries((roh?.einstellungen ?? []).map((x) => [x.name, { inhalt: lesbar(x.inhalt), geheim: x.geheim, fassung: x.fassung }]));
  return {
    lage, da: !!roh, gegenstaende: lage.gegenstaende.map((x) => ({ ...x, ...zusatz(g.get(x.id), 'gegenstand', x.id, x.fassung) })), boxen: [...lage.boxen.values()].map((x) => ({ ...x, ...zusatz(b.get(x.id), 'box', x.id, x.fassung) })).sort((x, y) => x.name.localeCompare(y.name, 'de', { numeric: true })),
    packlisten: e('packliste'), anleitungen: e('anleitung'), mittelgeber: e('mittelgeber'), inventuren: e('inventur'), wuensche: e('wunsch'), vormerkungen: lage.vormerkungen, meldungen: roh?.meldungen ?? [], ausleihen: roh?.ausleihen ?? [],
    plan: planLesen(JSON.stringify(einstellungen.raumplan?.inhalt ?? null), lage.lager) ?? { raeume: [], dinge: [] }, einstellungen, unterwegs: roh?.unterwegs ?? { offen: false, kontakt: '', fassung: 0, gruppen: [] }, sicherung: roh?.sicherung ?? { tagesstand: null, kopie: null, pin: true },
  };
}
export function useVerwaltung(): Verwaltungslage {
  const lage = useBestand(); const [, neu] = useState(0); const [v, setV] = useState(() => zusammen(lage));
  useEffect(() => { const h = () => neu((n) => n + 1); hoerer.add(h); void auffrischen(); const u = setInterval(auffrischen, 60000); return () => { hoerer.delete(h); clearInterval(u); }; }, []);
  useEffect(() => { if (roh && lage.verbindung === 'da') void auffrischen(); }, [lage.gegenstaende]);
  const stand = roh; useEffect(() => { setV(zusammen(lage)); }, [lage, stand]);
  return v;
}

/** Öffnet verschlüsselte Teile, z. B. Namen. Ohne Schlüssel bleibt die Liste leer */
export function useOffen<T extends object>(teile: { zu: string; geheim: string | null }[], schluessel: Schluessel | undefined): Map<string, T> {
  const [offen, setOffen] = useState(new Map<string, T>());
  const kennung = teile.map((t) => `${t.zu}${t.geheim?.slice(-12)}`).join();
  useEffect(() => {
    if (!schluessel) return; let da = true;
    void Promise.all(teile.filter((t) => t.geheim).map(async (t) => [t.zu, await oeffnen<T>(t.geheim!, schluessel, t.zu).catch(() => null)] as const)).then((x) => { if (da) setOffen(new Map(x.flatMap(([k, y]) => (y ? [[k, y as T] as const] : [])))); });
    return () => { da = false; };
  }, [kennung, schluessel]);
  return offen;
}
