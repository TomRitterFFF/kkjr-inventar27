/* Was gerade unterwegs ist, Vormerkungen, Verlauf, Schäden und Wünsche */
import { useEffect, useRef, useState } from 'preact/hooks';
import { finden, type Ausleihe, type Position, type Vormerkung } from '../abgleich/bestand.ts';
import { lesen } from '../abgleich/server.ts';
import { vertragLesen } from '../abgleich/vertrag.ts';
import { useOffen, type Vorgang, type Wunsch } from '../abgleich/verwaltung.ts';
import { alteZiele, meldetext, type Meldetext } from '../kern/verlauf.ts';
import { uhrzeit } from '../abgleich/warteschlange.ts';
import { drucken } from '../bausteine/drucken.ts';
import { Chip, Feld, Fenster, FensterFertig, Karte, Kennzeichen, Knopf, Leer, Reiter, Rueckfrage, Steckbrief, Zaehler, Zeile } from '../bausteine/index.tsx';
import { Vertragsblatt, type Blattangaben } from '../bausteine/Vertragsblatt.tsx';
import type { Fehlteil } from '../kern/regeln.ts';
import { oeffnen } from '../kern/schluessel.ts';
import { stueck, tag, useScan } from '../kiosk/gemeinsam.tsx';
import { datum, ding, nameVon, passt, Tippt, useTun, VSeite, zeitpunkt, type Rahmen } from './gemeinsam.tsx';
import { KlaerListe } from './Klaeren.tsx';

const offenVon = (p: Position) => p.menge - p.menge_zurueck; const offene = (a: Ausleihe) => a.positionen.filter((p) => offenVon(p) > 0);
type Name = { name?: string; bemerkung?: string }; type Teil = { r: Rahmen; oben: preact.ComponentChildren };
const teile = (l: { auftrag: string; geheim: string | null }[]) => l.map((a) => ({ zu: a.auftrag, geheim: a.geheim }));

const bemerkt = (namen: Map<string, Name>, auftrag: string): [string, string][] => { const b = namen.get(auftrag)?.bemerkung; return b ? [['Bemerkung', b]] : []; };
interface Angaben { defekt?: unknown; gemeldet?: { gegenstand: number; kaputt?: boolean; fehlt?: boolean }[]; bitten?: string[]; nicht_dabei?: Fehlteil[] }
const angaben = (x: Vorgang): Angaben => { try { return JSON.parse(x.mehr) ?? {}; } catch { return {}; } };

export function Verleih({ r }: { r: Rahmen }) {
  const start = r.ziel?.art === 'reiter' ? String(r.ziel.id) : 'Ausgeliehen'; const [reiter, setReiter] = useState(start === 'überfällig' ? 'Ausgeliehen' : start);
  const oben = <Reiter namen={['Ausgeliehen', 'Vormerkungen', 'Verlauf']} aktiv={reiter} wahl={setReiter} />;
  return reiter === 'Vormerkungen' ? <Vormerkungen r={r} oben={oben} /> : reiter === 'Verlauf' ? <Verlauf r={r} oben={oben} /> : <Ausgeliehen r={r} oben={oben} nurSpaet={start === 'überfällig'} />;
}
async function vertragDrucken(r: Rahmen, a: Pick<Vorgang, 'id' | 'datum' | 'rueckgabe_geplant' | 'positionen'> & { nicht_dabei?: Fehlteil[] }, name: string) {
  const s = r.sitzung.schluessel!; const { unterschrift: u } = await lesen<{ unterschrift: { name: string; geheim: string } | null }>(`unterschrift?vorgang=${a.id}`);
  const vertrag = await vertragLesen(r.v.lage.vertrag, s); const unterschrift = u && await oeffnen<NonNullable<Blattangaben['unterschrift']>>(u.geheim, s, `bild:${u.name}`);
  await drucken(<Vertragsblatt vertrag={vertrag} nichtDabei={a.nicht_dabei} nummer={a.id} name={name} datum={a.datum} bis={a.rueckgabe_geplant} unterschrift={unterschrift} zeilen={a.positionen.map((p) => { const g = ding(r.v, p.gegenstand); return { menge: p.menge, name: p.name, code: g?.code, box: g?.box ? r.v.lage.boxen.get(g.box)?.name : '' }; })} />);
}

