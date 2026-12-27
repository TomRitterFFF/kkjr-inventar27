/*
 * Was das Gerät sich merkt: seine Anmeldung, den letzten Stand und Buchungen, die noch nicht übertragen sind. Das Original liegt auf dem Server,
 * nur die wartenden Buchungen gibt es sonst nirgends. Sie werden deshalb fest geschrieben („strict“) und nie von selbst verworfen.
 */
import type { Schluessel } from '../kern/schluessel.ts';

export type Rolle = 'leitung' | 'team' | 'tablet';
export interface Sitzung { zugang: string; geraet: number; konto: string; rolle: Rolle; geraetName: string; schluessel?: Schluessel }
type Fach = 'merker' | 'warte' | 'kopie';

const oeffnen = () => new Promise<IDBDatabase>((ok, nein) => {
  const r = indexedDB.open('verleih', 3);
  r.onupgradeneeded = () => { for (const f of ['merker', 'warte', 'kopie'] as const) if (!r.result.objectStoreNames.contains(f)) r.result.createObjectStore(f); };
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
  r.onerror = () => nein(r.error);
});
async function mit<T>(fach: Fach, art: IDBTransactionMode, tun: (s: IDBObjectStore) => IDBRequest<T>, fest = true): Promise<T> {
  const db = await oeffnen();
  try {
    return await new Promise<T>((ok, nein) => {
      const t = db.transaction(fach, art, { durability: fest ? 'strict' : 'relaxed' });
      const r = tun(t.objectStore(fach));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => nein(t.error ?? new Error('Speichern ging nicht'));
    });
  } finally { db.close(); }
}
export const sitzungLesen = () => mit<Sitzung | undefined>('merker', 'readonly', (s) => s.get('sitzung'));
export const sitzungMerken = (x: Sitzung) => mit('merker', 'readwrite', (s) => s.put(x, 'sitzung'));
export const sitzungVergessen = () => mit('merker', 'readwrite', (s) => s.delete('sitzung'));

/** Letzter Stand vom Server. Geht er verloren, holt ihn das Gerät neu */
export const standLesen = <T>(was: string) => mit<T | undefined>('merker', 'readonly', (s) => s.get(`stand:${was}`));
export const standMerken = (was: string, x: unknown) => mit('merker', 'readwrite', (s) => s.put(x, `stand:${was}`), false);
export const standVergessen = () => mit('merker', 'readwrite', (s) => s.delete(IDBKeyRange.bound('stand:', 'stand:\uffff')));

export const warteLesen = <T>() => mit<T[]>('warte', 'readonly', (s) => s.getAll());
export const warteMerken = (nr: number, x: unknown) => mit('warte', 'readwrite', (s) => s.put(x, nr));
export const warteFertig = (nr: number) => mit('warte', 'readwrite', (s) => s.delete(nr));

/** Tägliche Kopie der Daten, siehe kopie.ts. Bleibt beim Abmelden liegen */
export const kopieLesen = <T>(was: string) => mit<T | undefined>('kopie', 'readonly', (s) => s.get(was));
export const kopieMerken = (was: string, x: unknown) => mit('kopie', 'readwrite', (s) => s.put(x, was));
export const kopieFotos = async () => (await mit('kopie', 'readonly', (s) => s.getAllKeys())).map(String).filter((k) => k.startsWith('foto:'));
export async function kopieAufraeumen(behalten: Set<string>): Promise<void> { for (const k of await kopieFotos()) if (!behalten.has(k)) await mit('kopie', 'readwrite', (s) => s.delete(k)); }
