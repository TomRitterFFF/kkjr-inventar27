/* Packlisten und Anleitungen */
import { useState } from 'preact/hooks';
import type { Stil, Verweis } from '../abgleich/bestand.ts';
import type { VAnleitung, VPackliste } from '../abgleich/verwaltung.ts';
import { Anleitungstext, BLATTFARBEN } from '../bausteine/Anleitungstext.tsx';
import { drucken } from '../bausteine/drucken.ts';
import { Chip, DateiFeld, Feld, Fenster, Kennzeichen, Knopf, Leer, Reiter, Rueckfrage, Steckbrief, Zaehler, Zeile } from '../bausteine/index.tsx';
import { THEMA } from '../bausteine/themen.ts';
import { foto, symbolVon, useScan } from '../kiosk/gemeinsam.tsx';
import { fotoHochladen, Kameraknopf, mehrzahl, passt, Tippt, useGemeinsam, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

/** Boxen und Gegenstände zusammenstellen, per Suche oder Scan */
function Zusammenstellen({ r, liste, setzen, mengen }: { r: Rahmen; liste: Verweis[]; setzen: (l: Verweis[]) => void; mengen?: boolean }) {
  const { v } = r; const [suche, setSuche] = useState(''); const gleich = (a: Verweis, typ: string, id: number) => a.typ === typ && a.id === id;
  const dazu = (typ: Verweis['typ'], id: number) => { if (!liste.some((x) => gleich(x, typ, id))) setzen([...liste, { typ, id, ...(mengen && typ === 'artikel' ? { menge: 1 } : {}) }]); setSuche(''); };
  useScan((f) => { if (f?.art === 'box') dazu('box', f.box.id); else if (f?.art === 'gegenstand') dazu('artikel', f.gegenstand.id); else return false; });
  const s = suche.trim();
  return <div class="felder"><Feld name="Dazunehmen" art="search" platzhalter="Name suchen oder Barcode scannen" wert={suche} setzen={setSuche} /><Kameraknopf r={r} />
    {s.length > 1 ? <>{v.boxen.filter((b) => passt(s, b.name, b.code)).slice(0, 5).map((b) => <Zeile key={`b${b.id}`} symbol="box" titel={b.name} text="ganze Box" onClick={() => dazu('box', b.id)} />)}{v.gegenstaende.filter((g) => g.status !== 'ausgemustert' && passt(s, g.name, g.code)).slice(0, 8).map((g) => <Zeile key={g.id} symbol={symbolVon(g)} titel={g.name} text={`${g.gesamtzahl} Stück`} onClick={() => dazu('artikel', g.id)} />)}</>
      : liste.map((x) => { const b = x.typ === 'box' ? v.lage.boxen.get(x.id) : null; const g = x.typ === 'artikel' ? v.gegenstaende.find((y) => y.id === x.id) : null; const name = b?.name ?? g?.name ?? 'gibt es nicht mehr'; return <Zeile key={`${x.typ}${x.id}`} symbol={b ? 'box' : 'teil'} titel={name} text={b ? 'ganze Box' : undefined} rechts={<>{mengen && g && <Zaehler was={name} wert={x.menge ?? 1} bis={g.gesamtzahl} setzen={(n) => n > 0 && setzen(liste.map((y) => (y === x ? { ...x, menge: n } : y)))} />}<Knopf onClick={() => setzen(liste.filter((y) => y !== x))}>Weg</Knopf></>} />; })}
    {!liste.length && s.length < 2 && <p class="leise">Noch nichts dabei.</p>}</div>;
}
const strittigerVerweis = (r: Rahmen, k = '') => { const [typ, id] = k.split(':'); return `„${verweisName(r, { typ: typ as Verweis['typ'], id: Number(id) })}“`; };
const verweisName = (r: Rahmen, x: Verweis) => (x.typ === 'box' ? r.v.lage.boxen.get(x.id)?.name : r.v.gegenstaende.find((g) => g.id === x.id)?.name) ?? 'gibt es nicht mehr';

export function Packlisten({ r }: { r: Rahmen }) {
  const { v } = r; const tun = useTun(r.sitzung); const [wahl, setWahl] = useState(r.ziel?.art === 'packliste' ? Number(r.ziel.id) : null); const [offen, setOffen] = useState<VPackliste | 'neu' | null>(null); const [frage, setFrage] = useState(false); const p = v.packlisten.find((x) => x.id === wahl);
  const loeschen = () => { setFrage(false); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'packliste', id: p!.id, fassung: p!.fassung }); setWahl(null); return `Die Packliste „${p!.name}“ ist gelöscht.`; }); };
  return <VSeite r={r} tun={tun} titel="Packlisten" text="Für Anlässe, die immer wiederkommen: ein Scan, und alles ist dabei." oben={<Knopf art="tat" onClick={() => setOffen('neu')}>Neue Packliste</Knopf>} fenster={<>
    {offen && <PacklisteFenster r={r} p={offen === 'neu' ? null : offen} zu={(id) => { setOffen(null); if (id) { setWahl(id); tun.setGut('Gespeichert.'); } }} />}
    {frage && p && <Rueckfrage titel={`Packliste „${p.name}“ löschen?`} text="Die Boxen und Gegenstände bleiben, nur die Liste ist weg." ok="Packliste löschen" gefahr zu={() => setFrage(false)} ja={loeschen} />}</>}>
    {v.packlisten.length ? <div class="spalten"><div class="liste">{v.packlisten.map((x) => <Zeile key={x.id} symbol="liste" titel={x.name} text={x.beschreibung} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} rechts={<Kennzeichen>{mehrzahl(x.eintraege?.length ?? 0, 'Teil', 'Teile')}</Kennzeichen>} />)}</div>
      {p ? <section class="karte"><h2>{p.name}</h2><div class="liste">{p.beschreibung && <p class="absatz">{p.beschreibung}</p>}<Steckbrief zeilen={[['Barcode', p.barcode ?? 'keiner']]} />{p.eintraege?.map((x) => <Zeile key={`${x.typ}${x.id}`} symbol={x.typ === 'box' ? 'box' : 'teil'} titel={verweisName(r, x)} text={x.typ === 'box' ? 'ganze Box' : `${x.menge ?? 1} Stück`} />)}</div>
        <div class="reihe unten"><Knopf dehnen onClick={() => setOffen(p)}>Bearbeiten</Knopf><Knopf dehnen onClick={() => r.wahl('etiketten', { art: 'etikett', id: `p${p.id}` })}>Etikett drucken</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage(true)}>Löschen</Knopf></div></section> : <Tippt was="eine Packliste" />}</div> : <Leer symbol="liste" titel="Noch keine Packlisten"><p>Zum Beispiel „Sommerfest“ mit Pavillon, Bänken und Spielekiste.</p></Leer>}
  </VSeite>;
}
function PacklisteFenster({ r, p, zu }: { r: Rahmen; p: VPackliste | null; zu: (id?: number) => void }) {
  const tun = useTun(r.sitzung); const form = (x: VPackliste | null) => ({ name: x?.name ?? '', text: x?.beschreibung ?? '', liste: x?.eintraege ?? ([] as Verweis[]) }); const jetzt = p && (r.v.packlisten.find((x) => x.id === p.id) ?? p);
  const gem = useGemeinsam({ fassung: p?.fassung ?? 0, form: form(p) }, jetzt ? { fassung: jetzt.fassung, form: form(jetzt) } : undefined, (k) => (k[0] === 'name' ? 'Den Namen' : k[0] === 'text' ? '„Wofür ist sie?“' : strittigerVerweis(r, k[1])), (k, m) => (k[0] === 'liste' ? (m === undefined ? 'nicht dabei' : `${(m as Verweis).menge ?? m} Stück`) : undefined)); const { name, text, liste } = gem.f;
  const los = () => tun.los(async () => { if (!liste.length) throw new Error('Nehmt bitte mindestens eine Box oder einen Gegenstand dazu.'); zu((await gem.sicher(() => tun.senden<{ id: number }>(p ? `PUT eintraege/${p.id}` : 'POST eintraege', { art: 'packliste', inhalt: { name, beschreibung: text || null, eintraege: liste }, ...(p ? { fassung: gem.fassung } : {}) }))).id); });
  return <Fenster breit titel={p ? 'Packliste bearbeiten' : 'Neue Packliste'} fuss={<><Knopf aus={tun.laeuft} onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={los}>Speichern</Knopf></>}><div class="felder">{tun.anzeige}{gem.anzeige}<div class="paar"><div class="felder"><Feld name="Name" wert={name} setzen={(t) => gem.setzen({ name: t })} platzhalter="z. B. Sommerfest" /><Feld mehrzeilig name="Wofür ist sie?" wert={text} setzen={(t) => gem.setzen({ text: t })} /></div><Zusammenstellen r={r} liste={liste} setzen={(l) => gem.setzen({ liste: l })} mengen /></div></div></Fenster>;
}