function Ausgeliehen({ r, oben, nurSpaet }: Teil & { nurSpaet: boolean }) {
  const { v, sitzung } = r; const tun = useTun(sitzung); const heute = tag(0); const [spaet, setSpaet] = useState(nurSpaet); const [suche, setSuche] = useState(''); const [wahl, setWahl] = useState<number | null>(null); const [fenster, setFenster] = useState<'zurueck' | 'laenger' | null>(null); const [fertig, setFertig] = useState('');
  const namen = useOffen<Name>(teile(v.ausleihen), sitzung.schluessel); const ueber = (a: Ausleihe) => !!a.rueckgabe_geplant && a.rueckgabe_geplant < heute;
  const alle = [...v.ausleihen].sort((x, y) => (x.rueckgabe_geplant ?? '9999').localeCompare(y.rueckgabe_geplant ?? '9999')); const liste = alle.filter((a) => (!spaet || ueber(a)) && passt(suche, namen.get(a.auftrag)?.name, ...offene(a).map((p) => p.name))); const a = v.ausleihen.find((x) => x.id === wahl);
  useScan((f) => { const ids = f?.art === 'gegenstand' ? [f.gegenstand.id] : f?.art === 'box' ? v.gegenstaende.filter((g) => g.box === f.box.id).map((g) => g.id) : []; const x = alle.find((y) => offene(y).some((p) => ids.includes(p.gegenstand!))); if (x) { setWahl(x.id); tun.setFehler(''); } else return tun.setFehler('Das ist gerade nicht ausgeliehen.'); });
  return <VSeite r={r} tun={tun} titel="Ausgeliehen" text="Wer hat was, und bis wann?" fenster={<>
    {fenster === 'zurueck' && a && <Zuruecknehmen r={r} a={a} zu={(t) => { setFenster(null); if (t) { setFertig(t); setWahl(null); } }} />}{fenster === 'laenger' && a && <Verlaengern r={r} a={a} zu={(t) => { setFenster(null); if (t) tun.setGut(t); }} />}
    {fertig && <FensterFertig titel="Zurückgenommen" text={fertig} zu={() => setFertig('')} />}</>}>{oben}
    {alle.length ? <><div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Name oder Gegenstand" wert={suche} setzen={setSuche} /><Chip an={!spaet} onClick={() => setSpaet(false)}>Alle {alle.length}</Chip><Chip an={spaet} onClick={() => setSpaet(true)}>Überfällig {alle.filter(ueber).length}</Chip></div>
      <div class="spalten"><div class="liste">{liste.map((x) => <Zeile key={x.id} symbol="hoch" titel={nameVon(namen, x.auftrag, sitzung)} text={offene(x).map((p) => p.name).join(', ')} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} rechts={x.rueckgabe_geplant ? <Kennzeichen art={ueber(x) ? 'gefahr' : undefined}>{ueber(x) ? 'war fällig ' : 'bis '}{datum(x.rueckgabe_geplant)}</Kennzeichen> : <Kennzeichen>ohne Termin</Kennzeichen>} />)}{!liste.length && <p class="leise">Dazu passt nichts.</p>}</div>
        {a ? <Karte><h2>{nameVon(namen, a.auftrag, sitzung)}</h2><div class="liste"><Steckbrief zeilen={[['Ausgeliehen am', zeitpunkt(a.datum)], ['Zurück am', a.rueckgabe_geplant ? datum(a.rueckgabe_geplant) : 'nach Absprache'], ...bemerkt(namen, a.auftrag), ...(a.nicht_dabei?.length ? [['Fehlte schon', a.nicht_dabei.map((x) => `${x.menge} × ${x.name}`).join(', ')] as [string, string]] : [])]} />{a.positionen.map((p) => <Zeile key={p.id} symbol="teil" titel={p.name} text={p.menge_zurueck ? `${p.menge_zurueck} von ${p.menge} schon zurück` : undefined} rechts={<b>{offenVon(p) ? stueck(offenVon(p)) : 'zurück'}</b>} />)}</div>
          <div class="reihe unten"><Knopf dehnen art="tat" onClick={() => setFenster('zurueck')}>Zurücknehmen</Knopf><Knopf dehnen onClick={() => setFenster('laenger')}>Verlängern</Knopf><Knopf dehnen aus={!sitzung.schluessel || tun.laeuft} onClick={() => void tun.los(() => vertragDrucken(r, a, nameVon(namen, a.auftrag, sitzung)))}>Vertrag drucken</Knopf></div></Karte> : <Tippt was="eine Ausleihe" />}</div></> : <Leer symbol="ok" titel={v.da ? 'Gerade ist nichts ausgeliehen' : 'Einen Moment …'} />}
  </VSeite>;
}
function Zuruecknehmen({ r, a, zu }: { r: Rahmen; a: Ausleihe; zu: (t?: string) => void }) {
  const tun = useTun(r.sitzung); const [m, setM] = useState<Record<number, number>>(() => Object.fromEntries(offene(a).map((p) => [p.id, offenVon(p)]))); const [leer, setLeer] = useState<number[]>([]); const zeit = useRef(uhrzeit()); const n = Object.values(m).reduce((x, y) => x + y, 0); const auf = offene(a).filter((p) => !m[p.id] && leer.includes(p.id));
  const los = () => tun.los(async () => { await tun.senden('POST rueckgaben', { zeit: zeit.current, positionen: [...Object.entries(m).filter(([, k]) => k).map(([position, menge]) => ({ position: Number(position), menge })), ...auf.map((p) => ({ position: p.id, menge: 0, verbraucht: offenVon(p) }))] }); zu(n ? `${stueck(n)} ${n === 1 ? 'ist' : 'sind'} wieder da.` : 'Aufgebraucht ist vermerkt.'); });
  return <Fenster breit titel="Was ist zurück?" fuss={<><Knopf aus={tun.laeuft} onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={!n && !auf.length || tun.laeuft} onClick={los}>Rückgabe abschließen</Knopf></>}><div class="felder">{tun.anzeige}{offene(a).map((p) => <Zeile key={p.id} symbol="teil" titel={p.name} text={ding(r.v, p.gegenstand)?.verbrauch ? `${offenVon(p)} mitgenommen. Was leer ist, zählt ihr nicht mit` : `${stueck(offenVon(p))} ausgeliehen`} rechts={<>{ding(r.v, p.gegenstand)?.verbrauch && !m[p.id] && <Chip an={leer.includes(p.id)} onClick={() => setLeer(leer.includes(p.id) ? leer.filter((x) => x !== p.id) : [...leer, p.id])}>Alles leer</Chip>}<Zaehler was={p.name} wert={m[p.id] ?? 0} bis={offenVon(p)} setzen={(k) => setM({ ...m, [p.id]: k })} /></>} />)}</div></Fenster>;
}
function Verlaengern({ r, a, zu }: { r: Rahmen; a: Ausleihe; zu: (t?: string) => void }) {
  const tun = useTun(r.sitzung); const [bis, setBis] = useState(tag(7)); const los = () => tun.los(async () => { if (!bis) throw new Error('Wählt bitte einen Tag aus.'); await tun.senden('POST verlaengern', { vorgang: a.id, bis }); zu(`Verlängert bis ${datum(bis)}.`); });
  return <Fenster titel="Bis wann verlängern?" fuss={<><Knopf aus={tun.laeuft} onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={los}>Verlängern</Knopf></>}><div class="felder">{tun.anzeige}<Feld name="Neuer Rückgabetag" art="date" ab={tag(0)} wert={bis} setzen={setBis} /><div class="umbruch">{([['Eine Woche', 7], ['Zwei Wochen', 14], ['Vier Wochen', 28]] as const).map(([t, n]) => <Chip key={n} an={bis === tag(n)} onClick={() => setBis(tag(n))}>{t}</Chip>)}</div></div></Fenster>;
}

