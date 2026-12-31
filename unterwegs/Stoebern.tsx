/* Wählen: Suchen, filtern, ansehen, was wann frei ist */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { freiVon, type Katalog, type Katalogding } from '../abgleich/unterwegs.ts';
import { Bild, Chip, Feld, Fenster, Knopf, Leer, Monat, Seite, Steckbrief, Stueck, Zaehler, Zeile, type Tagfeld } from '../bausteine/index.tsx';
import { UNTERWEGS } from '../kern/regeln.ts';
import { foto, stueck, symbolVon, tag, uhr } from '../kiosk/gemeinsam.tsx';
import { anzahl, type Wahl } from './Reservieren.tsx';

const ARTEN: [string, string][] = [['', 'Ausstattung'], ['buch', 'Bücher'], ['film', 'Filme'], ['spray', 'Farben']];
const artVon = (g: Katalogding) => (ARTEN.some(([a]) => a && a === g.art) ? g.art! : '');
const heuteFrei = (g: Katalogding) => { const n = freiVon(g, tag(0), tag(0), tag(0)); return g.pause ? 'gerade nicht zu haben' : n ? `heute ${n} frei` : 'heute nicht frei'; };

export function Stoebern({ katalog, zuletzt, wahl, setWahl, hinweis, weiter, datenschutz, meine }: { katalog: Katalog; zuletzt: Date; wahl: Wahl; setWahl: (w: Wahl) => void; hinweis: ComponentChildren; weiter: () => void; datenschutz: () => void; meine?: () => void }) {
  const [suche, setSuche] = useState(''); const [art, setArt] = useState<string | null>(null); const [nurFrei, setNurFrei] = useState(false); const [offen, setOffen] = useState<number | null>(null); const [box, setBox] = useState<number | null>(null);
  const t = suche.trim().toLowerCase(); const boxName = new Map(katalog.boxen.map((b) => [b.id, b.name])); const passt = (...x: (string | null | undefined)[]) => !t || x.some((y) => y?.toLowerCase().includes(t)); const n = anzahl(wahl);
  const liste = katalog.gegenstaende.filter((g) => (art === null || artVon(g) === art) && (!nurFrei || freiVon(g, tag(0), tag(0), tag(0))) && passt(g.name, g.beschreibung, g.autoren, boxName.get(g.box ?? 0)));
  const boxen = katalog.boxen.filter((b) => passt(b.name)); const inBox = (id: number) => katalog.gegenstaende.filter((g) => g.box === id);
  const g = katalog.gegenstaende.find((x) => x.id === offen); const b = katalog.boxen.find((x) => x.id === box); const geht = !!__SCHLOSS__;
  const zaehler = (x: Katalogding) => <Zaehler was={x.name} wert={wahl[x.id] ?? 0} bis={x.pause ? 0 : x.gesamtzahl} setzen={(m) => setWahl({ ...wahl, [x.id]: m })} />;
  return <Seite bereich="stoebern" rechts={meine && <Knopf symbol="kalender" onClick={meine}>Meine</Knopf>} fuss={n ? <><Knopf onClick={() => setWahl({})}>Auswahl leeren</Knopf><span class="leise">{stueck(n)}</span><Knopf art="haupt" symbolRechts="weiter" onClick={weiter}>Weiter</Knopf></> : undefined}>
    <div><h1>Katalog</h1><p class="leise">{geht ? 'Tippe auf etwas, um zu sehen, wann es frei ist, und um es zu reservieren.' : 'Tippe auf etwas, um zu sehen, wann es frei ist. Reservieren geht noch nicht.'}</p></div>{hinweis}
    <div class="reihe"><Feld name="Im Katalog suchen" ohneTitel art="search" platzhalter="Suchen" wert={suche} setzen={setSuche} /><Chip an={art === null} onClick={() => setArt(null)}>Alles</Chip>{ARTEN.filter(([a]) => katalog.gegenstaende.some((x) => artVon(x) === a)).map(([a, x]) => <Chip key={a} an={art === a} onClick={() => setArt(a)}>{x}</Chip>)}{!!katalog.boxen.length && <Chip an={art === 'box'} onClick={() => setArt('box')}>Boxen</Chip>}<Chip an={nurFrei} onClick={() => setNurFrei(!nurFrei)}>Heute frei</Chip></div>
    {art === 'box' ? (boxen.length ? <div class="liste raster">{boxen.map((x) => <Stueck key={x.id} symbol="box" foto={foto(x.foto)} titel={x.name} text={`${inBox(x.id).length} verschiedene Dinge`} onClick={() => setBox(x.id)} />)}</div> : <Leer symbol="lupe" titel="Dazu passt nichts"><p>Versuch es mit einem anderen Wort.</p></Leer>)
      : liste.length ? <div class="liste raster">{liste.map((x) => <Stueck key={x.id} symbol={symbolVon(x as never)} foto={foto(x.foto)} farbe={x.hex} titel={x.name} text={wahl[x.id] ? `✓ ${wahl[x.id]} ausgewählt` : heuteFrei(x)} onClick={() => setOffen(x.id)} />)}</div> : <Leer symbol="lupe" titel="Dazu passt nichts"><p>Versuch es mit einem anderen Wort.</p></Leer>}
    <div class="reihe"><span class="leise dehnen">Stand: {uhr(zuletzt)}</span><Knopf onClick={datenschutz}>Datenschutz</Knopf></div>
    {b && !g && <Fenster titel={b.name} fuss={<Knopf onClick={() => setBox(null)}>Schließen</Knopf>}><div class="felder">
      <Frei feld={(d) => { const l = inBox(b.id); const da = l.filter((x) => freiVon(x, d, d, tag(0)) >= x.gesamtzahl).length; const weg = l.every((x) => !freiVon(x, d, d, tag(0))); return weg ? { text: 'weg', art: 'weg' } : da === l.length ? { text: 'alles' } : { text: 'teils', art: 'wenig' }; }} text="„alles“ heißt: Die ganze Box ist an dem Tag da." />
      <b>Das ist drin</b>{inBox(b.id).map((x) => <Zeile key={x.id} symbol={symbolVon(x as never)} foto={foto(x.foto)} farbe={x.hex} titel={x.name} text={`${x.gesamtzahl} insgesamt`} rechts={geht ? zaehler(x) : undefined} />)}
      {geht && <Knopf onClick={() => setWahl({ ...wahl, ...Object.fromEntries(inBox(b.id).filter((x) => !x.pause && x.gesamtzahl).map((x) => [x.id, x.gesamtzahl])) })}>Alles daraus auswählen</Knopf>}</div></Fenster>}
    {g && <Fenster titel={g.name} fuss={<Knopf art={wahl[g.id] ? 'tat' : undefined} onClick={() => setOffen(null)}>{wahl[g.id] ? 'Fertig' : 'Schließen'}</Knopf>}><div class="felder">{g.foto && <div class="grossbild"><Bild symbol={symbolVon(g as never)} foto={foto(g.foto)} /></div>}{g.beschreibung && <p class="absatz">{g.beschreibung}</p>}
      {(g.autoren || g.fsk || g.box) && <Steckbrief zeilen={[...(g.autoren ? [['Von', g.autoren] as [string, string]] : []), ...(g.fsk ? [['Ab', `${g.fsk} Jahren`] as [string, string]] : []), ...(g.box && boxName.has(g.box) ? [['Aus', boxName.get(g.box)] as [string, string]] : [])]} />}
      {g.pause ? <p>Das ist gerade nicht zu haben.</p> : <>{geht && <div class="reihe"><b class="dehnen">Wie viele brauchst du?</b>{zaehler(g)}</div>}
        <Frei feld={(d) => { const x = freiVon(g, d, d, tag(0)); return { text: String(x), ...(!x ? { art: 'weg' } : x < g.gesamtzahl ? { art: 'wenig' } : {}) }; }} text={`So viele von ${g.gesamtzahl} sind an dem Tag frei.`} /></>}</div></Fenster>}
  </Seite>;
}

