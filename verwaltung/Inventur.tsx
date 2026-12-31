/* Inventur: Bereich wählen, zählen, prüfen, abschließen. Der Zwischenstand liegt auf dem Server, mehrere Tage sind also kein Problem */
import { useEffect, useRef, useState } from 'preact/hooks';
import { orteText, plaetzeVon, woLiegt } from '../abgleich/bestand.ts';
import { KeineVerbindung } from '../abgleich/server.ts';
import type { Inventur as Lauf, VGegenstand } from '../abgleich/verwaltung.ts';
import { dateiname, drucken, speichern } from '../bausteine/drucken.ts';
import { Auswahl, Chip, Feld, FensterFertig, Hinweis, Karte, Kennzeichen, Knopf, Leer, Rueckfrage, Schritte, Steckbrief, Zaehler, Zeile } from '../bausteine/index.tsx';
import { auswerten, imBereich, sollDa } from '../kern/inventur.ts';
import { platzText } from '../kern/regeln.ts';
import { alsTabelle } from '../kern/tabelle.ts';
import { foto, stueck, symbolVon, useScan } from '../kiosk/gemeinsam.tsx';
import { datum, mehrzahl, passt, Tippt, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

const jetzt = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
export function bereichName(r: Rahmen, b: string): string {
  const lager = r.v.lage.lager; const box = /^(?:box|B):(\d+)$/.exec(b);
  return b === 'alle' ? 'Alles' : box ? `Box „${r.v.lage.boxen.get(Number(box[1]))?.name ?? '?'}“` : platzText(b, lager) ?? lager.regale.find((x) => `R:${x.id}` === b)?.name ?? b;
}
export function Inventur({ r }: { r: Rahmen }) {
  const lauf = r.v.inventuren.find((x) => x.status === 'laeuft'); const [fertig, setFertig] = useState(''); const zuletzt = useRef(0); const selbst = useRef(0); if (lauf) zuletzt.current = lauf.id;
  const weg = !lauf && !!zuletzt.current && zuletzt.current !== selbst.current; // hat jemand anderes beendet, während hier noch gezählt wurde
  return <>{lauf ? <Zaehlen key={lauf.id} r={r} lauf={lauf} selbst={(ja) => { selbst.current = ja ? lauf.id : 0; }} fertig={setFertig} /> : <Beginnen r={r} weg={weg} fertig={fertig} zu={() => setFertig('')} />}</>;
}
function Beginnen({ r, weg, fertig, zu }: { r: Rahmen; weg: boolean; fertig: string; zu: () => void }) {
  const { v } = r; const tun = useTun(r.sitzung); const [bereich, setBereich] = useState('alle'); const [wahl, setWahl] = useState<number | null>(null); const alte = v.inventuren.filter((x) => x.status !== 'laeuft').sort((a, b) => b.id - a.id); const a = alte.find((x) => x.id === wahl);
  const los = () => tun.los(async () => { await tun.senden('POST eintraege', { art: 'inventur', inhalt: { bereich, status: 'laeuft', start: jetzt() } }); });
  return <VSeite r={r} tun={tun} titel="Inventur" text="Ist noch alles da? Einmal im Jahr zählen reicht meistens." fenster={fertig && <FensterFertig titel="Inventur abgeschlossen" text={fertig} zu={zu} />}>
    {weg && <Hinweis art="achtung">Jemand anderes hat die Inventur gerade abgeschlossen oder verworfen. Was ihr in den letzten Sekunden gezählt habt, ist vielleicht nicht mehr dabei.</Hinweis>}
    <Karte><h2>Neue Inventur</h2><div class="reihe"><Auswahl name="Was wollt ihr zählen?" wert={bereich} setzen={setBereich} wahl={[{ wert: 'alle', name: 'Alles' }, ...v.lage.lager.regale.map((x) => ({ wert: `R:${x.id}`, name: x.name, gruppe: 'Regale' })), ...v.lage.lager.orte.map((x) => ({ wert: `O:${x.id}`, name: x.name, gruppe: 'Sonstige Orte' })), ...v.boxen.map((b) => ({ wert: `B:${b.id}`, name: b.name, gruppe: 'Eine Box' }))]} /><Knopf art="tat" aus={tun.laeuft || !v.da} onClick={los}>Inventur beginnen</Knopf></div></Karte>
    {alte.length ? <div class="spalten"><div class="liste">{alte.map((x) => <Zeile key={x.id} symbol="ok" titel={`${bereichName(r, x.bereich)}, ${datum(x.ende ?? x.start ?? x.erstellt_am)}`} text={x.ergebnis?.gezaehlt !== undefined ? `${x.ergebnis.richtig ?? 0} von ${x.ergebnis.gezaehlt} haben gestimmt` : undefined} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} />)}</div>
      {a ? <Karte><h2>{bereichName(r, a.bereich)}</h2><Steckbrief zeilen={[['Begonnen', datum(a.start)], ['Abgeschlossen', datum(a.ende)], ...(a.ergebnis ? [['Gezählt', mehrzahl(a.ergebnis.gezaehlt ?? 0, 'Gegenstand', 'Gegenstände')], ['Hat gestimmt', a.ergebnis.richtig ?? 0], ['Hat gefehlt', a.ergebnis.fehlt ?? 0], ['War ausgeliehen', stueck(a.ergebnis.verliehen ?? 0)]] as [string, string | number][] : [])]} /></Karte> : <Tippt was="eine Inventur" />}</div> : <Leer symbol="ok" titel="Noch keine Inventur"><p>Mit dem Scanner geht es am schnellsten.</p></Leer>}
  </VSeite>;
}
const Liste = ({ r, dinge }: { r: Rahmen; dinge: VGegenstand[] }) => <div class="blatt"><h1>Zählliste</h1><p>Stand {datum(new Date().toISOString())}. Ausgeliehenes ist schon abgezogen.</p><table><thead><tr><th>Platz</th><th>Box</th><th>Gegenstand</th><th>Barcode</th><th>Soll</th><th>Gezählt</th></tr></thead><tbody>{dinge.map((g) => <tr key={g.id}><td>{plaetzeVon(g, r.v.lage).length ? orteText(plaetzeVon(g, r.v.lage), r.v.lage, 'und', 60) : ''}</td><td>{g.box && r.v.lage.boxen.get(g.box)?.name}</td><td>{g.name}</td><td>{g.code}</td><td>{sollDa(g)}</td><td>______</td></tr>)}</tbody></table></div>;

