/* Mehrere Boxen oder Gegenstände in der Liste abhaken und ihnen auf einmal einen Mittelgeber geben */
import { useState } from 'preact/hooks';
import type { VBox, VGegenstand } from '../abgleich/verwaltung.ts';
import { Auswahl, Fenster, Hinweis, Karte, Knopf } from '../bausteine/index.tsx';
import { mehrzahl, useTun, type Rahmen, type Tun } from './gemeinsam.tsx';

type Art = 'boxen' | 'gegenstaende';
const WORT: Record<Art, [string, string]> = { boxen: ['Box', 'Boxen'], gegenstaende: ['Gegenstand', 'Gegenstände'] };
const AUF_EINMAL = 500; // mehr nimmt der Server in einem Auftrag nicht an

/** karte steht rechts neben der Liste, solange ausgewählt wird. gezeigt: was Suche und Filter gerade übrig lassen */
export function useMehrere(r: Rahmen, art: Art, tun: Tun) {
  const [wahl, setzen] = useState<ReadonlySet<number> | null>(null); const auswahl = wahl ?? new Set<number>();
  const [offen, setOffen] = useState(false); const da: (VBox | VGegenstand)[] = r.v[art].filter((x) => auswahl.has(x.id));
  const karte = (gezeigt: (VBox | VGegenstand)[]) => { const fehlen = gezeigt.filter((x) => !auswahl.has(x.id)).length; return <Karte><h2>{da.length ? `${mehrzahl(da.length, ...WORT[art])} ausgewählt` : 'Noch nichts ausgewählt'}</h2><div class="liste"><p>Hakt links an, was ihr meint. Suche und Filter könnt ihr dabei wechseln, die Haken bleiben.</p>
    <Knopf aus={!fehlen} onClick={() => setzen(new Set([...auswahl, ...gezeigt.map((x) => x.id)]))}>{fehlen ? `Alle ${gezeigt.length} aus der Liste anhaken` : 'Alle aus der Liste sind angehakt'}</Knopf><Knopf aus={!da.length} onClick={() => setzen(new Set())}>Auswahl leeren</Knopf></div>
    <div class="reihe unten"><Knopf dehnen onClick={() => setzen(null)}>Abbrechen</Knopf><Knopf dehnen art="tat" aus={!da.length || !r.v.da} onClick={() => setOffen(true)}>Mittelgeber zuordnen</Knopf></div></Karte>; };
  return {
    an: !!wahl, karte, haken: (id: number) => (wahl ? wahl.has(id) : undefined), umschalten: (id: number) => { const y = new Set(auswahl); if (!y.delete(id)) y.add(id); setzen(y); },
    knopf: !wahl && <Knopf onClick={() => setzen(new Set())}>Mehrere auswählen</Knopf>,
    fenster: offen && <Zuordnen r={r} art={art} dinge={da} zu={(t) => { setOffen(false); if (t) { setzen(null); tun.setFehler(''); tun.setGut(t); } }} />,
  };
}
function Zuordnen({ r, art, dinge, zu }: { r: Rahmen; art: Art; dinge: (VBox | VGegenstand)[]; zu: (fertig?: string) => void }) {
  const { v } = r; const tun = useTun(r.sitzung); const [wahl, setWahl] = useState(''); const ziel = wahl === 'keiner' ? null : Number(wahl); const m = v.mittelgeber.find((x) => x.id === ziel);
  const andere = wahl ? dinge.filter((x) => x.mehr.foerderer_id && x.mehr.foerderer_id !== ziel).length : 0;
  const los = () => tun.los(async () => { const ids = dinge.map((x) => x.id); for (let i = 0; i < ids.length; i += AUF_EINMAL) await tun.senden('POST zuordnen', { mittelgeber: ziel, [art]: ids.slice(i, i + AUF_EINMAL) }); zu(m ? `${mehrzahl(ids.length, ...WORT[art])} zugeordnet: ${m.name}.` : `Bei ${mehrzahl(ids.length, WORT[art][0], art === 'boxen' ? 'Boxen' : 'Gegenständen')} steht jetzt kein Mittelgeber mehr.`); });
  return <Fenster titel="Mittelgeber zuordnen" fuss={<><Knopf aus={tun.laeuft} onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={!wahl || tun.laeuft} onClick={los}>{wahl === 'keiner' ? 'Zuordnung entfernen' : 'Zuordnen'}</Knopf></>}><div class="felder">{tun.anzeige}
    <p>{mehrzahl(dinge.length, ...WORT[art])}: {dinge.slice(0, 4).map((x) => x.name).join(', ')}{dinge.length > 4 && ` und ${dinge.length - 4} weitere`}</p>
    <Auswahl name="Wer hat das bezahlt?" leer="Bitte auswählen" wert={wahl} setzen={setWahl} wahl={[...v.mittelgeber.map((x) => ({ wert: String(x.id), name: [x.name, x.jahr].filter(Boolean).join(', ') })), { wert: 'keiner', name: 'Kein Mittelgeber' }]} hilfe={v.mittelgeber.length ? (art === 'boxen' ? 'Gilt auch für den Inhalt, solange dort nichts anderes steht.' : undefined) : 'Neue Mittelgeber legt ihr unter „Auswertung“ an.'} />
    {!!andere && <Hinweis art="achtung">{andere === 1 ? 'Bei einem davon' : `Bei ${andere} davon`} {ziel === null ? 'steht ein Mittelgeber. Der Eintrag wird entfernt.' : 'steht schon ein anderer Mittelgeber. Er wird ersetzt.'}</Hinweis>}</div></Fenster>;
}
