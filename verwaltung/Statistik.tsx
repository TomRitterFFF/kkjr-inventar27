/* Statistik für den Jahresbericht: Überblick, Gegenstände, Farben, Gruppen und Boxen, Zeiten. Gerechnet wird auf diesem Gerät, denn nur hier sind Namen lesbar */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { lesen } from '../abgleich/server.ts';
import { useOffen } from '../abgleich/verwaltung.ts';
import { dateiname, drucken, speichern } from '../bausteine/drucken.ts';
import { Balken, Chip, Farbtafel, Feld, Hinweis, Karte, Knopf, Leer, Zahl, Zeile, Filter } from '../bausteine/index.tsx';
import { auslastung, farbmonate, gruppen, nutzung, type NDing, type Rohdaten } from '../kern/nutzung.ts';
import { alsTabelle, type Zelle } from '../kern/tabelle.ts';
import { tag } from '../kiosk/gemeinsam.tsx';
import { absender, bezahltVon, Kopf } from './Druckblaetter.tsx';
import { datum, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

interface Zahlen { erste: string | null; zahlen: Record<'ausleihen' | 'stueck' | 'rueckgaben' | 'schaeden' | 'verbraucht', number>; nie: { id: number; name: string }[] }
const TAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const monat = (m: string, kurz = false) => new Date(`${m}-15T12:00:00`).toLocaleDateString('de-DE', kurz ? { month: 'short' } : { month: 'long', year: 'numeric' });
const dez = (n: number) => n.toLocaleString('de-DE');
const aufzaehlen = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l.at(-1)}` : l[0] ?? '');
const FELDER = { ausgeliehen: 'Ausgeliehen', verbraucht: 'Verbraucht', da: 'Im Bestand' } as const;
type Ansicht = 'Überblick' | 'Gegenstände' | 'Farben' | 'Gruppen und Boxen' | 'Zeiten';

export function Statistik({ r, oben }: { r: Rahmen; oben: preact.ComponentChildren }) {
  const { v, sitzung } = r; const heute = tag(0); const jahr = heute.slice(0, 4); const vorjahr = String(Number(jahr) - 1); const [von, setVon] = useState(`${jahr}-01-01`); const [bis, setBis] = useState(heute); const tun = useTun(sitzung);
  const [d, setD] = useState<{ von: string; bis: string; z: Zahlen; roh: Rohdaten; frueher: { zu: string; geheim: string }[] } | null>(null); const [ansicht, setAnsicht] = useState<Ansicht>('Überblick'); const [feld, setFeld] = useState<keyof typeof FELDER>('ausgeliehen'); const [mitNamen, setMitNamen] = useState(false); const k = sitzung.schluessel;
  useEffect(() => {
    if (!von || !bis || von > bis) return; let da = true;
    tun.setFehler(''); const q = `von=${von}&bis=${bis}`; // nicht über tun.los: Wer schnell weitertippt, will den letzten Zeitraum sehen
    void (async () => { const [z, roh, f] = await Promise.all([lesen<Zahlen>(`statistik?${q}`), lesen<Rohdaten>(`nutzung?${q}`), k ? lesen<{ namen: { zu: string; geheim: string }[] }>(`namen?vor=${von}`) : { namen: [] }]); if (da) setD({ von, bis, z, roh, frueher: f.namen }); })().catch((e: Error) => { if (da) tun.setFehler(e.message); });
    return () => { da = false; };
  }, [von, bis]);
  const dinge = useMemo(() => new Map(v.gegenstaende.map((g): [number, NDing] => [g.id, { gesamtzahl: g.gesamtzahl, verbrauch: g.mehr.verbrauch, box: g.box, mittelgeber: bezahltVon(g, v) }])), [v.gegenstaende, v.boxen]);
  const n = useMemo(() => d && nutzung(d.roh, dinge, d.von, d.bis, heute), [d, dinge]); const f = useMemo(() => d && farbmonate(d.roh, d.von, d.bis < heute ? d.bis : heute), [d]);
  const namen = useOffen<{ name?: string }>((d?.roh.ausleihen ?? []).filter((a) => a.zu && a.geheim).map((a) => ({ zu: a.zu!, geheim: a.geheim })), k); const frueher = useOffen<{ name?: string }>(d?.frueher ?? [], k);
  const wer = d && k ? gruppen(d.roh, new Map([...namen].map(([zu, x]) => [zu, x.name ?? ''])), [...frueher.values()].map((x) => x.name ?? ''), d.von, d.bis) : []; const neue = d?.frueher.length ? wer.filter((g) => g.neu) : [];
  const zeit = (t: string, a: string, b: string) => <Chip key={t} an={von === a && bis === b} onClick={() => { setVon(a); setBis(b); }}>{t}</Chip>;
  if (!d || !n || !f) return <VSeite r={r} reiter={oben} tun={tun} titel="Auswertung" text="Was wird gebraucht? Für den Jahresbericht."></VSeite>;

  const { z } = d; const voll = auslastung(n); const spitze = Math.max(...n.wochentage); const beste = TAGE.filter((_, i) => spitze && n.wochentage[i] === spitze); const farbig = Object.keys(d.roh.farben).length > 0 || f.dosen.length > 0; const familien = f.familien.filter((x) => x[feld].some(Boolean));
  const box = (id: number) => v.lage.boxen.get(id)?.name ?? 'Gelöschte Box'; const geber = (id: number) => (id ? v.mittelgeber.find((m) => m.id === id)?.name ?? 'Gelöschter Mittelgeber' : 'Ohne Mittelgeber');
  const ueberblick: [string, Zelle][] = [['Ausleihen', n.ausleihen], ['Ausgeliehene Stück', n.stueck], ['Ausleihtage zusammen', n.ausleihtage], ['Tage je Ausleihe im Schnitt', n.dauer], ['Pünktlich zurück', n.puenktlich === null ? 'keine Ausleihe mit Rückgabetag' : `${n.puenktlich} % von ${n.mitTermin}`], ['Rückgaben', z.zahlen.rueckgaben], ['Gemeldete Schäden', z.zahlen.schaeden], ['Verbraucht', z.zahlen.verbraucht]];
  const tafel = (x: keyof typeof FELDER) => f.familien.filter((y) => y[x].some(Boolean)).map((y): Zelle[] => [y.name, ...y[x].map((w) => w ?? '–')]);
  /** Alles als Tabellen: fürs Papier alle, als Datei die der gewählten Ansicht */
  const tabellen = (namenZeigen: boolean): { in: Ansicht; titel: string; kopf: string[]; zeilen: Zelle[][] }[] => [
    { in: 'Überblick', titel: 'Ausleihen im Monat', kopf: ['Monat', 'Ausleihen', 'Stück'], zeilen: n.monate.map((m) => [monat(m.monat), m.ausleihen, m.stueck]) },
    { in: 'Gegenstände', titel: 'Gegenstände', kopf: ['Gegenstand', 'Ausleihen', 'Stück', 'Ausleihtage', 'Tage im Schnitt', 'Auslastung in %'], zeilen: n.teile.filter((x) => x.ausleihen || x.tage).map((x) => [x.name, x.ausleihen, x.stueck, x.tage, x.dauer, x.auslastung ?? '–']) },
    { in: 'Gruppen und Boxen', titel: 'Gruppen', kopf: ['Gruppe', 'Ausleihen', 'Stück', 'Verschiedene Namen'], zeilen: wer.map((g, i) => [namenZeigen ? g.name : `Gruppe ${i + 1}`, g.ausleihen, g.stueck, g.personen]) },
    { in: 'Gruppen und Boxen', titel: 'Boxen', kopf: ['Box', 'Ausleihen', 'davon als ganze Box'], zeilen: n.boxen.map((b) => [box(b.id), b.ausleihen, b.ganz]) },
    { in: 'Gruppen und Boxen', titel: 'Packlisten', kopf: ['Packliste', 'Ausleihen'], zeilen: n.pakete.map((p) => [p.name, p.ausleihen]) },
    { in: 'Gruppen und Boxen', titel: 'Nach Mittelgeber', kopf: ['Mittelgeber', 'Ausleihen', 'Stück', 'Ausleihtage'], zeilen: n.geber.map((g) => [geber(g.id), g.ausleihen, g.stueck, g.tage]) },
    { in: 'Farben', titel: 'Spraydosen', kopf: ['Farbe', 'Ausgeliehen', 'Verbraucht'], zeilen: f.dosen.map((x) => [x.name, x.ausgeliehen, x.verbraucht]) },
    ...(['ausgeliehen', 'verbraucht', 'da'] as const).map((x) => ({ in: 'Farben' as const, titel: `Spraydosen je Monat: ${FELDER[x]}`, kopf: ['Farbe', ...f.monate.map((m) => `${m.slice(5)}/${m.slice(2, 4)}`)], zeilen: tafel(x) })),
    { in: 'Zeiten', titel: 'Abholtage', kopf: ['Wochentag', 'Ausleihen'], zeilen: TAGE.map((t, i) => [t, n.wochentage[i]!]) },
    { in: 'Zeiten', titel: 'Nie ausgeliehen', kopf: ['Gegenstand'], zeilen: z.nie.map((x) => [x.name]) },
  ];
  const tabelle = () => speichern(dateiname(`Statistik-${ansicht.replace(/ /g, '-')}`, 'csv'), [...(ansicht === 'Überblick' ? [alsTabelle(['Was', 'Zahl'], ueberblick)] : []), ...tabellen(true).filter((t) => t.in === ansicht && t.zeilen.length).map((t) => alsTabelle(t.kopf, t.zeilen))].map((t, i) => (i ? t.replace(/^\uFEFF/, '') : t)).join('\r\n'));
  const blatt = async () => { const a = await absender(v, sitzung); await drucken(<div class="blatt"><Kopf a={a} /><h1>Verleih vom {datum(d.von)} bis {datum(d.bis)}</h1><table class="angaben"><tbody>{ueberblick.map(([t, w]) => <tr key={t}><th>{t}</th><td>{typeof w === 'number' ? dez(w) : w}</td></tr>)}{k && <tr><th>Gruppen</th><td>{wer.length}{neue.length ? `, davon ${neue.length} zum ersten Mal` : ''}</td></tr>}</tbody></table>
    {tabellen(mitNamen).filter((t) => t.zeilen.length && t.kopf.length < 15).map((t) => <><h2>{t.titel}</h2><table class={t.kopf.length > 8 ? 'eng' : undefined}><thead><tr>{t.kopf.map((x, i) => <th key={x} class={i ? 'ziffer' : ''}>{x}</th>)}</tr></thead><tbody>{t.zeilen.map((x, i) => <tr key={i}>{x.map((w, j) => <td key={j} class={j ? 'ziffer' : ''}>{typeof w === 'number' ? dez(w) : w}</td>)}</tr>)}</tbody></table></>)}<p class="stand">Stand {datum(heute)}</p></div>); };
  const nichts = <Hinweis>In dieser Zeit wurde nichts ausgeliehen.</Hinweis>; const letzte = <T,>(l: T[]) => l.slice(-12);

  return <VSeite r={r} reiter={oben} tun={tun} titel="Auswertung" text="Was wird gebraucht? Für den Jahresbericht." oben={<><Knopf onClick={tabelle}>Tabelle speichern</Knopf><Knopf symbol="druck" onClick={() => void blatt()}>Bericht drucken</Knopf></>}>
    <div class="reihe zeitraum"><Feld name="Von" art="date" wert={von} setzen={setVon} /><Feld name="Bis" art="date" wert={bis} setzen={setBis} /><Filter>{zeit('Dieses Jahr', `${jahr}-01-01`, heute)}{zeit('Letztes Jahr', `${vorjahr}-01-01`, `${vorjahr}-12-31`)}{zeit('30 Tage', tag(-30), heute)}{z.erste && z.erste < `${jahr}-01-01` && zeit('Alles', z.erste, heute)}</Filter></div>
    <div class="umbruch">{(['Überblick', 'Gegenstände', ...(farbig ? ['Farben'] : []), 'Gruppen und Boxen', 'Zeiten'] as Ansicht[]).map((a) => <Chip key={a} an={ansicht === a} onClick={() => setAnsicht(a)}>{a}</Chip>)}</div>
    <div class="liste" key={ansicht}>
      {ansicht === 'Überblick' && <><div class="zahlen"><Zahl zahl={dez(n.ausleihen)} text="Ausleihen" /><Zahl zahl={dez(n.stueck)} text="Stück ausgeliehen" /><Zahl zahl={dez(n.dauer)} text="Tage je Ausleihe im Schnitt" /><Zahl zahl={n.puenktlich === null ? '–' : `${n.puenktlich} %`} text={n.mitTermin ? `pünktlich zurück, von ${n.mitTermin} mit Rückgabetag` : 'pünktlich, noch keine mit Rückgabetag'} />
        <Zahl zahl={dez(n.ausleihtage)} text="Ausleihtage zusammen" /><Zahl zahl={dez(z.zahlen.rueckgaben)} text="Rückgaben" /><Zahl zahl={dez(z.zahlen.schaeden)} text="Schäden gemeldet" /><Zahl zahl={dez(z.zahlen.verbraucht)} text="Stück verbraucht" /></div>
        {n.ausleihen ? <Karte><h2>Ausleihen im Monat</h2><Balken zeilen={letzte(n.monate).map((m) => [monat(m.monat), m.ausleihen])} />{n.monate.length > 12 && <p class="leise">Gezeigt werden die letzten zwölf Monate. Im Bericht stehen alle.</p>}</Karte> : nichts}</>}
      {ansicht === 'Gegenstände' && (n.teile.length ? <div class="paar"><Karte><h2>Am beliebtesten</h2><Balken zeilen={n.teile.filter((x) => x.ausleihen).slice(0, 10).map((x) => [x.name, x.ausleihen])} /><p class="leise">So oft wurde es ausgeliehen.</p></Karte>
        <Karte><h2>Am meisten unterwegs</h2>{voll.length ? <Balken einheit=" %" zeilen={voll.slice(0, 10).map((x) => [x.name, x.auslastung!])} /> : <p class="leise">Noch nichts zu zeigen.</p>}<p class="leise">Auslastung: 100 % heißt, alle Stück waren jeden Tag weg. Was oben steht, ist oft knapp. Verbrauchsmaterial zählt hier nicht mit.</p></Karte></div> : nichts)}
      {ansicht === 'Farben' && <><Karte><h2>Spraydosen nach Farbe und Monat</h2><div class="umbruch">{(Object.keys(FELDER) as (keyof typeof FELDER)[]).map((x) => <Chip key={x} an={feld === x} onClick={() => setFeld(x)}>{FELDER[x]}</Chip>)}</div>
          {familien.length ? <Farbtafel spalten={letzte(f.monate).map((m, i) => (i && !m.endsWith('-01') ? monat(m, true) : `${monat(m, true)} ${m.slice(2, 4)}`))} zeilen={familien.map((x) => ({ name: x.name, hex: x.hex, werte: letzte<number | null>(x[feld]) }))} summe={feld !== 'da'} /> : <p class="leise">{feld === 'da' ? 'Wie viel da ist, hält der Server einmal im Monat fest. Für diese Zeit gibt es noch nichts.' : feld === 'verbraucht' ? 'In dieser Zeit wurde keine Dose verbraucht.' : 'In dieser Zeit wurde keine Dose ausgeliehen.'}</p>}
          {feld === 'da' && !!familien.length && <p class="leise">Festgehalten wird einmal im Monat. Ein Strich heißt: Für diesen Monat gibt es keinen Stand.</p>}</Karte>
        {!!f.dosen.length && <div class="paar"><Karte><h2>Gefragte Farben</h2><div class="punkte">{f.dosen.slice(0, 8).map((x) => <Zeile key={x.schluessel} symbol="farbe" farbe={x.hex} titel={x.name} text={`${dez(x.ausgeliehen)} ausgeliehen, ${dez(x.verbraucht)} verbraucht`} />)}</div></Karte>
          <Karte><h2>Oft zusammen ausgeliehen</h2>{f.paare.length ? <div class="punkte">{f.paare.map((p) => <Zeile key={p.a.schluessel + p.b.schluessel} symbol="farbe" farbe={`linear-gradient(90deg, ${p.a.hex ?? '#ccc'} 50%, ${p.b.hex ?? '#ccc'} 50%)`} titel={`${p.a.name} und ${p.b.name}`} text={`${p.mal}-mal zusammen`} />)}</div> : <p class="leise">Noch keine zwei Farben wurden mehrmals zusammen ausgeliehen.</p>}</Karte></div>}</>}
      {ansicht === 'Gruppen und Boxen' && (n.ausleihen ? <><Karte><h2>Gruppen{k && wer.length ? `: ${wer.length}` : ''}</h2>{!k ? <p class="leise">Welche Gruppen ausleihen, sieht nur, wer einen Zugang mit Namen hat.</p> : <><Balken zeilen={wer.slice(0, 12).map((g) => [g.name, g.ausleihen])} />
          {!!neue.length && <p><b>Zum ersten Mal da:</b> {neue.slice(0, 12).map((g) => g.name).join(', ')}{neue.length > 12 && ` und ${neue.length - 12} mehr`}</p>}<p class="leise">Gelesen aus dem Namen: „Max – Jugendclub“ zählt zum Jugendclub. Diese Namen bleiben auf diesem Gerät.</p>
          <div class="reihe"><span class="dehnen">Im gedruckten Bericht</span><Chip an={!mitNamen} onClick={() => setMitNamen(false)}>Gruppen ohne Namen</Chip><Chip an={mitNamen} onClick={() => setMitNamen(true)}>Gruppen mit Namen</Chip></div></>}</Karte>
        <div class="paar"><Karte><h2>Boxen</h2>{n.boxen.length ? <Balken zeilen={n.boxen.slice(0, 10).map((b) => [box(b.id), b.ausleihen])} /> : <p class="leise">Aus Boxen wurde nichts ausgeliehen.</p>}{n.boxen.some((b) => b.ganz) && <p class="leise">{dez(n.boxen.reduce((s, b) => s + b.ganz, 0))}-mal wurde eine ganze Box genommen.</p>}</Karte>
          <Karte><h2>Packlisten</h2>{n.pakete.length ? <Balken zeilen={n.pakete.slice(0, 10).map((p) => [p.name, p.ausleihen])} /> : <p class="leise">In dieser Zeit wurde keine Packliste benutzt.</p>}<h2>Nach Mittelgeber</h2><Balken zeilen={n.geber.slice(0, 6).map((g) => [geber(g.id), g.ausleihen])} /></Karte></div></> : nichts)}
      {ansicht === 'Zeiten' && <>{n.ausleihen ? <Karte><h2>An welchem Tag wird abgeholt?</h2><Balken zeilen={TAGE.map((t, i) => [t, n.wochentage[i]!])} /><p>Am meisten wird am <b>{aufzaehlen(beste)}</b> abgeholt.</p></Karte> : nichts}
        {z.nie.length ? <Karte><h2>In dieser Zeit nie ausgeliehen: {z.nie.length === 200 ? 'mehr als 200' : z.nie.length}</h2><p>{z.nie.slice(0, 40).map((x) => x.name).join(', ')}{z.nie.length > 40 && ' …'}</p></Karte> : <Leer symbol="ok" titel="Alles wurde gebraucht"><p>In dieser Zeit war jeder Gegenstand mindestens einmal ausgeliehen.</p></Leer>}</>}
    </div>
  </VSeite>;
}
