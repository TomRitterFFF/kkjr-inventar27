/* Stöbern: Katalog mit Wünschen und der Kalender für die nächsten 14 Tage */
import { useMemo, useState } from 'preact/hooks';
import { orteText, woLiegt, plaetzeVon, type Gegenstand, type Lage } from '../abgleich/bestand.ts';
import { auftragBauen, auftragSenden, KeineVerbindung, type Auftrag } from '../abgleich/server.ts';
import { Bild, Chip, Farbwahl, Feld, Fenster, FensterFertig, Hinweis, Karte, Knopf, Leer, Seite, Steckbrief, Stueck, Zeile } from '../bausteine/index.tsx';
import { Anleitungskopf, Anleitungstext } from '../bausteine/Anleitungstext.tsx';
import { wegZu, Wegweiser } from '../bausteine/Raumbild.tsx';
import { aehnliche, dosenKurz, enthaelt, familie, familienVon, farblich, farbworte, gleiche, istDose, zusammen } from '../kern/farben.ts';
import { freiImZeitraum } from '../kern/regeln.ts';
import { verschliessen } from '../kern/schluessel.ts';
import { foto, kaputt, kurz, Notbetrieb, stueck, symbolVon, tag, unbekannt, useScan, type KioskAngaben } from './gemeinsam.tsx';

const ARTEN: [string, string][] = [['', 'Ausstattung'], ['buch', 'Bücher'], ['film', 'Filme'], ['spray', 'Spraydosen']];
const artVon = (g: Gegenstand) => (ARTEN.some(([a]) => a && a === g.art) ? g.art! : '');
const freie = (l: Gegenstand[]) => l.reduce((n, g) => n + g.frei, 0);
const freiText = (l: Gegenstand[]) => (freie(l) ? `${freie(l)} frei` : l.map(kaputt).find(Boolean) ?? (l.every((g) => !g.gesamtzahl) ? 'gerade leer' : 'gerade ausgeliehen'));

