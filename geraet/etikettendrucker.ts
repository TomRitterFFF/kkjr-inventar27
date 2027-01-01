/* Etikettendrucker Niimbot B1 über Bluetooth. Die Bibliothek (niimbluelib, MIT) lädt erst, wenn jemand sie braucht. */
import type { NiimbotAbstractClient } from '@mmote/niimbluelib';
import { codeZeichnen } from './strichcode.ts';

/** Druckkopf: 48 mm mit 8 Punkten je Millimeter */
export const KOPF = 384;
/** mass: Rolle in Millimetern. rest: so viele Etiketten sind noch darauf. papier und deckel: null, wenn der Drucker es nicht meldet */
export interface Stand { verbunden: boolean; name: string; modell: string; akku: number | null; rolle: string; mass: { b: number; h: number } | null; rest: number | null; papier: boolean | null; deckel: boolean | null }
/** Die Namen stammen aus der bisherigen App und stehen in den übernommenen Einstellungen. versatz in Punkten, 8 sind 1 mm */
export interface Druckereinstellung { dichte: number; richtung: 'auto' | 'top' | 'left'; verfahren: string; art: number; versatz: number; autoFern: boolean }
export const DRUCKER: Druckereinstellung = { dichte: 3, richtung: 'auto', verfahren: 'auto', art: 1, versatz: 0, autoFern: false };
/** Übernommene Werte stecken manchmal als Text ineinander, und einer allein darf das Drucken nie verhindern */
export function druckerLesen(t: unknown): Druckereinstellung {
  let x: unknown = t; try { for (let i = 0; i < 2 && typeof x === 'string'; i++) x = JSON.parse(x); } catch { x = null; }
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>; const zahl = (k: 'dichte' | 'art' | 'versatz', von: number, bis: number) => { const n = Math.round(Number(o[k] ?? DRUCKER[k])); return n >= von && n <= bis ? n : DRUCKER[k]; };
  return { dichte: zahl('dichte', 1, 5), richtung: o.richtung === 'top' || o.richtung === 'left' ? o.richtung : 'auto', verfahren: typeof o.verfahren === 'string' && o.verfahren ? o.verfahren : 'auto', art: zahl('art', 1, 11), versatz: zahl('versatz', -48, 48), autoFern: o.autoFern === true };
}

type Bibliothek = typeof import('@mmote/niimbluelib');
let lib: Bibliothek | undefined;
let client: NiimbotAbstractClient | undefined;
let druckt = false;
const hoerer = new Set<() => void>(); const melden = () => { for (const h of hoerer) h(); };
/** Sagt Bescheid, wenn sich am Drucker etwas ändert: verbunden, Akku, Rolle, Deckel */
export const beobachten = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };
const anmelden = (c: NiimbotAbstractClient) => { for (const e of ['connect', 'disconnect', 'heartbeat', 'rfidinfofetched', 'printerinfofetched'] as const) c.on(e, melden); return c; };
export const kannBluetooth = () => 'bluetooth' in navigator;
/** Vorab laden: Chrome zeigt die Auswahl nur direkt nach dem Antippen */
export const laden = async () => (lib ??= await import('@mmote/niimbluelib'));

