/* Regale und Orte, Umräumen per Scan und der Raumplan */
import { useEffect, useRef, useState } from 'preact/hooks';
import { faecherVon, orteText, plaetzeVon, type Ding, type Gegenstand, type Lager, type Plan, type Raum } from '../abgleich/bestand.ts';
import { Weiterunten, Detail, Auswahl, Chip, Feld, Fenster, Hinweis, Karte, Kennzeichen, Knopf, Leer, Reiter, Rueckfrage, Zeile } from '../bausteine/index.tsx';
import { grenzen, Raumbild, Regalbild, type Inhalt } from '../bausteine/Raumbild.tsx';
import { istDose } from '../kern/farben.ts';
import { fachVon, plaetze, platzText, type Regal } from '../kern/regeln.ts';
import { foto, symbolVon, unbekannt, useScan } from '../kiosk/gemeinsam.tsx';
import { LichtSeite } from './Regallicht.tsx';
import { boxWahl, ding, gemeint, imRegal, mehrzahl, ohnePlatz, passt, platzWahl, Tippt, useGemeinsam, useTun, VSeite, zielAus, type Rahmen, type Tun } from './gemeinsam.tsx';

const REITER = ['Regale und Orte', 'Umräumen', 'Raumplan', 'Licht am Regal'];
export function LagerSeite({ r }: { r: Rahmen }) {
  const [reiter, setReiter] = useState(r.ziel?.art === 'reiter' ? String(r.ziel.id) : REITER[0]!); const [ziel, setZiel] = useState(''); const oben = <Reiter namen={REITER} aktiv={reiter} wahl={(x) => { setZiel(''); setReiter(x); }} />;
  return reiter === 'Umräumen' ? <Umraeumen r={r} oben={oben} anfang={ziel} /> : reiter === 'Raumplan' ? <Raumplan r={r} oben={oben} /> : reiter === 'Licht am Regal' ? <LichtSeite r={r} oben={oben} /> : <Regale r={r} oben={oben} hinein={(p) => { setZiel(p); setReiter('Umräumen'); }} />;
}
type Teil = { r: Rahmen; oben: preact.ComponentChildren };
/** vorher: wo alles lag, so wie der Server es geantwortet hat */
interface Zuletzt { text: string; vorher: object[] }
const zuruecknehmen = async (tun: Tun, x: Zuletzt) => { await tun.senden('POST zurueckraeumen', { teile: x.vorher }); return 'Zurückgenommen. Alles steht wieder da, wo es vorher eingetragen war.'; };

