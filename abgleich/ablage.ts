/* Was das Gerät sich merkt: seine Anmeldung und den Schlüssel für Namen. Keine Bestandsdaten, das Original liegt auf dem Server. */
import type { Schluessel } from '../kern/schluessel.ts';

export type Rolle = 'leitung' | 'team' | 'tablet';
export interface Sitzung { zugang: string; geraet: number; konto: string; rolle: Rolle; geraetName: string; schluessel?: Schluessel }

const oeffnen = () => new Promise<IDBDatabase>((ok, nein) => {
  const r = indexedDB.open('verleih', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('merker');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => nein(r.error);
});
async function mit<T>(art: IDBTransactionMode, tun: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await oeffnen();
  try {
    return await new Promise<T>((ok, nein) => {
      const t = db.transaction('merker', art);
      const r = tun(t.objectStore('merker'));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => nein(t.error);
    });
  } finally { db.close(); }
}
export const sitzungLesen = () => mit<Sitzung | undefined>('readonly', (s) => s.get('sitzung'));
export const sitzungMerken = (x: Sitzung) => mit('readwrite', (s) => s.put(x, 'sitzung'));
export const sitzungVergessen = () => mit('readwrite', (s) => s.delete('sitzung'));
