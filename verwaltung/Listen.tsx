/* Packlisten. Zusammenstellen brauchen auch die Anleitungen */
import { useState } from 'preact/hooks';
import type { Verweis } from '../abgleich/bestand.ts';
import type { VPackliste } from '../abgleich/verwaltung.ts';
import { drucken } from '../bausteine/drucken.ts';
import { Detail, Feld, Fenster, Hinweis, Kennzeichen, Knopf, Leer, Rueckfrage, Steckbrief, Zaehler, Zeile } from '../bausteine/index.tsx';
import { foto, symbolVon, useScan } from '../kiosk/gemeinsam.tsx';
import { absender, Packblatt } from './Druckblaetter.tsx';
import { packzeilen } from './Packliste.ts';
import { Kameraknopf, mehrzahl, passt, Tippt, useGemeinsam, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

/** Boxen und Gegenstände zusammenstellen, per Suche oder Scan */
export function Zusammenstellen({ r, liste, setzen, mengen }: { r: Rahmen; liste: Verweis[]; setzen: (l: Verweis[]) => void; mengen?: boolean }) {
  const { v } = r; const [suche, setSuche] = useState(''); const gleich = (a: Verweis, typ: string, id: number) => a.typ === typ && a.id === id;
  const dazu = (typ: Verweis['typ'], id: number) => { if (!liste.some((x) => gleich(x, typ, id))) setzen([...liste, { typ, id, ...(mengen && typ === 'artikel' ? { menge: 1 } : {}) }]); setSuche(''); };
  useScan((f) => { if (f?.art === 'box') dazu('box', f.box.id); else if (f?.art === 'gegenstand') dazu('artikel', f.gegenstand.id); else return false; });
  const s = suche.trim();
  return <div class="felder"><Feld name="Dazunehmen" art="search" platzhalter="Name suchen oder Barcode scannen" wert={suche} setzen={setSuche} /><Kameraknopf r={r} />
    {s.length > 1 ? <>{v.boxen.filter((b) => passt(s, b.name, b.code)).slice(0, 5).map((b) => <Zeile key={`b${b.id}`} symbol="box" titel={b.name} text="ganze Box" onClick={() => dazu('box', b.id)} />)}{v.gegenstaende.filter((g) => g.status !== 'ausgemustert' && passt(s, g.name, g.code)).slice(0, 8).map((g) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={`${g.gesamtzahl} Stück`} onClick={() => dazu('artikel', g.id)} />)}</>
      : liste.map((x) => { const b = x.typ === 'box' ? v.lage.boxen.get(x.id) : null; const g = x.typ === 'artikel' ? v.gegenstaende.find((y) => y.id === x.id) : null; const name = b?.name ?? g?.name ?? 'gibt es nicht mehr'; return <Zeile key={`${x.typ}${x.id}`} symbol={b ? 'box' : 'teil'} titel={name} text={b ? 'ganze Box' : undefined} rechts={<>{mengen && g && <Zaehler was={name} wert={x.menge ?? 1} bis={g.gesamtzahl} setzen={(n) => n > 0 && setzen(liste.map((y) => (y === x ? { ...x, menge: n } : y)))} />}<Knopf onClick={() => setzen(liste.filter((y) => y !== x))}>Entfernen</Knopf></>} />; })}
    {!liste.length && s.length < 2 && <p class="leise">Noch nichts dabei.</p>}</div>;
}
export const strittigerVerweis = (r: Rahmen, k = '') => { const [typ, id] = k.split(':'); return `„${verweisName(r, { typ: typ as Verweis['typ'], id: Number(id) })}“`; };
export const verweisName = (r: Rahmen, x: Verweis) => (x.typ === 'box' ? r.v.lage.boxen.get(x.id)?.name : r.v.gegenstaende.find((g) => g.id === x.id)?.name) ?? 'gibt es nicht mehr';

export function Packlisten({ r }: { r: Rahmen }) {
  const { v } = r; const tun = useTun(r.sitzung); const [wahl, setWahl] = useState(r.ziel?.art === 'packliste' ? Number(r.ziel.id) : null); const [offen, setOffen] = useState<VPackliste | 'neu' | null>(null); const [frage, setFrage] = useState(false); const p = v.packlisten.find((x) => x.id === wahl); const drin = packzeilen(v, p?.eintraege); const fehlt = drin.filter((x) => x.fehlt).length;
  const blatt = () => tun.los(async () => drucken(<Packblatt a={await absender(v, r.sitzung)} name={p!.name} beschreibung={p!.beschreibung} code={p!.barcode} zeilen={drin} />));
  const loeschen = () => { setFrage(false); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'packliste', id: p!.id, fassung: p!.fassung }); setWahl(null); return `Die Packliste „${p!.name}“ ist gelöscht.`; }); };
  return <VSeite r={r} tun={tun} titel="Packlisten" text="Für Anlässe, die immer wiederkommen: Ein Scan reicht für die ganze Liste." oben={<Knopf art="tat" onClick={() => setOffen('neu')}>Neue Packliste</Knopf>} fenster={<>
    {offen && <PacklisteFenster r={r} p={offen === 'neu' ? null : offen} zu={(id) => { setOffen(null); if (id) { setWahl(id); tun.setGut('Gespeichert.'); } }} />}
    {frage && p && <Rueckfrage titel={`Packliste „${p.name}“ löschen?`} text="Die Boxen und Gegenstände bleiben, nur die Liste ist weg." ok="Packliste löschen" gefahr zu={() => setFrage(false)} ja={loeschen} />}</>}>
    {v.packlisten.length ? <div class="spalten"><div class="liste">{v.packlisten.map((x) => <Zeile key={x.id} symbol="liste" titel={x.name} text={x.beschreibung} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} rechts={<Kennzeichen>{mehrzahl(x.eintraege?.length ?? 0, 'Teil', 'Teile')}</Kennzeichen>} />)}</div>
      {p ? <Detail zu={() => setWahl(null)}><h2>{p.name}</h2><div class="liste">{p.beschreibung && <p class="absatz">{p.beschreibung}</p>}{!!drin.length && (fehlt ? <Hinweis art="achtung">Gerade nicht vollständig: Bei {mehrzahl(fehlt, 'Teil', 'Teilen')} fehlt etwas.</Hinweis> : <Hinweis art="gut">Gerade vollständig verfügbar.</Hinweis>)}<Steckbrief zeilen={[['Barcode', p.barcode ?? 'keiner']]} />{drin.map((x) => <Zeile key={x.key} symbol={x.typ === 'box' ? 'box' : 'teil'} titel={x.name} text={[x.typ === 'box' ? 'ganze Box' : `${x.menge} Stück`, x.fehlt && (x.typ === 'box' ? `es fehlt: ${x.fehlt}` : x.fehlt)].filter(Boolean).join(' · ')} rechts={x.fehlt ? <Kennzeichen art="achtung">fehlt</Kennzeichen> : <Kennzeichen art="gut">da</Kennzeichen>} />)}</div>
        <div class="reihe unten"><Knopf dehnen onClick={() => setOffen(p)}>Bearbeiten</Knopf><Knopf dehnen aus={!drin.length || tun.laeuft} onClick={() => void blatt()}>Packliste drucken</Knopf><Knopf dehnen onClick={() => r.wahl('etiketten', { art: 'etikett', id: `p${p.id}` })}>Etikett drucken</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage(true)}>Löschen</Knopf></div></Detail> : <Tippt was="eine Packliste" />}</div> : <Leer symbol="liste" titel="Noch keine Packlisten"><p>Zum Beispiel „Sommerfest“ mit Pavillon, Bänken und Spielekiste.</p></Leer>}
  </VSeite>;
}
function PacklisteFenster({ r, p, zu }: { r: Rahmen; p: VPackliste | null; zu: (id?: number) => void }) {
  const tun = useTun(r.sitzung); const form = (x: VPackliste | null) => ({ name: x?.name ?? '', text: x?.beschreibung ?? '', liste: x?.eintraege ?? ([] as Verweis[]) }); const jetzt = p && (r.v.packlisten.find((x) => x.id === p.id) ?? p);
  const gem = useGemeinsam({ fassung: p?.fassung ?? 0, form: form(p) }, jetzt ? { fassung: jetzt.fassung, form: form(jetzt) } : undefined, (k) => (k[0] === 'name' ? 'Den Namen' : k[0] === 'text' ? '„Wofür ist sie?“' : strittigerVerweis(r, k[1])), (k, m) => (k[0] === 'liste' ? (m === undefined ? 'nicht dabei' : `${(m as Verweis).menge ?? m} Stück`) : undefined)); const { name, text, liste } = gem.f;
  const los = () => tun.los(async () => { if (!liste.length) throw new Error('Nehmt bitte mindestens eine Box oder einen Gegenstand dazu.'); zu((await gem.sicher(() => tun.senden<{ id: number }>(p ? `PUT eintraege/${p.id}` : 'POST eintraege', { art: 'packliste', inhalt: { name, beschreibung: text || null, eintraege: liste }, ...(p ? { fassung: gem.fassung } : {}) }))).id); });
  return <Fenster breit titel={p ? 'Packliste bearbeiten' : 'Neue Packliste'} fuss={<><Knopf aus={tun.laeuft} onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={los}>Speichern</Knopf></>}><div class="felder">{tun.anzeige}{gem.anzeige}<div class="paar"><div class="felder"><Feld name="Name" wert={name} setzen={(t) => gem.setzen({ name: t })} platzhalter="z. B. Sommerfest" /><Feld mehrzeilig name="Wofür ist sie?" wert={text} setzen={(t) => gem.setzen({ text: t })} /></div><Zusammenstellen r={r} liste={liste} setzen={(l) => gem.setzen({ liste: l })} mengen /></div></div></Fenster>;
}
