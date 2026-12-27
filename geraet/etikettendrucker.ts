/* Etikettendrucker Niimbot B1 über Bluetooth. Die Bibliothek (niimbluelib, MIT) lädt erst, wenn jemand sie braucht. */
import type { NiimbotAbstractClient } from '@mmote/niimbluelib';
import { codeZeichnen } from './strichcode.ts';

/** Druckkopf: 48 mm mit 8 Punkten je Millimeter */
export const KOPF = 384;
export interface Stand { verbunden: boolean; name: string; modell: string; akku: number | null; rolle: string }

type Bibliothek = typeof import('@mmote/niimbluelib');
let lib: Bibliothek | undefined;
let client: NiimbotAbstractClient | undefined;
let druckt = false;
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
    if (neu) { client = neu; await client.connect(); return stand(); }
    const kennt = await bekannter();
    const c = new L.NiimbotBluetoothClient();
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
export function stand(): Stand {
  const c = client;
  if (!c?.isConnected()) return { verbunden: false, name: '', modell: '', akku: null, rolle: '' };
  const p = c.getRfidInfo()?.paperInfo as { valid?: boolean; paperWidth?: number; paperHeight?: number } | undefined;
  return {
    verbunden: true, name: 'Etikettendrucker', modell: c.getModelMetadata()?.model ?? 'unbekannt', akku: c.getPrinterInfo().batteryPercents ?? null,
    rolle: p?.valid && p.paperWidth && p.paperHeight ? `${Math.round(p.paperWidth)} × ${Math.round(p.paperHeight)} mm` : '',
  };
}
export async function drucken(bild: HTMLCanvasElement): Promise<void> {
  if (druckt) throw new Error('Es wird gerade schon gedruckt.');
  if (!client?.isConnected()) throw new Error('Der Drucker ist nicht verbunden.');
  const L = await laden(); const c = client;
  druckt = true;
  try {
    const auftrag = c.protocol.newPrintTask(c.getPrintTaskType() ?? 'B1', { totalPages: 1, density: 3, labelType: 1 });
    try {
      await auftrag.printInit();
      await auftrag.printPage(L.ImageEncoder.encodeCanvas(bild, L.PageColorType.SingleColor, c.getModelMetadata()?.printDirection ?? 'top'), 1);
      await auftrag.waitForPageFinished();
      await auftrag.waitForFinished();
    } finally { await auftrag.printEnd().catch(() => false); }
  } catch (e) {
    throw new Error(`Das Drucken hat nicht geklappt. Prüf Rolle und Deckel. (${String((e as Error).message ?? e).slice(0, 80)})`);
  } finally { druckt = false; }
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
