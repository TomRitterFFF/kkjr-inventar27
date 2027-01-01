/* Etiketten vom Laptop: Das Tablet hat den Drucker, also druckt es, was ein Laptop geschickt hat */
import { beschaeftigt, drucken, stand, verbindenLeise, type Druckereinstellung } from '../geraet/etikettendrucker.ts';
import { FORMATE, zeichnen } from '../geraet/etiketten.ts';
import type { Druckauftrag } from './arten.ts';
import { auftragBauen, auftragSenden } from './server.ts';

export const anzahlVon = (l: Druckauftrag[]) => l.reduce((n, a) => n + a.stuecke.length * a.je, 0);
export const melden = async (a: Druckauftrag, stuecke: string[], verworfen = false): Promise<void> => { if (stuecke.length) await auftragSenden(await auftragBauen('POST gedruckt', () => Promise.resolve({ id: a.id, stuecke, ...(verworfen ? { verworfen } : {}) }))); };
/** Liegt eine andere Rolle im Drucker? Meldet er keine, gilt: wird schon stimmen */
export const falscheRolle = (format: string) => { const m = stand().mass; const f = FORMATE[format]; return !!m && !!f && (Math.abs(m.b - f.b) > 1 || Math.abs(m.h - f.h) > 1); };
/** Druckt einen Auftrag. Was fertig ist, meldet es zwischendurch, damit nach einer Störung nichts doppelt kommt. Liefert die Zahl der Etiketten */
export async function auftragDrucken(a: Druckauftrag, e: Druckereinstellung, sagen: (n: number) => void = () => undefined, halt: () => boolean = () => false): Promise<number> {
  const f = FORMATE[a.format]; if (!f) throw new Error('Diese Etikettengröße kennt die App nicht mehr. Schickt den Auftrag bitte neu.');
  const bilder = a.stuecke.map((s) => ({ key: s.key, b: zeichnen({ titel: s.titel ?? '', code: s.code, foerderung: s.foerderung, inhalt: s.inhalt?.split('\n') }, f, { kopfzeile: a.kopfzeile ?? '', praefix: a.praefix ?? '', name: a.name !== false }) }));
  let offen: string[] = []; let n = 0;
  try {
    for (const { key, b } of bilder) {
      for (let i = 0; i < a.je; i++) { if (halt()) return n; sagen(n + 1); await drucken(b, e); n++; }
      offen.push(key); if (offen.length >= 5) { await melden(a, offen); offen = []; }
    }
  } finally { await melden(a, offen); }
  return n;
}
const PAUSE = 5 * 60000; let pauseBis = 0; let zuletzt = ''; let laeuft = false;
/** Am Kiosk, ohne dass jemand etwas antippt. Klappt es nicht, wartet der Auftrag, und nach fünf Minuten oder bei einem neuen kommt der nächste Versuch */
export async function vonSelbst(auftraege: Druckauftrag[], e: Druckereinstellung, danach: () => void): Promise<void> {
  const kennung = auftraege.map((a) => `${a.id}:${a.stuecke.length}`).join();
  if (!e.autoFern || !auftraege.length || laeuft || beschaeftigt() || (kennung === zuletzt && Date.now() < pauseBis)) return;
  laeuft = true; zuletzt = kennung; pauseBis = Date.now() + PAUSE;
  try { if (await verbindenLeise()) for (const a of auftraege) if (!falscheRolle(a.format)) await auftragDrucken(a, e); } catch { /* bleibt liegen, das Team sieht es in der Verwaltung */ } finally { laeuft = false; danach(); }
}
