/* Der Weg zum Server: Fotos hochladen, umwandeln, verschlüsseln, in Teilen senden. Ersetzt wird erst mit dem letzten Auftrag, alles oder nichts */
import { verschliessen, vonB64 } from '../kern/schluessel.ts';
import type { Alt, Hinweise } from './alt.ts';
import { istOffenesBild, umwandeln, type Neu } from './umwandeln.ts';

export interface Weg {
  /** Bild ablegen. null: Der Server nimmt dieses Bild nicht an */
  foto: (b: Uint8Array) => Promise<string | null>;
  teil: (nummer: string, inhalt: Uint8Array) => Promise<void>;
}
const TEIL = 400_000; // Zeichen je Teil, passt auch durch kleine Grenzen des Webspace
const hex = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as Uint8Array<ArrayBuffer>))].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Mehrere gleichzeitig, aber nicht alle auf einmal */
export async function nacheinander<T>(liste: T[], zugleich: number, tun: (x: T) => Promise<void>, stand: (n: number) => void) {
  let i = 0, fertig = 0;
  await Promise.all(Array.from({ length: Math.min(zugleich, liste.length) }, async () => { while (i < liste.length) { await tun(liste[i++]!); stand(++fertig); } }));
}
async function verpacken(n: Neu, schloss: string): Promise<string> {
  return JSON.stringify([n.tabelle, { ...n.werte, ...(n.offen ? { [n.offen.spalte]: JSON.stringify(n.offen.inhalt) } : {}), ...(n.geheim === undefined ? {} : { geheim: await verschliessen(n.geheim, schloss, n.zu) }) }]);
}

export async function vorbereiten(a: Alt, schloss: string, weg: Weg, sagen: (t: string) => void): Promise<{ teile: string[]; hinweise: Hinweise }> {
  const nummern = new Map<string, string>();
  const fotos = a.fotos.filter((f) => istOffenesBild(f.name));
  await nacheinander(fotos, 3, async (f) => { const nr = await weg.foto(vonB64(f.bild.slice(f.bild.indexOf(',') + 1))); if (nr) nummern.set(f.name, nr); }, (n) => sagen(`Fotos werden übertragen: ${n} von ${fotos.length}`));
  sagen('Namen und Notizen werden verschlüsselt …');
  const { neu, soll, hinweise } = umwandeln(a, nummern);
  const zeilen: string[] = new Array(neu.length);
  await nacheinander(neu.map((n, i) => ({ n, i })), 32, async ({ n, i }) => { zeilen[i] = await verpacken(n, schloss); }, () => {});
  zeilen.push(...soll.map((x) => JSON.stringify(['soll', x])));
  return { teile: await teileSenden(zeilen, weg, sagen), hinweise };
}
/** Zeilen in handliche Teile packen und ablegen. Liefert ihre Nummern in der richtigen Reihenfolge */
export async function teileSenden(zeilen: string[], weg: Pick<Weg, 'teil'>, sagen: (t: string) => void): Promise<string[]> {
  const pakete: string[][] = []; let gross = Infinity;
  for (const z of zeilen) { if (gross + z.length > TEIL) { pakete.push([]); gross = 0; } pakete.at(-1)!.push(z); gross += z.length; }
  const teile: string[] = new Array(pakete.length);
  await nacheinander(pakete.map((p, i) => ({ p, i })), 3, async ({ p, i }) => { const b = new TextEncoder().encode(`[${p.join(',')}]`); teile[i] = await hex(b); await weg.teil(teile[i]!, b); }, (n) => sagen(`Daten werden übertragen: ${n} von ${pakete.length}`));
  return teile;
}