function Regale({ r, oben, hinein }: Teil & { hinein: (platz: string) => void }) {
  const { v } = r; const lager = v.lage.lager; const tun = useTun(r.sitzung); const [wahl, setWahl] = useState(''); const [offen, setOffen] = useState<{ art: 'regal' | 'ort'; id: string | null } | null>(null); const [frage, setFrage] = useState(false); const [fach, setFach] = useState(''); const [ebene, setEbene] = useState(''); const [letztes, setLetztes] = useState<Zuletzt | null>(null);
  const lagerFassung = v.einstellungen.lager?.fassung ?? 0;
  const speichern = (neu: Lager) => tun.senden('PUT einstellungen', { name: 'lager', fassung: lagerFassung, inhalt: neu });
  const anzahl = (p: string) => { const x = imRegal(v, p); return x.boxen.length + x.dinge.length; };
  const orte = [...lager.regale.map((x) => ({ wert: `R:${x.id}`, art: 'regal' as const, id: x.id, name: x.name, text: `${mehrzahl(x.ebenen, 'Ebene', 'Ebenen')}${x.faecher ? ` mit je ${x.faecher} Fächern` : ''}`, n: v.boxen.filter((b) => b.platz?.startsWith(`R:${x.id}:`)).length + v.gegenstaende.filter((g) => !g.box && plaetzeVon(g, v.lage).some((p) => p.startsWith(`R:${x.id}:`))).length })), ...lager.orte.map((x) => ({ wert: `O:${x.id}`, art: 'ort' as const, id: x.id, name: x.name, text: 'sonstiger Ort', n: anzahl(`O:${x.id}`) }))];
  const o = orte.find((x) => x.wert === wahl); const hier = o ? plaetze(lager).filter((p) => p.platz === o.wert || p.platz.startsWith(`${o.wert}:`)) : [];
  const flach = o?.art === 'regal' ? lager.regale.find((x) => x.id === o.id && !x.faecher) : undefined; const zeigen = ebene ? hier.filter((p) => p.platz === ebene) : hier;
  const regal = o?.art === 'regal' ? lager.regale.find((x) => x.id === o.id && x.faecher) : undefined; const reihe = useRef<Promise<unknown>>(Promise.resolve());
  /** Fach antippen oder scannen, dann scannen, was hineingehört */
  useScan((f, code) => {
    if (offen || frage) return null;
    if (f?.art === 'platz') { setWahl(f.platz.split(':').slice(0, 2).join(':')); setEbene(f.platz.startsWith('R:') && !fachVon(f.platz) ? f.platz : ''); setLetztes(null); setFach(fachVon(f.platz) ? f.platz : ''); tun.setFehler(''); return tun.setGut(fachVon(f.platz) ? `${platzText(f.platz, lager)}: Scannt jetzt, was hineingehört.` : ''); }
    if (!regal || !fach) { const z = zielAus(f); return z ? r.wahl(...z) : tun.setFehler(unbekannt(code)); }
    if (f?.art !== 'gegenstand' && f?.art !== 'box') return tun.setFehler(f ? 'Eine Packliste hat keinen Platz.' : unbekannt(code));
    const was = f.art === 'box' ? f.box : gemeint(v, f.gegenstand, code); const platz = fach; const dazu = f.art === 'gegenstand' && istDose(f.gegenstand) && !!fachVon((was as Gegenstand).platz); // Dosen einer Farbe dürfen in mehreren Fächern stehen
    if (dazu && faecherVon(was as Gegenstand, v.lage).includes(platz)) { tun.setFehler(''); return tun.setGut(`„${was.name}“ ist hier schon eingetragen. Scannt weiter oder nehmt das nächste Fach.`); }
    const da = reihe.current.then(() => tun.los(async () => { setLetztes(null); const a = await tun.senden<{ vorher: object[] }>('POST umraeumen', { platz, ...(dazu ? { wie: 'dazu' } : {}), ...(f.art === 'box' ? { boxen: [was.id] } : { gegenstaende: [was.id] }) }); setLetztes({ text: `„${was.name}“ steht jetzt ${dazu ? 'auch ' : ''}hier: ${platzText(platz, lager)}. Scannt weiter oder nehmt das nächste Fach.`, vorher: a.vorher }); })); reihe.current = da; return da;
  }, true);
  const loeschen = () => { setFrage(false); void tun.los(async () => { await speichern({ ...lager, regale: lager.regale.filter((x) => o!.art !== 'regal' || x.id !== o!.id), orte: lager.orte.filter((x) => o!.art !== 'ort' || x.id !== o!.id) }); setWahl(''); return `„${o!.name}“ ist entfernt.`; }); };
  return <VSeite r={r} reiter={oben} tun={tun} titel="Lager und Plätze" text="Regale, ihre Ebenen und sonstige Orte." oben={<><Knopf onClick={() => setOffen({ art: 'ort', id: null })}>Neuer Ort</Knopf><Knopf art="tat" onClick={() => setOffen({ art: 'regal', id: null })}>Neues Regal</Knopf></>} fenster={<>
    {offen && <PlatzFenster lager={lager} was={offen} fassung={lagerFassung} speichern={async (l, w) => { await tun.senden('PUT einstellungen', { name: 'lager', ...l }); setOffen(null); setWahl(w); tun.setGut('Gespeichert.'); }} zu={() => setOffen(null)} r={r} />}
    {frage && o && <Rueckfrage titel={`„${o.name}“ entfernen?`} text="Die Etiketten an diesem Platz gelten danach nicht mehr. Geht nur, wenn dort nichts mehr liegt." ok="Entfernen" gefahr zu={() => setFrage(false)} ja={loeschen} />}</>}>
    {letztes && !tun.fehler && <Hinweis art="gut" rechts={!!letztes.vorher.length && <Knopf aus={tun.laeuft} onClick={() => void tun.los(async () => { const t = await zuruecknehmen(tun, letztes); setLetztes(null); return t; })}>Rückgängig</Knopf>}>{letztes.text}</Hinweis>}
    {orte.length ? <div class="spalten"><div class="liste">{orte.map((x) => <Zeile key={x.wert} symbol={x.art === 'regal' ? 'liste' : 'plan'} titel={x.name} text={x.text} aktiv={x.wert === wahl} onClick={() => { setWahl(x.wert); setFach(''); setEbene(''); setLetztes(null); }} rechts={<Kennzeichen>{mehrzahl(x.n, 'Teil', 'Teile')}</Kennzeichen>} />)}{regal && fach && <Faecher r={r} regal={regal} fach={fach} hinein={hinein} heraus={(g) => void tun.los(async () => { await tun.senden('POST umraeumen', { platz: fach, wie: 'weg', gegenstaende: [g.id] }); return `„${g.name}“ steht nicht mehr in diesem Fach.`; })} />}</div>
      {o ? <Detail zu={() => setWahl('')}><h2>{o.name}</h2><div class="liste">{regal ? <Faecher r={r} regal={regal} fach={fach} setFach={(p) => { tun.setGut(''); tun.setFehler(''); setLetztes(null); setFach(p); }} hinein={hinein} /> : <>{flach && <Regalbild oben={lager.ebene1 === 'oben'} regal={flach} aktiv={ebene} wahl={(p) => setEbene(p === ebene ? '' : p)} inhalt={hier.flatMap((p) => { const x = imRegal(v, p.platz); return [...x.boxen, ...x.dinge].map((y) => ({ platz: p.platz, name: y.name })); })} />}{zeigen.map((p) => { const x = imRegal(v, p.platz); return <div key={p.platz}><b>{hier.length > 1 || o.art === 'regal' ? `Ebene ${p.platz.split(':')[2]}` : o.name}</b> <span class="leise">{p.code}</span>
        {x.boxen.map((b) => <Zeile key={`b${b.id}`} symbol="box" foto={foto(b.foto)} titel={b.name} onClick={() => r.wahl('boxen', { art: 'box', id: b.id })} />)}{x.dinge.map((g) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} titel={g.name} onClick={() => r.wahl('gegenstaende', { art: 'gegenstand', id: g.id })} />)}{!x.boxen.length && !x.dinge.length && <p class="leise">Hier liegt nichts.</p>}</div>; })}</>}</div>
        <div class="reihe unten"><Knopf dehnen onClick={() => setOffen({ art: o.art, id: o.id })}>Bearbeiten</Knopf><Knopf dehnen onClick={() => r.wahl('etiketten', { art: 'etikett', id: o.wert })}>Etiketten drucken</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage(true)}>Entfernen</Knopf></div></Detail> : <Tippt was="ein Regal" />}</div>
      : <Leer symbol="plan" titel="Noch keine Regale"><p>Legt das erste Regal an. Danach bekommt jede Ebene ihr Etikett.</p></Leer>}
  </VSeite>;
}
/** Ein Regal mit Fächern: rechts von vorn gezeichnet, links steht, was im angetippten Fach ist */
function Faecher({ r, regal, fach, setFach, hinein, heraus }: { r: Rahmen; regal: Regal; fach: string; setFach?: (platz: string) => void; hinein: (platz: string) => void; heraus?: (g: Gegenstand) => void }) {
  const karte = useRef<HTMLDivElement>(null); useEffect(() => { if (!setFach) karte.current?.scrollIntoView({ block: 'nearest' }); }, [fach]);
  const { v } = r; const im = (platz: string | null) => !!platz?.startsWith(`R:${regal.id}:`); const boxen = v.boxen.filter((b) => im(b.platz)); const dinge = v.gegenstaende.filter((g) => !g.box && plaetzeVon(g, v.lage).some(im));
  const inhalt: Inhalt[] = [...boxen.map((b) => ({ platz: b.platz, name: b.name })), ...dinge.flatMap((g) => plaetzeVon(g, v.lage).map((platz) => ({ platz, name: g.name, hex: g.hex })))];
  const zeilen = (passt: (platz: string | null) => boolean) => <>{boxen.filter((b) => passt(b.platz)).map((b) => <Zeile key={`b${b.id}`} symbol="box" foto={foto(b.foto)} titel={b.name} onClick={() => r.wahl('boxen', { art: 'box', id: b.id })} />)}{dinge.filter((g) => plaetzeVon(g, v.lage).some(passt)).map((g) => { const sonst = plaetzeVon(g, v.lage).filter((p) => p !== fach); return <div key={g.id} class={heraus && sonst.length ? 'mit-knopf' : ''}><Zeile symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={`${g.frei} von ${g.gesamtzahl} da${heraus && sonst.length ? ` · auch hier: ${orteText(sonst, v.lage, 'und')}` : ''}`} onClick={() => r.wahl('gegenstaende', { art: 'gegenstand', id: g.id })} />{heraus && !!sonst.length && <Knopf name={`${g.name}: aus diesem Fach nehmen`} onClick={() => heraus(g)}>Steht nicht mehr hier</Knopf>}</div>; })}</>;
  const wo = fachVon(fach); const lose = inhalt.some((x) => !fachVon(x.platz) && im(x.platz));
  if (!setFach) return wo && <div ref={karte}><Karte><div class="reihe"><span class="dehnen"><b>Ebene {wo.ebene}, Fach {wo.fach}</b> <span class="leise">PLATZ-{regal.id}{wo.ebene}-{wo.fach}</span></span><Knopf onClick={() => hinein(fach)}>Etwas hineinräumen</Knopf></div>{inhalt.some((x) => x.platz === fach) ? zeilen((p) => p === fach) : <p class="leise">Das Fach ist leer. Scannt einfach, was hineingehört.</p>}</Karte></div>;
  return <><Regalbild oben={v.lage.lager.ebene1 === 'oben'} regal={regal} inhalt={inhalt} aktiv={fach} wahl={(p) => setFach(p === fach ? '' : p)} />
    {!wo && <p class="leise">Tippt auf ein Fach oder scannt sein Etikett. Danach scannt ihr, was hineingehört.</p>}
    {lose && <><h3>Noch ohne Fach</h3>{zeilen((p) => !fachVon(p) && im(p))}</>}</>;
}
const freieKennung = (lager: Lager) => { for (let i = 0; i < 26; i++) { const k = String.fromCharCode(65 + i); if (!lager.regale.some((x) => x.id === k)) return k; } return ''; };
function PlatzFenster({ r, lager, fassung, was, speichern, zu }: { r: Rahmen; lager: Lager; fassung: number; was: { art: 'regal' | 'ort'; id: string | null }; speichern: (l: { fassung: number; inhalt: Lager }, wahl: string) => Promise<void>; zu: () => void }) {
  const tun = useTun(r.sitzung); const alt = was.art === 'regal' ? lager.regale.find((x) => x.id === was.id) : lager.orte.find((x) => x.id === was.id); const istRegal = was.art === 'regal';
  const [kennung, setKennung] = useState(was.id ?? freieKennung(lager)); const form = { name: alt?.name ?? '', ebenen: String((alt as Regal | undefined)?.ebenen ?? 4), faecher: String((alt as Regal | undefined)?.faecher ?? 1), ebene1: lager.ebene1 ?? ('unten' as const) as 'unten' | 'oben' };
  const gem = useGemeinsam({ fassung, form }, was.id && alt ? { fassung, form } : undefined, (k) => (k[0] === 'name' ? 'Den Namen' : k[0] === 'faecher' ? 'Die Zahl der Fächer' : k[0] === 'ebene1' ? 'Wo Ebene 1 ist' : 'Die Zahl der Ebenen')); const { name, ebenen, faecher } = gem.f; const ganz = (t: string) => (/^\d+$/.test(t) ? Number(t) : 0); const setName = (t: string) => gem.setzen({ name: t }); const setEbenen = (t: string) => gem.setzen({ ebenen: t });
  const los = () => tun.los(async () => {
    const id = was.id ?? (istRegal ? kennung.trim().toUpperCase() : `o${Math.max(0, ...lager.orte.map((x) => Number(/^o(\d+)$/.exec(x.id)?.[1] ?? 0))) + 1}`); const n = name.trim() || (istRegal ? `Regal ${id}` : '');
    if (!n) throw new Error('Der Name fehlt.');
    if (was.id && !alt) throw new Error('Das gibt es nicht mehr. Jemand anderes hat es gerade entfernt.');
    const neu = <T extends { id: string }>(l: T[], x: T) => (was.id ? l.map((y) => (y.id === id ? x : y)) : [...l, x]);
    if (!was.id && istRegal && lager.regale.some((x) => x.id === id)) throw new Error(`Ein Regal ${id} gibt es schon.`);
    await gem.sicher(() => speichern({ fassung: was.id ? gem.fassung : fassung, inhalt: istRegal ? { ...lager, ebene1: gem.f.ebene1, regale: neu(lager.regale, { id, name: n, ebenen: ganz(ebenen), faecher: ganz(faecher) }) } : { ...lager, orte: neu(lager.orte, { id, name: n }) } }, `${istRegal ? 'R' : 'O'}:${id}`));
  });
  return <Fenster titel={was.id ? `„${alt?.name}“ bearbeiten` : istRegal ? 'Neues Regal' : 'Neuer Ort'} fuss={<><Knopf aus={tun.laeuft} onClick={zu}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={los}>Speichern</Knopf></>}><div class="felder">{tun.anzeige}{gem.anzeige}
    {istRegal && <Feld name="Buchstabe auf dem Etikett" wert={kennung} setzen={setKennung} aus={!!was.id} hilfe={was.id ? 'Bleibt, damit die Etiketten am Regal weiter gelten.' : undefined} />}<Feld name="Name" wert={name} setzen={setName} platzhalter={istRegal ? `Regal ${kennung}` : 'z. B. Schrank im Büro'} />
    {istRegal && <Feld name="Wie viele Ebenen?" art="number" wert={ebenen} setzen={setEbenen} />}
    {istRegal && <Feld name="Wie viele Fächer nebeneinander?" art="number" wert={faecher} setzen={(t) => gem.setzen({ faecher: t })} hilfe="1, wenn die Ebenen nicht unterteilt sind. Fach 1 ist links." />}
    {istRegal && <><div class="reihe"><span class="dehnen">Wo ist Ebene 1?</span>{(['unten', 'oben'] as const).map((x) => <Chip key={x} an={(gem.f.ebene1) === x} onClick={() => gem.setzen({ ebene1: x })}>{x === 'unten' ? 'Unten' : 'Oben'}</Chip>)}</div><p class="leise">Gilt für alle Regale. Die Etiketten bleiben gleich, prüft also bitte, ob sie an der richtigen Ebene kleben.</p></>}</div></Fenster>;
}

