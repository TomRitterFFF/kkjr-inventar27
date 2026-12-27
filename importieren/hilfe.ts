/* Nur für Tests: die erfundene Muster-Sicherung und eine Notfall-Kopie, wie die bisherige App sie schreibt */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { zuB64 } from '../kern/schluessel.ts';

const lesen = (n: string) => readFileSync(path.join(import.meta.dirname, 'muster', n), 'utf8');
export const MUSTER = lesen('muster-sicherung.json');
export const ERGEBNIS = JSON.parse(lesen('muster-ergebnis.json'));
export const muster = () => JSON.parse(MUSTER);

export const PAPIER = 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ-2345-6789';
const s = crypto.subtle; const KURVE = { name: 'ECDH', namedCurve: 'P-256' }; const te = (t: string) => new TextEncoder().encode(t); const Z = te('KKJR Inventar Online-Sicherung');
const zusammen = (...t: Uint8Array[]) => new Uint8Array(t.flatMap((x) => [...x]));
const schluessel = async (basis: BufferSource, salt: BufferSource, info: BufferSource) => s.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info }, await s.importKey('raw', basis, 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
export async function notfallkopie(d: any): Promise<string> {
  const paar = await s.generateKey(KURVE, true, ['deriveBits']);
  const packen = async (o: unknown) => {
    const gz = await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const e = await s.generateKey(KURVE, true, ['deriveBits']);
    const vorn = zusammen(te('KKJR2'), new Uint8Array(await s.exportKey('raw', e.publicKey))) as Uint8Array<ArrayBuffer>; const iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await schluessel(await s.deriveBits({ name: 'ECDH', public: paar.publicKey }, e.privateKey, 256), vorn, Z);
    return zuB64(zusammen(vorn, iv, new Uint8Array(await s.encrypt({ name: 'AES-GCM', iv, additionalData: vorn }, k, gz))));
  };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await s.encrypt({ name: 'AES-GCM', iv }, await schluessel(te(PAPIER.replace(/-/g, '')), Z, te('tresor')), await s.exportKey('pkcs8', paar.privateKey));
  const { fotos, ...rest } = d; const ids = fotos.map((_: unknown, i: number) => `f${i}`);
  return JSON.stringify({ art: 'inventar-notfallkopie', stand: '2026-12-27T15:02:08.926Z', schloss: zuB64(new Uint8Array(await s.exportKey('raw', paar.publicKey))), tresor: `${zuB64(iv)}${zuB64(new Uint8Array(ct))}`,
    daten: await packen({ ...rest, foto_ids: ids }), fotos: Object.fromEntries(await Promise.all(fotos.map(async (f: unknown, i: number) => [ids[i], await packen(f)]))) });
}