interface Erlaubte { getDevices?: () => Promise<{ name?: string }[]> }
/** Drucker, den Chrome schon kennt. Dann geht das Verbinden ohne Auswahlfenster, auch nach einem Neustart */
async function bekannter() {
  const b = (navigator as unknown as { bluetooth?: Erlaubte }).bluetooth;
  try { return (await b?.getDevices?.())?.find((g) => /B1/i.test(g.name ?? '')); } catch { return undefined; }
}
export async function verbinden(neu?: NiimbotAbstractClient): Promise<Stand> {
  if (!neu && !kannBluetooth()) throw new Error('Dieser Browser kann kein Bluetooth. Nimm bitte Chrome.');
  const L = await laden();
  if (client?.isConnected()) return stand();
  try {
    if (neu) { client = anmelden(neu); await client.connect(); return stand(); }
    const kennt = await bekannter();
    const c = anmelden(new L.NiimbotBluetoothClient()) as InstanceType<typeof L.NiimbotBluetoothClient>;
    client = c;
    if (kennt) { try { await c.connect({ authorizedDevice: kennt as never }); return stand(); } catch { /* ausgeschaltet oder zu weit weg: normale Auswahl */ } }
    await c.connect();
    return stand();
  } catch (e) {
    client = undefined;
    const t = (e as Error).message ?? '';
    if (/cancel|chooser/i.test(t)) throw new Error('Es wurde kein Drucker gewählt. Schalte ihn ein und versuch es noch einmal.');
    throw new Error(`Der Drucker lässt sich nicht verbinden. Schalte ihn aus und wieder ein. (${t.slice(0, 80)})`);
  }
}
/** Ohne Antippen: klappt nur bei einem Drucker, den Chrome schon kennt und der gerade an ist */
export async function verbindenLeise(): Promise<boolean> {
  if (client?.isConnected()) return true;
  if (!kannBluetooth()) return false;
  const kennt = await bekannter(); if (!kennt) return false;
  const L = await laden(); const c = anmelden(new L.NiimbotBluetoothClient()) as InstanceType<typeof L.NiimbotBluetoothClient>;
  try { await c.connect({ authorizedDevice: kennt as never }); client = c; melden(); return true; } catch { return false; }
}
export async function trennen(): Promise<void> { try { await client?.disconnect(); } catch { /* schon weg */ } client = undefined; melden(); }
export const beschaeftigt = () => druckt;
export function stand(): Stand {
  const c = client;
  if (!c?.isConnected()) return { verbunden: false, name: '', modell: '', akku: null, rolle: '', mass: null, rest: null, papier: null, deckel: null };
  const info = c.getRfidInfo(); const r = info?.labelRfidInfo; const h = c.getHeartbeatData(); const p = info?.paperInfo as { valid?: boolean; paperWidth?: number; paperHeight?: number } | undefined;
  const mass = p?.valid && p.paperWidth && p.paperHeight ? { b: Math.round(p.paperWidth), h: Math.round(p.paperHeight) } : null;
  return {
    verbunden: true, name: 'Etikettendrucker', modell: c.getModelMetadata()?.model ?? 'unbekannt', akku: h?.batteryPercents ?? c.getPrinterInfo().batteryPercents ?? null, mass, papier: h?.paperInserted ?? null, deckel: h?.lidClosed ?? null,
    rest: r?.tagPresent && r.allPaper ? Math.max(0, r.allPaper - (r.usedPaper || 0)) : null,
    rolle: mass ? `${mass.b} × ${mass.h} mm` : '',
  };
}
/** Rückt das Bild zur Seite. Was dabei über den Rand geht, fehlt auf dem Etikett */
function versetzt(bild: HTMLCanvasElement, punkte: number): HTMLCanvasElement {
  if (!punkte) return bild;
  const c = document.createElement('canvas'); c.width = bild.width; c.height = bild.height; const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bild, punkte, 0); return c;
}
export async function drucken(bild: HTMLCanvasElement, e: Druckereinstellung = DRUCKER): Promise<void> {
  if (druckt) throw new Error('Es wird gerade schon gedruckt.');
  if (!client?.isConnected()) throw new Error('Der Drucker ist nicht verbunden.');
  const L = await laden(); const c = client;
  druckt = true;
  try {
    const auftrag = c.protocol.newPrintTask(e.verfahren in L.printTasks ? (e.verfahren as keyof typeof L.printTasks) : c.getPrintTaskType() ?? 'B1', { totalPages: 1, density: e.dichte, labelType: e.art });
    try {
      await auftrag.printInit();
      await auftrag.printPage(L.ImageEncoder.encodeCanvas(versetzt(bild, e.versatz), L.PageColorType.SingleColor, e.richtung !== 'auto' ? e.richtung : c.getModelMetadata()?.printDirection ?? 'top'), 1);
      await auftrag.waitForPageFinished();
      await auftrag.waitForFinished();
    } finally { await auftrag.printEnd().catch(() => false); }
  } catch (e) {
    throw new Error(`Das Drucken hat nicht geklappt. Prüf Rolle und Deckel. (${String((e as Error).message ?? e).slice(0, 80)})`);
  } finally { druckt = false; melden(); }
}
/** Etikett 50 × 30 mm als Bild, nur reines Schwarz und Weiß */
export function etikett(titel: string, code: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = KOPF; c.height = 240;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#000'; x.textAlign = 'center';
  x.font = '700 34px system-ui, sans-serif'; x.fillText(titel, KOPF / 2, 48, KOPF - 24);
  codeZeichnen(x, code, KOPF / 2, 72, KOPF, 104);
  x.font = '600 28px system-ui, sans-serif'; x.fillText(code, KOPF / 2, 216, KOPF - 24);
  const d = x.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i]! < 150 ? 0 : 255;
  x.putImageData(d, 0, 0);
  return c;
}
