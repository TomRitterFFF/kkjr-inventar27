/* Etiketten für Boxen, Gegenstände, Packlisten und Plätze. Alte Etiketten gelten weiter, gedruckt wird immer der Code, der schon vergeben ist */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { anzahlVon, auftragDrucken, falscheRolle, melden } from '../abgleich/druckauftraege.ts';
import { dateiname, drucken as papier, speichern as ablegen } from '../bausteine/drucken.ts';
import { Weiterunten, Auswahl, Chip, Feld, Fenster, FensterFertig, Hinweis, Karte, Kennzeichen, Knopf, Rueckfrage, Zeile, type SymbolName } from '../bausteine/index.tsx';
import { THEMA } from '../bausteine/themen.ts';
import { beobachten, drucken, kannBluetooth, laden, stand, trennen, verbinden, type Druckereinstellung } from '../geraet/etikettendrucker.ts';
import { aufPapier, bogen, FORMATE, zeichnen, type Etikett, type Gestaltung } from '../geraet/etiketten.ts';
import { fachVon, plaetze, platzText } from '../kern/regeln.ts';
import { foto, symbolVon, useScan } from '../kiosk/gemeinsam.tsx';
import { allesNachladen } from '../abgleich/verwaltung.ts';
import { mehrzahl, passt, useGemeinsam, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

type Art = 'boxen' | 'gegenstaende' | 'packlisten' | 'plaetze';
interface Stueck { key: string; art: Art; id: number; symbol: SymbolName; foto?: string | null; farbe?: string | null; name: string; code: string | null; am?: string; druck: Etikett }
/** Kurz und knapp, was der Drucker gerade meldet */
const druckerText = (s: ReturnType<typeof stand>) => (!s.verbunden ? 'Nicht verbunden. Zum Einstellen antippen' : [s.akku !== null && `Akku ${s.akku} %`, s.rolle && `Rolle ${s.rolle}`, s.rest !== null && `noch ${s.rest} Etiketten`].filter(Boolean).join(' · ') || 'Bereit');
const ARTEN: [Art, string][] = [['boxen', 'Boxen'], ['gegenstaende', 'Gegenstände'], ['packlisten', 'Packlisten'], ['plaetze', 'Plätze']];
const STANDARD = { format: 'niimbot-50x30', kopfzeile: THEMA.eigentum, praefix: 'Gefördert durch:', name: true };

export function Etiketten({ r }: { r: Rahmen }) {
  const { v } = r; const tun = useTun(r.sitzung);
  const alle = useMemo((): Stueck[] => {
    const mg = (id?: number) => { const m = v.mittelgeber.find((x) => x.id === id); return m && [m.name, m.jahr].filter(Boolean).join(' '); };
    const geteilt = new Set(v.lage.lager.regale.filter((x) => x.faecher).map((x) => x.id)); // dort bekommt jedes Fach ein Etikett, nicht die ganze Ebene
    return [
      ...v.boxen.map((b): Stueck => ({ key: `b${b.id}`, art: 'boxen', id: b.id, symbol: 'box', foto: b.foto, name: b.name, code: b.code, am: b.mehr.etikett_am, druck: { titel: b.name, code: b.code, foerderung: mg(b.mehr.foerderer_id), inhalt: v.gegenstaende.filter((g) => g.box === b.id && g.status !== 'ausgemustert').map((g) => `${g.gesamtzahl} × ${g.name}`) } })),
      ...v.gegenstaende.filter((g) => g.status !== 'ausgemustert').map((g): Stueck => ({ key: `g${g.id}`, art: 'gegenstaende', id: g.id, symbol: symbolVon(g), foto: g.foto, farbe: g.hex, name: g.name, code: g.code, am: g.mehr.etikett_am, druck: { titel: g.name, code: g.code ?? '', foerderung: mg(g.mehr.foerderer_id) } })),
      ...v.packlisten.map((p): Stueck => ({ key: `p${p.id}`, art: 'packlisten', id: p.id, symbol: 'liste', name: p.name, code: p.barcode ?? null, am: p.etikett_am, druck: { titel: `Packliste ${p.name}`, code: p.barcode ?? '' } })),
      ...plaetze(v.lage.lager).filter((p) => fachVon(p.platz) || !geteilt.has(p.platz.split(':')[1]!) || p.platz.startsWith('O:')).map((p): Stueck => ({ key: p.platz, art: 'plaetze', id: 0, symbol: 'plan', name: platzText(p.platz, v.lage.lager)!, code: p.code, druck: { titel: platzText(p.platz, v.lage.lager)!, code: p.code } })),
    ];
  }, [v]);
  const ziel = r.ziel?.art === 'etikett' ? String(r.ziel.id) : ''; const vorher = ziel ? alle.filter((x) => x.key === ziel || x.key.startsWith(`${ziel}:`)) : [];
  const [wahl, setWahl] = useState(() => new Set(vorher.map((x) => x.key))); const [art, setArt] = useState<Art>(vorher[0]?.art ?? 'boxen'); const [nurOhne, setNurOhne] = useState(false); const [suche, setSuche] = useState(''); const [jeStueck, setJeStueck] = useState('1'); const [ab, setAb] = useState('1');
  const gespeichert = v.einstellungen.etiketten?.inhalt as Partial<typeof STANDARD> | undefined; const [eigen, setEigen] = useState<Partial<typeof STANDARD>>({});
  const e = { ...STANDARD, ...gespeichert, ...eigen }; const kopfzeile = typeof e.kopfzeile === 'string' ? e.kopfzeile : STANDARD.kopfzeile; const format = FORMATE[e.format] ?? FORMATE[STANDARD.format]!; const formatName = FORMATE[e.format] ? e.format : STANDARD.format; const gestaltung: Gestaltung = { kopfzeile, praefix: e.praefix, name: e.name !== false };
  const [aussehen, setAussehen] = useState(false); const [druckt, setDruckt] = useState(''); const [gut, setGut] = useState<Stueck[] | null>(null); const [fertig, setFertig] = useState(0); const halt = useRef(false); const bild = useRef<HTMLDivElement>(null);
  useEffect(() => { if (kannBluetooth()) void laden().catch(() => undefined); }, []); // Chrome zeigt die Auswahl des Druckers nur direkt nach dem Antippen
  const [, neu] = useState(0); useEffect(() => beobachten(() => neu((n) => n + 1)), []); const s = stand(); const [einstellen, setEinstellen] = useState(false); const [weg, setWeg] = useState(false); const bluetooth = !aufPapier(format);
  const warten = v.lage.druckauftraege; const wartend = anzahlVon(warten);
  const um = (k: string) => setWahl((x) => { const y = new Set(x); if (!y.delete(k)) y.add(k); return y; });
  useScan((f) => { const k = f?.art === 'box' ? `b${f.box.id}` : f?.art === 'gegenstand' ? `g${f.gegenstand.id}` : f?.art === 'packliste' ? `p${f.packliste.id}` : f?.art === 'platz' ? f.platz : ''; const x = alle.find((y) => y.key === k); if (x) { setArt(x.art); setWahl((w) => new Set([...w, k])); tun.setFehler(''); } else return tun.setFehler('Diesen Barcode kennt die App nicht.'); });
  const liste = alle.filter((x) => x.art === art && (!nurOhne || !x.am) && passt(suche, x.name, x.code)); const gewaehlt = alle.filter((x) => wahl.has(x.key) && x.code); const muster = gewaehlt[0] ?? liste.find((x) => x.code) ?? null;
  const zahl = (t: string, max: number) => Math.min(max, Math.max(1, Number.parseInt(t, 10) || 1)); const je = zahl(jeStueck, 50); const n = gewaehlt.length * je;
  const [passtNicht, setPasstNicht] = useState('');
  useEffect(() => { const d = bild.current; if (!d) return; d.replaceChildren(); setPasstNicht(''); if (muster) try { d.append(zeichnen(muster.druck, format, gestaltung)); } catch (x) { setPasstNicht((x as Error).message); } }, [muster?.key, muster?.druck, format, kopfzeile, e.praefix, e.name]);
  const merken = async (l: Stueck[]) => { const ids = (a: Art) => l.filter((x) => x.art === a).map((x) => x.id); const d = { boxen: ids('boxen'), gegenstaende: ids('gegenstaende'), packlisten: ids('packlisten') }; if (d.boxen.length + d.gegenstaende.length + d.packlisten.length) await tun.senden('POST etikettiert', d); };
  const niimbot = () => tun.los(async () => {
    const bilder = gewaehlt.map((x) => ({ x, b: zeichnen(x.druck, format, gestaltung) })); halt.current = false; const geschafft: Stueck[] = []; let fehler: Error | null = null;
    try {
      if (!stand().verbunden) { setDruckt('Der Drucker wird verbunden …'); await verbinden(); }
      for (const { x, b } of bilder) { for (let i = 0; i < je && !halt.current; i++) { setDruckt(`Etikett ${geschafft.length * je + i + 1} von ${n} wird gedruckt …`); await drucken(b, v.lage.drucker); } if (halt.current) break; geschafft.push(x); }
    } catch (x) { fehler = x as Error; }
    setDruckt(''); if (geschafft.length) { await merken(geschafft); setWahl((w) => new Set([...w].filter((k) => !geschafft.some((x) => x.key === k)))); }
    if (fehler) throw new Error(`${geschafft.length ? `${mehrzahl(geschafft.length, 'Etikett ist', 'Etiketten sind')} fertig, der Rest ist noch ausgewählt. ` : ''}${fehler.message}`);
    if (halt.current) return `Angehalten. ${mehrzahl(geschafft.length, 'Etikett ist', 'Etiketten sind')} fertig, der Rest ist noch ausgewählt.`; setFertig(n);
  });
  const schicken = () => tun.los(async () => {
    for (const x of gewaehlt) zeichnen(x.druck, format, gestaltung); // passt es nicht, sagt es das hier und nicht erst am Tablet
    await tun.senden('POST druckauftraege', { format: formatName, kopfzeile, praefix: e.praefix, name: e.name !== false, je, stuecke: gewaehlt.map((x) => ({ key: x.key, titel: x.druck.titel, code: x.druck.code, ...(x.druck.foerderung ? { foerderung: x.druck.foerderung } : {}), ...(x.druck.inhalt?.length && format.h >= 60 ? { inhalt: x.druck.inhalt.join('\n') } : {}) })) });
    setWahl(new Set()); setFertig(-n);
  });
  const vomLaptop = () => tun.los(async () => {
    halt.current = false; let zahl = 0;
    try {
      if (!stand().verbunden) { setDruckt('Der Drucker wird verbunden …'); await verbinden(); }
      for (const a of warten) { if (halt.current) break; if (falscheRolle(a.format)) throw new Error(`Legt bitte die Rolle ${FORMATE[a.format]!.b} × ${FORMATE[a.format]!.h} mm ein. Im Drucker liegt ${stand().rolle}.`); const davor = zahl; zahl += await auftragDrucken(a, v.lage.drucker, (i) => setDruckt(`Etikett ${davor + i} von ${wartend} wird gedruckt …`), () => halt.current); }
    } finally { setDruckt(''); await allesNachladen(); }
    if (halt.current) return 'Angehalten. Was noch fehlt, wartet weiter.'; setFertig(zahl);
  });
  const verwerfen = () => tun.los(async () => { setWeg(false); for (const a of warten) await melden(a, a.stuecke.map((x) => x.key), true); await allesNachladen(); return r.amTablet ? 'Die Etiketten vom Laptop sind verworfen.' : 'Die Etiketten sind zurückgezogen.'; });
  const alsBild = () => tun.los(async () => {
    const b = await new Promise<Blob | null>((ok) => zeichnen(muster!.druck, format, gestaltung).toBlob(ok, 'image/png')); if (!b) throw new Error('Das Bild lässt sich nicht erstellen. Versucht es bitte noch einmal.');
    const datei = new File([b], dateiname(`Etikett_${muster!.code!.replace(/[^\w-]+/g, '-')}`, 'png'), { type: 'image/png' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [datei] })) { try { await navigator.share({ files: [datei] }); } catch (x) { if ((x as Error).name !== 'AbortError') throw new Error('Das Teilen hat nicht geklappt. Versucht es bitte noch einmal.'); } return; }
    ablegen(datei.name, datei); return 'Das Etikett liegt als Bild bei euren Downloads.';
  });
  const boegen = () => tun.los(async () => {
    const bilder = gewaehlt.flatMap((x) => { const b = zeichnen(x.druck, format, gestaltung).toDataURL('image/png'); return Array.from({ length: je }, () => b); }); if (format.rolle) { await papier(<>{bilder.map((b, i) => <div key={i} class="bogen" style={{ width: `${format.b}mm`, height: `${format.h - 0.2}mm` }}><img src={b} alt="" style={{ left: 0, top: 0, width: `${format.b}mm`, height: `${format.h - 0.2}mm` }} /></div>)}</>, `${format.b}mm ${format.h}mm; margin: 0`); return setGut(gewaehlt); }
    const f = format.bogen!; const seiten = bogen(bilder, format, zahl(ab, f.spalten * f.zeilen));
    await papier(<>{seiten.map((s, i) => <div key={i} class="bogen" style={{ width: '210mm', height: '296.5mm' }}>{s.map((x, j) => <img key={j} src={x.bild} alt="" style={{ left: `${x.x}mm`, top: `${x.y}mm`, width: `${format.b}mm`, height: `${format.h}mm` }} />)}</div>)}</>, 'A4 portrait; margin: 0'); setGut(gewaehlt);
  });
  const speichern = () => tun.los(async () => { await tun.senden('PUT einstellungen', { name: 'etiketten', fassung: v.einstellungen.etiketten?.fassung ?? 0, inhalt: { format: formatName, kopfzeile, praefix: e.praefix, name: e.name !== false } }); setEigen({}); setAussehen(false); return 'So sehen Etiketten jetzt immer aus.'; });
  return <VSeite r={r} tun={tun} titel="Etiketten" text="Die alten Etiketten gelten weiter. Neue braucht ihr nur für Neues oder Unleserliches." fenster={<>
    {druckt && <Fenster titel="Etiketten drucken" fuss={<Knopf onClick={() => { halt.current = true; }}>Anhalten</Knopf>}><p class="gross">{druckt}</p></Fenster>}
    {gut && <Rueckfrage titel="Hat das Drucken geklappt?" text="Dann merkt sich die App, dass es dafür Etiketten gibt. Prüft bitte eins mit dem Scanner." ok="Ja, Etikett passt" nein="Nein, noch einmal" zu={() => setGut(null)} ja={() => { const l = gut; setGut(null); void tun.los(async () => { await merken(l); setWahl(new Set()); setFertig(l.length * je); }); }} />}
    {einstellen && <Drucker r={r} zu={() => setEinstellen(false)} />}
    {weg && <Rueckfrage titel={r.amTablet ? 'Etiketten vom Laptop verwerfen?' : 'Etiketten zurückziehen?'} text={`${mehrzahl(wartend, 'Etikett wird', 'Etiketten werden')} dann nicht gedruckt.`} ok={r.amTablet ? 'Verwerfen' : 'Zurückziehen'} nein="Warten lassen" gefahr zu={() => setWeg(false)} ja={verwerfen} />}
    {fertig < 0 && <FensterFertig titel="Ist am Tablet" text={`${mehrzahl(-fertig, 'Etikett wartet', 'Etiketten warten')} dort. ${v.lage.drucker.autoFern ? 'Ist der Drucker an, druckt es das Tablet von selbst.' : 'Druckt sie am Tablet unter „Etiketten“.'}`} zu={() => setFertig(0)} />}
    {fertig > 0 && <FensterFertig titel="Etiketten sind fertig" text={`${mehrzahl(fertig, 'Etikett', 'Etiketten')}. Klebt sie glatt auf und scannt sie einmal zur Probe.`} zu={() => setFertig(0)} />}
    {aussehen && <Fenster titel="Aussehen der Etiketten" fuss={<><Knopf aus={tun.laeuft} onClick={() => { setEigen({}); setAussehen(false); }}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={speichern}>Speichern</Knopf></>}><div class="felder">{tun.anzeige}<Feld name="Zeile ganz oben" wert={kopfzeile} setzen={(t) => setEigen({ ...eigen, kopfzeile: t })} hilfe="Leer lassen, wenn dort nichts stehen soll." /><Feld name="Vor dem Mittelgeber" wert={e.praefix} setzen={(t) => setEigen({ ...eigen, praefix: t })} /><div class="reihe"><span class="dehnen">Name mit drucken?</span><Chip an={e.name !== false} onClick={() => setEigen({ ...eigen, name: true })}>Ja</Chip><Chip an={e.name === false} onClick={() => setEigen({ ...eigen, name: false })}>Nein</Chip></div></div></Fenster>}</>}>
    {!!wartend && <Hinweis rechts={<><Knopf aus={tun.laeuft} onClick={() => setWeg(true)}>{r.amTablet ? 'Verwerfen' : 'Zurückziehen'}</Knopf>{r.amTablet && <Knopf aus={tun.laeuft || !kannBluetooth()} onClick={vomLaptop}>Jetzt drucken</Knopf>}</>}>{r.amTablet ? 'Vom Laptop: ' : 'Wartet am Tablet: '}{mehrzahl(wartend, 'Etikett', 'Etiketten')}</Hinweis>}
    <div class="spalten"><Karte><div class="umbruch">{ARTEN.map(([a, t]) => <Chip key={a} an={art === a} onClick={() => setArt(a)}>{t}</Chip>)}{art !== 'plaetze' && <Chip an={nurOhne} onClick={() => setNurOhne(!nurOhne)}>Noch ohne Etikett</Chip>}</div>
      <div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Name oder Barcode, oder scannen" wert={suche} setzen={setSuche} />{(() => { const da = liste.filter((x) => x.code); const an = da.length > 0 && da.every((x) => wahl.has(x.key)); return <Knopf aus={!da.length} onClick={() => setWahl((w) => { const y = new Set(w); for (const x of da) if (an) y.delete(x.key); else y.add(x.key); return y; })}>{an ? 'Keine davon' : `Alle ${da.length}`}</Knopf>; })()}</div>
      <div class="liste">{liste.slice(0, 200).map((x) => <Zeile key={x.key} symbol={x.symbol} foto={foto(x.foto)} farbe={x.farbe} titel={x.name} text={x.code ?? 'hat noch keinen Barcode, unter „Bearbeiten“ vergeben'} rechts={x.am ? <Kennzeichen art="gut">gedruckt</Kennzeichen> : undefined} haken={wahl.has(x.key)} onClick={() => x.code && um(x.key)} />)}{liste.length > 200 && <p class="leise">{liste.length - 200} weitere. Sucht nach dem Namen.</p>}{!liste.length && <p class="leise">{nurOhne ? 'Hier hat schon alles ein Etikett.' : 'Hier gibt es nichts.'}</p>}</div>{!!wahl.size && <Weiterunten>{wahl.size} ausgewählt, weiter zum Drucken</Weiterunten>}</Karte>
      <Karte><div class="liste"><Auswahl name="Womit druckt ihr?" wert={formatName} setzen={(t) => setEigen({ ...eigen, format: t })} wahl={Object.entries(FORMATE).map(([wert, f]) => ({ wert, name: f.name, gruppe: f.bogen ? 'Normaler Drucker, Etikettenbogen' : f.rolle ? 'Anderer Etikettendrucker' : 'Etikettendrucker über Bluetooth' }))} />
        <div class="vorschau" ref={bild} role="img" aria-label="Vorschau des Etiketts" />{passtNicht ? <Hinweis art="achtung">{passtNicht}</Hinweis> : muster && <p class="leise">Vorschau: {muster.name}</p>}
        <div class="reihe"><Knopf dehnen onClick={() => setAussehen(true)}>Aussehen</Knopf><Knopf dehnen aus={!muster || tun.laeuft || !!passtNicht} onClick={alsBild}>Als Bild</Knopf></div>
        <div class="reihe"><Feld name="Wie oft jedes?" art="number" wert={jeStueck} setzen={setJeStueck} />{format.bogen && <Feld name="Ab welchem Feld?" art="number" wert={ab} setzen={setAb} hilfe="Bei angefangenen Bögen" />}</div>
        {!bluetooth ? <p class="leise">Im Druckfenster „Tatsächliche Größe“ oder 100 % einstellen, ohne Ränder.{format.rolle && ` Als Papier ${format.b} × ${format.h} mm wählen.`}</p> : <><Zeile symbol="druck" titel={s.verbunden ? 'Drucker ist verbunden' : 'Drucker'} text={druckerText(s)} rechts={s.akku !== null && s.akku < 20 ? <Kennzeichen art="achtung">bald laden</Kennzeichen> : undefined} onClick={() => setEinstellen(true)} />
          {s.papier === false ? <Hinweis art="achtung">Im Drucker liegt keine Rolle.</Hinweis> : s.deckel === false ? <Hinweis art="achtung">Der Deckel des Druckers ist offen.</Hinweis> : falscheRolle(formatName) && <Hinweis art="achtung">Im Drucker liegt die Rolle {s.rolle}. Ausgewählt ist {format.b} × {format.h} mm.</Hinweis>}
          {!kannBluetooth() && <p class="leise">Dieser Browser erreicht den Drucker nicht selbst. Schickt die Etiketten ans Tablet oder druckt auf einen Bogen.</p>}</>}</div>
        <div class="reihe unten">{bluetooth && !r.amTablet && kannBluetooth() && <Knopf aus={!n || tun.laeuft || !!passtNicht} onClick={schicken}>Ans Tablet</Knopf>}{bluetooth && !kannBluetooth() && !r.amTablet ? <Knopf dehnen art="tat" aus={!n || tun.laeuft || !!passtNicht} onClick={schicken}>{n ? `${mehrzahl(n, 'Etikett', 'Etiketten')} ans Tablet schicken` : 'Ans Tablet schicken'}</Knopf> : <Knopf dehnen art="tat" symbol="druck" aus={!n || tun.laeuft || !!passtNicht || (bluetooth && !kannBluetooth())} onClick={bluetooth ? niimbot : boegen}>{n ? `${mehrzahl(n, 'Etikett', 'Etiketten')} drucken` : 'Etiketten drucken'}</Knopf>}</div></Karte></div>
  </VSeite>;
}

