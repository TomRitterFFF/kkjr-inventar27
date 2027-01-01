/* Der Wegweiser beim Holen und Wegräumen: ein Teil nach dem anderen, mit dem Regal von vorn und dem markierten Fach */
import { fachVon, platzText, type Lager, type Regal } from '../kern/regeln.ts';
import { Knopf, Symbol, type SymbolName } from './index.tsx';

const regalVon = (platz: string) => /^R:([^:]+):(\d+)/.exec(platz);
const ebenenVon = (r: Regal, lager: Lager) => Array.from({ length: r.ebenen }, (_, i) => (lager.ebene1 === 'oben' ? i + 1 : r.ebenen - i));
/** Ein Regal von vorn. Jeder Platz in „ziele“ ist markiert. Ohne Fach gilt die ganze Ebene */
export function Regalfront({ regal, lager, ziele, holen, symbol, farbe }: { regal: Regal; lager: Lager; ziele: string[]; holen?: boolean; symbol: SymbolName; farbe?: string | null }) {
  const sache = <span class="sache">{farbe ? <i style={{ background: farbe }} /> : <Symbol name={symbol} />}</span>; const faecher = Array.from({ length: regal.faecher ?? 0 }, (_, i) => i + 1);
  return <div class={holen ? 'gestell holen' : 'gestell'} role="img" aria-label={`Regalbild: ${ziele.map((z) => platzText(z, lager)).join(' oder ')}`}>
    {ebenenVon(regal, lager).map((e) => { const ganz = ziele.includes(`R:${regal.id}:${e}`); const einzeln = faecher.map((f) => ziele.includes(`R:${regal.id}:${e}:${f}`)); return <div key={e} class={ganz ? 'boden ziel' : einzeln.some(Boolean) ? 'boden mit-ziel' : 'boden'}>
      <b>Ebene {e}</b>{ganz || !faecher.length ? <span class="platz">{ganz && <>{sache}<span class="hier">{holen ? 'Hier liegt es' : 'Hierhin'}</span></>}</span> : einzeln.map((an, i) => <span key={i} class={an ? 'platz ziel' : 'platz'}>{an && sache}</span>)}</div>; })}
    {!!faecher.length && <div class="boden nummern"><b>Fach</b>{faecher.map((f) => <span key={f} class={ziele.some((z) => fachVon(z)?.fach === f) ? 'an' : ''}>{f}</span>)}</div>}
  </div>;
}
/** Alle Regale klein nebeneinander: Zu welchem muss ich gehen? */
const Regalleiste = ({ lager, ziel }: { lager: Lager; ziel: string }) => <div class="regalleiste" aria-hidden="true">{lager.regale.map((r) => <span key={r.id} class={r.id === ziel ? 'an' : ''}>{r.name}</span>)}</div>;

export interface Naechstes { titel: string; /** wo, in Worten */ text: string; plaetze: string[]; symbol: SymbolName; farbe?: string | null }
/** jetzt: was als Nächstes dran ist. Fehlt es, ist alles erledigt */
/** leuchtet: Am echten Regal brennt dort gerade Licht */
export function Platzkarte({ holen, jetzt, noch, fertig, lager, leuchtet, erledigt }: { holen?: boolean; leuchtet?: boolean; jetzt?: Naechstes; noch: number; fertig?: string; lager: Lager; erledigt: () => void }) {
  if (!jetzt) return <section class="karte platzkarte fertig"><div><Symbol name="ok" /><h2>{holen ? 'Eingepackt!' : 'Weggeräumt!'}</h2><p>{fertig}</p></div></section>;
  const da = jetzt.plaetze.filter((p) => platzText(p, lager)); const id = da.map(regalVon).find(Boolean)?.[1]; const regal = lager.regale.find((r) => r.id === id);
  return <section class="karte platzkarte"><div class={regal && (regal.faecher || regal.ebenen > 5) ? 'hoch' : ''}><p class="leise">{leuchtet ? 'Folge dem Licht' : holen ? 'Als Nächstes holen' : 'Als Nächstes wegräumen'}{noch > 1 && ` · noch ${noch}`}</p><h2>{jetzt.titel}</h2><p class="wo"><Symbol name={leuchtet ? 'licht' : 'plan'} /><b>{jetzt.text}</b></p>
    {regal && lager.regale.length > 1 && lager.regale.length < 9 && <Regalleiste lager={lager} ziel={regal.id} />}
    {regal ? <Regalfront regal={regal} lager={lager} ziele={da.filter((p) => regalVon(p)?.[1] === regal.id)} holen={holen} symbol={jetzt.symbol} farbe={jetzt.farbe} /> : !da.length && <p class="leise">Dafür ist kein Platz im Regal eingetragen. Frag im Zweifel das Team.</p>}
    <Knopf symbol="ok" onClick={erledigt}>{holen ? 'Eingepackt' : 'Weggeräumt'}</Knopf></div></section>;
}
