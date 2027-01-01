/* Anleitungen: Liste mit Suche, Ansicht, drucken, kopieren und was noch keine hat */
import { useState } from 'preact/hooks';
import type { Verwaltungslage, VAnleitung } from '../abgleich/verwaltung.ts';
import { Anleitungskopf, Anleitungstext } from '../bausteine/Anleitungstext.tsx';
import { drucken } from '../bausteine/drucken.ts';
import { Detail, Feld, Fenster, Hinweis, Kennzeichen, Knopf, Leer, Rueckfrage, Zeile } from '../bausteine/index.tsx';
import { papierfotos } from '../kern/anleitung.ts';
import { anleitungenZu, blatt } from '../kiosk/Anleitungen.tsx';
import { foto, symbolVon } from '../kiosk/gemeinsam.tsx';
import { AnleitungFenster, entwurfLesen, entwurfWeg, type Entwurf, type Form } from './AnleitungSchreiben.tsx';
import { datum, mehrzahl, passt, Tippt, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';
import { verweisName } from './Listen.tsx';

export const bildVon = (bilder: Record<string, string>) => (k: string) => foto(bilder[`anbild:${k}`]);
const freigestellt = (v: Verwaltungslage): string[] => { const l = v.einstellungen.anleitung_frei?.inhalt as unknown; return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []; };
/** Boxen ohne Anleitung (auch keine für ihren Inhalt) und einzelne Gegenstände. Bücher, Filme, Dosen und Material brauchen nie eine */
function ohneAnleitung(v: Verwaltungslage) {
  const frei = new Set(freigestellt(v)); const l = v.lage;
  return [...v.boxen.filter((b) => !anleitungenZu(l, new Set(v.gegenstaende.filter((g) => g.box === b.id && g.status !== 'ausgemustert').map((g) => g.id)), new Set([b.id])).length).map((b) => ({ key: `box:${b.id}`, name: b.name, symbol: 'box' as const })),
    ...v.gegenstaende.filter((g) => !g.box && !g.mehr.verbrauch && g.status !== 'ausgemustert' && !g.art && !anleitungenZu(l, new Set([g.id]), new Set()).length).map((g) => ({ key: `artikel:${g.id}`, name: g.name, symbol: symbolVon(g) }))]
    .filter((x) => !frei.has(x.key)).sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
}
const verweisAus = (key: string) => { const [typ, id] = key.split(':'); return { typ: typ as 'box' | 'artikel', id: Number(id) }; };

interface Offen { a: VAnleitung | null; start?: Partial<Form>; entwurf?: Entwurf }
export function Anleitungen({ r }: { r: Rahmen }) {
  const { v } = r; const tun = useTun(r.sitzung); const [wahl, setWahl] = useState<number | null>(r.ziel?.art === 'anleitung' ? Number(r.ziel.id) : null); const [suche, setSuche] = useState(''); const [frage, setFrage] = useState<'loeschen' | 'entwurf' | null>(null); const [fehlt, setFehlt] = useState(false);
  const [offen, setOffen] = useState<Offen | null>(r.ziel?.art === 'neu' ? { a: null, start: { liste: [verweisAus(String(r.ziel.id))] } } : null); const [entwurf, setEntwurf] = useState(entwurfLesen); const a = v.anleitungen.find((x) => x.id === wahl); const namen = (x: VAnleitung) => (x.zu ?? []).map((y) => verweisName(r, y));
  const liste = v.anleitungen.filter((x) => passt(suche, x.titel, x.text, ...namen(x))).sort((x, y) => x.titel.localeCompare(y.titel, 'de', { numeric: true })); const ohne = ohneAnleitung(v); const fotos = a ? papierfotos(v.lage.bilder, a.id) : [];
  const loeschen = () => { setFrage(null); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'anleitung', id: a!.id, fassung: a!.fassung }); setWahl(null); return `Die Anleitung „${a!.titel}“ ist gelöscht.`; }); };
  const weiter = () => { const x = entwurf?.id ? v.anleitungen.find((y) => y.id === entwurf.id) : undefined; setOffen(x ? { a: x, entwurf: entwurf! } : { a: null, start: entwurf!.form }); };
  return <VSeite r={r} tun={tun} titel="Anleitungen" text="Wie baut man es auf, wie geht man damit um? Sie stehen auch im Katalog am Tablet." oben={<>{!!ohne.length && <Knopf onClick={() => setFehlt(true)}>Ohne Anleitung: {ohne.length}</Knopf>}<Knopf art="tat" onClick={() => setOffen({ a: null })}>Neue Anleitung</Knopf></>} fenster={<>
    {offen && <AnleitungFenster r={r} a={offen.a} start={offen.start} entwurf={offen.entwurf} zu={(id) => { setOffen(null); setEntwurf(entwurfLesen()); if (id) { setWahl(id); tun.setGut('Gespeichert.'); } }} />}
    {fehlt && <OhneAnleitung r={r} ohne={ohne} anlegen={(k) => { setFehlt(false); setOffen({ a: null, start: { liste: [verweisAus(k)] } }); }} zu={() => setFehlt(false)} />}
    {frage === 'entwurf' && <Rueckfrage titel="Entwurf verwerfen?" text="Was ihr dort geschrieben habt, ist dann weg." ok="Entwurf verwerfen" gefahr zu={() => setFrage(null)} ja={() => { entwurfWeg(); setEntwurf(null); setFrage(null); }} />}
    {frage === 'loeschen' && a && <Rueckfrage titel={`Anleitung „${a.titel}“ löschen?`} text="Sie verschwindet auch aus dem Katalog. Schon gedruckte Blätter gelten natürlich weiter." ok="Anleitung löschen" gefahr zu={() => setFrage(null)} ja={loeschen} />}</>}>
    {entwurf && !offen && <Hinweis rechts={<><Knopf onClick={() => setFrage('entwurf')}>Verwerfen</Knopf><Knopf onClick={weiter}>Weiter schreiben</Knopf></>}>Hier liegt ein Entwurf, der noch nicht gespeichert ist: <b>{entwurf.form.titel.trim() || 'ohne Überschrift'}</b></Hinweis>}
    {v.anleitungen.length ? <><div class="reihe"><Feld name="Anleitung suchen" ohneTitel art="search" platzhalter="Anleitung, Box oder Gegenstand suchen" wert={suche} setzen={setSuche} /></div><div class="spalten"><div class="liste">{liste.map((x) => <Zeile key={x.id} symbol="buch" titel={x.titel} text={namen(x).join(', ') || undefined} rechts={x.zu?.length ? undefined : <Kennzeichen art="achtung">nicht zugeordnet</Kennzeichen>} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} />)}{!liste.length && <p class="leise">Dazu passt nichts.</p>}</div>
      {a ? <Detail zu={() => setWahl(null)}><h2>{a.titel}</h2><div class="liste">{!a.zu?.length && <Hinweis art="achtung">Sie gehört noch zu keiner Box und keinem Gegenstand. Am Tablet findet sie deshalb niemand.</Hinweis>}{(a.zu ?? []).map((z) => <Zeile key={`${z.typ}${z.id}`} symbol={z.typ === 'box' ? 'box' : 'teil'} titel={verweisName(r, z)} text={z.typ === 'box' ? 'Box' : 'Gegenstand'} onClick={() => (z.typ === 'box' ? r.wahl('boxen', { art: 'box', id: z.id }) : r.wahl('gegenstaende', { art: 'gegenstand', id: z.id }))} />)}
        <Anleitungskopf stil={a.stil} /><Anleitungstext text={a.text ?? ''} bild={bildVon(v.lage.bilder)} farbe={a.stil?.farbe} />{!!fotos.length && <h3>{mehrzahl(fotos.length, 'Foto', 'Fotos')} der Papier-Anleitung</h3>}{fotos.map((f) => <img key={f} src={foto(f)!} alt="" crossOrigin="anonymous" width="100%" />)}{(a.geaendert_am ?? a.erstellt_am) && <p class="leise">Stand {datum((a.geaendert_am ?? a.erstellt_am)!)}</p>}</div>
        <div class="reihe unten"><Knopf dehnen onClick={() => setOffen({ a })}>Bearbeiten</Knopf><Knopf dehnen onClick={() => void drucken(blatt(v.lage, a))}>Drucken</Knopf><Knopf dehnen onClick={() => setOffen({ a: null, start: { titel: `${a.titel} (Kopie)`, text: a.text ?? '', liste: [], stil: a.stil ?? {}, fotos } })}>Kopieren</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage('loeschen')}>Löschen</Knopf></div></Detail> : <Tippt was="eine Anleitung" />}</div></> : <Leer symbol="buch" titel="Noch keine Anleitungen"><p>Schreibt zum Beispiel auf, wie der Pavillon aufgebaut wird, oder fotografiert die Papier-Anleitung.</p></Leer>}
  </VSeite>;
}
/** Vieles braucht keine Anleitung. Das merkt sich die App, damit nur die echten Lücken übrig bleiben */
function OhneAnleitung({ r, ohne, anlegen, zu }: { r: Rahmen; ohne: ReturnType<typeof ohneAnleitung>; anlegen: (key: string) => void; zu: () => void }) {
  const tun = useTun(r.sitzung); const frei = freigestellt(r.v); const merken = (l: string[]) => void tun.los(async () => { await tun.senden('PUT einstellungen', { name: 'anleitung_frei', fassung: r.v.einstellungen.anleitung_frei?.fassung ?? 0, inhalt: l }); });
  return <Fenster breit titel="Ohne Anleitung" fuss={<Knopf art="tat" onClick={zu}>Schließen</Knopf>}>{tun.anzeige}<p>Vieles braucht keine Anleitung. Tippt dort auf „Braucht keine“, dann fragt die App nicht mehr danach.</p><div class="felder liste">
    {ohne.map((x) => <Zeile key={x.key} symbol={x.symbol} titel={x.name} rechts={<><Knopf name={`${x.name}: Braucht keine`} aus={tun.laeuft} onClick={() => merken([...frei, x.key])}>Braucht keine</Knopf><Knopf name={`${x.name}: Anleitung schreiben`} onClick={() => anlegen(x.key)}>Schreiben</Knopf></>} />)}{!ohne.length && <Hinweis art="gut">Alles, was eine Anleitung braucht, hat eine.</Hinweis>}
    {!!frei.length && <div class="reihe"><span class="dehnen leise">{mehrzahl(frei.length, 'Eintrag braucht', 'Einträge brauchen')} keine.</span><Knopf aus={tun.laeuft} onClick={() => merken([])}>Alle wieder zeigen</Knopf></div>}</div></Fenster>;
}
/** In der Ansicht einer Box oder eines Gegenstands. Bei Boxen auch, was zu ihrem Inhalt gehört */
export function AnleitungenDazu({ r, typ, id }: { r: Rahmen; typ: 'box' | 'artikel'; id: number }) {
  const { v } = r; const l = typ === 'box' ? anleitungenZu(v.lage, new Set(v.gegenstaende.filter((g) => g.box === id).map((g) => g.id)), new Set([id])) : anleitungenZu(v.lage, new Set([id]), new Set());
  return <><h3>Anleitungen</h3>{l.map((a) => <Zeile key={a.id} symbol="buch" titel={a.titel} onClick={() => r.wahl('anleitungen', { art: 'anleitung', id: a.id })} />)}{!l.length && <p class="leise">Noch keine.</p>}
    <div class="umbruch">{l.length > 1 && <Knopf symbol="druck" onClick={() => void drucken(<>{l.map((a) => blatt(v.lage, a))}</>)}>Alle {l.length} drucken</Knopf>}<Knopf onClick={() => r.wahl('anleitungen', { art: 'neu', id: `${typ}:${id}` })}>Anleitung schreiben</Knopf></div></>;
}