const spanne = (x: { von: string; bis: string }) => (x.von === x.bis ? datum(x.von) : `${datum(x.von)} bis ${datum(x.bis)}`);
function Vormerkungen({ r, oben }: Teil) {
  const { v, sitzung } = r; const tun = useTun(sitzung); const [wahl, setWahl] = useState<number | null>(null); const [fenster, setFenster] = useState<'absagen' | 'aendern' | null>(null); const [fertig, setFertig] = useState(''); const [nur, setNur] = useState(false); const heute = tag(0);
  const alle = v.vormerkungen.filter((x) => x.bis >= heute).sort((a, b) => a.von.localeCompare(b.von)); const liste = alle.filter((x) => !nur || x.schein); const x = alle.find((y) => y.id === wahl);
  const namen = useOffen<Name>(alle, sitzung.schluessel); const gruppen = useOffen<Name>(v.unterwegs.gruppen, sitzung.schluessel); const gruppe = (y: Vormerkung) => { const g = v.unterwegs.gruppen.find((z) => z.id === y.gruppe); return !g ? '' : sitzung.schluessel ? gruppen.get(g.zu)?.name ?? '' : `Gruppe ${g.id}`; };
  const zu = (t?: string) => { setFenster(null); if (t) setFertig(t); };
  return <VSeite r={r} tun={tun} titel="Ausgeliehen" text="Was für später reserviert ist." fenster={<>{fenster === 'absagen' && x && <Absagen r={r} x={x} zu={zu} />}{fenster === 'aendern' && x && <VormerkungAendern r={r} x={x} zu={zu} />}{fertig && <FensterFertig titel="Erledigt" text={fertig} zu={() => setFertig('')} />}</>}>{oben}
    {alle.length ? <>{alle.some((y) => y.schein) && <div class="reihe"><Chip an={!nur} onClick={() => setNur(false)}>Alle {alle.length}</Chip><Chip an={nur} onClick={() => setNur(true)}>Von unterwegs {alle.filter((y) => y.schein).length}</Chip></div>}
      <div class="spalten"><div class="liste">{liste.map((y) => <Zeile key={y.id} symbol="kalender" titel={nameVon(namen, y.zu, sitzung)} text={y.positionen.map((p) => `${p.menge} × ${p.artikel_name}`).join(', ')} aktiv={y.id === wahl} onClick={() => setWahl(y.id)} rechts={<Kennzeichen art={y.schein ? 'gut' : undefined}>{y.von <= heute ? 'ab jetzt' : `ab ${datum(y.von)}`}</Kennzeichen>} />)}</div>
        {x ? <Karte><h2>{nameVon(namen, x.zu, sitzung)}</h2><div class="liste"><Steckbrief zeilen={[['Wann', spanne(x)], ['Woher', x.schein ? `von unterwegs${gruppe(x) && `, ${gruppe(x)}`}` : 'am Tablet vorgemerkt']]} />{x.positionen.map((p) => <Zeile key={p.artikel_id} symbol="teil" titel={p.artikel_name} rechts={<b>{stueck(p.menge)}</b>} />)}</div>
          <div class="reihe unten"><Knopf dehnen art="tat" onClick={() => setFenster('aendern')}>Ändern</Knopf><Knopf dehnen onClick={() => setFenster('absagen')}>Absagen</Knopf></div></Karte> : <Tippt was="eine Vormerkung" />}</div></> : <Leer symbol="kalender" titel="Nichts vorgemerkt"><p>Vormerken geht am Tablet unter „Was ist gerade frei?“ und von unterwegs im Katalog.</p></Leer>}</VSeite>;
}
const GRUENDE: [string, string][] = [['gebraucht', 'Wir brauchen es selbst'], ['kaputt', 'Es ist kaputt'], ['melden', 'Bitte beim Team melden']];
const bescheid = (x: Vormerkung) => (x.schein ? 'Unter dem eigenen Link steht das ab sofort. Eine Nachricht verschickt die App nicht.' : 'Die App schickt keine Nachricht. Sagt der Person bitte Bescheid.');
function Absagen({ r, x, zu }: { r: Rahmen; x: Vormerkung; zu: (t?: string) => void }) {
  const tun = useTun(r.sitzung); const [grund, setGrund] = useState('');
  const los = () => { if (x.schein && !grund) return tun.setFehler('Sagt bitte noch, warum.'); void tun.los(async () => { await tun.senden('POST absagen', { vormerkung: x.id, ...(grund ? { grund } : {}) }); zu(`Die Vormerkung ist abgesagt. ${bescheid(x)}`); }); };
  return <Fenster titel="Vormerkung absagen?" fuss={<><Knopf onClick={() => zu()}>Behalten</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={los}>Vormerkung absagen</Knopf></>}><div class="felder">{tun.anzeige}<p>Die Gegenstände sind dann wieder frei.</p>{x.schein && <><b>Warum? Das liest die Person unter ihrem Link.</b><div class="umbruch">{GRUENDE.map(([w, t]) => <Chip key={w} an={grund === w} onClick={() => setGrund(w)}>{t}</Chip>)}</div></>}</div></Fenster>;
}
function VormerkungAendern({ r, x, zu }: { r: Rahmen; x: Vormerkung; zu: (t?: string) => void }) {
  const tun = useTun(r.sitzung); const [von, setVon] = useState(x.von); const [bis, setBis] = useState(x.bis); const [n, setN] = useState<Record<number, number>>(() => Object.fromEntries(x.positionen.map((p) => [p.artikel_id, p.menge]))); const [fassung] = useState(x.fassung);
  const los = () => void tun.los(async () => { await tun.senden(`PUT vormerkungen/${x.id}`, { fassung, von, bis: bis || von, positionen: x.positionen.map((p) => ({ gegenstand: p.artikel_id, menge: n[p.artikel_id]! })) }); zu(`Die Vormerkung ist geändert. ${bescheid(x)}`); });
  return <Fenster titel="Vormerkung ändern" fuss={<><Knopf onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={los}>Speichern</Knopf></>}><div class="felder">{tun.anzeige}<div class="paar"><Feld name="Erster Tag" art="date" ab={tag(0)} wert={von} setzen={setVon} /><Feld name="Letzter Tag" art="date" ab={von || tag(0)} wert={bis} setzen={setBis} /></div>
    {x.positionen.map((p) => <Zeile key={p.artikel_id} symbol="teil" titel={p.artikel_name} text={n[p.artikel_id] ? undefined : 'kommt heraus'} rechts={<Zaehler was={p.artikel_name} wert={n[p.artikel_id]!} bis={Math.max(p.menge, ding(r.v, p.artikel_id)?.gesamtzahl ?? 0)} setzen={(m) => setN({ ...n, [p.artikel_id]: m })} />} />)}</div></Fenster>;
}
function Verlauf({ r, oben }: Teil) {
  const { v, sitzung } = r; const tun = useTun(sitzung); const [liste, setListe] = useState<Vorgang[]>([]); const [weitere, setWeitere] = useState(false); const [suche, setSuche] = useState(''); const [wahl, setWahl] = useState<number | null>(null); const [nur, setNur] = useState<{ id: number; name: string } | null>(null); const namen = useOffen<Name>(teile(liste.flatMap((x) => [x, ...(x.von ?? [])])), sitzung.schluessel);
  const wer = (x: Vorgang) => (!namen.get(x.auftrag)?.name && x.von?.length ? [...new Set(x.von.map((y) => nameVon(namen, y.auftrag, sitzung)))].join(', ') : nameVon(namen, x.auftrag, sitzung));
  const laden = (vor?: number) => tun.los(async () => { const a = await lesen<{ vorgaenge: Vorgang[]; weitere: boolean }>(`verlauf?${new URLSearchParams({ ...(vor ? { vor: String(vor) } : {}), ...(nur ? { gegenstand: String(nur.id) } : {}) })}`); setListe((l) => (vor ? [...l, ...a.vorgaenge] : a.vorgaenge)); setWeitere(a.weitere); });
  useEffect(() => { void laden(); }, [nur?.id]);
  useScan((f) => { if (f?.art === 'gegenstand') setNur({ id: f.gegenstand.id, name: f.gegenstand.name }); else return tun.setFehler('Scannt bitte den Barcode eines Gegenstands.'); });
  const zeigen = liste.filter((x) => passt(suche, wer(x), ...x.positionen.map((p) => p.name))); const a = liste.find((x) => x.id === wahl); const direkt = suche.trim() ? finden(suche.trim(), v.lage) : null;
  return <VSeite r={r} tun={tun} titel="Ausgeliehen" text="Alle Ausleihen und Rückgaben, die neuesten zuerst.">{oben}
    <div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Name oder Gegenstand" wert={suche} setzen={setSuche} />{direkt?.art === 'gegenstand' && <Knopf onClick={() => { setNur({ id: direkt.gegenstand.id, name: direkt.gegenstand.name }); setSuche(''); }}>Nur dieser Barcode</Knopf>}{nur && <Chip an onClick={() => setNur(null)}>Nur „{nur.name}“ ✕</Chip>}</div>
    <div class="spalten"><div class="liste">{zeigen.map((x) => <Zeile key={x.id} symbol={x.art === 'ausleihe' ? 'hoch' : 'runter'} titel={`${wer(x)}: ${x.art === 'ausleihe' ? 'ausgeliehen' : 'zurückgegeben'}`} text={`${datum(x.datum)} · ${x.positionen.map((p) => p.name).join(', ')}`} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} />)}
      {!zeigen.length && !tun.laeuft && <p class="leise">{suche ? 'Unter den geladenen Einträgen passt nichts dazu.' : 'Hier war noch nichts los.'}</p>}{weitere && <Knopf aus={tun.laeuft} onClick={() => void laden(liste.at(-1)!.id)}>Ältere laden</Knopf>}</div>
      {a ? <Karte><h2>{a.art === 'ausleihe' ? 'Ausleihe' : 'Rückgabe'} Nr. {a.id}</h2><div class="liste"><Steckbrief zeilen={[['Wer', wer(a)], ['Wann', zeitpunkt(a.datum)], ...(a.art === 'ausleihe' ? [['Zurück am', a.rueckgabe_geplant ? datum(a.rueckgabe_geplant) : 'nach Absprache'], ['Stand', { offen: 'noch ausgeliehen', teilweise: 'teilweise zurück' }[a.status] ?? 'alles zurück'], ...bemerkt(namen, a.auftrag)] as [string, string][] : [])]} />{a.positionen.map((p) => <Zeile key={p.id} symbol="teil" titel={p.name} rechts={<b>{stueck(p.menge)}</b>} />)}</div>
        {a.art === 'ausleihe' && <div class="reihe unten"><Knopf dehnen aus={!sitzung.schluessel || tun.laeuft} onClick={() => void tun.los(() => vertragDrucken(r, { ...a, nicht_dabei: angaben(a).nicht_dabei }, nameVon(namen, a.auftrag, sitzung)))}>Vertrag drucken</Knopf></div>}</Karte> : <Tippt was="einen Eintrag" />}</div>
  </VSeite>;
}

