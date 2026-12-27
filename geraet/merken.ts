/* Was die Geräteprobe auf dem Tablet festhält. Keine Daten von Menschen */
import type { Lauf } from './dauerlauf.ts';

export const TEILE = ['geraet', 'scanner', 'tastatur', 'etiketten', 'papier', 'kamera', 'neustart'] as const;
export type Teil = (typeof TEILE)[number];
export const TEIL_NAMEN: Record<Teil, string> = { geraet: 'Tablet', scanner: 'Scanner', tastatur: 'Bildschirmtastatur', etiketten: 'Etikettendrucker', papier: 'Papierdrucker', kamera: 'Kamera', neustart: 'Neustart' };
export type Wert = 'gut' | 'schlecht';
export interface Probe { teile: Partial<Record<Teil, Wert>>; neustartSeit?: number; neustart?: 'selbst' | 'getippt'; lauf?: Lauf; geraet?: string }
const ORT = 'geraeteprobe';
const lauscher = new Set<() => void>();

export function probeLesen(): Probe { try { return { teile: {}, ...JSON.parse(localStorage.getItem(ORT) ?? '{}') }; } catch { return { teile: {} }; } }
export function probeAendern(tun: (p: Probe) => Probe): Probe {
  const p = tun(probeLesen());
  try { localStorage.setItem(ORT, JSON.stringify(p)); } catch { /* Speicher voll oder gesperrt: Das zeigt die Probe selbst an */ }
  lauscher.forEach((f) => f());
  return p;
}
export const probeHoeren = (f: () => void) => { lauscher.add(f); return () => { lauscher.delete(f); }; };
export const setzen = (t: Teil, w: Wert | undefined) => probeAendern((p) => { const teile = { ...p.teile }; if (w) teile[t] = w; else delete teile[t]; return { ...p, teile }; });