/** Kalender zum Blättern, von heute bis zum letzten Tag, den man reservieren kann */
function Frei({ feld, text }: { feld: (tag: string) => Tagfeld; text: string }) {
  const erster = tag(0); const letzter = tag(UNTERWEGS.voraus); const [n, setN] = useState(0); const heute = new Date();
  const monat = (i: number) => { const d = new Date(heute.getFullYear(), heute.getMonth() + i, 1, 12); return { kurz: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, name: d.toLocaleDateString('de-DE', { month: 'long' }), jahr: d.getFullYear() }; };
  const m = monat(n); const blatt = (d: string) => (d < erster || d > letzter ? null : feld(d)); const knapp = n === 0 && tag(10).slice(0, 7) !== m.kurz; // am Monatsende steht der nächste Monat gleich darunter
  return <><div class="blaettern">{n > 0 ? <Knopf symbol="zurueck" onClick={() => setN(n - 1)}>{monat(n - 1).name}</Knopf> : <span />}<b>{m.name} {m.jahr}</b>{monat(n + 1).kurz <= letzter.slice(0, 7) ? <Knopf symbolRechts="weiter" onClick={() => setN(n + 1)}>{monat(n + 1).name}</Knopf> : <span />}</div>
    <Monat monat={m.kurz} feld={blatt} />{knapp && <><b>{monat(1).name} {monat(1).jahr}</b><Monat monat={monat(1).kurz} feld={blatt} /></>}<p class="leise">{text}</p></>;
}