const ZEICHEN: Record<string, string> = { zuzweit: 'Zu zweit', schwer: 'Schwer', wind: 'Nicht bei Wind', strom: 'Strom', trocken: 'Trocken halten', laut: 'Laut', feuer: 'Feuer', heiss: 'Heiß', aufsicht: 'Nur mit Aufsicht', maske: 'Maske tragen', lueften: 'Lüften', handschuhe: 'Handschuhe', brille: 'Schutzbrille' };
export const bildVon = (bilder: Record<string, string>) => (k: string) => foto(bilder[`anbild:${k}`]);
function Anleitungsblatt({ r, a }: { r: Rahmen; a: VAnleitung }) {
  const s = a.stil ?? {}; const zu = (a.zu ?? []).map((x) => verweisName(r, x));
  return <div class="blatt" style={{ '--blatt': (BLATTFARBEN[s.farbe ?? ''] ?? BLATTFARBEN.tuerkis!)[1] } as never}><div class="kopf"><h1>{a.titel}</h1><img src={`./logos/${THEMA.logoDunkel}`} alt="" /></div>
    {!!zu.length && <p>Gehört zu: {zu.join(', ')}</p>}{(s.personen || s.dauer || s.alter || s.zeichen?.length) && <p><b>{[s.personen && `${s.personen} ${s.personen === '1' ? 'Person' : 'Personen'}`, s.dauer, s.alter, ...(s.zeichen ?? []).map((z) => ZEICHEN[z])].filter(Boolean).join(' · ')}</b></p>}
    <Anleitungstext text={a.text ?? ''} bild={bildVon(r.v.lage.bilder)} gross={s.gross} farbe={s.farbe} />{anhaenge(r, a.id).map((f) => <img key={f} src={f} alt="" crossOrigin="anonymous" height={260} />)}</div>;
}
/** Fotos, die nicht im Text stehen, sondern dahinter */
const anhaenge = (r: Rahmen, id: number) => Object.entries(r.v.lage.bilder).filter(([n]) => n.startsWith(`anleitung:${id}:`)).map(([, f]) => foto(f)!);
export function Anleitungen({ r }: { r: Rahmen }) {
  const { v } = r; const tun = useTun(r.sitzung); const [wahl, setWahl] = useState<number | null>(null); const [offen, setOffen] = useState<VAnleitung | 'neu' | null>(null); const [frage, setFrage] = useState(false); const a = v.anleitungen.find((x) => x.id === wahl);
  const loeschen = () => { setFrage(false); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'anleitung', id: a!.id, fassung: a!.fassung }); setWahl(null); return `Die Anleitung „${a!.titel}“ ist gelöscht.`; }); };
  return <VSeite r={r} tun={tun} titel="Anleitungen" text="Wie baut man es auf, wie geht man damit um? Sie stehen auch im Katalog am Tablet." oben={<Knopf art="tat" onClick={() => setOffen('neu')}>Neue Anleitung</Knopf>} fenster={<>
    {offen && <AnleitungFenster r={r} a={offen === 'neu' ? null : offen} zu={(id) => { setOffen(null); if (id) { setWahl(id); tun.setGut('Gespeichert.'); } }} />}
    {frage && a && <Rueckfrage titel={`Anleitung „${a.titel}“ löschen?`} text="Sie verschwindet auch aus dem Katalog. Schon gedruckte Blätter gelten natürlich weiter." ok="Anleitung löschen" gefahr zu={() => setFrage(false)} ja={loeschen} />}</>}>
    {v.anleitungen.length ? <div class="spalten"><div class="liste">{v.anleitungen.map((x) => <Zeile key={x.id} symbol="buch" titel={x.titel} text={(x.zu ?? []).map((y) => verweisName(r, y)).join(', ') || 'gehört zu nichts Bestimmtem'} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} />)}</div>
      {a ? <section class="karte"><h2>{a.titel}</h2><div class="liste"><Anleitungstext text={a.text ?? ''} bild={bildVon(v.lage.bilder)} farbe={a.stil?.farbe} />{anhaenge(r, a.id).map((f) => <img key={f} src={f} alt="" crossOrigin="anonymous" width="100%" />)}</div><div class="reihe unten"><Knopf dehnen onClick={() => setOffen(a)}>Bearbeiten</Knopf><Knopf dehnen onClick={() => void drucken(<Anleitungsblatt r={r} a={a} />)}>Drucken</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage(true)}>Löschen</Knopf></div></section> : <Tippt was="eine Anleitung" />}</div> : <Leer symbol="buch" titel="Noch keine Anleitungen"><p>Schreibt zum Beispiel auf, wie der Pavillon aufgebaut wird.</p></Leer>}
  </VSeite>;
}
function AnleitungFenster({ r, a, zu }: { r: Rahmen; a: VAnleitung | null; zu: (id?: number) => void }) {
  const tun = useTun(r.sitzung); const form = (x: VAnleitung | null) => ({ titel: x?.titel ?? '', text: x?.text ?? '', liste: x?.zu ?? ([] as Verweis[]), stil: x?.stil ?? ({ farbe: 'tuerkis' } as Stil) }); const jetzt = a && (r.v.anleitungen.find((x) => x.id === a.id) ?? a);
  const gem = useGemeinsam({ fassung: a?.fassung ?? 0, form: form(a) }, jetzt ? { fassung: jetzt.fassung, form: form(jetzt) } : undefined, (k) => (k[0] === 'titel' ? 'Die Überschrift' : k[0] === 'text' ? 'Den Text' : k[0] === 'liste' ? strittigerVerweis(r, k[1]) : 'Das Aussehen'), (k) => (k[0] === 'liste' || k[0] === 'stil' ? '' : undefined)); const { titel, text, liste, stil } = gem.f; const setStil = (s: Stil) => gem.setzen({ stil: s });
  const [seite, setSeite] = useState('Text'); const [neueBilder, setNeueBilder] = useState<Record<string, string>>({});
  const los = () => tun.los(async () => { zu((await gem.sicher(() => tun.senden<{ id: number }>(a ? `PUT eintraege/${a.id}` : 'POST eintraege', { art: 'anleitung', inhalt: { titel, text: text || null, zu: liste.length ? liste.map(({ typ, id }) => ({ typ, id })) : null, stil }, ...(a ? { fassung: gem.fassung } : {}) }))).id); });
  const bild = (d: File) => tun.los(async () => { const f = await fotoHochladen(d); const k = crypto.randomUUID().replace(/-/g, '').slice(0, 10); await tun.senden('POST bilder', { name: `anbild:${k}`, foto: f }); setNeueBilder((b) => ({ ...b, [k]: f })); gem.setF((x) => ({ ...x, text: `${x.text.trimEnd()}\n[Bild:${k}]\n` })); return 'Das Bild steht jetzt am Ende des Textes. Ihr könnt die Zeile verschieben.'; });
  const zeigen = (k: string) => foto(neueBilder[k]) ?? bildVon(r.v.lage.bilder)(k); const feld = (name: string, k: 'personen' | 'dauer' | 'alter', platzhalter: string) => <Feld name={name} wert={stil[k] ?? ''} platzhalter={platzhalter} setzen={(t) => setStil({ ...stil, [k]: t })} />;
  return <Fenster breit titel={a ? 'Anleitung bearbeiten' : 'Neue Anleitung'} fuss={<><Knopf aus={tun.laeuft} onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={los}>Speichern</Knopf></>}><div class="felder">{tun.anzeige}{gem.anzeige}<Reiter namen={['Text', 'So sieht es aus', 'Gehört zu', 'Aussehen']} aktiv={seite} wahl={setSeite} />
    {seite === 'Text' && <><Feld name="Überschrift" wert={titel} setzen={(t) => gem.setzen({ titel: t })} /><Feld mehrzeilig reihen={9} name="Text" wert={text} setzen={(t) => gem.setzen({ text: t })} hilfe="„1. …“ wird ein Schritt, „- …“ ein Punkt, „# …“ eine Überschrift, „! …“ eine Warnung, „Tipp: …“ ein Tipp." /><DateiFeld name="Bild einfügen" endungen="image/*" setzen={(d) => d && void bild(d)} /></>}
    {seite === 'So sieht es aus' && <><h2>{titel}</h2><Anleitungstext text={text} bild={zeigen} farbe={stil.farbe} /></>}
    {seite === 'Gehört zu' && <Zusammenstellen r={r} liste={liste} setzen={(l) => gem.setzen({ liste: l })} />}
    {seite === 'Aussehen' && <><div class="reihe"><span class="dehnen">Farbe</span>{Object.entries(BLATTFARBEN).map(([k, [n]]) => <Chip key={k} an={(stil.farbe ?? 'tuerkis') === k} onClick={() => setStil({ ...stil, farbe: k })}>{n}</Chip>)}</div><div class="reihe"><span class="dehnen">Schrift auf dem Papier</span><Chip an={!stil.gross} onClick={() => setStil({ ...stil, gross: false })}>Normal</Chip><Chip an={!!stil.gross} onClick={() => setStil({ ...stil, gross: true })}>Groß</Chip></div><div class="paar">{feld('Wie viele Leute braucht man?', 'personen', 'z. B. 2')}{feld('Wie lange dauert es?', 'dauer', 'z. B. 10 Minuten')}{feld('Ab welchem Alter?', 'alter', 'z. B. ab 12 Jahren')}</div><div class="umbruch">{Object.entries(ZEICHEN).map(([k, n]) => { const l = stil.zeichen ?? []; return <Chip key={k} an={l.includes(k)} onClick={() => setStil({ ...stil, zeichen: l.includes(k) ? l.filter((x) => x !== k) : [...l, k] })}>{n}</Chip>; })}</div></>}
  </div></Fenster>;
}