const WORTE: Record<string, string> = { dichte: 'Die Druckstärke', versatz: 'Den Abstand zur Seite', richtung: 'Die Richtung', art: 'Die Art der Rolle', autoFern: '„Von selbst drucken“', verfahren: 'Das Verfahren' };
const millimeter = (p: number) => `${(Math.abs(p) / 8).toLocaleString('de-DE', { maximumFractionDigits: 1 })} mm`;
/** Der Drucker selbst: verbinden, und was man ändert, wenn ein Etikett blass, schief oder verdreht herauskommt. Gilt für alle Geräte */
function Drucker({ r, zu }: { r: Rahmen; zu: () => void }) {
  const tun = useTun(r.sitzung); const [, neu] = useState(0); useEffect(() => beobachten(() => neu((n) => n + 1)), []); const s = stand(); const alt = r.v.einstellungen.niimbot; const jetzt = { fassung: alt?.fassung ?? 0, form: r.v.lage.drucker };
  const gem = useGemeinsam<Druckereinstellung>(jetzt, r.v.da ? jetzt : undefined, (k) => WORTE[k[0]!], () => undefined); const d = gem.f;
  const speichern = () => tun.los(async () => { const a = await gem.sicher(() => tun.senden<{ fassung: number }>('PUT einstellungen', { name: 'niimbot', fassung: gem.fassung, inhalt: d })); gem.fertig(a.fassung); return 'Gespeichert. Es gilt ab dem nächsten Etikett.'; });
  const probe = () => tun.los(async () => { if (!stand().verbunden) await verbinden(); await drucken(zeichnen({ titel: 'Probe-Etikett', code: 'PROBE-1', foerderung: 'Beispiel' }, FORMATE[STANDARD.format]!, { kopfzeile: THEMA.eigentum, praefix: 'Gefördert durch:', name: true }), d); return 'Das Probe-Etikett ist gedruckt. Gefällt es euch, tippt auf „Speichern“.'; });
  const reihe = <K extends keyof Druckereinstellung>(name: string, k: K, wahl: [Druckereinstellung[K], string][]) => <><b>{name}</b><div class="umbruch">{wahl.map(([w, t]) => <Chip key={t} an={d[k] === w} onClick={() => gem.setzen({ [k]: w } as Partial<Druckereinstellung>)}>{t}</Chip>)}</div></>;
  return <Fenster breit titel="Etikettendrucker" fuss={<><Knopf onClick={zu}>Schließen</Knopf><Knopf aus={tun.laeuft || !kannBluetooth()} onClick={probe}>Probe-Etikett drucken</Knopf><Knopf art="tat" aus={tun.laeuft || !r.v.da} onClick={speichern}>Speichern</Knopf></>}><div class="felder liste">{tun.anzeige}{gem.anzeige}
    {kannBluetooth() ? <div class="reihe"><span class="dehnen">{s.verbunden ? druckerText(s) : 'Der Drucker ist nicht verbunden.'}</span>{s.verbunden ? <Knopf aus={tun.laeuft} onClick={() => tun.los(async () => { await trennen(); })}>Trennen</Knopf> : <Knopf aus={tun.laeuft} onClick={() => tun.los(async () => { await verbinden(); })}>Drucker verbinden</Knopf>}</div> : <p class="leise">Dieses Gerät erreicht den Drucker nicht. Einstellen könnt ihr ihn trotzdem.</p>}
    {reihe('Wie kräftig?', 'dichte', [[1, 'Sehr hell'], [2, 'Hell'], [3, 'Normal'], [4, 'Kräftig'], [5, 'Sehr kräftig']])}
    <b>Steht der Druck schief zur Seite?</b><div class="reihe"><Knopf aus={d.versatz <= -48} onClick={() => gem.setzen({ versatz: Math.max(-48, d.versatz - 4) })}>Nach links</Knopf><span>{d.versatz ? `${millimeter(d.versatz)} nach ${d.versatz < 0 ? 'links' : 'rechts'}` : 'in der Mitte'}</span><Knopf aus={d.versatz >= 48} onClick={() => gem.setzen({ versatz: Math.min(48, d.versatz + 4) })}>Nach rechts</Knopf></div>
    {reihe('Kommt es verdreht heraus?', 'richtung', [['auto', 'Automatisch'], ['top', 'Gerade'], ['left', 'Gedreht']])}
    {reihe('Welche Rolle?', 'art', [[1, 'Mit Lücken'], [2, 'Schwarze Markierung'], [3, 'Endlos'], [5, 'Durchsichtig']])}
    {reihe('Schickt ein Laptop Etiketten:', 'autoFern', [[false, 'Am Tablet antippen'], [true, 'Von selbst drucken']])}<p class="leise">Von selbst druckt das Tablet nur, wenn der Drucker an ist und die passende Rolle darin liegt. Sonst wartet der Auftrag.</p>
    <Auswahl name="Verfahren, nur ändern, wenn gar nichts herauskommt" wert={d.verfahren} setzen={(t) => gem.setzen({ verfahren: t })} wahl={[['auto', 'Automatisch'], ['B1', 'B1'], ['D110', 'D110'], ['B21_V1', 'B21 V1'], ['D11_V1', 'D11 V1'], ['D110M_V4', 'D110M V4'], ['B21_L2B', 'B21 L2B']].map(([wert, name]) => ({ wert: wert!, name: name! }))} /></div></Fenster>;
}
