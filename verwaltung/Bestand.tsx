/* Boxen und Gegenstände: suchen, ansehen, bearbeiten */
import { useEffect, useState } from 'preact/hooks';
import { woLiegt } from '../abgleich/bestand.ts';
import { lesen } from '../abgleich/server.ts';
import { useOffen, type VBox, type VGegenstand } from '../abgleich/verwaltung.ts';
import { Bild, Chip, Farbwahl, Feld, Fenster, Kennzeichen, Knopf, Leer, Rueckfrage, Steckbrief, Zeile } from '../bausteine/index.tsx';
import { aehnliche, dosenKurz, familie, familienVon, farblich, farbworte, gleiche, istDose } from '../kern/farben.ts';
import { MARKEN } from '../kern/medien.ts';
import { platzText } from '../kern/regeln.ts';
import { foto, symbolVon, tag } from '../kiosk/gemeinsam.tsx';
import { Bearbeiten } from './Bearbeiten.tsx';
import { datum, euro, mehrzahl, passt, Tippt, useTun, VSeite, zeitpunkt, type Rahmen } from './gemeinsam.tsx';

const HOECHSTENS = 150; // mehr auf einmal schaut niemand durch, und das Tablet bleibt schnell
const Rest = ({ n }: { n: number }) => (n > HOECHSTENS ? <p class="leise">{n - HOECHSTENS} weitere. Sucht nach dem Namen oder scannt den Barcode.</p> : null);
function Verlaufsfenster({ art, id, name, zu }: { art: string; id: number; name: string; zu: () => void }) {
  const [d, setD] = useState<{ zeit: string; was: string }[] | null>(null); const [fehler, setFehler] = useState('');
  useEffect(() => { lesen<{ historie: { zeit: string; was: string }[] }>(`historie?art=${art}&id=${id}`).then((x) => setD(x.historie), (e: Error) => setFehler(e.message)); }, []);
  return <Fenster breit titel={`Änderungen an „${name}“`} fuss={<Knopf art="tat" onClick={zu}>Schließen</Knopf>}><div class="liste">{d?.map((x, i) => <Zeile key={i} symbol="info" titel={x.was} text={zeitpunkt(x.zeit)} />)}{d && !d.length && <p class="leise">Seit der Übernahme wurde hier nichts geändert.</p>}{fehler && <p>{fehler}</p>}</div></Fenster>;
}
const Notiz = ({ x, r }: { x: VBox | VGegenstand; r: Rahmen }) => { const t = useOffen<{ anmerkungen?: string }>([x], r.sitzung.schluessel).get(x.zu)?.anmerkungen; return t ? <p class="absatz"><b>Notiz fürs Team:</b> {t}</p> : null; };
const termine = (x: VBox | VGegenstand): [string, string][] => (x.mehr.pruefungen ?? []).map((p) => [p.bezeichnung, p.faellig ? `${p.faellig < tag(0) ? 'war fällig am' : 'fällig am'} ${datum(p.faellig)}` : 'ohne Termin']);

