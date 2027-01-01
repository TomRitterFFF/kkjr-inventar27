/* Stöbern: Katalog mit Wünschen und der Kalender für die nächsten 14 Tage */
import { useMemo, useState } from 'preact/hooks';
import { orteText, rueckgabetage, woLiegt, plaetzeVon, type Box, type Fund, type Gegenstand, type Lage } from '../abgleich/bestand.ts';
import { Auswahl, Bild, Chip, Farbwahl, Feld, Fenster, Hinweis, Karte, Knopf, Leer, Seite, Steckbrief, Stueck, Zeile } from '../bausteine/index.tsx';
import { wegZu, Wegweiser } from '../bausteine/Raumbild.tsx';
import { aehnliche, dosenKurz, enthaelt, familie, familienVon, farblich, farbworte, gleiche, inhaltText, istDose, zusammen } from '../kern/farben.ts';
import { freiImZeitraum } from '../kern/regeln.ts';
import { anleitungenZu, useAnleitungen } from './Anleitungen.tsx';
import type { Anfang } from './Ausleihen.tsx';
import { foto, KameraKnopf, kaputt, kurz, Notbetrieb, schoen, stueck, symbolVon, tag, unbekannt, useRegallicht, useScan, type KioskAngaben } from './gemeinsam.tsx';
import { MailFenster } from './Mail.tsx';
import { Wunsch } from './Wunsch.tsx';

const ARTEN: [string, string][] = [['', 'Ausstattung'], ['buch', 'Bücher'], ['film', 'Filme'], ['spray', 'Spraydosen']];
const ALTER: [number, string][] = [[0, 'Für alle'], [6, 'Bis 6'], [12, 'Bis 12'], [16, 'Bis 16']];
const artVon = (g: Gegenstand) => (ARTEN.some(([a]) => a && a === g.art) ? g.art! : '');
const freie = (l: Gegenstand[]) => l.reduce((n, g) => n + g.frei, 0);
const freiText = (l: Gegenstand[], wann?: Map<number, string>) => { const da = wann && l.flatMap((g) => wann.get(g.id) ?? []).sort()[0]; return freie(l) ? `${freie(l)} frei` : l.map(kaputt).find(Boolean) ?? (l.every((g) => !g.gesamtzahl) ? 'gerade leer' : da ? `ausgeliehen bis etwa ${kurz(da)}` : 'gerade ausgeliehen'); };

