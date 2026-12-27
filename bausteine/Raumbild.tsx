/* Zeichnung des Raumplans. Am Kiosk als Wegweiser, in der Verwaltung auch zum Zeichnen */
import type { Ding, Plan, Raum } from '../abgleich/arten.ts';
import { Fenster, Knopf } from './index.tsx';

const RAND = 30;
export const grenzen = (p: Plan) => {
  const alle = [...p.raeume, ...p.dinge]; if (!alle.length) return { x: 0, y: 0, b: 800, t: 500 };
  const x = Math.min(...alle.map((a) => a.x)) - RAND; const y = Math.min(...alle.map((a) => a.y)) - RAND;
  return { x, y, b: Math.max(...alle.map((a) => a.x + a.b)) + RAND - x, t: Math.max(...alle.map((a) => a.y + a.t)) + RAND - y };
};
const KLASSE: Record<Ding['art'], string> = { regal: 'ding', ort: 'ding', moebel: 'ding', tuer: 'tuer', fenster: 'fenst', tablet: 'tablet' };
/** ziele: „R:A“ oder „O:o1“, wird hervorgehoben */
export function Raumbild({ plan, ziele = [], aktiv, runter, griff, flaeche }: { plan: Plan; ziele?: string[]; aktiv?: string; runter?: (e: PointerEvent, was: Raum | Ding, art: 'raum' | 'ding') => void; griff?: (e: PointerEvent, was: Raum | Ding) => void; flaeche?: ReturnType<typeof grenzen> }) {
  const g = flaeche ?? grenzen(plan); const schrift = Math.max(14, Math.max(g.b, g.t * 1.6) / 45);
  const ist = (d: Ding) => ziele.includes(`${d.art === 'regal' ? 'R' : 'O'}:${d.bezug}`);
  const name = (d: Raum | Ding, oben?: boolean) => { const hoch = !oben && d.t > d.b * 1.6; const platz = hoch ? d.t : d.b; const s = Math.min(schrift, (platz / Math.max(4, d.name.length)) * 1.7); const x = d.x + d.b / 2; const y = oben ? d.y + schrift : d.y + d.t / 2; return s < schrift * 0.85 ? null : <text x={x} y={y} font-size={s} transform={hoch ? `rotate(-90 ${x} ${y})` : undefined}>{d.name}</text>; };
  const ecke = (d: Raum | Ding) => griff && d.id === aktiv && <circle class="griff" cx={d.x + d.b} cy={d.y + d.t} r={schrift * 0.9} onPointerDown={(e) => griff(e, d)} />;
  return <svg class="plan" viewBox={`${g.x} ${g.y} ${g.b} ${g.t}`} role="img" aria-label="Raumplan">
    {plan.raeume.map((r) => <g key={r.id}><rect class={r.id === aktiv ? 'raum an' : 'raum'} x={r.x} y={r.y} width={r.b} height={r.t} stroke-width={4} onPointerDown={(e) => runter?.(e, r, 'raum')} />{name(r, true)}</g>)}
    {plan.dinge.map((d) => <g key={d.id}><rect class={`${ist(d) ? 'ziel' : KLASSE[d.art]} ${d.id === aktiv ? 'an' : ''}`} x={d.x} y={d.y} width={d.b} height={d.t} rx={4} stroke-width={3} onPointerDown={(e) => runter?.(e, d, 'ding')} />{d.art === 'tuer' || d.art === 'fenster' ? null : name(d)}</g>)}
    {[...plan.raeume, ...plan.dinge].map((d) => <g key={`g${d.id}`}>{ecke(d)}</g>)}
  </svg>;
}
/** „R:A:3“ → „R:A“: Der Plan zeigt ganze Regale */
export const zielVon = (platz: string | null): string => (platz ?? '').split(':').slice(0, 2).join(':');
export const imPlan = (plan: Plan | null, plaetze: (string | null)[]): string[] => { const z = new Set(plaetze.map(zielVon)); return plan ? plan.dinge.filter((d) => d.art === 'regal' || d.art === 'ort').map((d) => `${d.art === 'regal' ? 'R' : 'O'}:${d.bezug}`).filter((x) => z.has(x)) : []; };
export const Wegweiser = ({ plan, ziele, zu }: { plan: Plan; ziele: string[]; zu: () => void }) => <Fenster breit titel="Hier findest du es" fuss={<Knopf art="tat" onClick={zu}>Schließen</Knopf>}><div class="wegweiser"><Raumbild plan={plan} ziele={ziele} /></div></Fenster>;