type Zahl = { menge: number; vorher: number | null };
function Zaehlen({ r, lauf, selbst, fertig }: { r: Rahmen; lauf: Lauf; selbst: (ja: boolean) => void; fertig: (t: string) => void }) {
  const { v } = r; const tun = useTun(r.sitzung); const [eigen, setEigen] = useState(new Map<number, Zahl>()); const [anders, setAnders] = useState<{ id: number; ihr: number; menge: number | null }[]>([]);
  const da = new Map((lauf.gezaehlt ?? []).map((x) => [x.id, x.menge])); const m = new Map([...da, ...[...eigen].map(([id, x]) => [id, x.menge] as const)]); const schmutzig = eigen.size > 0; // was andere zählen, kommt laufend dazu; eigen ist noch nicht gespeichert
  const [suche, setSuche] = useState(''); const [nurOffen, setNurOffen] = useState(true); const [pruefen, setPruefen] = useState(false); const [korrigieren, setKorrigieren] = useState<Set<number>>(new Set()); const [frage, setFrage] = useState(false); const [zuletzt, setZuletzt] = useState('');
  const dinge = v.gegenstaende.filter((g) => g.status !== 'ausgemustert' && (imBereich(lauf.bereich, null, g.box) || plaetzeVon(g, v.lage).some((p) => imBereich(lauf.bereich, p, g.box)))).map((g) => ({ ...g, wo: plaetzeVon(g, v.lage)[0] ?? 'zzz' })).sort((a, b) => a.wo.localeCompare(b.wo, 'de', { numeric: true }) || (a.box ?? 0) - (b.box ?? 0)); const e = auswerten(dinge, m);
  const unterwegs = useRef<[number, Zahl][] | null>(null); // blieb die Antwort aus, geht erst genau dasselbe noch einmal los. So zählt es nur einmal
  const sichern = async () => {
    for (let l = (unterwegs.current ??= [...eigen]); l.length; l = []) {
      let a: { anders: { id: number; menge: number | null }[] };
      try { a = await tun.senden('POST zaehlen', { inventur: lauf.id, gezaehlt: l.map(([id, x]) => ({ id, ...x })) }); } catch (e) { if (!(e instanceof KeineVerbindung)) unterwegs.current = null; throw e; }
      const strittig = new Map(a.anders.map((x) => [x.id, x.menge]));
      setEigen((alt) => { const neu = new Map(alt); for (const [id, x] of l) { const jetzt = neu.get(id); if (strittig.has(id) || jetzt?.menge === x.menge) neu.delete(id); else if (jetzt) neu.set(id, { menge: jetzt.menge, vorher: x.menge }); } return neu; });
      if (a.anders.length) setAnders((alt) => [...alt.filter((x) => !strittig.has(x.id)), ...l.filter(([id]) => strittig.has(id)).map(([id, x]) => ({ id, ihr: x.menge, menge: strittig.get(id)! }))]);
    }
    unterwegs.current = null;
  };
  const aktuell = useRef(sichern); aktuell.current = sichern; const frei = useRef(true); frei.current = !tun.laeuft;
  useEffect(() => { if (!schmutzig) return; const u = setTimeout(() => { if (frei.current) void tun.los(() => aktuell.current()); }, 2500); return () => clearTimeout(u); }, [eigen, tun.laeuft]); // von selbst speichern, sobald kurz Ruhe ist
  useEffect(() => () => { if (frei.current) void aktuell.current().catch(() => {}); }, []); // auch beim Wechsel auf eine andere Seite
  const setzenAlle = (l: [number, number][]) => { setEigen((alt) => { const neu = new Map(alt); for (const [id, menge] of l) neu.set(id, { menge, vorher: alt.has(id) ? alt.get(id)!.vorher : da.get(id) ?? null }); return neu; }); setAnders((x) => x.filter((y) => !l.some(([id]) => id === y.id))); };
  const setzen = (id: number, n: number) => setzenAlle([[id, n]]);
  const alleRichtig = (l: typeof dinge) => setzenAlle(l.filter((g) => !m.has(g.id)).map((g) => [g.id, sollDa(g)]));
  useScan((f, code) => {
    if (f?.art === 'box') { const l = dinge.filter((g) => g.box === f.box.id); if (!l.length) return tun.setFehler('Diese Box gehört nicht zu diesem Bereich oder ist leer.'); tun.setFehler(''); setNurOffen(false); setSuche(f.box.name); return setZuletzt(`Box „${f.box.name}“: Zählt jetzt den Inhalt.`); }
    if (f?.art !== 'gegenstand') return tun.setFehler(f ? 'Scannt bitte eine Box oder einen Gegenstand.' : `Den Barcode „${code.slice(0, 30)}“ kennt die App nicht.`);
    const g = dinge.find((x) => x.id === f.gegenstand.id); if (!g) return tun.setFehler(`„${f.gegenstand.name}“ gehört eigentlich woandershin: ${woLiegt(f.gegenstand, v.lage, 'und')}.`);
    tun.setFehler(''); const n = (m.get(g.id) ?? 0) + 1; setzen(g.id, n); setZuletzt(`${g.name}: ${n} gezählt${n < sollDa(g) ? `, ${sollDa(g)} sollten es sein` : ''}.`);
  });
  const abschliessen = () => tun.los(async () => {
    for (const x of e.abweichungen.filter((y) => korrigieren.has(y.id))) { const g = v.gegenstaende.find((y) => y.id === x.id)!; await tun.senden(`PUT gegenstaende/${g.id}`, { gesamtzahl: x.ist + g.ausgeliehen, gezaehlt: true, fassung: g.fassung }); }
    const fehlt = e.abweichungen.filter((x) => x.ist < x.soll).length + e.offen.length; selbst(true);
    await tun.senden(`PUT eintraege/${lauf.id}`, { art: 'inventur', fassung: lauf.fassung, inhalt: { status: 'abgeschlossen', ende: jetzt(), ergebnis: { gezaehlt: e.gezaehlt, richtig: e.richtig, verliehen: e.verliehen, fehlt } } }).catch((x: Error) => { selbst(false); throw x; }); fertig(`${mehrzahl(e.gezaehlt, 'Gegenstand', 'Gegenstände')} gezählt, ${e.richtig} haben gestimmt.`);
  });
  const zumPruefen = () => tun.los(async () => { if (schmutzig) await sichern(); setPruefen(true); });
  const verwerfen = () => { setFrage(false); selbst(true); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'inventur', id: lauf.id, fassung: lauf.fassung }).catch((x: Error) => { selbst(false); throw x; }); }); };
  const tabelle = () => speichern(dateiname('Inventur', 'csv'), alsTabelle(['Platz', 'Box', 'Gegenstand', 'Barcode', 'Gesamt', 'Ausgeliehen', 'Soll', 'Gezählt'], dinge.map((g) => [g.wo === 'zzz' ? '' : orteText(plaetzeVon(g, v.lage), v.lage, 'und', 60), g.box ? v.lage.boxen.get(g.box)?.name : '', g.name, g.code, g.gesamtzahl, g.ausgeliehen, sollDa(g), m.get(g.id)])));
  const zeigen = dinge.filter((g) => (!nurOffen || !m.has(g.id)) && passt(suche, g.name, g.code, g.box && v.lage.boxen.get(g.box)?.name)); const kopf = { r, tun, titel: `Inventur: ${bereichName(r, lauf.bereich)}`, text: `Begonnen am ${datum(lauf.start)}. ${schmutzig ? 'Wird gleich gespeichert …' : 'Alles gespeichert. Ihr könnt jederzeit später weiterzählen.'}` };
  const widerspruch = anders.map((x) => <Hinweis key={x.id} art="achtung"><b>{dinge.find((g) => g.id === x.id)?.name ?? 'Etwas'}</b>: Ihr habt {x.ihr} gezählt, jemand anderes {x.menge ?? 'nichts'}. Jetzt steht {x.menge ?? 'nichts'} da. Zählt bitte noch einmal nach.</Hinweis>);
  const schritte = <Schritte aktiv={pruefen ? 2 : 1} namen={['Zählen', 'Prüfen', 'Fertig']} />;
  if (pruefen) return <VSeite {...kopf}>{schritte}{widerspruch}<Steckbrief zeilen={[['Gezählt', `${e.gezaehlt} von ${dinge.length} Gegenständen`], ['Hat gestimmt', e.richtig], ['Gerade ausgeliehen', stueck(e.verliehen)]]} />
    <div class="spalten"><Karte><h2>Andere Anzahl als erwartet</h2><div class="liste">{e.abweichungen.map((x) => <Zeile key={x.id} symbol="teil" titel={x.name} text={`${x.ist} gezählt, ${x.soll} erwartet`} rechts={<Chip an={korrigieren.has(x.id)} onClick={() => setKorrigieren((k) => { const y = new Set(k); if (!y.delete(x.id)) y.add(x.id); return y; })}>Anzahl anpassen</Chip>} />)}{!e.abweichungen.length && <p class="leise">Alles Gezählte stimmt.</p>}</div></Karte>
      <Karte><h2>Nicht gezählt</h2><div class="liste">{e.offen.slice(0, 200).map((g) => <Zeile key={g.id} symbol="teil" titel={g.name} text={[g.platz && woLiegt({ box: null, platz: g.platz, auch: dinge.find((x) => x.id === g.id)?.auch }, v.lage, 'und'), `${sollDa(g)} erwartet`].filter(Boolean).join(' · ')} />)}{!e.offen.length && <p class="leise">Ihr habt alles gezählt.</p>}</div></Karte></div>
    <Hinweis>Geändert wird nur, was ihr antippt. Was fehlt, bleibt in der Liste, bis ihr es selbst ausmustert.</Hinweis>
    <div class="reihe"><Knopf symbol="zurueck" aus={tun.laeuft} onClick={() => setPruefen(false)}>Weiter zählen</Knopf><span class="dehnen" /><Knopf onClick={tabelle}>Tabelle speichern</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={abschliessen}>Inventur abschließen</Knopf></div></VSeite>;
  return <VSeite {...kopf} oben={<><Knopf aus={tun.laeuft} onClick={() => setFrage(true)}>Verwerfen</Knopf><Knopf onClick={() => void drucken(<Liste r={r} dinge={dinge} />)}>Zählliste drucken</Knopf><Knopf art="tat" aus={!m.size || tun.laeuft} onClick={zumPruefen}>Weiter</Knopf></>} fenster={frage && <Rueckfrage titel="Inventur verwerfen?" text="Alles bisher Gezählte ist dann weg. Am Bestand ändert sich nichts." ok="Verwerfen" nein="Weiter zählen" gefahr zu={() => setFrage(false)} ja={verwerfen} />}>{schritte}
    {widerspruch}{zuletzt && <Hinweis art="gut">{zuletzt}</Hinweis>}
    <div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Name, Box oder Barcode, oder scannen" wert={suche} setzen={setSuche} /><Chip an={nurOffen} onClick={() => setNurOffen(true)}>Noch offen {dinge.length - e.gezaehlt}</Chip><Chip an={!nurOffen} onClick={() => setNurOffen(false)}>Alle {dinge.length}</Chip></div>
    <div class="liste">{zeigen.slice(0, 200).map((g) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={[platzText(g.wo, v.lage.lager), g.box && v.lage.boxen.get(g.box)?.name, g.ausgeliehen && `${g.ausgeliehen} ausgeliehen`].filter(Boolean).join(' · ')} rechts={<>{m.has(g.id) ? (m.get(g.id) === sollDa(g) ? <Kennzeichen art="gut">stimmt</Kennzeichen> : <Kennzeichen art="achtung">{sollDa(g)} erwartet</Kennzeichen>) : <Knopf onClick={() => setzen(g.id, sollDa(g))}>{sollDa(g)} da, stimmt</Knopf>}<Zaehler was={g.name} wert={m.get(g.id) ?? 0} bis={99999} setzen={(n) => setzen(g.id, n)} /></>} />)}
      {zeigen.length > 200 && <p class="leise">{zeigen.length - 200} weitere, sucht nach Name oder Box.</p>}{!zeigen.length && <p class="leise">{nurOffen && !suche ? 'Alles gezählt! Weiter geht es oben rechts.' : 'Dazu passt nichts.'}</p>}</div>
    {!!suche.trim() && zeigen.some((g) => !m.has(g.id)) && <div class="reihe"><Knopf onClick={() => alleRichtig(zeigen)}>Alle hier Gezeigten stimmen</Knopf></div>}
  </VSeite>;
}
