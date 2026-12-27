/* Was die Geräteprobe auf dem Tablet festhält. Keine Daten von Menschen */
import type { Lauf } from './dauerlauf.ts';

export const TEILE = ['geraet', 'scanner', 'tastatur', 'etiketten', 'papier', 'kamera', 'neustart'] as const;
export type Teil = (typeof TEILE)[number];
export const TEIL_NAMEN: Record<Teil, string> = { geraet: 'Tablet', scanner: 'Scanner', tastatur: 'Bildschirmtastatur', etiketten: 'Etikettendrucker', papier: 'Papierdrucker', kamera: 'Kamera', neustart: 'Neustart' };
export type Wert = 'gut' | 'schlecht';
export interface Probe { teile: Partial<Record<Teil, Wert>>; neustartSeit?: number; neustart?: 'selbst' | 'getippt'; lauf?: Lauf; geraet?: string; stand?: number }
const ORT = 'geraeteprobe';
const lauscher = new Set<() => void>();

/*
 * localStorage schreibt Chrome erst Sekunden später auf den Speicher. Startet das Tablet vorher neu, ist das Letzte weg.
 * Deshalb steht alles noch einmal in der Datenbank des Browsers, mit der Bitte, es sofort fest zu schreiben („strict“).
 */
export async function ablage<T>(tun: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, nein) => { const a = indexedDB.open(ORT, 1); a.onupgradeneeded = () => a.result.createObjectStore('x'); a.onsuccess = () => ok(a.result); a.onerror = () => nein(a.error); });
  try { return await tun(db); } finally { db.close(); }
}
export const schreiben = (db: IDBDatabase, wo: IDBValidKey, was: unknown) => new Promise<void>((ok, nein) => { const t = db.transaction('x', 'readwrite', { durability: 'strict' }); t.objectStore('x').put(was, wo); t.oncomplete = () => ok(); t.onerror = t.onabort = () => nein(t.error); });
export const holen = <T>(db: IDBDatabase, wo: IDBValidKey) => new Promise<T>((ok, nein) => { const a = db.transaction('x').objectStore('x').get(wo); a.onsuccess = () => ok(a.result); a.onerror = () => nein(a.error); });
let reihe: Promise<unknown> = Promise.resolve();
const festSchreiben = (p: Probe) => { const w = reihe.then(() => ablage((db) => schreiben(db, 'probe', p))); reihe = w.catch(() => undefined); return w; };
/** Beim Start der App, vor allem anderen: Was in der Datenbank neuer ist, gilt */
export async function probeZurueckholen(): Promise<void> {
  const fest = await ablage((db) => holen<Probe | undefined>(db, 'probe'));
  if (fest && (fest.stand ?? 0) > (probeLesen().stand ?? 0)) localStorage.setItem(ORT, JSON.stringify(fest));
}

export function probeLesen(): Probe { try { return { teile: {}, ...JSON.parse(localStorage.getItem(ORT) ?? '{}') }; } catch { return { teile: {} }; } }
export function probeAendern(tun: (p: Probe) => Probe): Probe {
  const alt = probeLesen();
  const p = { ...tun(alt), stand: Math.max(Date.now(), (alt.stand ?? 0) + 1) };
  void festSchreiben(p).catch(() => undefined);
  try { localStorage.setItem(ORT, JSON.stringify(p)); } catch { /* Speicher voll oder gesperrt: Das zeigt die Probe selbst an */ }
  lauscher.forEach((f) => f());
  return p;
}
export const probeHoeren = (f: () => void) => { lauscher.add(f); return () => { lauscher.delete(f); }; };
export const setzen = (t: Teil, w: Wert | undefined) => probeAendern((p) => { const teile = { ...p.teile }; if (w) teile[t] = w; else delete teile[t]; return { ...p, teile }; });
