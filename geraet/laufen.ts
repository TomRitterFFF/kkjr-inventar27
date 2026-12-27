/* Hält den Dauerlauf in Gang, egal welche Seite offen ist: Lebenszeichen, wacher Bildschirm, regelmäßig Server und Speicher prüfen */
import { dienst } from '../abgleich/server.ts';
import { schlag, tage, TAKT, wiederDa, type Grund, type Lauf } from './dauerlauf.ts';
import { probeAendern, probeLesen } from './merken.ts';

interface Akku { level: number; charging: boolean }
const lauf = (tun: (l: Lauf) => Lauf) => probeAendern((p) => (p.lauf ? { ...p, lauf: tun(p.lauf) } : p));
let sperre: { release(): Promise<void> } | undefined;
async function wachBleiben() {
  if (!probeLesen().lauf || document.visibilityState !== 'visible' || sperre || !navigator.wakeLock) return;
  try { const s = await navigator.wakeLock.request('screen'); sperre = s; s.addEventListener('release', () => { sperre = undefined; }); } catch { /* z. B. Energiesparen */ }
}
/** Schreibt etwa so viel wie ein Foto und liest es zurück. Ein Tablet mit schwachem Speicher fällt dabei auf */
async function speicherProbe() {
  const db = await new Promise<IDBDatabase>((ok, nein) => { const r = indexedDB.open('geraeteprobe', 1); r.onupgradeneeded = () => r.result.createObjectStore('x'); r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); });
  try {
    const soll = crypto.getRandomValues(new Uint8Array(60_000));
    await new Promise<void>((ok, nein) => { const t = db.transaction('x', 'readwrite'); t.objectStore('x').put(soll, 1); t.oncomplete = () => ok(); t.onerror = t.onabort = () => nein(t.error); });
    const ist = await new Promise<Uint8Array>((ok, nein) => { const r = db.transaction('x').objectStore('x').get(1); r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); });
    if (ist.length !== soll.length || ist.some((b, i) => b !== soll[i])) throw new Error('Speicher liefert etwas anderes zurück');
  } finally { db.close(); }
}
async function pruefen() {
  let fehler = 0;
  await dienst().catch(() => { fehler++; });
  await speicherProbe().catch(() => { fehler++; });
  lauf((l) => ({ ...l, proben: l.proben + 1, fehler: l.fehler + fehler }));
}
let n = 0;
/** Alle 30 Sekunden, und einmal sofort, wenn der Dauerlauf beginnt */
export async function lebenszeichen() {
  if (!probeLesen().lauf) { void sperre?.release(); return; }
  const a = await (navigator as unknown as { getBattery?: () => Promise<Akku> }).getBattery?.().catch(() => undefined);
  lauf((l) => ({ ...schlag(l, Date.now()), akku: a ? Math.round(a.level * 100) : null, laedt: a ? a.charging : null }));
  void wachBleiben();
  if (n++ % 10 === 0) void pruefen();
}
/** Einmal beim Start der App. Liefert true, wenn die Geräteprobe gleich gezeigt werden soll */
export function dauerlaufAufnehmen(): boolean {
  const p = probeLesen();
  if (p.lauf) lauf((l) => wiederDa(l, Date.now()));
  // Nur ein Fenster führt Buch. Ein zweites wartet, bis das erste zu ist
  const los = () => { void lebenszeichen(); setInterval(() => void lebenszeichen(), TAKT); return new Promise<never>(() => {}); };
  if (navigator.locks) void navigator.locks.request('dauerlauf', los); else void los();
  document.addEventListener('visibilitychange', () => void wachBleiben());
  for (const art of ['error', 'unhandledrejection']) addEventListener(art, () => lauf((l) => ({ ...l, programmfehler: l.programmfehler + 1 })));
  return Boolean(p.lauf || p.neustartSeit);
}
/** Zahlen für die Statusseite. Nur Ergebnisse, kein freier Text */
export function probeBericht() {
  const { teile, neustart, geraet = '', lauf: l } = probeLesen();
  if (!l && !Object.keys(teile).length) return undefined;
  const wie = (...g: Grund[]) => (l?.ausfaelle ?? []).filter((a) => g.includes(a.grund)).length;
  return { teile, neustart: neustart ?? null, modell: geraet, lauf: l ? { tage: tage(l), geraet: wie('geraet'), app: wie('app'), wir: wie('wir'), offen: wie('offen', 'unklar'), pausen: l.pausen, proben: l.proben, fehler: l.fehler, programmfehler: l.programmfehler } : null };
}
export type Bericht = NonNullable<ReturnType<typeof probeBericht>>;