type Filter = 'alle' | 'unterwegs' | 'defekt' | 'ausgemustert' | 'dosen';
export function Gegenstaende({ r }: { r: Rahmen }) {
  const { v } = r; const { gegenstaende, lage } = v; const tun = useTun(r.sitzung);
  const [suche, setSuche] = useState(''); const [filter, setFilter] = useState<Filter>('alle'); const [ton, setTon] = useState<string | null>(null); const [wahl, setWahl] = useState(r.ziel?.art === 'gegenstand' ? Number(r.ziel.id) : null);
  const [offen, setOffen] = useState<VGegenstand | 'neu' | null>(null); const [frage, setFrage] = useState(false); const [aenderungen, setAenderungen] = useState(false);
  const je: Record<Filter, VGegenstand[]> = { alle: gegenstaende.filter((g) => g.status !== 'ausgemustert'), unterwegs: gegenstaende.filter((g) => g.ausgeliehen), defekt: gegenstaende.filter((g) => g.status === 'defekt' || g.gesperrt), ausgemustert: gegenstaende.filter((g) => g.status === 'ausgemustert'), dosen: farblich(gegenstaende.filter((g) => istDose(g) && g.status !== 'ausgemustert')) };
  const liste = je[filter].filter((g) => (filter !== 'dosen' || !ton || familie(g.hex) === ton) && passt(suche, g.name, g.code, g.box && lage.boxen.get(g.box)?.name, g.autoren, farbworte(g))); const g = gegenstaende.find((x) => x.id === wahl); const mg = v.mittelgeber.find((m) => m.id === g?.mehr.foerderer_id);
  const kennz = (x: VGegenstand) => (x.status !== 'verfuegbar' ? <Kennzeichen art="gefahr">{x.status}</Kennzeichen> : x.gesperrt ? <Kennzeichen art="achtung">Prüfung überfällig</Kennzeichen> : x.ausgeliehen ? <Kennzeichen art="achtung">{x.ausgeliehen} ausgeliehen</Kennzeichen> : x.gesamtzahl ? <Kennzeichen art="gut">alles da</Kennzeichen> : <Kennzeichen art="achtung">aufgebraucht</Kennzeichen>);
  const loeschen = () => { setFrage(false); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'gegenstand', id: g!.id, fassung: g!.fassung }); setWahl(null); return `„${g!.name}“ ist gelöscht.`; }); };
  const buch = g?.mehr.buch; const film = g?.mehr.film; const farbe = g?.mehr.farbe;
  return <VSeite r={r} tun={tun} titel="Gegenstände" text="Alles, was man ausleihen kann." oben={<Knopf art="tat" onClick={() => setOffen('neu')}>Neuer Gegenstand</Knopf>} fenster={<>
    {offen && <Bearbeiten r={r} art="gegenstand" x={offen === 'neu' ? null : offen} zu={(id) => { setOffen(null); if (id) { setWahl(id); tun.setGut('Gespeichert.'); } }} />}
    {aenderungen && g && <Verlaufsfenster art="gegenstand" id={g.id} name={g.name} zu={() => setAenderungen(false)} />}
    {frage && g && <Rueckfrage titel={`„${g.name}“ löschen?`} text="Besser ist oft „ausgemustert“: Dann bleibt der Gegenstand in den Listen für die Mittelgeber stehen. Gelöscht heißt: Er ist aus allen Listen weg, nur der Verlauf bleibt." ok="Gegenstand löschen" gefahr zu={() => setFrage(false)} ja={loeschen} />}</>}>
    {gegenstaende.length ? <>
      <div class="reihe"><Feld name="Gegenstand suchen" ohneTitel art="search" platzhalter="Gegenstand suchen" wert={suche} setzen={setSuche} />{([['alle', 'Alle'], ['unterwegs', 'Ausgeliehen'], ['defekt', 'Nicht ausleihbar'], ['ausgemustert', 'Ausgemustert'], ['dosen', 'Spraydosen']] as [Filter, string][]).filter(([f]) => f === 'alle' || f === filter || je[f].length).map(([f, n]) => <Chip key={f} an={filter === f} onClick={() => setFilter(f)}>{n} {je[f].length}</Chip>)}</div>
      {filter === 'dosen' && <Farbwahl farben={familienVon(je.dosen)} aktiv={ton} wahl={setTon} />}
      <div class="spalten"><div class="liste">{liste.slice(0, HOECHSTENS).map((x) => <Zeile key={x.id} symbol={symbolVon(x)} foto={foto(x.foto)} farbe={x.hex} titel={x.name} text={[x.code, x.box && lage.boxen.get(x.box)?.name].filter(Boolean).join(' · ')} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} rechts={kennz(x)} />)}<Rest n={liste.length} />{!liste.length && <p class="leise">Dazu passt nichts.</p>}</div>
        {g ? <section class="karte"><h2>{g.name}</h2><div class="liste">{g.foto && <div class="grossbild"><Bild symbol={symbolVon(g)} foto={foto(g.foto)} /></div>}
          <Steckbrief zeilen={[['Barcode', g.code ?? 'keiner'], ['Box', g.box ? lage.boxen.get(g.box)?.name : 'ohne Box'], ['Platz', woLiegt(g, lage, 'und')], ['Gesamt', g.gesamtzahl], ['Ausgeliehen', g.ausgeliehen], ['Frei', g.frei], ...termine(g),
            ...([['Von', buch?.autoren], ['Verlag', [buch?.verlag, buch?.jahr].filter(Boolean).join(', ')], ['Film', film && [film.jahr, film.medium, film.fsk !== undefined && `ab ${film.fsk}`, film.dauer && `${film.dauer} Minuten`].filter(Boolean).join(', ')], ['Farbe', farbe && [farbe.linie || MARKEN[farbe.marke ?? ''], farbe.code, farbe.name].filter(Boolean).join(' ')], ['Gekauft', g.mehr.anschaffung && datum(g.mehr.anschaffung)], ['Preis je Stück', g.mehr.preis !== undefined && euro(g.mehr.preis)], ['Mittelgeber', mg?.name], ['Verbrauch', g.mehr.verbrauch && 'wird aufgebraucht'], ['Ausleihbar', !g.unterwegs && 'bleibt im Haus']] as [string, string | false | undefined][]).filter((z): z is [string, string] => !!z[1])]} />
          {g.beschreibung && <p class="absatz">{g.beschreibung}</p>}<Notiz x={g} r={r} />
          {istDose(g) && <>{([['Dieselbe Farbe liegt auch hier', gleiche(g, je.dosen).filter((x) => x.id !== g.id)], ['Ähnliche Farben', aehnliche(g, je.dosen)]] as [string, VGegenstand[]][]).filter(([, l]) => l.length).map(([t, l]) => <><h3>{t}</h3>{l.map((x) => <Zeile key={x.id} symbol="farbe" farbe={x.hex} titel={dosenKurz(x)} text={[x.box ? lage.boxen.get(x.box)?.name : woLiegt(x, lage, 'und'), `${x.frei} von ${x.gesamtzahl} da`].filter(Boolean).join(' · ')} onClick={() => setWahl(x.id)} />)}</>)}</>}</div>
          <div class="reihe unten"><Knopf dehnen onClick={() => setOffen(g)}>Bearbeiten</Knopf><Knopf dehnen onClick={() => r.wahl('etiketten', { art: 'etikett', id: `g${g.id}` })}>Etikett drucken</Knopf><Knopf dehnen onClick={() => setAenderungen(true)}>Änderungen</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage(true)}>Löschen</Knopf></div></section> : <Tippt was="einen Gegenstand" />}</div>
    </> : <Leer symbol="teil" titel={lage.verbindung === 'laedt' ? 'Einen Moment …' : 'Noch keine Gegenstände'}><p>Legt den ersten Gegenstand an.</p></Leer>}
  </VSeite>;
}

