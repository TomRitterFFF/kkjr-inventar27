/* Nach dem Einkauf: Wie viele sind dazugekommen? */
import { useState } from 'preact/hooks';
import { woLiegt } from '../abgleich/bestand.ts';
import type { VGegenstand } from '../abgleich/verwaltung.ts';
import { Feld, Fenster, Knopf } from '../bausteine/index.tsx';
import { stueck, useScan } from '../kiosk/gemeinsam.tsx';
import { useTun, type Rahmen } from './gemeinsam.tsx';

const fehlt = (g: VGegenstand) => Math.max(0, (g.mehr.mindestbestand ?? 0) - g.gesamtzahl);
/** Mehrere: dieselbe Farbe an verschiedenen Orten. zu bekommt den Satz, was passiert ist */
export function Auffuellen({ r, dinge, zu }: { r: Rahmen; dinge: VGegenstand[]; zu: (gut?: string) => void }) {
  const tun = useTun(r.sitzung); const [n, setN] = useState(() => new Map(dinge.map((g) => [g.id, fehlt(g) ? String(fehlt(g)) : '']))); useScan(() => null);
  const speichern = () => tun.los(async () => {
    const l = dinge.map((g) => ({ id: g.id, dazu: (n.get(g.id) ?? '').trim() })).filter((x) => x.dazu && x.dazu !== '0');
    if (!l.length || l.some((x) => !/^\d{1,5}$/.test(x.dazu))) throw new Error('Tragt bitte ein, wie viele dazugekommen sind.');
    await tun.senden('POST auffuellen', { gegenstaende: l.map((x) => ({ id: x.id, dazu: Number(x.dazu) })) }); const summe = l.reduce((a, x) => a + Number(x.dazu), 0);
    zu(`„${dinge[0]!.name}“ ist aufgefüllt: ${stueck(summe)} dazu, jetzt ${dinge.reduce((a, g) => a + g.gesamtzahl, summe)}.`);
  });
  return <Fenster titel={`„${dinge[0]!.name}“ auffüllen`} fuss={<><Knopf aus={tun.laeuft} onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={() => void speichern()}>Aufgefüllt</Knopf></>}><div class="felder">{tun.anzeige}
    {dinge.map((g) => <Feld key={g.id} name={dinge.length > 1 ? `Wie viele kommen dazu? ${g.box ? r.v.lage.boxen.get(g.box)?.name ?? '' : woLiegt(g, r.v.lage, 'und')}` : 'Wie viele kommen dazu?'} art="number" wert={n.get(g.id)!} setzen={(t) => setN((m) => new Map(m).set(g.id, t))} hilfe={`Bisher ${g.gesamtzahl}${g.mehr.mindestbestand ? `, mindestens ${g.mehr.mindestbestand} sollten es sein` : ''}.`} />)}</div></Fenster>;
}
