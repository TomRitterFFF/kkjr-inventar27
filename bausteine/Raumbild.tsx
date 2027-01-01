/* Zeichnung des Raumplans und eines Regals mit Fächern. Am Kiosk als Wegweiser, in der Verwaltung auch zum Zeichnen und Einräumen */
import type { Ding, Plan, Raum } from '../abgleich/arten.ts';
import { fachVon, type Lager, type Regal } from '../kern/regeln.ts';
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

/** Was in einem Fach steht oder gesucht wird. hex: Farbton, wenn es Spraydosen sind */
export interface Inhalt { platz: string | null; name: string; hex?: string | null }
/** Ein Regal von vorn, ohne Fächer ein Kasten je Ebene: Ebene 1 unten (oder oben, wenn so eingestellt), Fach 1 links. In einem Fach können mehrere Farben stehen. Ohne „wahl“ ist jedes gefüllte Fach ein Ziel */
export function Regalbild({ regal, inhalt, aktiv, wahl, oben }: { oben?: boolean; regal: Regal; inhalt: Inhalt[]; aktiv?: string; wahl?: (platz: string) => void }) {
  const je = new Map<string, Inhalt[]>(); for (const x of inhalt) if (x.platz) je.set(x.platz, [...(je.get(x.platz) ?? []), x]);
  if (!regal.faecher) return <div class="regalbild waehlbar ebenen" role="group" aria-label={regal.name} style={{ gridTemplateColumns: 'auto minmax(0, 1fr)' }}>{Array.from({ length: regal.ebenen }, (_, i) => (oben ? i + 1 : regal.ebenen - i)).map((e) => {
    const platz = `R:${regal.id}:${e}`; const l = je.get(platz) ?? []; return <><span class="leise">Ebene {e}</span><button key={platz} type="button" aria-label={`Ebene ${e}: ${l.map((y) => y.name).join(', ') || 'leer'}`} aria-pressed={platz === aktiv} onClick={() => wahl?.(platz)}><span class="dehnen">{l.map((y) => y.name).join(', ') || <span class="leise">leer</span>}</span>{!!l.length && <b>{l.length}</b>}</button></>; })}</div>;
  const spalten = Array.from({ length: regal.faecher ?? 1 }, (_, i) => i + 1);
  return <div class={wahl ? 'regalbild waehlbar' : 'regalbild'} role="group" aria-label={regal.name} style={{ gridTemplateColumns: `auto repeat(${spalten.length}, minmax(0, 1fr))` }}>
    {Array.from({ length: regal.ebenen }, (_, i) => (oben ? i + 1 : regal.ebenen - i)).map((e) => <>
      <span class="leise">Ebene {e}</span>
      {spalten.map((f) => { const platz = `R:${regal.id}:${e}:${f}`; const l = je.get(platz) ?? []; const name = `Ebene ${e}, Fach ${f}: ${l.map((x) => x.name).join(', ') || 'leer'}`;
        const punkte = [...l.slice(0, l.length > 4 ? 3 : 4).map((x, i) => <i key={i} class={x.hex ? '' : 'ohne'} style={x.hex ? { background: x.hex } : undefined} />), l.length > 4 && <b key="mehr">+{l.length - 3}</b>];
        return wahl ? <button key={platz} class={l.length > 1 ? 'mehrere' : ''} type="button" aria-label={name} aria-pressed={platz === aktiv} title={name} onClick={() => wahl(platz)}>{punkte}</button> : <span key={platz} class={`fach${l.length ? ' ziel' : ''}${l.length > 1 ? ' mehrere' : ''}`} {...(l.length ? { role: 'img', 'aria-label': name } : {})}>{punkte}</span>; })}</>)}
    <span class="leise">Fach</span>{spalten.map((f) => <span key={f} class="leise mitte">{f}</span>)}
  </div>;
}

/** Wo die Sachen liegen: Regale im Raumplan und einzelne Fächer. null, wenn die App nichts davon zeigen kann */
export interface Weg { /** Ebene 1 ist oben */ oben?: boolean; plan: Plan | null; ziele: string[]; regale: { regal: Regal; inhalt: Inhalt[] }[] }
export function wegZu(plan: Plan | null, lager: Lager, sachen: Inhalt[]): Weg | null {
  const ziele = imPlan(plan, sachen.map((x) => x.platz)); const regale = lager.regale.map((regal) => ({ regal, inhalt: sachen.filter((x) => fachVon(x.platz)?.regal === regal.id) })).filter((x) => x.regal.faecher && x.inhalt.length);
  return ziele.length || regale.length ? { oben: lager.ebene1 === 'oben', plan: ziele.length ? plan : null, ziele, regale } : null;
}
export const Wegweiser = ({ weg: { oben, plan, ziele, regale }, zu }: { weg: Weg; zu: () => void }) => <Fenster breit titel="Hier findest du es" fuss={<Knopf art="tat" onClick={zu}>Schließen</Knopf>}>
  <div class="wegweiser">{plan && <Raumbild plan={plan} ziele={ziele} />}{regale.map(({ regal, inhalt }) => <div key={regal.id}><h3>{regal.name}</h3><Regalbild oben={oben} regal={regal} inhalt={inhalt} /></div>)}</div></Fenster>;
