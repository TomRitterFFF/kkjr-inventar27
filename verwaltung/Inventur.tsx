/* Inventur: Bereich wählen, zählen, prüfen, abschließen. Der Zwischenstand liegt auf dem Server, mehrere Tage sind also kein Problem */
import { useEffect, useRef, useState } from 'preact/hooks';
import { platzVon } from '../abgleich/bestand.ts';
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
  const lauf = r.v.inventuren.find((x) => x.status === 'laeuft'); const [fertig, setFertig] = useState('');
  return <>{lauf ? <Zaehlen key={lauf.id} r={r} lauf={lauf} fertig={setFertig} /> : <Beginnen r={r} fertig={fertig} zu={() => setFertig('')} />}</>;
}
function Beginnen({ r, fertig, zu }: { r: Rahmen; fertig: string; zu: () => void }) {
  const { v } = r; const tun = useTun(r.sitzung); const [bereich, setBereich] = useState('alle'); const [wahl, setWahl] = useState<number | null>(null); const alte = v.inventuren.filter((x) => x.status !== 'laeuft').sort((a, b) => b.id - a.id); const a = alte.find((x) => x.id === wahl);
  const los = () => tun.los(async () => { await tun.senden('POST eintraege', { art: 'inventur', inhalt: { bereich, status: 'laeuft', start: jetzt() } }); });
  return <VSeite r={r} tun={tun} titel="Inventur" text="Ist noch alles da? Einmal im Jahr zählen reicht meistens." fenster={fertig && <FensterFertig titel="Inventur abgeschlossen" text={fertig} zu={zu} />}>
    <Karte><h2>Neue Inventur</h2><div class="reihe"><Auswahl name="Was wollt ihr zählen?" wert={bereich} setzen={setBereich} wahl={[{ wert: 'alle', name: 'Alles' }, ...v.lage.lager.regale.map((x) => ({ wert: `R:${x.id}`, name: x.name, gruppe: 'Regale' })), ...v.lage.lager.orte.map((x) => ({ wert: `O:${x.id}`, name: x.name, gruppe: 'Sonstige Orte' })), ...v.boxen.map((b) => ({ wert: `B:${b.id}`, name: b.name, gruppe: 'Eine Box' }))]} /><Knopf art="tat" aus={tun.laeuft || !v.da} onClick={los}>Inventur beginnen</Knopf></div></Karte>
    {alte.length ? <div class="spalten"><div class="liste">{alte.map((x) => <Zeile key={x.id} symbol="ok" titel={`${bereichName(r, x.bereich)}, ${datum(x.ende ?? x.start ?? x.erstellt_am)}`} text={x.ergebnis?.gezaehlt !== undefined ? `${x.ergebnis.richtig ?? 0} von ${x.ergebnis.gezaehlt} haben gestimmt` : undefined} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} />)}</div>
      {a ? <Karte><h2>{bereichName(r, a.bereich)}</h2><Steckbrief zeilen={[['Begonnen', datum(a.start)], ['Abgeschlossen', datum(a.ende)], ...(a.ergebnis ? [['Gezählt', mehrzahl(a.ergebnis.gezaehlt ?? 0, 'Gegenstand', 'Gegenstände')], ['Hat gestimmt', a.ergebnis.richtig ?? 0], ['Hat gefehlt', a.ergebnis.fehlt ?? 0], ['War ausgeliehen', stueck(a.ergebnis.verliehen ?? 0)]] as [string, string | number][] : [])]} /></Karte> : <Tippt was="eine Inventur" />}</div> : <Leer symbol="ok" titel="Noch keine Inventur"><p>Mit dem Scanner geht es am schnellsten.</p></Leer>}
  </VSeite>;
}
const Liste = ({ r, dinge }: { r: Rahmen; dinge: VGegenstand[] }) => <div class="blatt"><h1>Zählliste</h1><p>Stand {datum(new Date().toISOString())}. Ausgeliehenes ist schon abgezogen.</p><table><thead><tr><th>Platz</th><th>Box</th><th>Gegenstand</th><th>Barcode</th><th>Soll</th><th>Gezählt</th></tr></thead><tbody>{dinge.map((g) => <tr key={g.id}><td>{platzText(platzVon(g, r.v.lage) ?? '', r.v.lage.lager)}</td><td>{g.box && r.v.lage.boxen.get(g.box)?.name}</td><td>{g.name}</td><td>{g.code}</td><td>{sollDa(g)}</td><td>______</td></tr>)}</tbody></table></div>;

