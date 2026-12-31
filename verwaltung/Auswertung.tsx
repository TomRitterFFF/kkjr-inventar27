/* Statistik, Listen zum Drucken und Mittelgeber */
import { useEffect, useState } from 'preact/hooks';
import { orteText, plaetzeVon, woLiegt } from '../abgleich/bestand.ts';
import { lesen } from '../abgleich/server.ts';
import { useOffen, type Mittelgeber, type VGegenstand } from '../abgleich/verwaltung.ts';
import { dateiname, drucken, speichern } from '../bausteine/drucken.ts';
import { Balken, Chip, Feld, Fenster, Hinweis, Karte, Kennzeichen, Knopf, Leer, Reiter, Rueckfrage, Steckbrief, Zahl, Zeile } from '../bausteine/index.tsx';
import { dosenKurz, istDose, zusammen } from '../kern/farben.ts';
import { bestellnummer, dosenLaden, linieKurz, MARKEN, type Dose } from '../kern/medien.ts';
import { gleich } from '../kern/zusammen.ts';
import { alsTabelle, type Zelle } from '../kern/tabelle.ts';
import { mindestVorschlag, type Verbrauch } from '../kern/vorrat.ts';
import { tag } from '../kiosk/gemeinsam.tsx';
import { Auffuellen } from './Auffuellen.tsx';
import { absender, bezahltVon, gruppe, Inventarblatt, type Akte } from './Druckblaetter.tsx';
import { datum, euro, mehrzahl, nachkaufen, nameVon, pruefungen, Tippt, useGemeinsam, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

type Teil = { r: Rahmen; oben: preact.ComponentChildren };
export function Auswertung({ r }: { r: Rahmen }) {
  const [reiter, setReiter] = useState(r.ziel?.art === 'reiter' ? String(r.ziel.id) : 'Statistik'); const oben = <Reiter namen={['Statistik', 'Nachkaufen', 'Listen', 'Mittelgeber']} aktiv={reiter} wahl={setReiter} />;
  return reiter === 'Nachkaufen' ? <Nachkaufen r={r} oben={oben} /> : reiter === 'Listen' ? <Listen r={r} oben={oben} /> : reiter === 'Mittelgeber' ? <Geber r={r} oben={oben} /> : <Statistik r={r} oben={oben} />;
}
interface Zahlen { zahlen: Record<'ausleihen' | 'stueck' | 'rueckgaben' | 'schaeden' | 'verbraucht', number>; monate: { monat: string; ausleihen: number }[]; beliebt: { id: number | null; name: string; ausleihen: number; stueck: number }[]; nie: { id: number; name: string }[] }
const monat = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
/** Alle Monate des Zeitraums, höchstens die letzten zwölf. Ein Monat ohne Ausleihe zählt 0 und fehlt nicht einfach */
function alleMonate(von: string, bis: string, da: Zahlen['monate']): [string, number][] {
  const l: [string, number][] = []; let [j, m] = bis.split('-').map(Number) as [number, number];
  while (l.length < 12) { const k = `${j}-${String(m).padStart(2, '0')}`; if (k < von.slice(0, 7)) break; l.unshift([monat(k), da.find((x) => x.monat === k)?.ausleihen ?? 0]); if (!--m) { m = 12; j--; } }
  return l;
}
function Statistik({ r, oben }: Teil) {
  const jahr = tag(0).slice(0, 4); const [von, setVon] = useState(`${jahr}-01-01`); const [bis, setBis] = useState(tag(0)); const [d, setD] = useState<Zahlen | null>(null); const tun = useTun(r.sitzung);
  useEffect(() => { if (von && bis && von <= bis) void tun.los(async () => { setD(await lesen<Zahlen>(`statistik?von=${von}&bis=${bis}`)); }); }, [von, bis]);
  const zeit = (t: string, a: string, b: string) => <Chip key={t} an={von === a && bis === b} onClick={() => { setVon(a); setBis(b); }}>{t}</Chip>; const vorjahr = String(Number(jahr) - 1);
  const tabelle = () => speichern(dateiname('Statistik', 'csv'), alsTabelle(['Gegenstand', 'Wie oft ausgeliehen', 'Stück'], d!.beliebt.map((x) => [x.name, x.ausleihen, x.stueck])));
  return <VSeite r={r} tun={tun} titel="Auswertung" text="Für den Jahresbericht und um zu sehen, was gebraucht wird. Ohne Namen." oben={d && <><Knopf onClick={tabelle}>Tabelle speichern</Knopf><Knopf onClick={() => void drucken(<div class="blatt"><h1>Verleih vom {datum(von)} bis {datum(bis)}</h1><table><tbody>{([['Ausleihen', d.zahlen.ausleihen], ['Ausgeliehene Stück', d.zahlen.stueck], ['Rückgaben', d.zahlen.rueckgaben], ['Gemeldete Schäden', d.zahlen.schaeden], ['Verbraucht', d.zahlen.verbraucht]] as const).map(([k, n]) => <tr key={k}><th>{k}</th><td>{n}</td></tr>)}</tbody></table><h2>Ausleihen im Monat</h2><table><tbody>{d.monate.map((m) => <tr key={m.monat}><th>{monat(m.monat)}</th><td>{m.ausleihen}</td></tr>)}</tbody></table><h2>Am beliebtesten</h2><table><tbody>{d.beliebt.map((x) => <tr key={x.name}><th>{x.name}</th><td>{x.ausleihen}-mal, {x.stueck} Stück</td></tr>)}</tbody></table></div>)}>Drucken</Knopf></>}>{oben}
    <div class="reihe"><Feld name="Von" art="date" wert={von} setzen={setVon} /><Feld name="Bis" art="date" wert={bis} setzen={setBis} /><div class="umbruch">{zeit('Dieses Jahr', `${jahr}-01-01`, tag(0))}{zeit('Letztes Jahr', `${vorjahr}-01-01`, `${vorjahr}-12-31`)}{zeit('Letzte 30 Tage', tag(-30), tag(0))}</div></div>
    {d && <div class="liste"><div class="zahlen"><Zahl zahl={d.zahlen.ausleihen} text="Ausleihen" /><Zahl zahl={d.zahlen.stueck} text="Stück ausgeliehen" /><Zahl zahl={d.zahlen.schaeden} text="Schäden gemeldet" /><Zahl zahl={d.zahlen.verbraucht} text="Stück verbraucht" /></div>
      {d.monate.length ? <><Karte><h2>Ausleihen im Monat</h2><Balken zeilen={alleMonate(von, bis, d.monate)} /></Karte><Karte><h2>Am beliebtesten</h2><Balken zeilen={d.beliebt.slice(0, 10).map((x) => [x.name, x.ausleihen])} /></Karte></> : <Hinweis>In dieser Zeit wurde nichts ausgeliehen.</Hinweis>}
      {!!d.nie.length && <Karte><h2>In dieser Zeit nie ausgeliehen: {d.nie.length === 200 ? 'mehr als 200' : d.nie.length}</h2><p>{d.nie.slice(0, 40).map((x) => x.name).join(', ')}{d.nie.length > 40 && ' …'}</p></Karte>}</div>}
  </VSeite>;
}

const listeDrucken = (titel: string, kopf: string[], zeilen: Zelle[][]) => void drucken(<div class="blatt"><h1>{titel}</h1><p>Stand {datum(tag(0))}</p><table><thead><tr>{kopf.map((k) => <th key={k}>{k}</th>)}</tr></thead><tbody>{zeilen.map((z, i) => <tr key={i}>{z.map((x, j) => <td key={j}>{typeof x === 'number' ? x.toLocaleString('de-DE') : x}</td>)}</tr>)}</tbody></table></div>, `A4 ${kopf.length > 6 ? 'landscape' : 'portrait'}; margin: 12mm`);

/** Was unter dem Mindestbestand liegt. Bei Spraydosen mit Farb- und Artikelnummer, damit man sie gleich bestellen kann. Verschickt wird nichts */
function Nachkaufen({ r, oben }: Teil) {
  const tun = useTun(r.sitzung); const [auf, setAuf] = useState<VGegenstand[] | null>(null); const [verbrauch, setVerbrauch] = useState<Map<number, Verbrauch>>(new Map()); const [monate, setMonate] = useState(1); const [ansicht, setAnsicht] = useState<'liste' | 'vorschlag'>('liste');
  useEffect(() => { void tun.los(async () => { setVerbrauch(new Map((await lesen<{ verbrauch: Verbrauch[] }>('verbrauch')).verbrauch.map((x) => [x.id, x]))); }); }, []);
  const { v } = r; const liste = nachkaufen(v); const mitDosen = liste.some(istDose); const [tabelle, setTabelle] = useState<Dose[]>([]); const [ohne, setOhne] = useState(false);
  useEffect(() => { if (mitDosen) void dosenLaden().then(setTabelle, () => setOhne(true)); }, [mitDosen]);
  const marken = Object.keys(MARKEN);
  const zeilen = zusammen(liste).map((l) => {
    const g = l[0]!; const f = istDose(g) ? g.mehr.farbe ?? {} : null; const linie = f?.linie ? linieKurz(f.linie).replace(/^(Montana|Loop|Molotow)\s*/i, '') : ''; const marke = f ? MARKEN[f.marke ?? ''] ?? '' : '';
    return { l, g, f, weg: l.reduce((n, x) => n + (verbrauch.get(x.id)?.menge ?? 0), 0), marke, linie, gruppe: f ? [marke || 'Spraydosen ohne Marke', linie].filter(Boolean).join(' · ') : '', rang: f ? (marken.indexOf(f.marke ?? '') + 1 || 90) : 99, da: l.reduce((n, x) => n + x.gesamtzahl, 0), kaufen: l.reduce((n, x) => n + x.mehr.mindestbestand! - x.gesamtzahl, 0), ...(f ? bestellnummer(tabelle, f, g.code) : { ean: '', nummer: '' }) };
  }).sort((a, b) => a.rang - b.rang || a.gruppe.localeCompare(b.gruppe, 'de') || (a.f?.code ?? a.g.name).localeCompare(b.f?.code ?? b.g.name, 'de', { numeric: true }));
  const gruppen = [...new Set(zeilen.map((z) => z.gruppe))]; const summe = (l: typeof zeilen) => l.reduce((n, z) => n + z.kaufen, 0); const kopf = ['Was', 'Marke', 'Linie', 'Farbnummer', 'Artikelnummer', 'Strichcode', 'Verbraucht', 'Noch da', 'Nachkaufen'];
  const tab: Zelle[][] = zeilen.map((z) => [z.f ? dosenKurz(z.g) : z.g.name, z.marke, z.linie, z.f?.code, z.nummer, z.ean, z.weg, z.da, z.kaufen]);
  const vorschlaege = v.gegenstaende.filter((g) => g.mehr.verbrauch && g.status !== 'ausgemustert').flatMap((g) => { const x = verbrauch.get(g.id); const n = mindestVorschlag(x, monate, tag(0)); return n && n !== (g.mehr.mindestbestand ?? 0) ? [{ g, n, x: x! }] : []; }).sort((a, b) => b.x.menge - a.x.menge || a.g.name.localeCompare(b.g.name, 'de'));
  const nehmen = (l: typeof vorschlaege) => tun.los(async () => { for (const { g, n } of l) await tun.senden(`PUT gegenstaende/${g.id}`, { mehr: { mindestbestand: n }, fassung: g.fassung }); return l.length === 1 ? `Von „${l[0]!.g.name}“ sollen jetzt mindestens ${l[0]!.n} da sein.` : `${l.length} Mindestbestände sind übernommen.`; });
  return <VSeite r={r} tun={tun} fenster={auf && <Auffuellen r={r} dinge={auf} zu={(t) => { setAuf(null); if (t) tun.setGut(t); }} />} titel="Auswertung" text="Was unter dem Mindestbestand liegt. Nach dem Einkauf tippt ihr auf „Auffüllen“." oben={!!zeilen.length && ansicht === 'liste' && <><Knopf onClick={() => speichern(dateiname('Nachkaufen', 'csv'), alsTabelle(kopf, tab))}>Tabelle speichern</Knopf><Knopf art="tat" symbol="druck" onClick={() => listeDrucken('Nachkaufen', kopf, tab)}>Liste drucken</Knopf></>}>{oben}
    {ohne && <Hinweis art="achtung">Die Farbtabelle lässt sich gerade nicht laden. Deshalb fehlen Artikelnummern. Die Mengen stimmen.</Hinweis>}
    <div class="reihe"><Chip an={ansicht === 'liste'} onClick={() => setAnsicht('liste')}>Einkaufsliste {zeilen.length}</Chip><Chip an={ansicht === 'vorschlag'} onClick={() => setAnsicht('vorschlag')}>Vorschläge für den Mindestbestand {vorschlaege.length}</Chip></div>
    {ansicht === 'vorschlag' ? null : zeilen.length ? <Karte><h2>{mehrzahl(summe(zeilen), 'Stück', 'Stück')} nachkaufen</h2><div class="liste">{gruppen.map((k) => { const l = zeilen.filter((z) => z.gruppe === k); return <>{gruppen.length > 1 || k ? <h3>{k || 'Alles andere'}, {summe(l)} Stück</h3> : null}{l.map((z) => <Zeile key={z.g.id} symbol={z.f ? 'farbe' : 'teil'} farbe={z.f?.hex} titel={z.f ? [z.f.code, dosenKurz(z.g)].filter(Boolean).join(' ') : z.g.name} text={[`noch ${z.da} da`, z.weg > 0 && `zuletzt ${z.weg} verbraucht`, z.nummer ? `Artikelnummer ${z.nummer}` : z.ean && `Strichcode ${z.ean}`].filter(Boolean).join(' · ')} rechts={<><b>{z.kaufen} ×</b><Knopf aus={tun.laeuft} onClick={() => setAuf(z.l)}>Auffüllen</Knopf></>} />)}</>; })}</div></Karte>
      : <Leer symbol="ok" titel="Es ist genug da"><p>Hier steht, was unter den Mindestbestand fällt. Ihr legt ihn beim Bearbeiten eines Gegenstands fest.</p></Leer>}
    {ansicht === 'vorschlag' && <Karte><h2>So viel sollte mindestens da sein</h2><p class="leise">Berechnet aus dem, was in den letzten 180 Tagen bei Rückgaben und Inventuren als verbraucht gezählt wurde.</p><div class="liste">
      <div class="reihe"><span class="dehnen">Wie lange soll der Vorrat reichen?</span>{[1, 2, 3].map((n) => <Chip key={n} an={monate === n} onClick={() => setMonate(n)}>{n === 1 ? 'Einen Monat' : `${n} Monate`}</Chip>)}</div>
      {vorschlaege.map((x) => <Zeile key={x.g.id} symbol={istDose(x.g) ? 'farbe' : 'teil'} farbe={x.g.hex} titel={x.g.name} text={`${x.x.menge} verbraucht seit ${datum(x.x.seit)} · bisher ${x.g.mehr.mindestbestand ? `mindestens ${x.g.mehr.mindestbestand}` : 'kein Mindestbestand'}`} rechts={<><b>{x.n}</b><Knopf aus={tun.laeuft} onClick={() => void nehmen([x])}>Übernehmen</Knopf></>} />)}{!vorschlaege.length && <p class="leise">Gerade gibt es keinen Vorschlag. Dafür muss etwas mindestens zweimal verbraucht worden sein, oder der Mindestbestand passt schon.</p>}</div>
      {vorschlaege.length > 1 && <div class="reihe unten"><Knopf dehnen aus={tun.laeuft} onClick={() => void nehmen(vorschlaege)}>Alle {vorschlaege.length} übernehmen</Knopf></div>}</Karte>}
  </VSeite>;
}

function Listen({ r, oben }: Teil) {
  const { v } = r; const akten = useOffen<Akte>(v.mittelgeber, r.sitzung.schluessel); const allesDrucken = async () => drucken(<Inventarblatt a={await absender(v, r.sitzung)} gruppen={[...v.mittelgeber.map((m) => gruppe(v, m, akten.get(m.zu))), gruppe(v, undefined)].filter((g) => g.posten.length)} />, 'A4 landscape; margin: 12mm');
 const namen = useOffen<{ name?: string }>(v.ausleihen.map((a) => ({ zu: a.auftrag, geheim: a.geheim })), r.sitzung.schluessel); const mg = (id?: number) => v.mittelgeber.find((m) => m.id === id)?.name; const status = { verfuegbar: 'in Ordnung', defekt: 'defekt', ausgemustert: 'ausgemustert' };
  const listen: { titel: string; text: string; kopf: string[]; zeilen: Zelle[][]; datei: string; namen?: true; blatt?: () => Promise<void> }[] = [
    { titel: 'Inventarliste', text: 'Nach Mittelgebern, mit Summen und Feld zum Unterschreiben', datei: 'Inventarliste', blatt: allesDrucken, kopf: ['Gegenstand', 'Barcode', 'Anzahl', 'Box', 'Platz', 'Zustand', 'Gekauft', 'Preis je Stück', 'Mittelgeber'], zeilen: v.gegenstaende.map((g) => [g.name, g.code, g.gesamtzahl, g.box ? v.lage.boxen.get(g.box)?.name : '', orteText(plaetzeVon(g, v.lage), v.lage, 'und', 60), status[g.status], g.mehr.anschaffung && datum(g.mehr.anschaffung), g.mehr.preis, mg(g.mehr.foerderer_id)]) },
    { titel: 'Boxen mit Inhalt', text: 'Was in welche Box gehört', datei: 'Boxen', kopf: ['Box', 'Barcode', 'Platz', 'Gegenstand', 'Anzahl'], zeilen: v.boxen.flatMap((b) => { const i = v.gegenstaende.filter((g) => g.box === b.id); return i.length ? i.map((g): Zelle[] => [b.name, b.code, woLiegt({ box: b.id, platz: null }, v.lage), g.name, g.gesamtzahl]) : [[b.name, b.code, woLiegt({ box: b.id, platz: null }, v.lage), 'leer', 0]]; }) },
    { titel: 'Gerade ausgeliehen', text: 'Wer hat was? Mit Namen, also nicht liegen lassen', datei: 'Ausgeliehen', namen: true, kopf: ['Wer', 'Seit', 'Zurück am', 'Gegenstand', 'Anzahl'], zeilen: v.ausleihen.flatMap((a) => a.positionen.filter((p) => p.menge > p.menge_zurueck).map((p): Zelle[] => [nameVon(namen, a.auftrag, r.sitzung), datum(a.datum), a.rueckgabe_geplant ? datum(a.rueckgabe_geplant) : '', p.name, p.menge - p.menge_zurueck])) },
    { titel: 'Prüftermine', text: 'Was wann geprüft werden muss', datei: 'Prueftermine', kopf: ['Was', 'Prüfung', 'Fällig am'], zeilen: pruefungen(v).map(({ name, p }) => [name, p.bezeichnung, datum(p.faellig)]) },
    { titel: 'Defekt oder ausgemustert', text: 'Zum Reparieren oder Nachkaufen', datei: 'Defekt', kopf: ['Gegenstand', 'Barcode', 'Anzahl', 'Zustand'], zeilen: v.gegenstaende.filter((g) => g.status !== 'verfuegbar').map((g) => [g.name, g.code, g.gesamtzahl, status[g.status]]) },
  ];
  return <VSeite r={r} titel="Auswertung" text="Zum Ausdrucken oder für Excel und LibreOffice.">{oben}<div class="liste">{listen.map((l) => <Zeile key={l.titel} symbol="liste" titel={l.titel} text={`${l.text} · ${mehrzahl(l.zeilen.length, 'Zeile', 'Zeilen')}`} rechts={<><Knopf aus={!l.zeilen.length} onClick={() => speichern(dateiname(l.datei, 'csv'), alsTabelle(l.kopf, l.zeilen))}>Tabelle speichern</Knopf><Knopf aus={!l.zeilen.length} onClick={() => (l.blatt ? void l.blatt() : listeDrucken(l.titel, l.kopf, l.zeilen))}>Drucken</Knopf></>} />)}</div></VSeite>;
}

function Geber({ r, oben }: Teil) {
  const { v } = r; const tun = useTun(r.sitzung); const [wahl, setWahl] = useState<number | null>(null); const [offen, setOffen] = useState<Mittelgeber | 'neu' | null>(null); const [frage, setFrage] = useState(false); const m = v.mittelgeber.find((x) => x.id === wahl); const akten = useOffen<Akte>(v.mittelgeber, r.sitzung.schluessel); const akte = m && akten.get(m.zu);
  const dinge = (id: number) => v.gegenstaende.filter((g) => bezahltVon(g, v) === id); const wert = (id: number) => dinge(id).reduce((n, g) => n + (g.mehr.preis ?? 0) * g.gesamtzahl, 0); const hier = m ? dinge(m.id) : [];
  const loeschen = () => { setFrage(false); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'mittelgeber', id: m!.id, fassung: m!.fassung }); setWahl(null); return `„${m!.name}“ ist gelöscht.`; }); };
  const liste = async () => drucken(<Inventarblatt a={await absender(v, r.sitzung)} gruppen={[gruppe(v, m!, akte)]} />, 'A4 landscape; margin: 12mm');
  return <VSeite r={r} tun={tun} titel="Auswertung" text="Wer hat was bezahlt? Für Verwendungsnachweise und die Etiketten." oben={<Knopf art="tat" onClick={() => setOffen('neu')}>Neuer Mittelgeber</Knopf>} fenster={<>
    {offen && <GeberFenster r={r} m={offen === 'neu' ? null : offen} akte={offen === 'neu' ? undefined : akten.get(offen.zu)} zu={(id) => { setOffen(null); if (id) { setWahl(id); tun.setGut('Gespeichert.'); } }} />}
    {frage && m && <Rueckfrage titel={`„${m.name}“ löschen?`} text="Geht nur, wenn dem Mittelgeber nichts mehr zugeordnet ist." ok="Mittelgeber löschen" gefahr zu={() => setFrage(false)} ja={loeschen} />}</>}>{oben}
    {v.mittelgeber.length ? <div class="spalten"><div class="liste">{v.mittelgeber.map((x) => <Zeile key={x.id} symbol="info" titel={[x.name, x.jahr].filter(Boolean).join(', ')} text={x.zweckbindung_bis && `Zweckbindung bis ${datum(x.zweckbindung_bis)}`} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} rechts={<Kennzeichen>{mehrzahl(dinge(x.id).length, 'Gegenstand', 'Gegenstände')}</Kennzeichen>} />)}</div>
      {m ? <Karte><h2>{m.name}</h2><div class="liste"><Steckbrief zeilen={([['Jahr', m.jahr], ['Zweckbindung bis', m.zweckbindung_bis && datum(m.zweckbindung_bis)], ['Projekt', akte?.projekt], ['Aktenzeichen', akte?.aktenzeichen], ['Ansprechpartner/in', akte?.ansprechpartner], ['Wert zusammen', euro(wert(m.id))]] as [string, string | undefined][]).filter((z): z is [string, string] => !!z[1])} />{hier.map((g) => <Zeile key={g.id} symbol="teil" titel={g.name} text={[mehrzahl(g.gesamtzahl, 'Stück', 'Stück'), g.mehr.preis && euro(g.mehr.preis * g.gesamtzahl)].filter(Boolean).join(' · ')} onClick={() => r.wahl('gegenstaende', { art: 'gegenstand', id: g.id })} />)}</div>
        <div class="reihe unten"><Knopf dehnen onClick={() => setOffen(m)}>Bearbeiten</Knopf><Knopf dehnen aus={!hier.length} onClick={() => void liste()}>Liste drucken</Knopf><Knopf dehnen aus={!hier.length} onClick={() => speichern(dateiname('Mittelgeber', 'csv'), alsTabelle(['Gegenstand', 'Barcode', 'Anzahl', 'Gekauft', 'Preis je Stück', 'Zusammen'], hier.map((g) => [g.name, g.code, g.gesamtzahl, g.mehr.anschaffung && datum(g.mehr.anschaffung), g.mehr.preis, g.mehr.preis && g.mehr.preis * g.gesamtzahl])))}>Tabelle speichern</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage(true)}>Löschen</Knopf></div></Karte> : <Tippt was="einen Mittelgeber" />}</div> : <Leer symbol="info" titel="Noch keine Mittelgeber"><p>Legt an, wer etwas gefördert hat. Danach lässt er sich bei Boxen und Gegenständen auswählen.</p></Leer>}
  </VSeite>;
}
function GeberFenster({ r, m, akte, zu }: { r: Rahmen; m: Mittelgeber | null; akte?: Akte; zu: (id?: number) => void }) {
  const tun = useTun(r.sitzung); const form = (x: Mittelgeber | null | undefined, y?: Akte) => ({ name: x?.name ?? '', jahr: x?.jahr ?? '', bis: x?.zweckbindung_bis ?? '', akte: y ?? {} }); const jetzt = m && (r.v.mittelgeber.find((x) => x.id === m.id) ?? m);
  const gem = useGemeinsam({ fassung: m?.fassung ?? 0, form: form(m, akte) }, jetzt ? { fassung: jetzt.fassung, form: form(jetzt, akte) } : undefined, (k) => ({ name: 'Den Namen', jahr: 'Das Jahr', bis: '„Zweckbindung bis“', projekt: 'Das Projekt', aktenzeichen: 'Das Aktenzeichen', ansprechpartner: '„Ansprechpartner/in“' })[k.at(-1)!]); const { name, jahr, bis, akte: a } = gem.f; const lesbar = !!r.sitzung.schluessel && (!m?.geheim || !!akte);
  const los = () => tun.los(async () => { zu((await gem.sicher(() => tun.senden<{ id: number }>(m ? `PUT eintraege/${m.id}` : 'POST eintraege', { art: 'mittelgeber', inhalt: { name, jahr: jahr || null, zweckbindung_bis: bis || null }, ...(m ? { fassung: gem.fassung } : {}) }, lesbar && !gleich(a, gem.alt.akte) ? { inhalt: a } : undefined))).id); });
  const feld = (n: string, k: 'projekt' | 'aktenzeichen' | 'ansprechpartner') => <Feld name={n} wert={a[k] ?? ''} setzen={(t) => gem.setzen({ akte: { ...a, [k]: t } })} />;
  return <Fenster breit titel={m ? 'Mittelgeber bearbeiten' : 'Neuer Mittelgeber'} fuss={<><Knopf aus={tun.laeuft} onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={los}>Speichern</Knopf></>}><div class="felder">{tun.anzeige}{gem.anzeige}<div class="paar"><Feld name="Name" wert={name} setzen={(t) => gem.setzen({ name: t })} /><Feld name="Jahr" wert={jahr} setzen={(t) => gem.setzen({ jahr: t })} /><Feld name="Zweckbindung bis" art="date" wert={bis} setzen={(t) => gem.setzen({ bis: t })} />{lesbar && <>{feld('Projekt', 'projekt')}{feld('Aktenzeichen', 'aktenzeichen')}{feld('Ansprechpartner/in', 'ansprechpartner')}</>}</div></div></Fenster>;
}