export function Katalog({ sitzung, lage, zurStartseite, kamera, ausleihen }: KioskAngaben & { ausleihen: (f: Fund) => void }) {
  const [art, setArt] = useState<string | null>(null);
  const [nurFrei, setNurFrei] = useState(false);
  const [farbe, setFarbe] = useState<string | null>(null);
  const [suche, setSuche] = useState('');
  const [alter, setAlter] = useState<number | null>(null);
  const [offen, setOffen] = useState<number | null>(null); const [box, setBox] = useState<Box | null>(null); const an = useAnleitungen({ lage, sitzung });
  const wann = useMemo(() => rueckgabetage(lage, tag(0)), [lage.ausleihen]);
  const [wunsch, setWunsch] = useState(false); const [mail, setMail] = useState(false);
  const [fehler, setFehler] = useState(''); const [weg, setWeg] = useState(false);
  useScan((f, code) => { setFehler(''); if (f?.art === 'gegenstand') { setBox(null); setOffen(f.gegenstand.id); } else if (f?.art === 'box') { setOffen(null); setBox(f.box); } else { setFehler(f ? 'Scanne bitte den Code auf der Box oder dem Gegenstand.' : unbekannt(code)); return false; } }, true);
  const dosen = lage.gegenstaende.filter(istDose);
  const passend = lage.gegenstaende.filter((g) => (art === null || (art === 'verbrauch' ? g.verbrauch && !istDose(g) : artVon(g) === art)) && (art !== 'film' || alter === null || g.fsk <= alter) && (!nurFrei || g.frei) && (art !== 'spray' || !farbe || familie(g.hex) === farbe) && enthaelt(suche, g.name, g.code, g.beschreibung, g.autoren, g.box ? lage.boxen.get(g.box)?.name : null, farbworte(g)));
  const liste = zusammen(art === 'spray' ? farblich(passend) : passend);
  const inBox = (id: number) => lage.gegenstaende.filter((x) => x.box === id); const kisten = art === 'boxen' ? [...lage.boxen.values()].map((b) => ({ b, l: inBox(b.id) })).filter(({ b, l }) => l.length && (!nurFrei || freie(l)) && enthaelt(suche, b.name, b.code, ...l.map((x) => x.name))) : [];
  const daVon = (l: Gegenstand[]) => { const n = l.filter((x) => x.frei).length; return n === l.length ? 'komplett verfügbar' : n ? `${n} von ${l.length} Gegenständen verfügbar` : 'gerade ausgeliehen'; };
  const g = lage.gegenstaende.find((x) => x.id === offen);
  const alle = g ? gleiche(g, lage.gegenstaende) : []; const zuerst = alle.find((x) => x.frei) ?? g; const boxen = [...new Set(alle.map((x) => x.box && lage.boxen.get(x.box)?.name).filter(Boolean))].join(', '); // dieselbe Farbe kann in mehreren Boxen liegen
  const aehnlich = g && istDose(g) ? aehnliche(g, dosen.filter((x) => x.frei)) : [];
  const dorthin = g ? wegZu(lage.plan, lage.lager, alle.filter((x) => x.frei || alle.length === 1).flatMap((x) => plaetzeVon(x, lage).map((platz) => ({ platz, name: x.name, hex: x.hex })))) : null;
  const anleitungen = g ? anleitungenZu(lage, new Set([g.id]), new Set(g.box ? [g.box] : [])) : box ? anleitungenZu(lage, new Set(), new Set([box.id])) : []; const zurBox = box ? wegZu(lage.plan, lage.lager, box.platz ? [{ platz: box.platz, name: box.name }] : []) : null;
  useRegallicht(lage, !weg ? [] : g ? alle.filter((x) => x.frei || alle.length === 1).flatMap((x) => plaetzeVon(x, lage)) : box?.platz ? [box.platz] : []);
  return <Seite hilfe="katalog" bereich="stoebern" links={<Knopf symbol="zurueck" onClick={zurStartseite}>Zurück</Knopf>} mitte={<b class="gross">Katalog</b>} rechts={<>{lage.mails.includes('katalog') && <Knopf aus={lage.verbindung !== 'da'} onClick={() => setMail(true)}>Katalog per Mail</Knopf>}<Knopf aus={lage.verbindung !== 'da' || !sitzung.schluessel} onClick={() => setWunsch(true)}>Etwas wünschen</Knopf></>}>{mail && <MailFenster zu={() => setMail(false)} />}
    {fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : <Notbetrieb lage={lage} />}
    <div class="reihe"><Feld name="Im Katalog suchen" ohneTitel art="search" platzhalter="Suchen" wert={suche} setzen={setSuche} /><Chip an={nurFrei} onClick={() => setNurFrei(!nurFrei)}>Gerade frei</Chip><KameraKnopf kamera={kamera} /></div>
    <div class="umbruch"><Chip an={art === null} onClick={() => setArt(null)}>Alles</Chip>{ARTEN.filter(([a]) => lage.gegenstaende.some((x) => artVon(x) === a)).map(([a, n]) => <Chip key={a} an={art === a} onClick={() => setArt(a)}>{n}</Chip>)}{lage.gegenstaende.some((x) => x.verbrauch && !istDose(x)) && <Chip an={art === 'verbrauch'} onClick={() => setArt('verbrauch')}>Zum Aufbrauchen</Chip>}{!!lage.boxen.size && <Chip an={art === 'boxen'} onClick={() => setArt('boxen')}>Ganze Boxen</Chip>}</div>
    {art === 'film' && lage.gegenstaende.some((x) => artVon(x) === 'film' && x.fsk) && <div class="umbruch"><Chip an={alter === null} onClick={() => setAlter(null)}>Jedes Alter</Chip>{ALTER.map(([n, t]) => <Chip key={n} an={alter === n} onClick={() => setAlter(n)}>{t}</Chip>)}</div>}
    {art === 'spray' && <Farbwahl farben={familienVon(dosen)} aktiv={farbe} wahl={setFarbe} />}
    {kisten.length ? <div class="liste raster">{kisten.map(({ b, l }) => <Stueck key={b.id} symbol="box" foto={foto(b.foto)} titel={b.name} text={daVon(l)} onClick={() => setBox(b)} />)}</div> : art !== 'boxen' && liste.length ? <div class="liste raster">{liste.map((l) => ({ l, x: l[0]! })).map(({ l, x }) => <Stueck key={x.id} symbol={symbolVon(x)} foto={foto(x.foto)} farbe={x.hex} titel={x.name} text={freiText(l, wann)} onClick={() => setOffen(x.id)} />)}</div> : <Leer symbol="lupe" titel="Dazu passt nichts"><p>Versuch es mit einem anderen Wort.</p></Leer>}
    {box && !g && <Fenster titel={box.name} fuss={<><Knopf onClick={() => setBox(null)}>Schließen</Knopf>{zurBox && <Knopf symbol="plan" onClick={() => setWeg(true)}>Wo ist das?</Knopf>}<Knopf art="tat" symbol="hoch" aus={!freie(inBox(box.id))} onClick={() => ausleihen({ art: 'box', box })}>Ganze Box ausleihen</Knopf></>}><div class="felder">{box.foto && <div class="grossbild"><Bild symbol="box" foto={foto(box.foto)} /></div>}
      <Steckbrief zeilen={[['Inhalt', inhaltText(inBox(box.id), 4)], ['Stand', daVon(inBox(box.id))], ['Platz', woLiegt({ box: box.id, platz: null }, lage)]]} />
      <div class="raster klein">{zusammen(inBox(box.id)).map((l) => <Stueck key={l[0]!.id} symbol={symbolVon(l[0]!)} foto={foto(l[0]!.foto)} farbe={l[0]!.hex} titel={l[0]!.name} text={freiText(l, wann)} onClick={() => setOffen(l[0]!.id)} />)}</div>{anleitungen.map(an.zeigen)}</div></Fenster>}
    {g && <Fenster titel={g.name} fuss={<><Knopf onClick={() => setOffen(null)}>{box ? 'Zurück zur Box' : 'Schließen'}</Knopf>{dorthin && <Knopf symbol="plan" onClick={() => setWeg(true)}>Wo ist das?</Knopf>}<Knopf art="tat" symbol="hoch" aus={!freie(alle)} onClick={() => ausleihen({ art: 'gegenstand', gegenstand: zuerst! })}>Ausleihen</Knopf></>}><div class="felder">{g.foto && <div class="grossbild"><Bild symbol={symbolVon(g)} foto={foto(g.foto)} /></div>}{g.beschreibung && <p class="absatz">{g.beschreibung}</p>}
      <Steckbrief zeilen={[['Frei', !freie(alle) && kaputt(g) || `${freie(alle)} von ${alle.reduce((n, x) => n + x.gesamtzahl, 0)}`], ...(!freie(alle) && !kaputt(g) && wann.has(g.id) ? [['Zurück', `etwa am ${kurz(wann.get(g.id)!)}`] as [string, string]] : []), ...(g.autoren ? [['Von', g.autoren] as [string, string]] : []), ...(g.fsk ? [['Ab', `${g.fsk} Jahren`] as [string, string]] : []), ...(boxen ? [['Box', boxen] as [string, string]] : []), ['Platz', alle.length === 1 ? woLiegt(g, lage) : orteText([...new Set(alle.flatMap((x) => plaetzeVon(x, lage)))], lage)]]} />
      {!!aehnlich.length && <><h3>Ähnliche Farben, die frei sind</h3><div class="raster klein">{aehnlich.map((x) => <Stueck key={x.id} symbol="farbe" farbe={x.hex} titel={dosenKurz(x)} text={freiText(gleiche(x, dosen))} onClick={() => setOffen(x.id)} />)}</div></>}
      {anleitungen.map(an.zeigen)}</div></Fenster>}
    {weg && (dorthin ?? zurBox) && <Wegweiser weg={(dorthin ?? zurBox)!} zu={() => setWeg(false)} />}{an.fenster}
    {wunsch && <Wunsch lage={lage} schloss={sitzung.schluessel!.schloss} zu={() => setWunsch(false)} />}
  </Seite>;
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
const WOCHEN = 26; // so weit lässt sich vorblättern
export function Kalender({ lage, zurStartseite, vormerken, abholen }: KioskAngaben & { vormerken: (a?: Anfang) => void; abholen: (id: number) => void }) {
  const [alle, setAlle] = useState(false); const [suche, setSuche] = useState(''); const [woche, setWoche] = useState(0); const [box, setBox] = useState(''); const [feld, setFeld] = useState<{ ids: number[]; tag: string } | null>(null);
  const heute = tag(0); const tage = useMemo(() => Array.from({ length: TAGE }, (_, i) => tag(i + woche * 7)), [heute, woche]);
  const zeilen = useMemo(() => { // gleiche Spraydosen aus mehreren Boxen sind eine Zeile
    const je = new Map(belegung(lage, tage, heute).map((z) => [z.g.id, z]));
    return zusammen(lage.gegenstaende.filter((g) => !box || String(g.box ?? 0) === box)).map((l) => { const z = l.map((g) => je.get(g.id)!); return { g: { ...z[0]!.g, gesamtzahl: l.reduce((n, g) => n + g.gesamtzahl, 0) }, ids: l.map((g) => g.id), belegt: z.some((x) => x.belegt), frei: tage.map((_, i) => z.reduce((n, x) => n + x.frei[i]!, 0)) }; });
  }, [lage.gegenstaende, lage.ausleihen, lage.vormerkungen, tage, box]);
  const t = suche.trim(); const liste = zeilen.filter((z) => (alle || t || z.belegt) && enthaelt(t, z.g.name, z.g.code, farbworte(z.g))).slice(0, 200);
  const bald = lage.vormerkungen.filter((v) => v.bis >= heute).sort((a, b) => a.von.localeCompare(b.von));
  const da = lage.verbindung === 'da'; const boxen = [...lage.boxen.values()].filter((b) => lage.gegenstaende.some((g) => g.box === b.id)).sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
  return <Seite hilfe="kalender" bereich="stoebern" links={<Knopf symbol="zurueck" onClick={zurStartseite}>Zurück</Knopf>} mitte={<b class="gross">Was ist gerade frei?</b>} rechts={<Knopf symbol="kalender" aus={!da} onClick={() => vormerken()}>Etwas vormerken</Knopf>}>
    <Notbetrieb lage={lage} />
    {!da && lage.verbindung === 'weg' && <p class="leise">Vormerken geht wieder, sobald das Internet da ist.</p>}
    <div class="reihe"><Feld name="Gegenstand suchen" ohneTitel art="search" platzhalter="Gegenstand suchen" wert={suche} setzen={setSuche} /><Auswahl name="Box" ohneTitel leer="Alle Boxen" wert={box} setzen={setBox} wahl={[...boxen.map((b) => ({ wert: String(b.id), name: b.name })), { wert: '0', name: 'Ohne Box' }]} /><Chip an={!alle} onClick={() => setAlle(false)}>Nur Ausgeliehenes und Vorgemerktes</Chip><Chip an={alle} onClick={() => setAlle(true)}>Alles</Chip></div>
    <Karte><div class="reihe"><Knopf name="Eine Woche früher" symbol="zurueck" aus={!woche} onClick={() => setWoche(woche - 1)} /><b>{kurz(tage[0]!)} bis {kurz(tage.at(-1)!)}</b><Knopf name="Eine Woche später" symbol="weiter" aus={woche >= WOCHEN} onClick={() => setWoche(woche + 1)} />{woche > 0 && <Knopf onClick={() => setWoche(0)}>Ab heute</Knopf>}<span class="dehnen" /><span class="leise">Tippe auf einen Tag, dann siehst du mehr</span></div>
      <div class="liste">{liste.length ? <table class="tage"><thead><tr><th>So viele sind frei</th>{tage.map((d) => <th key={d}>{new Date(`${d}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'short' })}<br />{Number(d.slice(8))}.{Number(d.slice(5, 7))}.</th>)}</tr></thead>
      <tbody>{liste.map(({ g, ids, frei }) => <tr key={g.id}><th>{g.name}</th>{frei.map((n, i) => <td key={i} class={!n ? 'weg' : n < g.gesamtzahl ? 'wenig' : ''}><button type="button" aria-label={`${g.name}, ${kurz(tage[i]!)}: ${n} frei`} onClick={() => setFeld({ ids, tag: tage[i]! })}>{n}</button></td>)}</tr>)}</tbody></table> : <p class="leise">{t ? 'Dazu passt nichts.' : 'In diesen zwei Wochen ist alles frei.'}</p>}</div></Karte>
    {!!bald.length && <Karte><h2>Vorgemerkt</h2><div class="liste">{bald.map((v) => <Zeile key={v.id} symbol="kalender" titel={vorgemerktes(v)} text={v.von === v.bis ? kurz(v.von) : `${kurz(v.von)} bis ${kurz(v.bis)}`} rechts={v.von <= tag(1) ? <Knopf symbol="hoch" onClick={() => abholen(v.id)}>Jetzt abholen</Knopf> : undefined} />)}</div></Karte>}
    {feld && <Tagesfeld lage={lage} {...feld} heute={heute} zu={() => setFeld(null)} vormerken={vormerken} />}
  </Seite>;
}
export const vorgemerktes = (v: Lage['vormerkungen'][number]) => v.positionen.map((p) => `${p.artikel_name}${p.menge > 1 ? ` (${stueck(p.menge)})` : ''}`).join(', ');
/** Ein Gegenstand an einem Tag, ohne Namen */
function Tagesfeld({ lage, ids, tag: d, heute, zu, vormerken }: { lage: Lage; ids: number[]; tag: string; heute: string; zu: () => void; vormerken: (a: Anfang) => void }) {
  const dinge = lage.gegenstaende.filter((g) => ids.includes(g.id)); const g = dinge[0]; if (!g) return null; const summe = (l: { menge: number }[]) => l.reduce((n, x) => n + x.menge, 0);
  const weg = lage.ausleihen.flatMap((a) => a.positionen.filter((p) => p.gegenstand && ids.includes(p.gegenstand) && p.menge > p.menge_zurueck).map((p) => ({ menge: p.menge - p.menge_zurueck, bis: a.rueckgabe_geplant })));
  const vor = lage.vormerkungen.filter((v) => v.bis >= heute).flatMap((v) => v.positionen.filter((p) => ids.includes(p.artikel_id)).map((p) => ({ menge: p.menge, von: v.von, bis: v.bis }))).sort((a, b) => a.von.localeCompare(b.von));
  const frei = belegung({ ...lage, gegenstaende: dinge }, [d], heute).reduce((n, z) => n + z.frei[0]!, 0); const sperre = dinge.map(kaputt).find(Boolean);
  return <Fenster titel={g.name} fuss={<><Knopf onClick={zu}>Schließen</Knopf><Knopf art="tat" symbol="kalender" aus={lage.verbindung !== 'da' || !frei} onClick={() => vormerken({ fund: { art: 'gegenstand', gegenstand: g }, von: d })}>Ab diesem Tag vormerken</Knopf></>}><div class="felder"><p>{schoen(d)}</p>
    <Steckbrief zeilen={[['Frei', `${frei} von ${dinge.reduce((n, x) => n + x.gesamtzahl, 0)}`], ...(weg.length ? [['Ausgeliehen', stueck(summe(weg))] as [string, string]] : []), ...(vor.length ? [['Vorgemerkt', stueck(summe(vor))] as [string, string]] : [])]} />
    {sperre && <Hinweis art="achtung">{sperre[0]!.toUpperCase() + sperre.slice(1)}.</Hinweis>}
    {!!weg.length && <><h3>Kommt zurück</h3>{weg.map((x, i) => <p key={i}>{stueck(x.menge)}: {!x.bis ? 'Tag noch offen' : x.bis < heute ? `sollte am ${kurz(x.bis)} zurück sein` : `etwa am ${kurz(x.bis)}`}</p>)}</>}
    {!!vor.length && <><h3>Vorgemerkt</h3>{vor.map((x, i) => <p key={i}>{stueck(x.menge)}: {x.von === x.bis ? kurz(x.von) : `${kurz(x.von)} bis ${kurz(x.bis)}`}</p>)}</>}</div></Fenster>;
}