function Umraeumen({ r, oben, anfang }: Teil & { anfang: string }) {
  const { v } = r; const tun = useTun(r.sitzung); const [ziel, setZiel] = useState(anfang); const [boxen, setBoxen] = useState<number[]>([]); const [dinge, setDinge] = useState<number[]>([]); const [suche, setSuche] = useState(''); const [letztes, setLetztes] = useState<Zuletzt | null>(null);
  const um = (l: number[], id: number) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]); const n = boxen.length + dinge.length;
  useScan((f, code) => {
    tun.setGut(''); if (!f) return tun.setFehler(unbekannt(code).replace('Such den Gegenstand bitte über seinen Namen.', 'Sucht unten nach dem Namen.'));
    tun.setFehler('');
    if (f.art === 'platz') { if (ziel.startsWith('B:')) setBoxen((l) => [...new Set([...l, Number(ziel.slice(2))])]); setZiel(f.platz); } else if (f.art === 'gegenstand') setDinge((l) => [...new Set([...l, gemeint(v, f.gegenstand, code).id])]); else if (f.art === 'box') { if (n && !ziel && !boxen.length) setZiel(`B:${f.box.id}`); else setBoxen((l) => [...new Set([...l, f.box.id])]); } else return tun.setFehler('Eine Packliste hat keinen Platz.');
  }, true);
  const inBox = ziel.startsWith('B:'); const wohin = inBox ? v.boxen.find((b) => b.id === Number(ziel.slice(2)))?.name : platzText(ziel, v.lage.lager);
  const los = () => tun.los(async () => { setLetztes(null); const a = await tun.senden<{ anzahl: number; wohin: string; vorher: object[] }>('POST umraeumen', { boxen, gegenstaende: dinge, ...(inBox ? { box: Number(ziel.slice(2)) } : { platz: ziel }) }); setBoxen([]); setDinge([]); setZiel(''); setLetztes({ text: `${mehrzahl(a.anzahl, 'Teil liegt', 'Teile liegen')} jetzt hier: ${a.wohin}.`, vorher: a.vorher }); return ''; });
  const zurueck = (x: Zuletzt) => tun.los(async () => { const t = await zuruecknehmen(tun, x); setLetztes(null); return t; });
  const mehrere = dinge.map((id) => ding(v, id)).filter((g) => !!g?.auch?.length) as Gegenstand[];
  const lose = ohnePlatz(v); const treffer = suche.trim() ? { boxen: v.boxen.filter((b) => passt(suche, b.name, b.code)), dinge: v.gegenstaende.filter((g) => passt(suche, g.name, g.code)) } : lose;
  return <VSeite r={r} reiter={oben} tun={tun} titel="Lager und Plätze" text="Scannt erst die Teile, dann den Platz." >
    {letztes && !tun.fehler && <Hinweis art="gut" rechts={!!letztes.vorher.length && <Knopf aus={tun.laeuft} onClick={() => void zurueck(letztes)}>Rückgängig</Knopf>}>{letztes.text}</Hinweis>}
    <div class="spalten"><Karte><h2>{suche.trim() ? 'Gefunden' : 'Hat noch keinen Platz'}</h2><Feld name="Suchen" ohneTitel art="search" platzhalter="Name oder Barcode" wert={suche} setzen={setSuche} /><div class="liste">
      {treffer.boxen.slice(0, 60).map((b) => <Zeile key={`b${b.id}`} symbol="box" foto={foto(b.foto)} titel={b.name} text={(b.platz && platzText(b.platz, v.lage.lager)) || 'kein Platz'} haken={boxen.includes(b.id)} onClick={() => setBoxen(um(boxen, b.id))} />)}
      {treffer.dinge.slice(0, 60).map((g) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={(g.box && v.lage.boxen.get(g.box)?.name) || (plaetzeVon(g, v.lage).length ? orteText(plaetzeVon(g, v.lage), v.lage, 'und') : 'kein Platz')} haken={dinge.includes(g.id)} onClick={() => setDinge(um(dinge, g.id))} />)}
      {!treffer.boxen.length && !treffer.dinge.length && <p class="leise">{suche.trim() ? 'Dazu passt nichts.' : 'Alles hat einen Platz. Sucht oder scannt, was ihr umräumen wollt.'}</p>}</div>{!!n && <Weiterunten>{n} ausgewählt, weiter zum Platz</Weiterunten>}</Karte>
      <Karte><h2>Das räumt ihr um</h2><div class="liste">{boxen.map((id) => <Zeile key={`b${id}`} symbol="box" titel={v.boxen.find((b) => b.id === id)?.name ?? '?'} rechts={<Knopf onClick={() => setBoxen(um(boxen, id))}>Entfernen</Knopf>} />)}{dinge.map((id) => <Zeile key={id} symbol="teil" titel={ding(v, id)?.name ?? '?'} rechts={<Knopf onClick={() => setDinge(um(dinge, id))}>Entfernen</Knopf>} />)}{!n && <p class="leise">Noch nichts ausgewählt.</p>}</div>
        <Auswahl name="Wohin?" leer="Platz scannen oder auswählen" wert={ziel} setzen={setZiel} wahl={[...platzWahl(v), ...(boxen.length ? [] : boxWahl(v))]} />{mehrere.length > 0 && <Hinweis>{mehrere.length === 1 ? `„${mehrere[0]!.name}“ steht` : `${mehrere.length} Gegenstände stehen`} bisher in mehreren Fächern. Danach gilt nur noch der neue Platz.</Hinweis>}<Knopf art="tat" aus={!n || !wohin || tun.laeuft} onClick={los}>{wohin ? `Nach „${wohin}“ räumen` : 'Umräumen'}</Knopf></Karte></div>
  </VSeite>;
}