function Zaehlen({ r, lauf, fertig }: { r: Rahmen; lauf: Lauf; fertig: (t: string) => void }) {
  const { v } = r; const tun = useTun(r.sitzung); const [m, setM] = useState(() => new Map((lauf.gezaehlt ?? []).map((x) => [x.id, x.menge]))); const [schmutzig, setSchmutzig] = useState(false); const [suche, setSuche] = useState(''); const [nurOffen, setNurOffen] = useState(true); const [pruefen, setPruefen] = useState(false); const [korrigieren, setKorrigieren] = useState<Set<number>>(new Set()); const [frage, setFrage] = useState(false); const [zuletzt, setZuletzt] = useState('');
  const dinge = v.gegenstaende.filter((g) => g.status !== 'ausgemustert' && imBereich(lauf.bereich, platzVon(g, v.lage), g.box)).map((g) => ({ ...g, wo: platzVon(g, v.lage) ?? 'zzz' })).sort((a, b) => a.wo.localeCompare(b.wo, 'de', { numeric: true }) || (a.box ?? 0) - (b.box ?? 0)); const e = auswerten(dinge, m);
  const angaben = (map: Map<number, number>) => ({ gezaehlt: [...map].map(([id, menge]) => ({ id, menge })) });
  const sichern = async (mehr: object = {}) => { await tun.senden(`PUT eintraege/${lauf.id}`, { art: 'inventur', fassung: r.v.inventuren.find((x) => x.id === lauf.id)?.fassung ?? lauf.fassung, inhalt: { ...angaben(m), ...mehr } }); setSchmutzig(false); };
  const aktuell = useRef(sichern); aktuell.current = sichern; const frei = useRef(true); frei.current = !tun.laeuft;
  useEffect(() => { if (!schmutzig) return; const u = setTimeout(() => { if (frei.current) void tun.los(async () => { await aktuell.current(); }); }, 2500); return () => clearTimeout(u); }, [m, schmutzig, tun.laeuft]); // von selbst speichern, sobald kurz Ruhe ist
  const setzen = (id: number, n: number) => { setM((x) => new Map(x).set(id, n)); setSchmutzig(true); };
  const alleRichtig = (l: typeof dinge) => { setM((x) => { const y = new Map(x); for (const g of l) if (!y.has(g.id)) y.set(g.id, sollDa(g)); return y; }); setSchmutzig(true); };
  useScan((f, code) => {
    if (f?.art === 'box') { const l = dinge.filter((g) => g.box === f.box.id); if (!l.length) return tun.setFehler('Diese Box gehört nicht zu diesem Bereich oder ist leer.'); tun.setFehler(''); setNurOffen(false); setSuche(f.box.name); return setZuletzt(`Box „${f.box.name}“: Zählt jetzt den Inhalt.`); }
    if (f?.art !== 'gegenstand') return tun.setFehler(f ? 'Scannt bitte eine Box oder einen Gegenstand.' : `Den Barcode „${code.slice(0, 30)}“ kennt die App nicht.`);
    const g = dinge.find((x) => x.id === f.gegenstand.id); if (!g) return tun.setFehler(`„${f.gegenstand.name}“ gehört eigentlich woandershin: ${platzText(platzVon(f.gegenstand, v.lage) ?? '', v.lage.lager) ?? 'kein Platz eingetragen'}.`);
    tun.setFehler(''); const n = (m.get(g.id) ?? 0) + 1; setzen(g.id, n); setZuletzt(`${g.name}: ${n} gezählt${n < sollDa(g) ? `, ${sollDa(g)} sollten es sein` : ''}.`);
  });
  const abschliessen = () => tun.los(async () => {
    for (const x of e.abweichungen.filter((y) => korrigieren.has(y.id))) { const g = v.gegenstaende.find((y) => y.id === x.id)!; await tun.senden(`PUT gegenstaende/${g.id}`, { gesamtzahl: x.ist + g.ausgeliehen, fassung: g.fassung }); }
    const fehlt = e.abweichungen.filter((x) => x.ist < x.soll).length + e.offen.length; await sichern({ status: 'abgeschlossen', ende: jetzt(), ergebnis: { gezaehlt: e.gezaehlt, richtig: e.richtig, verliehen: e.verliehen, fehlt } }); fertig(`${mehrzahl(e.gezaehlt, 'Gegenstand', 'Gegenstände')} gezählt, ${e.richtig} haben gestimmt.`);
  });
  const verwerfen = () => { setFrage(false); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'inventur', id: lauf.id, fassung: r.v.inventuren.find((x) => x.id === lauf.id)?.fassung ?? lauf.fassung }); }); };
  const tabelle = () => speichern(dateiname('Inventur', 'csv'), alsTabelle(['Platz', 'Box', 'Gegenstand', 'Barcode', 'Gesamt', 'Ausgeliehen', 'Soll', 'Gezählt'], dinge.map((g) => [platzText(g.wo, v.lage.lager), g.box ? v.lage.boxen.get(g.box)?.name : '', g.name, g.code, g.gesamtzahl, g.ausgeliehen, sollDa(g), m.get(g.id)])));
  const zeigen = dinge.filter((g) => (!nurOffen || !m.has(g.id)) && passt(suche, g.name, g.code, g.box && v.lage.boxen.get(g.box)?.name)); const kopf = { r, tun, titel: `Inventur: ${bereichName(r, lauf.bereich)}`, text: `Begonnen am ${datum(lauf.start)}. ${schmutzig ? 'Wird gleich gespeichert …' : 'Alles gespeichert. Ihr könnt jederzeit später weiterzählen.'}` };
  const schritte = <Schritte aktiv={pruefen ? 2 : 1} namen={['Zählen', 'Prüfen', 'Fertig']} />;
  if (pruefen) return <VSeite {...kopf}>{schritte}<Steckbrief zeilen={[['Gezählt', `${e.gezaehlt} von ${dinge.length} Gegenständen`], ['Hat gestimmt', e.richtig], ['Gerade ausgeliehen', stueck(e.verliehen)]]} />
    <div class="spalten"><Karte><h2>Andere Anzahl als erwartet</h2><div class="liste">{e.abweichungen.map((x) => <Zeile key={x.id} symbol="teil" titel={x.name} text={`${x.ist} gezählt, ${x.soll} erwartet`} rechts={<Chip an={korrigieren.has(x.id)} onClick={() => setKorrigieren((k) => { const y = new Set(k); if (!y.delete(x.id)) y.add(x.id); return y; })}>Anzahl anpassen</Chip>} />)}{!e.abweichungen.length && <p class="leise">Alles Gezählte stimmt.</p>}</div></Karte>
      <Karte><h2>Nicht gezählt</h2><div class="liste">{e.offen.slice(0, 200).map((g) => <Zeile key={g.id} symbol="teil" titel={g.name} text={[platzText(g.platz ?? '', v.lage.lager), `${sollDa(g)} erwartet`].filter(Boolean).join(' · ')} />)}{!e.offen.length && <p class="leise">Ihr habt alles gezählt.</p>}</div></Karte></div>
    <Hinweis>Geändert wird nur, was ihr antippt. Was fehlt, bleibt in der Liste, bis ihr es selbst ausmustert.</Hinweis>
    <div class="reihe"><Knopf symbol="zurueck" aus={tun.laeuft} onClick={() => setPruefen(false)}>Weiter zählen</Knopf><span class="dehnen" /><Knopf onClick={tabelle}>Tabelle speichern</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={abschliessen}>Inventur abschließen</Knopf></div></VSeite>;
  return <VSeite {...kopf} oben={<><Knopf aus={tun.laeuft} onClick={() => setFrage(true)}>Verwerfen</Knopf><Knopf onClick={() => void drucken(<Liste r={r} dinge={dinge} />)}>Zählliste drucken</Knopf><Knopf art="tat" aus={!m.size} onClick={() => setPruefen(true)}>Weiter</Knopf></>} fenster={frage && <Rueckfrage titel="Inventur verwerfen?" text="Alles bisher Gezählte ist dann weg. Am Bestand ändert sich nichts." ok="Verwerfen" nein="Weiter zählen" gefahr zu={() => setFrage(false)} ja={verwerfen} />}>{schritte}
    {zuletzt && <Hinweis art="gut">{zuletzt}</Hinweis>}
    <div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Name, Box oder Barcode, oder scannen" wert={suche} setzen={setSuche} /><Chip an={nurOffen} onClick={() => setNurOffen(true)}>Noch offen {dinge.length - e.gezaehlt}</Chip><Chip an={!nurOffen} onClick={() => setNurOffen(false)}>Alle {dinge.length}</Chip></div>
    <div class="liste">{zeigen.slice(0, 200).map((g) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={[platzText(g.wo, v.lage.lager), g.box && v.lage.boxen.get(g.box)?.name, g.ausgeliehen && `${g.ausgeliehen} ausgeliehen`].filter(Boolean).join(' · ')} rechts={<>{m.has(g.id) ? (m.get(g.id) === sollDa(g) ? <Kennzeichen art="gut">stimmt</Kennzeichen> : <Kennzeichen art="achtung">{sollDa(g)} erwartet</Kennzeichen>) : <Knopf onClick={() => setzen(g.id, sollDa(g))}>{sollDa(g)} da, stimmt</Knopf>}<Zaehler was={g.name} wert={m.get(g.id) ?? 0} bis={99999} setzen={(n) => setzen(g.id, n)} /></>} />)}
      {zeigen.length > 200 && <p class="leise">{zeigen.length - 200} weitere, sucht nach Name oder Box.</p>}{!zeigen.length && <p class="leise">{nurOffen && !suche ? 'Alles gezählt! Weiter geht es oben rechts.' : 'Dazu passt nichts.'}</p>}</div>
    {!!suche.trim() && zeigen.some((g) => !m.has(g.id)) && <div class="reihe"><Knopf onClick={() => alleRichtig(zeigen)}>Alle hier Gezeigten stimmen</Knopf></div>}
  </VSeite>;
}