export function Meldungen({ r }: { r: Rahmen }) {
  const { v } = r; const [reiter, setReiter] = useState(r.ziel?.art === 'reiter' ? String(r.ziel.id) : v.meldungen.length || !v.lage.klaerungen.length ? 'Schäden' : 'Zu klären'); const oben = <Reiter namen={['Schäden', 'Wünsche', 'Zu klären']} aktiv={reiter} wahl={setReiter} />;
  if (reiter === 'Zu klären') return <VSeite r={r} titel="Schäden und Wünsche" text="Beim Nachtragen nach einem Internet-Ausfall passte hier etwas nicht zusammen.">{oben}<KlaerListe /></VSeite>;
  return reiter === 'Wünsche' ? <Wuensche r={r} oben={oben} /> : <Schaeden r={r} oben={oben} />;
}
function Schaeden({ r, oben }: Teil) {
  const { v, sitzung } = r; const tun = useTun(sitzung); const [wahl, setWahl] = useState<number | null>(null); const [auch, setAuch] = useState(true); const texte = useOffen<Meldetext & Name>(teile(v.meldungen), sitzung.schluessel); const m = v.meldungen.find((x) => x.id === wahl); const t = m && texte.get(m.auftrag); const [gemacht, setGemacht] = useState('');
  const alt = alteZiele(t); const genau = m ? angaben(m).gemeldet ?? alt.filter((x) => x.art === 'gegenstand').map((x) => ({ gegenstand: x.id, kaputt: x.kaputt, fehlt: x.fehlt })) : []; const dinge = (genau.length ? genau.map((x) => ding(v, x.gegenstand)) : m?.positionen.map((p) => ding(v, p.gegenstand)) ?? []).filter((g) => !!g);
  const gemeldet = (id: number) => { const x = genau.find((y) => y.gegenstand === id); return [x?.kaputt && 'kaputt gemeldet', x?.fehlt && 'etwas fehlt']; };
  const marken = (x: Vorgang) => { const a = angaben(x); const alt = !a.gemeldet && !a.bitten; return <>{!!a.defekt && <Kennzeichen art="gefahr">kaputt</Kennzeichen>}{(alt && !a.defekt || a.gemeldet?.some((y) => y.fehlt)) && <Kennzeichen art="achtung">fehlt</Kennzeichen>}{!!a.bitten?.length && <Kennzeichen>Bitte</Kennzeichen>}</>; };
  const status = (g: (typeof dinge)[number], s: 'defekt' | 'verfuegbar') => tun.los(async () => { await tun.senden(`PUT gegenstaende/${g.id}`, { status: s, fassung: g.fassung }); return s === 'defekt' ? `„${g.name}“ ist als defekt gemeldet und lässt sich nicht mehr ausleihen.` : `„${g.name}“ lässt sich wieder ausleihen.`; });
  /** Der Satz „Was wurde gemacht?“ steht danach im Verlauf dieser Teile */
  const ziele = [...new Set(genau.map((x) => x.gegenstand))].filter((id) => ding(v, id)).map((id) => ({ art: 'gegenstand', id })).concat(alt.filter((x) => x.art === 'box' && v.lage.boxen.has(x.id)).map(({ id }) => ({ art: 'box', id }))).concat(!genau.length && !alt.length && dinge.length === 1 ? [{ art: 'gegenstand', id: dinge[0]!.id }] : []);
  const erledigt = () => tun.los(async () => { if (auch) for (const g of dinge.filter((x) => x.status === 'defekt')) await tun.senden(`PUT gegenstaende/${g.id}`, { status: 'verfuegbar', fassung: g.fassung }); await tun.senden('POST erledigt', { art: 'meldung', id: m!.id, offen: false, ...(gemacht.trim() ? { ziele } : {}) }, gemacht.trim() ? { inhalt: { text: gemacht.trim() } } : undefined); setWahl(null); setGemacht(''); return 'Erledigt. Danke fürs Kümmern!'; });
  return <VSeite r={r} tun={tun} titel="Schäden und Wünsche" text="Was bei der Rückgabe gemeldet wurde.">{oben}
    {v.meldungen.length ? <div class="spalten"><div class="liste">{v.meldungen.map((x) => <Zeile key={x.id} symbol="werkzeug" titel={meldetext(texte.get(x.auftrag)).replace(/\n/g, ' · ') || (sitzung.schluessel ? 'Ohne Beschreibung' : 'Text nicht sichtbar')} text={`${datum(x.datum)} · ${x.positionen.map((p) => p.name).join(', ')}`} aktiv={x.id === wahl} onClick={() => { if (x.id !== wahl) setGemacht(''); setWahl(x.id); }} rechts={marken(x)} />)}</div>
      {m ? <Karte><h2>Meldung vom {datum(m.datum)}</h2><div class="liste">{meldetext(t) && <p class="absatz">{meldetext(t)}</p>}<Steckbrief zeilen={[['Gemeldet von', nameVon(texte, m.auftrag, sitzung)]]} /><b>{genau.length ? 'Darum geht es' : 'Zurückgegeben wurde dabei'}</b>{dinge.map((g) => <Zeile key={g.id} symbol="teil" titel={g.name} text={[...gemeldet(g.id), g.status === 'defekt' && 'defekt, nicht ausleihbar'].filter(Boolean).join(' · ') || undefined} rechts={g.status === 'verfuegbar' ? <Knopf aus={tun.laeuft} onClick={() => status(g, 'defekt')}>Ist defekt</Knopf> : g.status === 'defekt' ? <Knopf aus={tun.laeuft} onClick={() => status(g, 'verfuegbar')}>Ist heil</Knopf> : undefined} />)}{!!ziele.length && sitzung.schluessel && <Feld mehrzeilig reihen={2} name="Was wurde gemacht?" platzhalter="z. B. geflickt, neues Kabel" wert={gemacht} setzen={setGemacht} hilfe="Muss nicht sein. Steht danach verschlüsselt im Verlauf." />}</div>
        <div class="reihe unten">{dinge.some((g) => g.status === 'defekt') && <Chip an={auch} onClick={() => setAuch(!auch)}>Wieder ausleihbar machen</Chip>}<Knopf dehnen art="tat" aus={tun.laeuft} onClick={erledigt}>Erledigt</Knopf></div></Karte> : <Tippt was="eine Meldung" />}</div> : <Leer symbol="ok" titel="Keine offenen Schäden"><p>Meldet jemand bei der Rückgabe etwas Kaputtes, steht es hier.</p></Leer>}</VSeite>;
}
function Wuensche({ r, oben }: Teil) {
  const { v, sitzung } = r; const tun = useTun(sitzung); const [alte, setAlte] = useState(false); const [frage, setFrage] = useState<Wunsch | null>(null); const texte = useOffen<{ text?: string; wunsch?: string; name?: string; titel?: string }>(v.wuensche, sitzung.schluessel); const liste = v.wuensche.filter((w) => (w.status === 'erledigt') === alte).sort((a, b) => b.id - a.id);
  const text = (w: Wunsch) => { const t = texte.get(w.zu); return t?.text || t?.wunsch || t?.titel || t?.name || (sitzung.schluessel ? 'Ohne Text' : 'Text nicht sichtbar'); };
  const los = (w: Wunsch, offen: boolean) => tun.los(async () => { await tun.senden('POST erledigt', { art: 'wunsch', id: w.id, offen }); return offen ? 'Der Wunsch ist wieder offen.' : 'Abgehakt.'; });
  const loeschen = () => { const w = frage!; setFrage(null); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'wunsch', id: w.id, fassung: w.fassung }); return 'Der Wunsch ist gelöscht.'; }); };
  return <VSeite r={r} tun={tun} titel="Schäden und Wünsche" text="Was sich Jugendliche wünschen. Am Tablet sieht das niemand." fenster={frage && <Rueckfrage titel="Wunsch löschen?" text="Der Text ist dann weg." ok="Wunsch löschen" gefahr zu={() => setFrage(null)} ja={loeschen} />}>{oben}
    <div class="reihe"><Chip an={!alte} onClick={() => setAlte(false)}>Offen {v.wuensche.filter((w) => w.status !== 'erledigt').length}</Chip><Chip an={alte} onClick={() => setAlte(true)}>Erledigt {v.wuensche.filter((w) => w.status === 'erledigt').length}</Chip></div>
    {liste.length ? <div class="liste">{liste.map((w) => <Zeile key={w.id} symbol="info" titel={text(w)} text={w.zeit || w.erstellt_am ? datum(w.zeit ?? w.erstellt_am) : undefined} rechts={<><Knopf aus={tun.laeuft} onClick={() => void los(w, alte)}>{alte ? 'Wieder öffnen' : 'Erledigt'}</Knopf><Knopf aus={tun.laeuft} onClick={() => setFrage(w)}>Löschen</Knopf></>} />)}</div> : <Leer symbol="ok" titel={alte ? 'Noch nichts erledigt' : 'Keine offenen Wünsche'} />}</VSeite>;
}
