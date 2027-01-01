/* Inventur: Bereich wählen, zählen, prüfen, abschließen. Der Zwischenstand liegt auf dem Server, mehrere Tage sind also kein Problem */
import { uhrzeit } from '../abgleich/warteschlange.ts';
import { useEffect, useRef, useState } from 'preact/hooks';
import { orteText, plaetzeVon, woLiegt } from '../abgleich/bestand.ts';
import { KeineVerbindung, lesen } from '../abgleich/server.ts';
import { useOffen, type Inventur as Lauf, type VGegenstand } from '../abgleich/verwaltung.ts';
import { dateiname, drucken, speichern } from '../bausteine/drucken.ts';
import { Detail, Auswahl, Chip, Feld, FensterFertig, Hinweis, Karte, Kennzeichen, Knopf, Leer, Rueckfrage, Schritte, Steckbrief, Zaehler, Zeile, Filter } from '../bausteine/index.tsx';
import { altBericht, amPlatz, auswerten, berichtszeile, imBereich, kuerzen, lagWoanders, sollDa, type AltesErgebnis, type Berichtsteil, type Berichtszeile } from '../kern/inventur.ts';
import { fachVon, platzText } from '../kern/regeln.ts';
import { oeffnen } from '../kern/schluessel.ts';
import { alsTabelle } from '../kern/tabelle.ts';
import { foto, stueck, symbolVon, useScan } from '../kiosk/gemeinsam.tsx';
import { absender, Inventurbericht } from './Druckblaetter.tsx';
import { datum, mehrzahl, passt, platzWahl, Tippt, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';
import { VerbrauchZaehlen } from './Verbrauch.tsx';

export function bereichName(r: Rahmen, b: string): string {
  const lager = r.v.lage.lager; const box = /^(?:box|B):(\d+)$/.exec(b);
  return b === 'alle' ? 'Alles' : box ? `Box „${r.v.lage.boxen.get(Number(box[1]))?.name ?? '?'}“` : platzText(b, lager) ?? lager.regale.find((x) => `R:${x.id}` === b)?.name ?? b;
}
export function Inventur({ r }: { r: Rahmen }) {
  const lauf = r.v.inventuren.find((x) => x.status === 'laeuft'); const [fertig, setFertig] = useState(''); const [verbrauch, setVerbrauch] = useState(r.ziel?.art === 'reiter' && r.ziel.id === 'Verbrauch'); const zuletzt = useRef(0); const selbst = useRef(0); if (lauf) zuletzt.current = lauf.id;
  const weg = !lauf && !!zuletzt.current && zuletzt.current !== selbst.current; // hat jemand anderes beendet, während hier noch gezählt wurde
  if (verbrauch) return <VerbrauchZaehlen r={r} zu={() => setVerbrauch(false)} />;
  return <>{lauf ? <Zaehlen key={lauf.id} r={r} lauf={lauf} selbst={(ja) => { selbst.current = ja ? lauf.id : 0; }} fertig={setFertig} /> : <Beginnen r={r} verbrauch={() => setVerbrauch(true)} weg={weg} fertig={fertig} zu={() => setFertig('')} />}</>;
}
function Beginnen({ r, verbrauch, weg, fertig, zu }: { r: Rahmen; verbrauch: () => void; weg: boolean; fertig: string; zu: () => void }) {
  const { v } = r; const tun = useTun(r.sitzung); const [bereich, setBereich] = useState('alle'); const [wahl, setWahl] = useState<number | null>(null); const alte = v.inventuren.filter((x) => x.status !== 'laeuft').sort((a, b) => b.id - a.id); const a = alte.find((x) => x.id === wahl);
  const frueher = useOffen<AltesErgebnis>(alte, r.sitzung.schluessel); const alt = a && altBericht(frueher.get(a.zu)); // aus der bisherigen App
  const bericht = () => tun.los(async () => {
    const x = a!; const alt = altBericht(x.geheim && r.sitzung.schluessel ? await oeffnen<AltesErgebnis>(x.geheim, r.sitzung.schluessel, x.zu).catch(() => { throw new Error('Diese Inventur lässt sich nicht öffnen. Sie ist mit einem anderen Schlüssel verschlüsselt.'); }) : undefined); // hier geöffnet, falls die Anzeige noch nicht so weit ist
    const gemerkt = (await lesen<{ bericht: Berichtsteil[] | null }>(`inventurbericht?id=${x.id}`)).bericht; let hinweis = '';
    let zeilen: Berichtszeile[] = gemerkt?.map(berichtszeile) ?? alt ?? [];
    if (!gemerkt && !alt && x.gezaehlt?.length) { zeilen = x.gezaehlt.map((z) => { const g = v.gegenstaende.find((y) => y.id === z.id); return berichtszeile({ id: z.id, name: g?.name ?? `Nicht mehr in der Liste (Nummer ${z.id})`, code: g?.code ?? '', platz: g && plaetzeVon(g, v.lage).length ? orteText(plaetzeVon(g, v.lage), v.lage, 'und', 60) : '', ist: z.menge }); }); hinweis = 'Bei dieser Inventur wurde noch nicht festgehalten, wie viele es sein sollten. Der Platz ist der von heute.'; }
    if (!zeilen.length) hinweis = x.geheim && !r.sitzung.schluessel ? 'Die Einzelheiten sieht nur ein Zugang, der Namen sehen darf.' : 'Zu dieser Inventur sind keine Einzelheiten gespeichert.';
    await drucken(<Inventurbericht a={await absender(v, r.sitzung)} was={bereichName(r, x.bereich)} start={x.start} ende={x.ende} zahlen={zahlen(x).map(([k, w]) => [k, w])} zeilen={zeilen} hinweis={hinweis} />);
  });
  const zahlen = (x: Lauf): [string, string | number][] => (x.ergebnis ? [['Gezählt', mehrzahl(x.ergebnis.gezaehlt ?? 0, 'Gegenstand', 'Gegenstände')], ['Hat gestimmt', x.ergebnis.richtig ?? 0], ...(x.ergebnis.offen === undefined ? [['Hat gefehlt oder nicht gezählt', x.ergebnis.fehlt ?? 0] as [string, number]] : [['Hat gefehlt', x.ergebnis.fehlt ?? 0], ['Nicht gezählt', x.ergebnis.offen]] as [string, number][]), ...(x.ergebnis.woanders === undefined ? [] : [['Lag woanders', x.ergebnis.woanders] as [string, number]]), ['War ausgeliehen', stueck(x.ergebnis.verliehen ?? 0)]]
    : alt ? [['Geprüft', mehrzahl(alt.length, 'Teil', 'Teile')], ['Hat gestimmt', alt.filter((z) => z.ergebnis.startsWith('gefunden')).length], ['Hat gefehlt', alt.filter((z) => z.ergebnis.startsWith('nicht gefunden')).length], ['Lag woanders', alt.filter((z) => z.fund).length]] : []);
  const los = () => tun.los(async () => { await tun.senden('POST eintraege', { art: 'inventur', inhalt: { bereich, status: 'laeuft', start: uhrzeit() } }); });
  return <VSeite r={r} tun={tun} titel="Inventur" text="Stimmt der Bestand noch? Einmal im Jahr zählen reicht meistens." oben={<Knopf aus={!v.da} onClick={verbrauch}>Verbrauch zählen</Knopf>} fenster={fertig && <FensterFertig titel="Inventur abgeschlossen" text={fertig} zu={zu} />}>
    {weg && <Hinweis art="achtung">Jemand anderes hat die Inventur gerade abgeschlossen oder verworfen. Was ihr in den letzten Sekunden gezählt habt, ist vielleicht nicht mehr dabei.</Hinweis>}
    <Karte><h2>Neue Inventur</h2><div class="reihe"><Auswahl name="Was wollt ihr zählen?" wert={bereich} setzen={setBereich} wahl={[{ wert: 'alle', name: 'Alles' }, ...v.lage.lager.regale.map((x) => ({ wert: `R:${x.id}`, name: x.name, gruppe: 'Ganzes Regal' })), ...v.lage.lager.regale.flatMap((x) => Array.from({ length: x.ebenen }, (_, i) => ({ wert: `R:${x.id}:${i + 1}`, name: `${x.name} · Ebene ${i + 1}`, gruppe: `${x.name}, nur eine Ebene` }))), ...v.lage.lager.orte.map((x) => ({ wert: `O:${x.id}`, name: x.name, gruppe: 'Sonstige Orte' })), ...v.boxen.map((b) => ({ wert: `B:${b.id}`, name: b.name, gruppe: 'Eine Box' }))]} /><Knopf art="tat" aus={tun.laeuft || !v.da} onClick={los}>Inventur beginnen</Knopf></div></Karte>
    {alte.length ? <div class="spalten"><div class="liste">{alte.map((x) => <Zeile key={x.id} symbol="ok" titel={`${bereichName(r, x.bereich)}, ${datum(x.ende ?? x.start ?? x.erstellt_am)}`} text={x.ergebnis?.gezaehlt !== undefined ? `${x.ergebnis.richtig ?? 0} von ${x.ergebnis.gezaehlt} haben gestimmt` : undefined} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} />)}</div>
      {a ? <Detail zu={() => setWahl(null)}><h2>{bereichName(r, a.bereich)}</h2><Steckbrief zeilen={[['Begonnen', datum(a.start)], ['Abgeschlossen', datum(a.ende)], ...zahlen(a)]} /><div class="reihe unten"><Knopf dehnen symbol="druck" aus={tun.laeuft} onClick={bericht}>Bericht drucken</Knopf></div></Detail> : <Tippt was="eine Inventur" />}</div> : <Leer symbol="ok" titel="Noch keine Inventur"><p>Mit dem Scanner geht es am schnellsten.</p></Leer>}
  </VSeite>;
}
const Liste = ({ r, dinge }: { r: Rahmen; dinge: VGegenstand[] }) => <div class="blatt"><h1>Zählliste</h1><p>Stand {datum(new Date().toISOString())}. Ausgeliehenes ist schon abgezogen.</p><table><thead><tr><th>Platz</th><th>Box</th><th>Gegenstand</th><th>Barcode</th><th>Soll</th><th>Gezählt</th></tr></thead><tbody>{dinge.map((g) => <tr key={g.id}><td>{plaetzeVon(g, r.v.lage).length ? orteText(plaetzeVon(g, r.v.lage), r.v.lage, 'und', 60) : ''}</td><td>{g.box && r.v.lage.boxen.get(g.box)?.name}</td><td>{g.name}</td><td>{g.code}</td><td>{sollDa(g)}</td><td>______</td></tr>)}</tbody></table></div>;