export function Katalog({ sitzung, lage, zurStartseite, ausleihen }: KioskAngaben & { ausleihen: (g: Gegenstand) => void }) {
  const [art, setArt] = useState<string | null>(null);
  const [nurFrei, setNurFrei] = useState(false);
  const [farbe, setFarbe] = useState<string | null>(null);
  const [suche, setSuche] = useState('');
  const [offen, setOffen] = useState<number | null>(null);
  const [wunsch, setWunsch] = useState(false);
  const [fehler, setFehler] = useState(''); const [weg, setWeg] = useState(false);
  useScan((f, code) => { setFehler(''); if (f?.art === 'gegenstand') setOffen(f.gegenstand.id); else if (f?.art === 'box') setSuche(f.box.name); else { setFehler(f ? 'Scanne bitte den Code auf der Box oder dem Gegenstand.' : unbekannt(code)); return false; } }, true);
  const dosen = lage.gegenstaende.filter(istDose);
  const passend = lage.gegenstaende.filter((g) => (art === null || artVon(g) === art) && (!nurFrei || g.frei) && (art !== 'spray' || !farbe || familie(g.hex) === farbe) && enthaelt(suche, g.name, g.code, g.beschreibung, g.autoren, g.box ? lage.boxen.get(g.box)?.name : null, farbworte(g)));
  const liste = zusammen(art === 'spray' ? farblich(passend) : passend);
  const g = lage.gegenstaende.find((x) => x.id === offen);
  const alle = g ? gleiche(g, lage.gegenstaende) : []; const zuerst = alle.find((x) => x.frei) ?? g; const boxen = [...new Set(alle.map((x) => x.box && lage.boxen.get(x.box)?.name).filter(Boolean))].join(', '); // dieselbe Farbe kann in mehreren Boxen liegen
  const aehnlich = g && istDose(g) ? aehnliche(g, dosen.filter((x) => x.frei)) : [];
  const dorthin = g ? wegZu(lage.plan, lage.lager, alle.filter((x) => x.frei || alle.length === 1).flatMap((x) => plaetzeVon(x, lage).map((platz) => ({ platz, name: x.name, hex: x.hex })))) : null;
  const anleitungen = g ? lage.anleitungen.filter((a) => a.zu?.some((z) => (z.typ === 'artikel' ? z.id === g.id : z.id === g.box))) : [];
  return <Seite hilfe="katalog" bereich="stoebern" links={<Knopf symbol="zurueck" onClick={zurStartseite}>Zurück</Knopf>} mitte={<b class="gross">Katalog</b>} rechts={<Knopf aus={lage.verbindung !== 'da' || !sitzung.schluessel} onClick={() => setWunsch(true)}>Etwas wünschen</Knopf>}>
    {fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : <Notbetrieb lage={lage} />}
    <div class="reihe"><Feld name="Im Katalog suchen" ohneTitel art="search" platzhalter="Suchen" wert={suche} setzen={setSuche} /><Chip an={art === null} onClick={() => setArt(null)}>Alles</Chip>{ARTEN.filter(([a]) => lage.gegenstaende.some((x) => artVon(x) === a)).map(([a, n]) => <Chip key={a} an={art === a} onClick={() => setArt(a)}>{n}</Chip>)}<Chip an={nurFrei} onClick={() => setNurFrei(!nurFrei)}>Gerade frei</Chip></div>
    {art === 'spray' && <Farbwahl farben={familienVon(dosen)} aktiv={farbe} wahl={setFarbe} />}
    {liste.length ? <div class="liste raster">{liste.map((l) => ({ l, x: l[0]! })).map(({ l, x }) => <Stueck key={x.id} symbol={symbolVon(x)} foto={foto(x.foto)} farbe={x.hex} titel={x.name} text={freiText(l)} onClick={() => setOffen(x.id)} />)}</div> : <Leer symbol="lupe" titel="Dazu passt nichts"><p>Versuch es mit einem anderen Wort.</p></Leer>}
    {g && <Fenster titel={g.name} fuss={<><Knopf onClick={() => setOffen(null)}>Schließen</Knopf>{dorthin && <Knopf symbol="plan" onClick={() => setWeg(true)}>Wo ist das?</Knopf>}<Knopf art="tat" symbol="hoch" aus={!freie(alle)} onClick={() => ausleihen(zuerst!)}>Ausleihen</Knopf></>}><div class="felder">{g.foto && <div class="grossbild"><Bild symbol={symbolVon(g)} foto={foto(g.foto)} /></div>}{g.beschreibung && <p class="absatz">{g.beschreibung}</p>}
      <Steckbrief zeilen={[['Frei', !freie(alle) && kaputt(g) || `${freie(alle)} von ${alle.reduce((n, x) => n + x.gesamtzahl, 0)}`], ...(g.autoren ? [['Von', g.autoren] as [string, string]] : []), ...(g.fsk ? [['Ab', `${g.fsk} Jahren`] as [string, string]] : []), ...(boxen ? [['Box', boxen] as [string, string]] : []), ['Platz', alle.length === 1 ? woLiegt(g, lage) : orteText([...new Set(alle.flatMap((x) => plaetzeVon(x, lage)))], lage)]]} />
      {!!aehnlich.length && <><h3>Ähnliche Farben, die da sind</h3><div class="raster klein">{aehnlich.map((x) => <Stueck key={x.id} symbol="farbe" farbe={x.hex} titel={dosenKurz(x)} text={freiText(gleiche(x, dosen))} onClick={() => setOffen(x.id)} />)}</div></>}
      {anleitungen.map((a) => <div key={a.id}><h3>{a.titel}</h3><Anleitungskopf stil={a.stil} />{Object.entries(lage.bilder).filter(([n]) => n.startsWith(`anleitung:${a.id}:`)).map(([n, f]) => <div class="grossbild" key={n}><Bild symbol="info" foto={foto(f)} /></div>)}<Anleitungstext text={a.text ?? ''} bild={(k) => foto(lage.bilder[`anbild:${k}`])} farbe={a.stil?.farbe} /></div>)}</div></Fenster>}
    {dorthin && weg && <Wegweiser weg={dorthin} zu={() => setWeg(false)} />}
    {wunsch && <Wunsch schloss={sitzung.schluessel!.schloss} zu={() => setWunsch(false)} />}
  </Seite>;
}
function Wunsch({ schloss, zu }: { schloss: string; zu: () => void }) {
  const [text, setText] = useState(''); const [fehler, setFehler] = useState(''); const [laeuft, setLaeuft] = useState(false); const [fertig, setFertig] = useState(false); const [offen, setOffen] = useState<Auftrag | null>(null);
  if (fertig) return <FensterFertig titel="Danke für deine Idee!" text="Dein Wunsch ist beim Team angekommen." zu={zu} />;
  const senden = async () => {
    if (text.trim().length < 3) return setFehler('Schreib bitte dazu, was du dir wünschst.');
    setLaeuft(true); setFehler(''); let a = offen;
    try { a ??= await auftragBauen('POST wuensche', async (nr) => ({ geheim: await verschliessen({ text: text.trim() }, schloss, nr) })); await auftragSenden(a, 8000, [500]); setFertig(true); }
    catch (e) { setOffen(e instanceof KeineVerbindung ? a : null); setFehler(e instanceof KeineVerbindung ? 'Keine Antwort vom Server. Versuch es bitte gleich noch einmal, dein Wunsch zählt nur einmal.' : (e as Error).message); setLaeuft(false); }
  };
  return <Fenster titel="Was sollen wir anschaffen?" fuss={<><Knopf aus={laeuft} onClick={zu}>Abbrechen</Knopf><Knopf art="tat" aus={laeuft} onClick={senden}>Wunsch abschicken</Knopf></>}><div class="felder">{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}<Feld gross mehrzeilig name="Dein Wunsch" platzhalter="z. B. ein zweites Schwungtuch" hilfe="Nur das Team kann ihn lesen." wert={text} setzen={(x) => { setOffen(null); setText(x); }} /></div></Fenster>;
}

