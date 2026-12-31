/*
 * Die tägliche Kopie auf dem Tablet. Geht der Server verloren, liegen hier alle Daten mit Fotos. Namen und Notizen sind darin
 * verschlüsselt, wie auf dem Server. Eine neue Kopie ersetzt die alte erst, wenn sie zurückgelesen und geprüft ist.
 */
import type { Schluessel } from '../kern/schluessel.ts';
import { alsDatei, pruefen, type Kopie } from '../importieren/sicherung.ts';
import { kopieLesen, kopieMerken, kopieFotos, kopieAufraeumen } from './ablage.ts';
import { BEREICH, lesen, UEBEN } from './server.ts';

const foto = async (id: string): Promise<Uint8Array> => { const r = await fetch(`${__SERVER__}/v1/fotos/${id}?bereich=${BEREICH}`, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`Foto ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
let laeuft: Promise<string> | null = null;
const tagVon = (zeit: string) => new Date(zeit).toLocaleDateString('sv-SE');
export const kopieDatum = async (): Promise<string | undefined> => { const z = (await kopieLesen<{ zeit: string }>('neu'))?.zeit; return z && tagVon(z); };

async function machen(schluessel: Schluessel): Promise<string> {
  const k = await pruefen(await lesen<unknown>('sicherung'), schluessel);
  const da = new Set(await kopieFotos());
  for (const id of k.fotos) if (!da.has(`foto:${id}`)) await kopieMerken(`foto:${id}`, await foto(id));
  const alt = await kopieLesen<Kopie>('neu');
  await kopieMerken('probe', k); await pruefen(await kopieLesen('probe'), schluessel); // erst zurücklesen, dann gilt sie
  if (alt && tagVon(alt.zeit) !== tagVon(k.zeit)) await kopieMerken('gestern', alt);
  await kopieMerken('neu', k);
  const gestern = await kopieLesen<Kopie>('gestern'); await kopieAufraeumen(new Set([...k.fotos, ...(gestern?.fotos ?? [])].map((f) => `foto:${f}`)));
  return tagVon(k.zeit);
}
/** Höchstens eine am Tag, außer jemand möchte jetzt eine. Liefert, von wann die Kopie ist */
export async function taeglicheKopie(schluessel: Schluessel | undefined, jetzt = false): Promise<string | undefined> {
  const da = await kopieLesen<Kopie>('neu'); const zuletzt = da && tagVon(da.zeit);
  if (!schluessel || UEBEN) return zuletzt; // beim Üben bleibt die Kopie der echten Daten liegen
  const passt = da?.schloss === schluessel.schloss && da.bereich === BEREICH; // nach einem Schlüsselwechsel und nach der Einführung gleich eine neue
  if (!jetzt && passt && zuletzt === tagVon(new Date().toISOString())) return zuletzt;
  return (laeuft ??= machen(schluessel).finally(() => { laeuft = null; }));
}
/** Als Datei, zum Beispiel für einen USB-Stick. Am Tablet aus der eigenen Kopie: Das geht auch ohne Server */
export async function kopieDatei(schluessel: Schluessel, vomGeraet: boolean, sagen: (t: string) => void): Promise<Blob> {
  const k = await pruefen(vomGeraet ? await kopieLesen('neu') : await lesen('sicherung'), schluessel);
  return alsDatei(k, async (id) => (vomGeraet ? await kopieLesen<Uint8Array>(`foto:${id}`) : undefined) ?? foto(id), sagen);
}