export function Boxen({ r }: { r: Rahmen }) {
  const { v } = r; const tun = useTun(r.sitzung); const [suche, setSuche] = useState(''); const [wahl, setWahl] = useState(r.ziel?.art === 'box' ? Number(r.ziel.id) : null);
  const [offen, setOffen] = useState<VBox | 'neu' | null>(null); const [frage, setFrage] = useState(false); const [aenderungen, setAenderungen] = useState(false);
  const drin = (id: number) => v.gegenstaende.filter((g) => g.box === id); const b = v.boxen.find((x) => x.id === wahl); const inhalt = b ? [...drin(b.id).filter((g) => !istDose(g)), ...farblich(drin(b.id).filter(istDose))] : [];
  const liste = v.boxen.filter((x) => passt(suche, x.name, x.code, ...(suche.trim().length > 2 ? drin(x.id).flatMap((g) => [g.name, farbworte(g)]) : [])));
  const loeschen = () => { setFrage(false); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'box', id: b!.id, fassung: b!.fassung }); setWahl(null); return `Die Box „${b!.name}“ ist gelöscht.`; }); };
  return <VSeite r={r} tun={tun} titel="Boxen" text="Was zusammengehört, liegt in einer Box." oben={<Knopf art="tat" onClick={() => setOffen('neu')}>Neue Box</Knopf>} fenster={<>
    {offen && <Bearbeiten r={r} art="box" x={offen === 'neu' ? null : offen} zu={(id) => { setOffen(null); if (id) { setWahl(id); tun.setGut('Gespeichert.'); } }} />}
    {aenderungen && b && <Verlaufsfenster art="box" id={b.id} name={b.name} zu={() => setAenderungen(false)} />}
    {frage && b && <Rueckfrage titel={`Box „${b.name}“ löschen?`} text="Das Etikett auf der Box gilt danach nicht mehr. Geht nur, wenn die Box leer ist." ok="Box löschen" gefahr zu={() => setFrage(false)} ja={loeschen} />}</>}>
    {v.boxen.length ? <><div class="reihe"><Feld name="Box suchen" ohneTitel art="search" platzhalter="Box oder Inhalt suchen" wert={suche} setzen={setSuche} /></div>
      <div class="spalten"><div class="liste">{liste.slice(0, HOECHSTENS).map((x) => { const d = drin(x.id); const weg = d.filter((g) => g.ausgeliehen).length; return <Zeile key={x.id} symbol="box" foto={foto(x.foto)} titel={x.name} text={[x.code, x.platz && platzText(x.platz, v.lage.lager)].filter(Boolean).join(' · ')} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} rechts={weg ? <Kennzeichen art="achtung">{weg} ausgeliehen</Kennzeichen> : <Kennzeichen>{mehrzahl(d.length, 'Gegenstand', 'Gegenstände')}</Kennzeichen>} />; })}<Rest n={liste.length} />{!liste.length && <p class="leise">Dazu passt nichts.</p>}</div>
        {b ? <section class="karte"><h2>{b.name}</h2><div class="liste">{b.foto && <div class="grossbild"><Bild symbol="box" foto={foto(b.foto)} /></div>}<Steckbrief zeilen={[['Barcode', b.code], ['Platz', (b.platz && platzText(b.platz, v.lage.lager)) || 'kein Platz eingetragen'], ...termine(b)]} /><Notiz x={b} r={r} />
          {inhalt.map((g) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={`${g.frei} von ${g.gesamtzahl} da`} onClick={() => r.wahl('gegenstaende', { art: 'gegenstand', id: g.id })} />)}{!inhalt.length && <p class="leise">Diese Box ist leer.</p>}</div>
          <div class="reihe unten"><Knopf dehnen onClick={() => setOffen(b)}>Bearbeiten</Knopf><Knopf dehnen onClick={() => r.wahl('etiketten', { art: 'etikett', id: `b${b.id}` })}>Etikett drucken</Knopf><Knopf dehnen onClick={() => setAenderungen(true)}>Änderungen</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage(true)}>Löschen</Knopf></div></section> : <Tippt was="eine Box" />}</div>
    </> : <Leer symbol="box" titel="Noch keine Boxen"><p>Legt die erste Box an und räumt dann Gegenstände hinein.</p></Leer>}
  </VSeite>;
}