/** platz: wo es lag. Fehlt, wenn niemand einen Platz gescannt hat */
type Zahl = { menge: number; vorher: number | null; platz?: string };
type Paket = { zahlen: [number, Zahl][]; kisten: [number, string][] };
function Zaehlen({ r, lauf, selbst, fertig }: { r: Rahmen; lauf: Lauf; selbst: (ja: boolean) => void; fertig: (t: string) => void }) {
  const { v } = r; const tun = useTun(r.sitzung); const [eigen, setEigen] = useState(new Map<number, Zahl>()); const [anders, setAnders] = useState<{ id: number; ihr: number; menge: number | null }[]>([]);
  const da = new Map((lauf.gezaehlt ?? []).map((x) => [x.id, x.menge])); const m = new Map([...da, ...[...eigen].map(([id, x]) => [id, x.menge] as const)]); const [eigeneKisten, setEigeneKisten] = useState(new Map<number, string>()); const schmutzig = eigen.size > 0 || eigeneKisten.size > 0; // was andere zählen, kommt laufend dazu; eigen ist noch nicht gespeichert
  const [suche, setSuche] = useState(''); const [nurOffen, setNurOffen] = useState(true); const [pruefen, setPruefen] = useState(false); const [korrigieren, setKorrigieren] = useState<Set<number>>(new Set()); const [frage, setFrage] = useState(false); const [zuletzt, setZuletzt] = useState(''); const [hier, setHier] = useState(''); const [umraeumen, setUmraeumen] = useState<Set<string>>(new Set()); const [sicher, setSicher] = useState(false);
  const fund = new Map([...(lauf.gezaehlt ?? []).flatMap((x) => (x.platz ? [[x.id, x.platz] as const] : [])), ...[...eigen].flatMap(([id, x]) => (x.platz ? [[id, x.platz] as const] : []))]); const kisten = new Map([...(lauf.boxen ?? []).map((x) => [x.id, x.platz] as const), ...eigeneKisten]);
  const jedes = v.gegenstaende.filter((g) => g.status !== 'ausgemustert').map((g) => ({ ...g, soll: plaetzeVon(g, v.lage), wo: plaetzeVon(g, v.lage)[0] ?? 'zzz' })).sort((a, b) => a.wo.localeCompare(b.wo, 'de', { numeric: true }) || (a.box ?? 0) - (b.box ?? 0));
  const dinge = jedes.filter((g) => (imBereich(lauf.bereich, null, g.box) || g.soll.some((p) => imBereich(lauf.bereich, p, g.box)))); const e = auswerten(dinge, m); const drin = new Set(dinge.map((g) => g.id));
  const fremd = jedes.filter((g) => !drin.has(g.id) && m.has(g.id)); // lag hier, gehört aber nicht in diesen Bereich
  const hierher = (g: (typeof jedes)[number], p = hier) => amPlatz(g.soll, p) || (g.box !== null && kisten.get(g.box) === p);
  const name = (p: string | null) => (p && platzText(p, v.lage.lager)) || 'kein Platz eingetragen';
  const woanders = lagWoanders([...dinge, ...fremd], fund, kisten); const falscheKisten = v.boxen.filter((b) => kisten.has(b.id) && !amPlatz(b.platz ? [b.platz] : [], kisten.get(b.id)!));
  const unterwegs = useRef<Paket | null>(null); // blieb die Antwort aus, geht erst genau dasselbe noch einmal los. So zählt es nur einmal
  const sichern = async () => {
    const { zahlen: l, kisten: k } = (unterwegs.current ??= { zahlen: [...eigen], kisten: [...eigeneKisten] });
    if (l.length || k.length) {
      let a: { anders: { id: number; menge: number | null }[] };
      try { a = await tun.senden('POST zaehlen', { inventur: lauf.id, gezaehlt: l.map(([id, x]) => ({ id, ...x })), ...(k.length ? { boxen: k.map(([id, platz]) => ({ id, platz })) } : {}) }); } catch (e) { if (!(e instanceof KeineVerbindung)) unterwegs.current = null; throw e; }
      const strittig = new Map(a.anders.map((x) => [x.id, x.menge]));
      setEigen((alt) => { const neu = new Map(alt); for (const [id, x] of l) { const jetzt = neu.get(id); if (strittig.has(id) || (jetzt?.menge === x.menge && jetzt.platz === x.platz)) neu.delete(id); else if (jetzt) neu.set(id, { ...jetzt, vorher: x.menge }); } return neu; });
      setEigeneKisten((alt) => new Map([...alt].filter(([id, p]) => !k.some(([i, q]) => i === id && q === p))));
      if (a.anders.length) setAnders((alt) => [...alt.filter((x) => !strittig.has(x.id)), ...l.filter(([id]) => strittig.has(id)).map(([id, x]) => ({ id, ihr: x.menge, menge: strittig.get(id)! }))]);
    }
    unterwegs.current = null;
  };
  const aktuell = useRef(sichern); aktuell.current = sichern; const frei = useRef(true); frei.current = !tun.laeuft;
  useEffect(() => { if (!schmutzig) return; const u = setTimeout(() => { if (frei.current) void tun.los(() => aktuell.current()); }, 2500); return () => clearTimeout(u); }, [eigen, eigeneKisten, tun.laeuft]); // von selbst speichern, sobald kurz Ruhe ist
  useEffect(() => () => { if (frei.current) void aktuell.current().catch(() => {}); }, []); // auch beim Wechsel auf eine andere Seite
  const setzenAlle = (l: [number, number][]) => { setEigen((alt) => { const neu = new Map(alt); for (const [id, menge] of l) neu.set(id, { menge, vorher: alt.has(id) ? alt.get(id)!.vorher : da.get(id) ?? null, ...(hier ? { platz: hier } : alt.get(id)?.platz ? { platz: alt.get(id)!.platz } : {}) }); return neu; }); setAnders((x) => x.filter((y) => !l.some(([id]) => id === y.id))); };
  const setzen = (id: number, n: number) => setzenAlle([[id, n]]);
  const alleRichtig = (l: typeof dinge) => setzenAlle(l.filter((g) => !m.has(g.id)).map((g) => [g.id, sollDa(g)]));
  useScan((f, code) => {
    if (f?.art === 'platz') { if (!/^B:|^box:|^alle$/.test(lauf.bereich) && !imBereich(lauf.bereich, f.platz, null)) return tun.setFehler(`„${name(f.platz)}“ gehört nicht zu dieser Inventur.`); return hierZaehlen(f.platz); }
    if (f?.art === 'box' && hier) { const richtig = amPlatz(f.box.platz ? [f.box.platz] : [], hier); setEigeneKisten((alt) => new Map(alt).set(f.box.id, hier)); tun.setFehler(''); setNurOffen(false); setSuche(f.box.name); return setZuletzt(`Box „${f.box.name}“ steht hier${richtig ? '' : `, eingetragen ist: ${name(f.box.platz)}`}. Zählt jetzt den Inhalt.`); }
    if (f?.art === 'box') { const l = dinge.filter((g) => g.box === f.box.id); if (!l.length) return tun.setFehler('Diese Box gehört nicht zu diesem Bereich oder ist leer.'); tun.setFehler(''); setNurOffen(false); setSuche(f.box.name); return setZuletzt(`Box „${f.box.name}“: Zählt jetzt den Inhalt.`); }
    if (f?.art !== 'gegenstand') return tun.setFehler(f ? 'Scannt bitte einen Platz, eine Box oder einen Gegenstand.' : `Den Barcode „${code.slice(0, 30)}“ kennt die App nicht.`);
    const g = (hier ? jedes : dinge).find((x) => x.id === f.gegenstand.id); if (!g) return tun.setFehler(f.gegenstand.status === 'ausgemustert' ? `„${f.gegenstand.name}“ ist ausgemustert.` : `„${f.gegenstand.name}“ gehört eigentlich woandershin: ${woLiegt(f.gegenstand, v.lage, 'und')}. Soll die App sich merken, dass es hier liegt? Dann scannt zuerst den Platz.`);
    tun.setFehler(''); const n = (m.get(g.id) ?? 0) + 1; setzen(g.id, n); if (hier && !hierher(g)) return setZuletzt(`${g.name}: liegt hier, eingetragen ist: ${woLiegt(g, v.lage, 'und')}. Beim Prüfen könnt ihr den Platz übernehmen.`); setZuletzt(`${g.name}: ${n} gezählt${n < sollDa(g) ? `, ${sollDa(g)} sollten es sein` : ''}.`);
  });
  const hierZaehlen = (p: string) => { tun.setFehler(''); setHier(p); setSuche(''); setZuletzt(p ? `Ihr zählt jetzt hier: ${name(p)}. Alles, was ihr zählt, merkt sich die App mit diesem Platz.` : ''); };
  // Wie es war, bevor Anzahl und Platz angepasst werden. Bleibt die Antwort aus, geht der zweite Versuch mit demselben Bericht los
  const bild = useRef<{ ergebnis: object; bericht: Berichtsteil[] } | null>(null);
  const festhalten = () => {
    const falsch = new Set(woanders.map((g) => g.id)); const wo = (g: (typeof jedes)[number]) => [g.box && `Box „${v.lage.boxen.get(g.box)?.name ?? '?'}“`, g.soll.length && orteText(g.soll, v.lage, 'und', 60)].filter(Boolean).join(', ').slice(0, 300);
    const teil = (g: (typeof jedes)[number]): Berichtsteil => ({ id: g.id, name: g.name, ...(g.code ? { code: g.code } : {}), ...(wo(g) ? { platz: wo(g) } : {}), ...(falsch.has(g.id) ? { fund: name(fund.get(g.id)!) } : {}), ...(drin.has(g.id) ? { soll: sollDa(g) } : {}), ...(m.has(g.id) ? { ist: m.get(g.id)! } : {}), ...(g.ausgeliehen ? { weg: g.ausgeliehen } : {}) });
    return { ergebnis: { gezaehlt: e.gezaehlt, richtig: e.richtig, woanders: woanders.length + falscheKisten.length, verliehen: e.verliehen, fehlt: e.abweichungen.filter((x) => x.ist < x.soll).length, offen: e.offen.length },
      bericht: kuerzen([...falscheKisten.map((b): Berichtsteil => ({ art: 'box', id: b.id, name: `Box „${b.name}“`.slice(0, 120), code: b.code, ...(b.platz ? { platz: name(b.platz) } : {}), fund: name(kisten.get(b.id)!) })), ...[...dinge, ...fremd].map(teil)]) };
  };
  const abschliessen = () => tun.los(async () => {
    setSicher(false); bild.current ??= festhalten(); const { gezaehlt, richtig } = e;
    for (const x of e.abweichungen.filter((y) => korrigieren.has(y.id))) { const g = v.gegenstaende.find((y) => y.id === x.id)!; await tun.senden(`PUT gegenstaende/${g.id}`, { gesamtzahl: x.ist + g.ausgeliehen, gezaehlt: true, fassung: g.fassung }); }
    for (const b of falscheKisten.filter((x) => umraeumen.has(`b${x.id}`))) await tun.senden('POST umraeumen', { platz: kisten.get(b.id)!, boxen: [b.id] });
    for (const g of woanders.filter((x) => umraeumen.has(`g${x.id}`))) { const p = fund.get(g.id)!; await tun.senden('POST umraeumen', { platz: p, gegenstaende: [g.id], ...(!g.box && fachVon(g.platz) && fachVon(p) ? { wie: 'dazu' } : {}) }); }
    selbst(true);
    await tun.senden(`PUT eintraege/${lauf.id}`, { art: 'inventur', fassung: lauf.fassung, inhalt: { status: 'abgeschlossen', ende: uhrzeit(), ...bild.current } }).catch((x: Error) => { selbst(false); throw x; }); fertig(`${mehrzahl(gezaehlt, 'Gegenstand', 'Gegenstände')} gezählt, ${richtig} haben gestimmt. Den Bericht könnt ihr hier jederzeit drucken.`);
  });
  const orte = platzWahl(v).filter((p) => /^B:|^box:|^alle$/.test(lauf.bereich) || imBereich(lauf.bereich, p.wert, null));
  const zumPruefen = () => tun.los(async () => { if (schmutzig) await sichern(); setPruefen(true); });
  const verwerfen = () => { setFrage(false); selbst(true); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'inventur', id: lauf.id, fassung: lauf.fassung }).catch((x: Error) => { selbst(false); throw x; }); }); };
  const tabelle = () => speichern(dateiname('Inventur', 'csv'), alsTabelle(['Platz', 'Box', 'Gegenstand', 'Barcode', 'Gesamt', 'Ausgeliehen', 'Soll', 'Gezählt'], dinge.map((g) => [g.wo === 'zzz' ? '' : orteText(plaetzeVon(g, v.lage), v.lage, 'und', 60), g.box ? v.lage.boxen.get(g.box)?.name : '', g.name, g.code, g.gesamtzahl, g.ausgeliehen, sollDa(g), m.get(g.id)])));
  const vorrat = !hier ? [...dinge, ...fremd] : suche.trim() ? jedes : [...dinge, ...fremd].filter((g) => hierher(g) || fund.get(g.id) === hier); const nochOffen = vorrat.filter((g) => !m.has(g.id)).length;
  const zeigen = vorrat.filter((g) => (!nurOffen || !m.has(g.id)) && passt(suche, g.name, g.code, g.box && v.lage.boxen.get(g.box)?.name)); const kopf = { r, tun, titel: `Inventur: ${bereichName(r, lauf.bereich)}`, text: `Begonnen am ${datum(lauf.start)}. ${schmutzig ? 'Wird gleich gespeichert …' : 'Alles gespeichert. Ihr könnt jederzeit später weiterzählen.'}` };
  const widerspruch = anders.map((x) => <Hinweis key={x.id} art="achtung"><b>{dinge.find((g) => g.id === x.id)?.name ?? 'Etwas'}</b>: Ihr habt {x.ihr} gezählt, jemand anderes {x.menge ?? 'nichts'}. Jetzt steht {x.menge ?? 'nichts'} da. Zählt bitte noch einmal nach.</Hinweis>);
  const schritte = <Schritte aktiv={pruefen ? 2 : 1} namen={['Zählen', 'Prüfen', 'Fertig']} />;
  const an = (menge: Set<string>, k: string) => { const y = new Set(menge); if (!y.delete(k)) y.add(k); return y; }; const versetzt = [...falscheKisten.filter((b) => umraeumen.has(`b${b.id}`)), ...woanders.filter((g) => umraeumen.has(`g${g.id}`))];
  const lagHier = (k: string, titel: string, f: string, soll: string, symbol: 'box' | 'teil') => <Zeile key={k} symbol={symbol} titel={titel} text={`gefunden: ${name(f)} · eingetragen: ${soll}`} rechts={<Chip an={umraeumen.has(k)} onClick={() => setUmraeumen((x) => an(x, k))}>Platz übernehmen</Chip>} />;
  if (pruefen) return <VSeite {...kopf} fenster={sicher && <Rueckfrage titel={versetzt.length === 1 ? 'Neuen Platz übernehmen?' : 'Neue Plätze übernehmen?'} text={`${mehrzahl(versetzt.length, 'Teil bekommt', 'Teile bekommen')} den Platz, an dem ihr es gefunden habt: ${versetzt.slice(0, 5).map((x) => `„${x.name}“`).join(', ')}${versetzt.length > 5 ? ' und weitere' : ''}. Danach ist die Inventur abgeschlossen.`} ok="Übernehmen und abschließen" nein="Weiter prüfen" zu={() => setSicher(false)} ja={abschliessen} />}>{schritte}{widerspruch}<Steckbrief zeilen={[['Gezählt', `${e.gezaehlt} von ${dinge.length} Gegenständen`], ['Hat gestimmt', e.richtig], ...(fund.size || kisten.size ? [['Lag woanders', woanders.length + falscheKisten.length] as [string, number]] : []), ['Gerade ausgeliehen', stueck(e.verliehen)]]} />
    <div class="spalten"><Karte><h2>{woanders.length + falscheKisten.length ? 'Was nicht gestimmt hat' : 'Andere Anzahl als erwartet'}</h2><div class="liste">{falscheKisten.map((b) => lagHier(`b${b.id}`, `Box „${b.name}“`, kisten.get(b.id)!, name(b.platz), 'box'))}{woanders.map((g) => lagHier(`g${g.id}`, g.name, fund.get(g.id)!, `${g.box ? `Box „${v.lage.boxen.get(g.box)?.name}“, ` : ''}${woLiegt(g, v.lage, 'und')}`, 'teil'))}{e.abweichungen.map((x) => <Zeile key={x.id} symbol="teil" titel={x.name} text={`${x.ist} gezählt, ${x.soll} erwartet`} rechts={<Chip an={korrigieren.has(x.id)} onClick={() => setKorrigieren((k) => { const y = new Set(k); if (!y.delete(x.id)) y.add(x.id); return y; })}>Anzahl anpassen</Chip>} />)}{!e.abweichungen.length && !woanders.length && !falscheKisten.length && <p class="leise">Alles Gezählte stimmt.</p>}</div></Karte>
      <Karte><h2>Nicht gezählt</h2><div class="liste">{e.offen.slice(0, 200).map((g) => <Zeile key={g.id} symbol="teil" titel={g.name} text={[g.platz && woLiegt({ box: null, platz: g.platz, auch: dinge.find((x) => x.id === g.id)?.auch }, v.lage, 'und'), `${sollDa(g)} erwartet`].filter(Boolean).join(' · ')} />)}{!e.offen.length && <p class="leise">Ihr habt alles gezählt.</p>}</div></Karte></div>
    <Hinweis>Geändert wird nur, was ihr antippt. Was fehlt, bleibt in der Liste, bis ihr es selbst ausmustert.</Hinweis>
    <div class="reihe"><Knopf symbol="zurueck" aus={tun.laeuft} onClick={() => { bild.current = null; setPruefen(false); }}>Weiter zählen</Knopf><span class="dehnen" /><Knopf onClick={tabelle}>Tabelle speichern</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={() => (versetzt.length ? setSicher(true) : void abschliessen())}>Inventur abschließen</Knopf></div></VSeite>;
  return <VSeite {...kopf} oben={<><Knopf aus={tun.laeuft} onClick={() => setFrage(true)}>Verwerfen</Knopf><Knopf onClick={() => void drucken(<Liste r={r} dinge={dinge} />)}>Zählliste drucken</Knopf><Knopf art="tat" aus={!m.size || tun.laeuft} onClick={zumPruefen}>Weiter</Knopf></>} fenster={frage && <Rueckfrage titel="Inventur verwerfen?" text="Alles bisher Gezählte ist dann weg. Am Bestand ändert sich nichts." ok="Verwerfen" nein="Weiter zählen" gefahr zu={() => setFrage(false)} ja={verwerfen} />}>{schritte}
    {widerspruch}{zuletzt && <Hinweis art="gut">{zuletzt}</Hinweis>}
    <div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Suchen oder scannen" wert={suche} setzen={setSuche} /><Filter><Chip an={nurOffen} onClick={() => setNurOffen(true)}>Noch offen {nochOffen}</Chip><Chip an={!nurOffen} onClick={() => setNurOffen(false)}>Alle {vorrat.length}</Chip></Filter><Auswahl name="Wo zählt ihr gerade?" ohneTitel leer="Platz nicht prüfen" wert={hier} setzen={hierZaehlen} wahl={orte} /></div>
    <div class="liste">{zeigen.slice(0, 200).map((g) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={[platzText(g.wo, v.lage.lager), g.box && v.lage.boxen.get(g.box)?.name, g.ausgeliehen && `${g.ausgeliehen} ausgeliehen`].filter(Boolean).join(' · ')} rechts={<>{fund.has(g.id) && !hierher(g, fund.get(g.id)) ? <Kennzeichen art="achtung">lag woanders</Kennzeichen> : hier && !hierher(g) ? <Kennzeichen>gehört woandershin</Kennzeichen> : !drin.has(g.id) && !hier ? null : m.has(g.id) ? (m.get(g.id) === sollDa(g) ? <Kennzeichen art="gut">stimmt</Kennzeichen> : <Kennzeichen art="achtung">{sollDa(g)} erwartet</Kennzeichen>) : <Knopf onClick={() => setzen(g.id, sollDa(g))}>{sollDa(g)} da, stimmt</Knopf>}<Zaehler was={g.name} wert={m.get(g.id) ?? 0} bis={99999} setzen={(n) => setzen(g.id, n)} /></>} />)}
      {zeigen.length > 200 && <p class="leise">{zeigen.length - 200} weitere, sucht nach Name oder Box.</p>}{!zeigen.length && <p class="leise">{nurOffen && !suche ? 'Alles gezählt! Weiter geht es oben rechts.' : 'Dazu passt nichts.'}</p>}</div>
    {(!!suche.trim() || !!hier) && zeigen.some((g) => !m.has(g.id) && (!hier || hierher(g))) && <div class="reihe"><Knopf onClick={() => alleRichtig(zeigen.filter((g) => !hier || hierher(g)))}>Alle hier Gezeigten stimmen</Knopf></div>}
  </VSeite>;
}