const TAGE = 14;
/** Belegung je Gegenstand: Ausleihen und Vormerkungen in einem Zug sortiert, damit es auch bei Hunderten schnell bleibt */
export function belegung(lage: Lage, tage: string[], heute: string) {
  const weg = new Map<number, { menge: number; bis: string | null }[]>(); const vor = new Map<number, { menge: number; von: string; bis: string }[]>();
  const dazu = <T,>(m: Map<number, T[]>, id: number, x: T) => { const l = m.get(id); if (l) l.push(x); else m.set(id, [x]); };
  for (const a of lage.ausleihen) for (const p of a.positionen) if (p.gegenstand && p.menge > p.menge_zurueck) dazu(weg, p.gegenstand, { menge: p.menge - p.menge_zurueck, bis: a.rueckgabe_geplant });
  for (const v of lage.vormerkungen) if (v.bis >= heute) for (const p of v.positionen) dazu(vor, p.artikel_id, { menge: p.menge, von: v.von, bis: v.bis });
  return lage.gegenstaende.map((g) => ({ g, belegt: weg.has(g.id) || vor.has(g.id), frei: tage.map((t) => freiImZeitraum(g, weg.get(g.id) ?? [], vor.get(g.id) ?? [], t, t, heute)) }));
}
export function Kalender({ lage, zurStartseite, vormerken, abholen }: KioskAngaben & { vormerken: () => void; abholen: (id: number) => void }) {
  const [alle, setAlle] = useState(false); const [suche, setSuche] = useState('');
  const heute = tag(0); const tage = useMemo(() => Array.from({ length: TAGE }, (_, i) => tag(i)), [heute]);
  const zeilen = useMemo(() => { // gleiche Spraydosen aus mehreren Boxen sind eine Zeile
    const je = new Map(belegung(lage, tage, heute).map((z) => [z.g.id, z]));
    return zusammen(lage.gegenstaende).map((l) => { const z = l.map((g) => je.get(g.id)!); return z.length === 1 ? z[0]! : { g: { ...z[0]!.g, gesamtzahl: l.reduce((n, g) => n + g.gesamtzahl, 0) }, belegt: z.some((x) => x.belegt), frei: tage.map((_, i) => z.reduce((n, x) => n + x.frei[i]!, 0)) }; });
  }, [lage.gegenstaende, lage.ausleihen, lage.vormerkungen, heute]);
  const t = suche.trim(); const liste = zeilen.filter((z) => (alle || t || z.belegt) && enthaelt(t, z.g.name, farbworte(z.g))).slice(0, 200);
  const bald = lage.vormerkungen.filter((v) => v.bis >= heute).sort((a, b) => a.von.localeCompare(b.von));
  const da = lage.verbindung === 'da';
  return <Seite hilfe="kalender" bereich="stoebern" links={<Knopf symbol="zurueck" onClick={zurStartseite}>Zurück</Knopf>} mitte={<b class="gross">Was ist gerade frei?</b>} rechts={<Knopf symbol="kalender" aus={!da} onClick={vormerken}>Etwas vormerken</Knopf>}>
    <Notbetrieb lage={lage} />
    {!da && lage.verbindung === 'weg' && <p class="leise">Vormerken geht wieder, sobald das Internet da ist.</p>}
    <div class="reihe"><Feld name="Gegenstand suchen" ohneTitel art="search" platzhalter="Gegenstand suchen" wert={suche} setzen={setSuche} /><Chip an={!alle} onClick={() => setAlle(false)}>Nur Ausgeliehenes und Vorgemerktes</Chip><Chip an={alle} onClick={() => setAlle(true)}>Alles</Chip></div>
    <Karte><div class="liste">{liste.length ? <table class="tage"><thead><tr><th>So viele sind frei</th>{tage.map((d) => <th key={d}>{new Date(`${d}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'short' })}<br />{Number(d.slice(8))}.{Number(d.slice(5, 7))}.</th>)}</tr></thead>
      <tbody>{liste.map(({ g, frei }) => <tr key={g.id}><th>{g.name}</th>{frei.map((n, i) => <td key={i} class={!n ? 'weg' : n < g.gesamtzahl ? 'wenig' : ''}>{n}</td>)}</tr>)}</tbody></table> : <p class="leise">{t ? 'Dazu passt nichts.' : 'In den nächsten zwei Wochen ist alles frei.'}</p>}</div></Karte>
    {!!bald.length && <Karte><h2>Vorgemerkt</h2><div class="liste">{bald.map((v) => <Zeile key={v.id} symbol="kalender" titel={v.positionen.map((p) => `${p.artikel_name}${p.menge > 1 ? ` (${stueck(p.menge)})` : ''}`).join(', ')} text={v.von === v.bis ? kurz(v.von) : `${kurz(v.von)} bis ${kurz(v.bis)}`} rechts={v.von <= tag(1) ? <Knopf symbol="hoch" onClick={() => abholen(v.id)}>Jetzt abholen</Knopf> : undefined} />)}</div></Karte>}
  </Seite>;
}
