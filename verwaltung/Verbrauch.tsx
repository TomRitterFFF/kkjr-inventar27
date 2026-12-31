/* Verbrauch zählen: nur Dosen und anderes, was sich aufbraucht. Ohne ganze Inventur, in ein paar Minuten */
import { useState } from 'preact/hooks';
import { woLiegt } from '../abgleich/bestand.ts';
import { Chip, Feld, FensterFertig, Hinweis, Kennzeichen, Knopf, Leer, Rueckfrage, Schritte, Zaehler, Zeile } from '../bausteine/index.tsx';
import { dosenKurz, farblich, istDose } from '../kern/farben.ts';
import { sollDa } from '../kern/inventur.ts';
import { foto, symbolVon, useScan } from '../kiosk/gemeinsam.tsx';
import { gemeint, mehrzahl, passt, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

export function VerbrauchZaehlen({ r, zu }: { r: Rahmen; zu: () => void }) {
  const { v } = r; const tun = useTun(r.sitzung); const [m, setM] = useState<ReadonlyMap<number, number>>(new Map()); const [suche, setSuche] = useState(''); const [art, setArt] = useState<'alle' | 'dosen' | 'rest'>('alle'); const [pruefen, setPruefen] = useState(false); const [frage, setFrage] = useState(false); const [fertig, setFertig] = useState(''); const [zuletzt, setZuletzt] = useState('');
  const alle = v.gegenstaende.filter((g) => g.mehr.verbrauch && g.status !== 'ausgemustert'); const dosen = farblich(alle.filter(istDose)); const rest = alle.filter((g) => !istDose(g)); const je = { alle: [...dosen, ...rest], dosen, rest };
  const setzen = (id: number, n: number) => setM((alt) => new Map(alt).set(id, n));
  useScan((f, code) => {
    if (pruefen || frage || fertig) return null;
    const roh = f?.art === 'gegenstand' ? gemeint(v, f.gegenstand, code) : null; const g = roh && alle.find((x) => x.id === roh.id); if (!g) return tun.setFehler(roh ? `„${roh.name}“ wird nicht aufgebraucht. Dafür gibt es die Inventur.` : 'Scannt bitte eine Dose oder etwas anderes, das sich aufbraucht.');
    const n = (m.get(g.id) ?? 0) + 1; tun.setFehler(''); setzen(g.id, n); setZuletzt(`${g.name}: ${n} gezählt.`);
  });
  const anders = alle.filter((g) => m.has(g.id) && m.get(g.id) !== sollDa(g)); const gezaehlt = alle.filter((g) => m.has(g.id)).length;
  const los = () => tun.los(async () => {
    for (const g of anders) await tun.senden(`PUT gegenstaende/${g.id}`, { gesamtzahl: m.get(g.id)! + g.ausgeliehen, gezaehlt: true, fassung: g.fassung }); // Gezähltes stimmt danach mit der Liste überein. Ein zweiter Versuch schickt also nur noch den Rest
    setFertig(`${mehrzahl(gezaehlt, 'Sorte', 'Sorten')} gezählt, ${anders.length ? `bei ${anders.length} ist die Anzahl angepasst` : 'alles hat gestimmt'}. Was knapp ist, steht unter „Auswertung“ bei „Nachkaufen“.`);
  });
  const kopf = { r, tun, titel: 'Verbrauch zählen', text: 'Spraydosen und alles andere, was sich aufbraucht.' }; const schritte = <Schritte aktiv={pruefen ? 2 : 1} namen={['Zählen', 'Prüfen', 'Fertig']} />;
  if (fertig) return <VSeite {...kopf} fenster={<FensterFertig titel="Gezählt" text={fertig} zu={zu} />}>{schritte}</VSeite>;
  if (!alle.length) return <VSeite {...kopf} oben={<Knopf onClick={zu}>Zurück</Knopf>}><Leer symbol="teil" titel="Nichts zu zählen"><p>Stellt bei einem Gegenstand „Wird es aufgebraucht?“ auf Ja, dann steht er hier.</p></Leer></VSeite>;
  if (pruefen) return <VSeite {...kopf}>{schritte}<Hinweis>{anders.length ? 'Diese Zahlen ändern sich. Alles andere hat gestimmt oder bleibt, wie es ist.' : 'Alles, was ihr gezählt habt, stimmt schon.'} {alle.length > gezaehlt && `Nicht gezählt: ${mehrzahl(alle.length - gezaehlt, 'Sorte', 'Sorten')}, dort ändert sich nichts.`}</Hinweis>
    <div class="liste">{anders.map((g) => { const n = m.get(g.id)! - sollDa(g); return <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={istDose(g) ? dosenKurz(g) : g.name} text={`${m.get(g.id)} gezählt, ${sollDa(g)} erwartet`} rechts={<Kennzeichen art={n < 0 ? 'achtung' : 'gut'}>{n < 0 ? `${-n} verbraucht` : `${n} mehr`}</Kennzeichen>} />; })}</div>
    <div class="reihe"><Knopf symbol="zurueck" aus={tun.laeuft} onClick={() => setPruefen(false)}>Weiter zählen</Knopf><span class="dehnen" /><Knopf art="tat" aus={tun.laeuft} onClick={() => void los()}>{anders.length ? 'Zahlen übernehmen' : 'Zählung beenden'}</Knopf></div></VSeite>;
  const zeigen = je[art].filter((g) => passt(suche, g.name, g.code, g.box && v.lage.boxen.get(g.box)?.name));
  return <VSeite {...kopf} oben={<><Knopf onClick={() => (m.size ? setFrage(true) : zu())}>Abbrechen</Knopf><Knopf art="tat" aus={!m.size} onClick={() => { tun.setFehler(''); setPruefen(true); }}>Weiter</Knopf></>} fenster={frage && <Rueckfrage titel="Zählung verwerfen?" text="Was ihr gezählt habt, ist dann weg. Am Bestand ändert sich nichts." ok="Verwerfen" nein="Weiter zählen" gefahr zu={() => setFrage(false)} ja={zu} />}>{schritte}
    {zuletzt && !tun.fehler && <Hinweis art="gut">{zuletzt}</Hinweis>}
    <div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Suchen, scannen" wert={suche} setzen={setSuche} />{!!dosen.length && !!rest.length && ([['alle', 'Alles'], ['dosen', 'Spraydosen'], ['rest', 'Anderes']] as const).map(([k, n]) => <Chip key={k} an={art === k} onClick={() => setArt(k)}>{n} {je[k].length}</Chip>)}</div>
    <div class="liste">{zeigen.slice(0, 300).map((g) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={istDose(g) ? dosenKurz(g) : g.name} text={[g.box ? v.lage.boxen.get(g.box)?.name : woLiegt(g, v.lage, 'und'), g.ausgeliehen && `${g.ausgeliehen} ausgeliehen`].filter(Boolean).join(' · ')} rechts={<>{m.has(g.id) ? (m.get(g.id) === sollDa(g) ? <Kennzeichen art="gut">stimmt</Kennzeichen> : <Kennzeichen art="achtung">{sollDa(g)} erwartet</Kennzeichen>) : <Knopf onClick={() => setzen(g.id, sollDa(g))}>{sollDa(g)} da, stimmt</Knopf>}<Zaehler was={g.name} wert={m.get(g.id) ?? 0} bis={99999} setzen={(n) => setzen(g.id, n)} /></>} />)}{!zeigen.length && <p class="leise">Dazu passt nichts.</p>}</div>
  </VSeite>;
}
