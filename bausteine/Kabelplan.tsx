/* Zeichnung zu einem Block „Verkabelung“ in einer Anleitung. Immer auf Weiß, damit sie auf Papier und am Bildschirm gleich aussieht */
import { useId } from 'preact/hooks';
import { KABEL, kabelplan } from '../kern/kabelplan.ts';

export function Kabelplan({ zeilen }: { zeilen: string[] }) {
  const id = useId(); const p = kabelplan(zeilen); if (!p) return <ul>{zeilen.map((z) => <li key={z}>{z}</li>)}</ul>;
  const strich = (art: string) => ({ stroke: KABEL[art]!.farbe, 'stroke-width': KABEL[art]!.breite, 'stroke-dasharray': KABEL[art]!.strich });
  return <div class="kabelplan"><svg viewBox={`0 0 ${p.b} ${p.h}`} style={{ minWidth: `${Math.round(p.b * 0.85)}px`, maxWidth: `${p.b * 1.2}px` }} role="img" aria-label={`Verkabelungsplan: ${zeilen.join('; ')}`}>
    <defs>{p.legende.map(({ art }) => <marker key={art} id={`${id}${art}`} viewBox="0 0 10 10" refX="2" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill={KABEL[art]!.farbe} /></marker>)}</defs>
    {p.linien.map((l, i) => <path key={i} d={l.d} fill="none" {...strich(l.art)} marker-end={`url(#${id}${l.art})`} />)}
    {p.kaesten.map((k) => <g key={`${k.x},${k.y}`}><rect class={k.strom ? 'quelle' : 'geraet'} x={k.x} y={k.y} width={k.b} height={k.h} rx={4} />{k.zeilen.map((z, i) => <text key={i} x={k.x + k.b / 2} y={k.y + k.h / 2 + 5 + (i - (k.zeilen.length - 1) / 2) * 17} text-anchor="middle" font-size="15" font-weight="700">{z}</text>)}</g>)}
    {p.schilder.map((s, i) => { const b = s.text.length * 8 + 12; return s.farbe ? <g key={i}><rect x={s.x - b / 2} y={s.y - 11} width={b} height={22} rx={3} fill="#fff" stroke={s.farbe} /><text x={s.x} y={s.y + 5} text-anchor="middle" font-size="14" font-weight="700" fill={s.farbe}>{s.text}</text></g> : <text key={i} class="halo" x={s.x} y={s.y} text-anchor={s.wo ?? 'start'} font-size="14">{s.text}</text>; })}
    {p.legende.map((l) => <g key={l.art}><line x1={l.x} y1={l.y} x2={l.x + 38} y2={l.y} {...strich(l.art)} /><text x={l.x + 46} y={l.y + 5} font-size="14">{KABEL[l.art]!.name}</text></g>)}
  </svg></div>;
}