const RASTER = 10; const rund = (n: number) => Math.round(n / RASTER) * RASTER;
const MASSE: Record<Ding['art'], [number, number]> = { regal: [200, 50], ort: [100, 50], tuer: [100, 20], fenster: [120, 20], moebel: [120, 80], tablet: [40, 20] };
const NAMEN: Record<Ding['art'], string> = { regal: 'Regal', ort: 'Ort', tuer: 'Tür', fenster: 'Fenster', moebel: 'Möbel', tablet: 'Tablet' };
function Raumplan({ r, oben }: Teil) {
  const { v } = r; const tun = useTun(r.sitzung); const gem = useGemeinsam<Plan>({ fassung: v.einstellungen.raumplan?.fassung ?? 0, form: v.plan }, { fassung: v.einstellungen.raumplan?.fassung ?? 0, form: v.plan }, (k) => `„${[...v.plan.raeume, ...v.plan.dinge].find((x) => `:${x.id}` === k[1])?.name ?? 'Etwas im Plan'}“`, () => ''); const setPlan = (n: (q: Plan) => Plan) => gem.setF(n); const [aktiv, setAktiv] = useState(''); const [frage, setFrage] = useState(false); const zug = useRef<{ id: string; art: 'schieben' | 'groesse'; x: number; y: number; start: Raum | Ding; mit: Ding[]; g: ReturnType<typeof grenzen> } | null>(null); const flaeche = useRef<HTMLDivElement>(null);
  const p = gem.f; const plan = gem.geaendert; const d: (Raum | Ding) | undefined = [...p.raeume, ...p.dinge].find((x) => x.id === aktiv); const [fest, setFest] = useState<ReturnType<typeof grenzen> | undefined>();
  const aendern = (id: string, neu: Partial<Ding>, mit: Ding[] = []) => setPlan((q) => { const m = new Map(mit.map((x) => [x.id, x])); return { raeume: q.raeume.map((x) => (x.id === id ? { ...x, ...(neu as Partial<Raum>) } : x)), dinge: q.dinge.map((x) => (x.id === id ? { ...x, ...neu } : m.get(x.id) ?? x)) }; });
  const anfassen = (e: PointerEvent, was: Raum | Ding, art: 'schieben' | 'groesse', raum: boolean) => { e.stopPropagation(); flaeche.current!.setPointerCapture(e.pointerId); setAktiv(was.id); const g = grenzen(p); setFest(g); // was im Raum steht, wandert mit
    zug.current = { id: was.id, art, x: e.clientX, y: e.clientY, start: was, g, mit: raum && art === 'schieben' ? p.dinge.filter((x) => x.x >= was.x && x.y >= was.y && x.x + x.b <= was.x + was.b && x.y + x.t <= was.y + was.t) : [] }; };
  const ziehen = (e: PointerEvent) => { const z = zug.current; if (!z) return; const k = flaeche.current!.getBoundingClientRect(); const m = Math.max(z.g.b / k.width, z.g.t / k.height); const dx = rund((e.clientX - z.x) * m); const dy = rund((e.clientY - z.y) * m);
    aendern(z.id, z.art === 'groesse' ? { b: Math.max(RASTER, z.start.b + dx), t: Math.max(RASTER, z.start.t + dy) } : { x: z.start.x + dx, y: z.start.y + dy }, z.mit.map((x) => ({ ...x, x: x.x + dx, y: x.y + dy }))); };
  const dazu = (art: Ding['art'] | 'raum', name: string, bezug?: string) => { const id = crypto.randomUUID().slice(0, 8); const g = grenzen(p); const [b, t] = art === 'raum' ? [600, 400] : MASSE[art];
    const x = art === 'raum' ? (p.raeume.length ? rund(g.x + g.b) : 0) : rund((p.raeume[0]?.x ?? 0) + 50); const y = art === 'raum' ? 0 : rund((p.raeume[0]?.y ?? 0) + 60);
    setPlan(() => art === 'raum' ? { ...p, raeume: [...p.raeume, { id, name, x, y, b, t }] } : { ...p, dinge: [...p.dinge, { id, art, name, x, y, b, t, ...(bezug ? { bezug } : {}) }] }); setAktiv(id); };
  const da = new Set(p.dinge.map((x) => `${x.art}:${x.bezug}`)); const fehlt = [...v.lage.lager.regale.filter((x) => !da.has(`regal:${x.id}`)).map((x) => ['regal', x] as const), ...v.lage.lager.orte.filter((x) => !da.has(`ort:${x.id}`)).map((x) => ['ort', x] as const)];
  const speichern = () => tun.los(async () => { gem.fertig((await gem.sicher(() => tun.senden('PUT einstellungen', { name: 'raumplan', fassung: gem.fassung, inhalt: p }))).fassung); return 'Der Raumplan ist gespeichert. Am Tablet zeigt er jetzt, wo etwas liegt.'; });
  const zahl = (name: string, k: 'b' | 't') => d && <Feld key={`${d.id}${k}`} name={name} art="number" wert={String(d[k])} setzen={(t) => /^\d+$/.test(t) && Number(t) > 0 && aendern(d.id, { [k]: Number(t) })} />;
  return <VSeite r={r} reiter={oben} tun={tun} titel="Lager und Plätze" text="So findet jeder den Platz. Maße in cm." oben={plan && <><Knopf aus={tun.laeuft} onClick={() => setFrage(true)}>Verwerfen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={speichern}>Raumplan speichern</Knopf></>}
    fenster={frage && <Rueckfrage titel="Änderungen verwerfen?" text="Der Raumplan sieht dann wieder so aus wie vorher." ok="Verwerfen" nein="Weiter zeichnen" gefahr zu={() => setFrage(false)} ja={() => { gem.verwerfen(); setAktiv(''); setFrage(false); }} />}>{gem.anzeige}
    <div class="umbruch"><Chip an={false} onClick={() => dazu('raum', `Raum ${p.raeume.length + 1}`)}>+ Raum</Chip>{(['tuer', 'fenster', 'moebel', 'tablet'] as const).map((a) => <Chip key={a} an={false} onClick={() => dazu(a, NAMEN[a])}>+ {NAMEN[a]}</Chip>)}{fehlt.map(([a, x]) => <Chip key={`${a}${x.id}`} an={false} onClick={() => dazu(a, x.name, x.id)}>+ {x.name}</Chip>)}</div>
    {p.raeume.length || p.dinge.length ? <div class="plan-flaeche" ref={flaeche} onPointerMove={ziehen} onPointerUp={() => { zug.current = null; setFest(undefined); }} onPointerCancel={() => { zug.current = null; setFest(undefined); }}><Raumbild plan={p} aktiv={aktiv} flaeche={fest} runter={(e, w, art) => anfassen(e, w, 'schieben', art === 'raum')} griff={(e, w) => anfassen(e, w, 'groesse', false)} /></div> : <Leer symbol="plan" titel="Noch kein Raumplan"><p>Fangt mit einem Raum an und stellt dann die Regale hinein.</p></Leer>}
    {d ? <Karte><div class="reihe"><Feld name="Name" wert={d.name} setzen={(name) => aendern(d.id, { name })} />{zahl('Breite', 'b')}{zahl('Tiefe', 't')}<Knopf onClick={() => aendern(d.id, { b: d.t, t: d.b })}>Drehen</Knopf><Knopf onClick={() => { setPlan(() => ({ raeume: p.raeume.filter((x) => x.id !== d.id), dinge: p.dinge.filter((x) => x.id !== d.id) })); setAktiv(''); }}>Entfernen</Knopf></div></Karte> : !!p.raeume.length && <Hinweis>Antippen und ziehen verschiebt, der runde Griff ändert die Größe.</Hinweis>}
  </VSeite>;
}
