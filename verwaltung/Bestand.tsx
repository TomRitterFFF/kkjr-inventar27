/* Boxen und Gegenstände: suchen, ansehen, bearbeiten */
import { useEffect, useState } from 'preact/hooks';
import { woLiegt } from '../abgleich/bestand.ts';
import { useOffen, type VBox, type VGegenstand } from '../abgleich/verwaltung.ts';
import { Detail, Auswahl, Bild, Chip, Farbwahl, Feld, Kennzeichen, Knopf, Leer, Rueckfrage, Steckbrief, Zeile, Filter } from '../bausteine/index.tsx';
import { aehnliche, dosenKurz, familie, familienVon, farblich, farbworte, gleiche, istDose } from '../kern/farben.ts';
import { erkennen } from '../kern/erkennen.ts';
import { dosenLaden, MARKEN, type Dose } from '../kern/medien.ts';
import { platzText } from '../kern/regeln.ts';
import { foto, symbolVon } from '../kiosk/gemeinsam.tsx';
import { AnleitungenDazu } from './Anleitungen.tsx';
import { Auffuellen } from './Auffuellen.tsx';
import { Bearbeiten, type Vorgabe } from './Bearbeiten.tsx';
import { bezahltVon } from './Druckblaetter.tsx';
import { Erkennen } from './Erkennen.tsx';
import { datum, euro, mehrzahl, passt, terminText, Tippt, unvollstaendig, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';
import { Verlaufsfenster } from './Verlauf.tsx';
import { useMehrere } from './Zuordnen.tsx';

const HOECHSTENS = 150; // mehr auf einmal schaut niemand durch, und das Tablet bleibt schnell
const Rest = ({ n }: { n: number }) => (n > HOECHSTENS ? <p class="leise">{n - HOECHSTENS} weitere. Sucht nach dem Namen oder scannt den Barcode.</p> : null);
const Notiz = ({ x, r }: { x: VBox | VGegenstand; r: Rahmen }) => { const t = useOffen<{ anmerkungen?: string; lagerort?: string }>([x], r.sitzung.schluessel).get(x.zu); return <>{t?.lagerort && x.mehr.platz_zusatz === undefined && <p class="absatz"><b>Wo genau (nur fürs Team):</b> {t.lagerort}</p>}{t?.anmerkungen && <p class="absatz"><b>Notiz fürs Team:</b> {t.anmerkungen}</p>}</>; };
const termine = (x: VBox | VGegenstand): [string, string][] => (x.mehr.pruefungen ?? []).map((p) => [p.bezeichnung, terminText(p)]);
const geber = (r: Rahmen, id: number | undefined) => { const m = r.v.mittelgeber.find((x) => x.id === id); return m && [m.name, m.jahr].filter(Boolean).join(', '); };

type Auswahlart = 'alle' | 'unterwegs' | 'defekt' | 'ausgemustert' | 'dosen';
/** Lässt sich mit jedem Chip verbinden: ausgeliehene Bücher, defekte Teile ohne Platz … */
const NUR: [string, string, string, (g: VGegenstand) => boolean][] = [
  ['buch', 'Bücher', 'Art', (g) => g.art === 'buch'], ['film', 'Filme', 'Art', (g) => g.art === 'film'], ['verbrauch', 'Wird aufgebraucht', 'Art', (g) => !!g.mehr.verbrauch], ['haus', 'Bleibt im Haus', 'Art', (g) => !g.unterwegs],
  ['platz', 'Ohne Platz', 'Was noch fehlt', (g) => !g.box && !g.platz], ['box', 'Ohne Box', 'Was noch fehlt', (g) => !g.box], ['geld', 'Ohne Mittelgeber', 'Was noch fehlt', (g) => !g.mehr.foerderer_id], ['code', 'Ohne Barcode', 'Was noch fehlt', (g) => !g.code], ['foto', 'Ohne Foto', 'Was noch fehlt', (g) => !g.foto],
];
export function Gegenstaende({ r }: { r: Rahmen }) {
  const { v } = r; const { gegenstaende, lage } = v; const tun = useTun(r.sitzung);
  const [suche, setSuche] = useState(''); const [filter, setFilter] = useState<Auswahlart>(r.ziel?.art === 'reiter' ? (r.ziel.id as Auswahlart) : 'alle'); const [nur, setNur] = useState(''); const [ton, setTon] = useState<string | null>(null); const [wahl, setWahl] = useState(r.ziel?.art === 'gegenstand' ? Number(r.ziel.id) : null);
  const [offen, setOffen] = useState<VGegenstand | 'neu' | null>(r.ziel?.art === 'neu' ? 'neu' : null); const [vorgabe, setVorgabe] = useState<Vorgabe | undefined>(r.ziel?.art === 'neu' ? { code: String(r.ziel.id) } : undefined); const [frage, setFrage] = useState(false); const [verlauf, setVerlauf] = useState(false); const [auffuellen, setAuffuellen] = useState(false); const mehrere = useMehrere(r, 'gegenstaende', tun);
  const [dosen, setDosen] = useState<Dose[] | null>(null); const [erkannt, setErkannt] = useState<ReturnType<typeof erkennen> | null>(null); useEffect(() => { dosenLaden().then(setDosen, () => setDosen([])); }, []); const funde = dosen ? erkennen(gegenstaende, dosen) : [];
  const je: Record<Auswahlart, VGegenstand[]> = { alle: gegenstaende.filter((g) => g.status !== 'ausgemustert'), unterwegs: gegenstaende.filter((g) => g.ausgeliehen), defekt: gegenstaende.filter((g) => g.status === 'defekt' || g.gesperrt), ausgemustert: gegenstaende.filter((g) => g.status === 'ausgemustert'), dosen: farblich(gegenstaende.filter((g) => istDose(g) && g.status !== 'ausgemustert')) };
  const bedingung = NUR.find(([id]) => id === nur)?.[3];
  const liste = je[filter].filter((g) => (!bedingung || bedingung(g)) && (filter !== 'dosen' || !ton || familie(g.hex) === ton) && passt(suche, g.name, g.code, g.box && lage.boxen.get(g.box)?.name, g.autoren, farbworte(g))); const g = gegenstaende.find((x) => x.id === wahl); const mg = g && geber(r, bezahltVon(g, v));
  const kennz = (x: VGegenstand) => (x.status !== 'verfuegbar' ? <Kennzeichen art="gefahr">{x.status}</Kennzeichen> : x.gesperrt ? <Kennzeichen art="achtung">Prüfung überfällig</Kennzeichen> : x.ausgeliehen ? <Kennzeichen art="achtung">{x.ausgeliehen} ausgeliehen</Kennzeichen> : x.gesamtzahl ? <Kennzeichen art="gut">verfügbar</Kennzeichen> : <Kennzeichen art="achtung">aufgebraucht</Kennzeichen>);
  const loeschen = () => { setFrage(false); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'gegenstand', id: g!.id, fassung: g!.fassung }); setWahl(null); return `„${g!.name}“ ist gelöscht.`; }); };
  const buch = g?.mehr.buch; const film = g?.mehr.film; const farbe = g?.mehr.farbe;
  return <VSeite r={r} tun={tun} titel="Gegenstände" text="Alles, was man ausleihen kann." oben={<>{!!gegenstaende.length && mehrere.knopf}{!!funde.length && !mehrere.an && <Knopf onClick={() => setErkannt(funde)}>{funde.length === 1 ? 'Einen erkennen' : `${funde.length} erkennen`}</Knopf>}<Knopf art="tat" onClick={() => { setVorgabe(undefined); setOffen('neu'); }}>Neuer Gegenstand</Knopf></>} fenster={<>
    {mehrere.fenster}{erkannt && <Erkennen r={r} funde={erkannt} zu={() => setErkannt(null)} />}{offen && <Bearbeiten key={vorgabe?.nr ?? 0} r={r} art="gegenstand" x={offen === 'neu' ? null : offen} vorgabe={offen === 'neu' ? vorgabe : undefined} zu={(id, noch) => { if (id) setWahl(id); if (noch) return setVorgabe(noch); setOffen(null); if (id) tun.setGut('Gespeichert.'); }} />}
    {verlauf && g && <Verlaufsfenster r={r} art="gegenstand" x={g} zu={() => setVerlauf(false)} />}
    {auffuellen && g && <Auffuellen r={r} dinge={[g]} zu={(t) => { setAuffuellen(false); if (t) tun.setGut(t); }} />}
    {frage && g && <Rueckfrage titel={`„${g.name}“ löschen?`} text="Besser ist oft „ausgemustert“: Dann bleibt der Gegenstand in den Listen für die Mittelgeber stehen. Gelöscht heißt: Er ist aus allen Listen weg, nur der Verlauf bleibt." ok="Gegenstand löschen" gefahr zu={() => setFrage(false)} ja={loeschen} />}</>}>
    {gegenstaende.length ? <>
      <div class="reihe"><Feld name="Gegenstand suchen" ohneTitel art="search" platzhalter="Gegenstand suchen" wert={suche} setzen={setSuche} /><Filter>{([['alle', 'Alle'], ['unterwegs', 'Ausgeliehen'], ['defekt', 'Nicht ausleihbar'], ['ausgemustert', 'Ausgemustert'], ['dosen', 'Spraydosen']] as [Auswahlart, string][]).filter(([f]) => f === 'alle' || f === filter || je[f].length).map(([f, n]) => <Chip key={f} an={filter === f} onClick={() => setFilter(f)}>{n} {je[f].length}</Chip>)}<Auswahl name="Nur bestimmte zeigen" ohneTitel leer="Alle Arten" wert={nur} setzen={setNur} wahl={NUR.map(([wert, n, gruppe, f]) => ({ wert, name: `${n} (${je[filter].filter(f).length})`, gruppe })).filter((x) => x.wert === nur || !x.name.endsWith('(0)'))} /></Filter></div>
      {filter === 'dosen' && <Farbwahl farben={familienVon(je.dosen)} aktiv={ton} wahl={setTon} />}
      <div class="spalten"><div class="liste">{liste.slice(0, HOECHSTENS).map((x) => <Zeile key={x.id} symbol={symbolVon(x)} foto={foto(x.foto)} farbe={x.hex} titel={x.name} text={[x.code, x.box && lage.boxen.get(x.box)?.name].filter(Boolean).join(' · ')} aktiv={!mehrere.an && x.id === wahl} haken={mehrere.haken(x.id)} onClick={() => (mehrere.an ? mehrere.umschalten(x.id) : setWahl(x.id))} rechts={kennz(x)} />)}<Rest n={liste.length} />{!liste.length && <p class="leise">Dazu passt nichts.</p>}</div>
        {mehrere.an ? mehrere.karte(liste) : g ? <Detail zu={() => setWahl(null)}><h2>{g.name}</h2><div class="liste">{g.foto && <div class="grossbild"><Bild symbol={symbolVon(g)} foto={foto(g.foto)} /></div>}
          <Steckbrief zeilen={[['Barcode', g.code ?? 'keiner'], ['Box', g.box ? lage.boxen.get(g.box)?.name : 'ohne Box'], ['Platz', woLiegt(g, lage, 'und')], ['Gesamt', g.gesamtzahl], ['Ausgeliehen', g.ausgeliehen], ['Frei', g.frei], ...termine(g),
            ...([['Von', buch?.autoren], ['Verlag', [buch?.verlag, buch?.jahr].filter(Boolean).join(', ')], ['Film', film && [film.jahr, film.medium, film.fsk !== undefined && `ab ${film.fsk}`, film.dauer && `${film.dauer} Minuten`].filter(Boolean).join(', ')], ['Farbe', farbe && [farbe.linie || MARKEN[farbe.marke ?? ''], farbe.code, farbe.name].filter(Boolean).join(' ')], ['Gekauft', g.mehr.anschaffung && datum(g.mehr.anschaffung)], ['Preis je Stück', g.mehr.preis !== undefined && euro(g.mehr.preis)], ['Mittelgeber', mg && (g.mehr.foerderer_id ? mg : `${mg} (steht bei der Box)`)], ['Verbrauch', g.mehr.verbrauch && 'wird aufgebraucht'], ['Online-Katalog', g.unterwegs ? 'öffentlich' : 'nicht öffentlich']] as [string, string | false | undefined][]).filter((z): z is [string, string] => !!z[1])]} />
          {g.beschreibung && <p class="absatz">{g.beschreibung}</p>}<Notiz x={g} r={r} />{(g.mehr.verbrauch || !!g.mehr.mindestbestand) && g.status !== 'ausgemustert' && <Knopf onClick={() => setAuffuellen(true)}>Auffüllen</Knopf>}
          {istDose(g) && <>{([['Dieselbe Farbe liegt auch hier', gleiche(g, je.dosen).filter((x) => x.id !== g.id)], ['Ähnliche Farben', aehnliche(g, je.dosen)]] as [string, VGegenstand[]][]).filter(([, l]) => l.length).map(([t, l]) => <><h3>{t}</h3>{l.map((x) => <Zeile key={x.id} symbol="farbe" farbe={x.hex} titel={dosenKurz(x)} text={[x.box ? lage.boxen.get(x.box)?.name : woLiegt(x, lage, 'und'), `${x.frei} von ${x.gesamtzahl} verfügbar`].filter(Boolean).join(' · ')} onClick={() => setWahl(x.id)} />)}</>)}</>}{!g.art && <AnleitungenDazu r={r} typ="artikel" id={g.id} />}</div>
          <div class="reihe unten"><Knopf dehnen onClick={() => setOffen(g)}>Bearbeiten</Knopf><Knopf dehnen onClick={() => r.wahl('etiketten', { art: 'etikett', id: `g${g.id}` })}>Etikett drucken</Knopf><Knopf dehnen onClick={() => setVerlauf(true)}>Verlauf</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage(true)}>Löschen</Knopf></div></Detail> : <Tippt was="einen Gegenstand" />}</div>
    </> : <Leer symbol="teil" titel={lage.verbindung === 'laedt' ? 'Einen Moment …' : 'Noch keine Gegenstände'}><p>Legt den ersten Gegenstand an.</p></Leer>}
  </VSeite>;
}

