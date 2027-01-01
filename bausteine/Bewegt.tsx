/* Kleine bewegte Bilder. Sie zeigen, was gleich zu tun ist, höchstens eines je Handgriff. Bei „Bewegung reduzieren“ und unter dem Ruhebildschirm stehen sie still */
export type BewegtName = 'scannen' | 'einraeumen' | 'regal' | 'unterschreiben' | 'ablegen';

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
  /** Eine Box gleitet ins Regalfach */
  regal: <><rect class="b-fach" x="22" y="43" width="116" height="30" rx="2" fill="var(--bunt)" opacity=".45" /><path d="M20 8 V114 M140 8 V114 M20 40 H140 M20 75 H140 M20 110 H140" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none" />
    <g class="b-hinein"><rect x="58" y="49" width="46" height="24" rx="4" fill="currentColor" /><rect x="71" y="55" width="20" height="5" rx="2.5" fill="var(--flaeche)" opacity=".45" /></g></>,
  /** Der Leihvertrag wird unterschrieben */
  unterschreiben: <><rect x="30" y="10" width="100" height="100" rx="6" fill="var(--flaeche)" stroke="currentColor" stroke-width="3" /><path d="M44 30 H116 M44 42 H116 M44 54 H96" stroke="var(--linie)" stroke-width="3" stroke-linecap="round" /><path d="M44 92 H116" stroke="currentColor" stroke-width="2" />
    <path class="b-linie" d="M46 86 c6 -14 10 -14 12 -2 c2 10 6 -12 12 -8 c4 3 2 10 8 6 c5 -4 8 -10 14 -2 c3 4 8 2 12 -2" stroke="var(--text)" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" />
    <g class="b-stift"><path d="M0 0 l18 -18 l6 6 l-18 18 z" fill="currentColor" /><path d="M0 0 l6 0 l-6 -6 z" fill="var(--text)" /></g></>,
  /** Das Blatt kommt ins Fach */
  ablegen: <><g class="b-blatt"><rect x="52" y="6" width="56" height="70" rx="4" fill="var(--flaeche)" stroke="currentColor" stroke-width="3" /><path d="M60 22 H100 M60 32 H100 M60 42 H88" stroke="var(--linie)" stroke-width="3" stroke-linecap="round" /><path d="M60 62 c4 -6 6 -6 8 0 c2 5 6 -6 10 -2 c3 3 6 0 10 -3" stroke="var(--text)" stroke-width="2.5" fill="none" stroke-linecap="round" /></g>
    <path d="M26 76 H134 L126 108 a6 6 0 0 1 -6 4 H40 a6 6 0 0 1 -6 -4 Z" fill="currentColor" /><rect x="44" y="88" width="72" height="6" rx="3" fill="var(--flaeche)" opacity=".35" /></>,
};
export const Bewegt = ({ name, klein }: { name: BewegtName; klein?: boolean }) => <span class={klein ? 'bewegt klein' : 'bewegt'}><svg viewBox="0 0 160 120" aria-hidden="true">{BILDER[name]}</svg></span>;
