/* Kleine bewegte Bilder für die Startseite. Sie zeigen, was gleich zu tun ist. Bei „Bewegung reduzieren“ und unter dem Ruhebildschirm stehen sie still */
export type BewegtName = 'scannen' | 'einraeumen';

/** Strichcode aus festen Balkenbreiten, passt in das Etikett (x 92 bis 150) */
const BALKEN = [3, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 1, 3].reduce<{ x: number; l: [number, number][] }>(({ x, l }, b) => ({ x: x + b * 1.2 + 1.2, l: [...l, [x, b * 1.2]] }), { x: 98, l: [] }).l;
const BILDER = {
  /** Scanner heranfahren, der Strahl streicht über den Code, Haken */
  scannen: <><rect x="92" y="36" width="58" height="50" rx="6" fill="var(--flaeche)" stroke="currentColor" stroke-width="3" /><g fill="var(--text)">{BALKEN.map(([x, b]) => <rect key={x} x={x.toFixed(1)} y="44" width={b.toFixed(1)} height="30" />)}</g>
    <path class="b-strahl" d="M64 50 L98 42 L98 80 L64 62 Z" fill="var(--gefahr)" /><rect class="b-laser" x="95" y="57" width="52" height="3" rx="1.5" fill="var(--gefahr)" />
    <g class="b-scanner"><path d="M16 40 h40 a8 8 0 0 1 8 8 v8 a8 8 0 0 1 -8 8 h-14 l-9 32 a5 5 0 0 1 -5 4 h-9 a4 4 0 0 1 -4 -5 l8 -31 h-7 a8 8 0 0 1 -8 -8 v-8 a8 8 0 0 1 8 -8z" fill="currentColor" /><rect x="59" y="45" width="5" height="16" rx="2" fill="var(--gefahr)" /></g>
    <g class="b-ok"><circle cx="146" cy="30" r="12" fill="var(--gut)" /><path d="M140 30 l4 4 l8 -8" stroke="var(--flaeche)" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round" /></g></>,
  /** Ein Gegenstand fällt in die offene Box */
  einraeumen: <><path d="M42 58 H118 L124 64 H36 Z" fill="currentColor" opacity=".35" /><g class="b-teil"><rect x="68" y="6" width="24" height="24" rx="6" fill="var(--bunt)" /><rect x="74" y="12" width="12" height="4" rx="2" fill="var(--flaeche)" opacity=".6" /></g>
    <g class="b-kiste"><path d="M34 64 H126 L118 106 a6 6 0 0 1 -6 5 H48 a6 6 0 0 1 -6 -5 Z" fill="currentColor" /><rect x="62" y="76" width="36" height="8" rx="4" fill="var(--flaeche)" opacity=".35" /></g></>,
};
export const Bewegt = ({ name }: { name: BewegtName }) => <span class="bewegt"><svg viewBox="0 0 160 120" aria-hidden="true">{BILDER[name]}</svg></span>;
