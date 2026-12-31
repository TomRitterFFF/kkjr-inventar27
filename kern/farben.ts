/*
 * Spraydosen: Farbfamilien, ähnliche Farben, deutsche Farbwörter und gleiche Farben zusammenfassen. Reine Rechenregeln ohne Oberfläche.
 * Dieselbe Farbe liegt oft in mehreren Boxen. Im Bestand sind das mehrere Gegenstände, wer eine Dose sucht, sieht nur eine Farbe
 */
export interface Dosenangabe { marke?: string | null; linie?: string | null; code?: string | null; name?: string | null }
export interface Dosending { id: number; name: string; art: string | null; hex: string | null; dose?: Dosenangabe | null }
export type Familie = 'rot' | 'orange' | 'gelb' | 'gruen' | 'tuerkis' | 'blau' | 'lila' | 'pink' | 'braun' | 'grau' | 'weiss';
export const FAMILIEN: { id: Familie; name: string; hex: string; woerter: string }[] = [
  { id: 'rot', name: 'Rot', hex: '#e53935', woerter: 'rot' }, { id: 'orange', name: 'Orange', hex: '#fb8c00', woerter: 'orange' }, { id: 'gelb', name: 'Gelb', hex: '#fdd835', woerter: 'gelb' }, { id: 'gruen', name: 'Grün', hex: '#43a047', woerter: 'grün gruen' },
  { id: 'tuerkis', name: 'Türkis', hex: '#00acc1', woerter: 'türkis tuerkis' }, { id: 'blau', name: 'Blau', hex: '#1e63d6', woerter: 'blau' }, { id: 'lila', name: 'Lila', hex: '#8e24aa', woerter: 'lila violett' }, { id: 'pink', name: 'Pink', hex: '#ec407a', woerter: 'pink rosa' },
  { id: 'braun', name: 'Braun und Beige', hex: '#8d6e63', woerter: 'braun beige' }, { id: 'grau', name: 'Schwarz und Grau', hex: '#424242', woerter: 'grau' }, { id: 'weiss', name: 'Weiß', hex: '#f4f4f4', woerter: 'weiß weiss' },
];
const rgb = (hex: string | null | undefined): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex ?? '')?.[1]; if (!m) return null;
  const s = m.length === 3 ? [...m].map((x) => x + x).join('') : m; return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number];
};
function hsl([r8, g8, b8]: [number, number, number]) {
  const r = r8 / 255; const g = g8 / 255; const b = b8 / 255; const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min; const l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l };
}
/** Grenzen wie in der früheren App, damit jede Dose dort bleibt, wo man sie kennt */
export function familie(hex: string | null | undefined): Familie | null {
  const x = rgb(hex); if (!x) return null; const { h, s, l } = hsl(x);
  if (l < 0.12) return 'grau';
  if (l > 0.94 || (l > 0.86 && s < 0.35)) return 'weiss';
  if (s < 0.14) return l > 0.82 ? 'weiss' : 'grau';
  if (h >= 12 && h < 50 && (l < 0.36 || (s < 0.5 && l < 0.8))) return 'braun';
  if (h >= 320 && l < 0.35) return 'rot';
  if (h < 12 || h >= 345) return l > 0.75 ? 'pink' : 'rot';
  return h < 40 ? 'orange' : h < 67 ? 'gelb' : h < 165 ? 'gruen' : h < 189 ? 'tuerkis' : h < 258 ? 'blau' : h < 300 ? 'lila' : 'pink';
}
const lab = (x: [number, number, number]): [number, number, number] => {
  const [r, g, b] = x.map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047); const Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b); const Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
};
/** Wie verschieden sehen zwei Farben aus? 0 = gleich, unter 10 sehr ähnlich */
export function abstand(a: string | null | undefined, b: string | null | undefined): number {
  const x = rgb(a); const y = rgb(b); if (!x || !y) return Infinity;
  const p = lab(x); const q = lab(y); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

export const istDose = (g: Pick<Dosending, 'art'>) => g.art === 'spray';
const form = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Gleiche Marke, Linie und Farbnummer. Ohne Farbnummer zählen Farbton und Name. 150 ml und 400 ml sind verschiedene Linien, also verschiedene Dosen */
export const farbSchluessel = (g: Dosending): string => { const d = g.dose; return d?.code ? `${form(d.marke)}|${form(d.linie)}|${form(d.code)}` : `${form(d?.marke)}|${form(d?.linie)}|${(g.hex ?? '').toLowerCase()}|${form(d?.name)}|${form(g.name)}`; };
/** Fasst gleiche Dosen zusammen, alles andere bleibt einzeln. Die Reihenfolge bleibt */
export function zusammen<T extends Dosending>(liste: T[]): T[][] {
  const m = new Map<string, T[]>();
  for (const g of liste) { const k = istDose(g) ? farbSchluessel(g) : `#${g.id}`; const da = m.get(k); if (da) da.push(g); else m.set(k, [g]); }
  return [...m.values()];
}
export const gleiche = <T extends Dosending>(g: Dosending, alle: T[]): T[] => (istDose(g) ? alle.filter((x) => istDose(x) && farbSchluessel(x) === farbSchluessel(g)) : alle.filter((x) => x.id === g.id));
const helligkeit = (hex: string | null) => { const x = rgb(hex); return x ? lab(x)[0] : -1; };
/** Nach Farbfamilie, darin von hell nach dunkel. Dosen ohne Farbton stehen am Ende */
export function farblich<T extends Pick<Dosending, 'hex'>>(liste: T[]): T[] {
  const platz = (g: T) => { const f = familie(g.hex); return f ? FAMILIEN.findIndex((x) => x.id === f) : 99; };
  return liste.map((g) => ({ g, p: platz(g), h: helligkeit(g.hex) })).sort((a, b) => a.p - b.p || b.h - a.h).map((x) => x.g);
}
/** Ähnliche Farben zum Ausweichen, die ähnlichste zuerst, jede Farbe nur einmal */
export function aehnliche<T extends Dosending>(g: Dosending, alle: T[], hoechstens = 6): T[] {
  const f = familie(g.hex); if (!f) return [];
  return zusammen(alle.filter((x) => istDose(x) && farbSchluessel(x) !== farbSchluessel(g))).map((l) => ({ x: l[0]!, d: abstand(g.hex, l[0]!.hex) })).filter(({ x, d }) => d < 45 || familie(x.hex) === f).sort((a, b) => a.d - b.d).slice(0, hoechstens).map(({ x }) => x);
}
export const familienVon = (liste: Pick<Dosending, 'hex'>[]) => { const da = new Set(liste.map((g) => familie(g.hex))); return FAMILIEN.filter((f) => da.has(f.id)); };
/** Wonach man eine Dose sucht: auch „hellblau“, obwohl „Baby Blue“ daraufsteht. Leer, wenn es keine Dose ist */
export function farbworte(g: Dosending): string {
  if (!istDose(g)) return '';
  const x = rgb(g.hex); const f = FAMILIEN.find((y) => y.id === familie(g.hex)); const l = x ? hsl(x).l : 0.5; const d = g.dose;
  const w = !f ? '' : f.id === 'grau' ? (l < 0.22 ? 'schwarz' : l > 0.65 ? 'grau hellgrau' : l < 0.4 ? 'grau dunkelgrau' : 'grau') : f.id === 'weiss' ? f.woerter : [f.woerter, ...(l > 0.65 ? f.woerter.split(' ').map((y) => `hell${y}`) : l < 0.35 ? f.woerter.split(' ').map((y) => `dunkel${y}`) : [])].join(' ');
  return ['spraydose sprühdose graffiti', d?.marke, d?.linie, d?.code, d?.name, w].filter(Boolean).join(' ').toLowerCase();
}
/** Jedes Wort der Suche muss irgendwo vorkommen */
export const enthaelt = (suche: string, ...x: (string | null | undefined)[]): boolean => { const t = x.filter(Boolean).join(' ').toLowerCase(); return suche.trim().toLowerCase().split(/\s+/).every((w) => t.includes(w)); };

/** Verteilt eine Anzahl auf gleiche Dosen aus mehreren Boxen. Was schon gewählt ist, bleibt möglichst. Neues kommt aus so wenigen Boxen wie möglich */
export function verteilen(n: number, dinge: { id: number; jetzt: number; frei: number }[]): Record<number, number> {
  const r = Object.fromEntries(dinge.map((d) => [d.id, Math.min(d.jetzt, d.frei)])); let rest = n - Object.values(r).reduce((a, b) => a + b, 0);
  const reihe = [...dinge].sort((a, b) => r[b.id]! - r[a.id]! || b.frei - a.frei || a.id - b.id);
  for (const d of rest < 0 ? reihe.reverse() : reihe) { const um = rest < 0 ? Math.max(rest, -r[d.id]!) : Math.min(rest, d.frei - r[d.id]!); r[d.id]! += um; rest -= um; }
  return r;
}
/** So heißt die Dose neben anderen Dosen: nur die Farbe, ohne Marke und Linie */
export const dosenKurz = (g: Dosending): string => g.dose?.name || g.name;
/** Boxinhalt in einer Zeile: Aus zwanzig Dosen wird „Spraydosen in 12 Farben“ */
export function inhaltText(dinge: Dosending[], hoechstens = Infinity): string {
  const farben = zusammen(dinge.filter(istDose)).length; const andere = dinge.filter((g) => farben < 2 || !istDose(g)).map((g) => g.name);
  const l = [...(farben > 1 ? [`Spraydosen in ${farben} Farben`] : []), ...andere];
  return l.length > hoechstens ? `${l.slice(0, hoechstens - 1).join(', ')} und ${l.length - hoechstens + 1} mehr` : l.join(', ');
}