const BOXEN = {
  alle: ['Alle', () => true], unvollstaendig: ['Unvollständig', unvollstaendig], unterwegs: ['Ausgeliehen', (_, d) => d.some((g) => g.ausgeliehen)],
  platz: ['Ohne Platz', (b) => !b.platz], leer: ['Leer', (_, d) => !d.length],
} satisfies Record<string, [string, (b: VBox, d: VGegenstand[]) => boolean]>;
export function Boxen({ r }: { r: Rahmen }) {
  const { v } = r; const tun = useTun(r.sitzung); const [suche, setSuche] = useState(''); const [filter, setFilter] = useState<keyof typeof BOXEN>(r.ziel?.art === 'reiter' ? (r.ziel.id as keyof typeof BOXEN) : 'alle'); const [wahl, setWahl] = useState(r.ziel?.art === 'box' ? Number(r.ziel.id) : null);
  const [offen, setOffen] = useState<VBox | 'neu' | null>(r.ziel?.art === 'neu' ? 'neu' : null); const [vorgabe, setVorgabe] = useState<Vorgabe | undefined>(r.ziel?.art === 'neu' ? { code: String(r.ziel.id) } : undefined); const [frage, setFrage] = useState(false); const [verlauf, setVerlauf] = useState(false); const mehrere = useMehrere(r, 'boxen', tun);
  const drin = (id: number) => v.gegenstaende.filter((g) => g.box === id); const b = v.boxen.find((x) => x.id === wahl); const inhalt = b ? [...drin(b.id).filter((g) => !istDose(g)), ...farblich(drin(b.id).filter(istDose))] : [];
  const jeBox = new Map(v.boxen.map((x) => [x.id, drin(x.id)])); const unter = (f: keyof typeof BOXEN) => v.boxen.filter((x) => (BOXEN[f][1] as (b: VBox, d: VGegenstand[]) => boolean)(x, jeBox.get(x.id)!));
  const liste = unter(filter).filter((x) => passt(suche, x.name, x.code, ...(suche.trim().length > 2 ? drin(x.id).flatMap((g) => [g.name, farbworte(g)]) : [])));
  const loeschen = () => { setFrage(false); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'box', id: b!.id, fassung: b!.fassung }); setWahl(null); return `Die Box „${b!.name}“ ist gelöscht.`; }); };
  return <VSeite r={r} tun={tun} titel="Boxen" text="Was zusammengehört, liegt in einer Box." oben={<>{!!v.boxen.length && mehrere.knopf}<Knopf art="tat" onClick={() => { setVorgabe(undefined); setOffen('neu'); }}>Neue Box</Knopf></>} fenster={<>
    {mehrere.fenster}{offen && <Bearbeiten r={r} art="box" x={offen === 'neu' ? null : offen} vorgabe={offen === 'neu' ? vorgabe : undefined} zu={(id) => { setOffen(null); if (id) { setWahl(id); tun.setGut('Gespeichert.'); } }} />}
    {verlauf && b && <Verlaufsfenster r={r} art="box" x={b} zu={() => setVerlauf(false)} />}
    {frage && b && <Rueckfrage titel={`Box „${b.name}“ löschen?`} text="Das Etikett auf der Box gilt danach nicht mehr. Geht nur, wenn die Box leer ist." ok="Box löschen" gefahr zu={() => setFrage(false)} ja={loeschen} />}</>}>
    {v.boxen.length ? <><div class="reihe"><Feld name="Box suchen" ohneTitel art="search" platzhalter="Box oder Inhalt suchen" wert={suche} setzen={setSuche} /><Filter>{(Object.keys(BOXEN) as (keyof typeof BOXEN)[]).map((f) => [f, unter(f).length] as const).filter(([f, n]) => n || f === 'alle' || f === filter).map(([f, n]) => <Chip key={f} an={filter === f} onClick={() => setFilter(f)}>{BOXEN[f][0]} {n}</Chip>)}</Filter></div>
      <div class="spalten"><div class="liste">{liste.slice(0, HOECHSTENS).map((x) => { const d = drin(x.id); const weg = d.filter((g) => g.ausgeliehen).length; return <Zeile key={x.id} symbol="box" foto={foto(x.foto)} titel={x.name} text={[x.code, x.platz && platzText(x.platz, v.lage.lager)].filter(Boolean).join(' · ')} aktiv={!mehrere.an && x.id === wahl} haken={mehrere.haken(x.id)} onClick={() => (mehrere.an ? mehrere.umschalten(x.id) : setWahl(x.id))} rechts={weg ? <Kennzeichen art="achtung">{weg} ausgeliehen</Kennzeichen> : <Kennzeichen>{mehrzahl(d.length, 'Gegenstand', 'Gegenstände')}</Kennzeichen>} />; })}<Rest n={liste.length} />{!liste.length && <p class="leise">Dazu passt nichts.</p>}</div>
        {mehrere.an ? mehrere.karte(liste) : b ? <Detail zu={() => setWahl(null)}><h2>{b.name}</h2><div class="liste">{b.foto && <div class="grossbild"><Bild symbol="box" foto={foto(b.foto)} /></div>}<Steckbrief zeilen={[['Barcode', b.code], ['Platz', woLiegt({ box: b.id, platz: null }, v.lage)], ...termine(b), ...(b.mehr.foerderer_id && geber(r, b.mehr.foerderer_id) ? [['Mittelgeber', geber(r, b.mehr.foerderer_id)!] as [string, string]] : [])]} /><Notiz x={b} r={r} />
          {inhalt.map((g) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={`${g.frei} von ${g.gesamtzahl} da`} onClick={() => r.wahl('gegenstaende', { art: 'gegenstand', id: g.id })} />)}{!inhalt.length && <p class="leise">Diese Box ist leer.</p>}<AnleitungenDazu r={r} typ="box" id={b.id} /></div>
          <div class="reihe unten"><Knopf dehnen onClick={() => setOffen(b)}>Bearbeiten</Knopf><Knopf dehnen onClick={() => r.wahl('etiketten', { art: 'etikett', id: `b${b.id}` })}>Etikett drucken</Knopf><Knopf dehnen onClick={() => setVerlauf(true)}>Verlauf</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage(true)}>Löschen</Knopf></div></Detail> : <Tippt was="eine Box" />}</div>
    </> : <Leer symbol="box" titel="Noch keine Boxen"><p>Legt die erste Box an und räumt dann Gegenstände hinein.</p></Leer>}
  </VSeite>;
}
