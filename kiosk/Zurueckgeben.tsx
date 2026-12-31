/* Zurückgeben. Die Liste zeigt nur Gegenstände und Datum. Namen erscheinen erst nach dem Scannen oder ab zwei Buchstaben */
import { useEffect, useState } from 'preact/hooks';
import { auffrischen, nachladen, platzVon, woLiegt, type Ausleihe, type Fund, type Position } from '../abgleich/bestand.ts';
import { auftragBauen } from '../abgleich/server.ts';
import { imPlan, Wegweiser } from '../bausteine/Raumbild.tsx';
import { buchen, uhrzeit } from '../abgleich/warteschlange.ts';
import { Chip, Feld, Geschafft, Hinweis, Karte, Kennzeichen, Knopf, Leer, Rueckfrage, Schritte, Seite, Zaehler, Zeile } from '../bausteine/index.tsx';
import { verschliessen } from '../kern/schluessel.ts';
import { FertigKnopf, foto, kurz, NOCH_NICHT, Notbetrieb, stueck, symbolVon, tag, unbekannt, useNamen, useScan, type KioskAngaben } from './gemeinsam.tsx';

const offenVon = (p: Position) => p.menge - p.menge_zurueck;
export const enthaelt = (a: Ausleihe, ids: Set<number>) => a.positionen.some((p) => p.gegenstand && ids.has(p.gegenstand) && offenVon(p) > 0);

export function Zurueckgeben({ sitzung, lage, zurStartseite, anfang }: KioskAngaben & { anfang?: Fund }) {
  const namen = useNamen(lage.ausleihen, sitzung);
  const [schritt, setSchritt] = useState(1);
  const [suche, setSuche] = useState('');
  const [gescannte, setGescannte] = useState<Set<number> | null>(null); // Gegenstände hinter dem gescannten Code
  const [auftrag, setAuftrag] = useState<string | null>(null);
  const [zurueck, setZurueck] = useState<Record<number, number>>({});
  const [weggelegt, setWeggelegt] = useState(new Set<number>());
  const [problem, setProblem] = useState<'' | 'kaputt' | 'fehlt'>('');
  const [text, setText] = useState('');
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [weg, setWeg] = useState(false);
  const [verwerfen, setVerwerfen] = useState(false);
  const [fertig, setFertig] = useState<{ gebucht: boolean; stueck: number; rest: number; gemeldet: boolean } | null>(null);
  const ding = (id: number | null) => lage.gegenstaende.find((g) => g.id === id);
  const a = lage.ausleihen.find((x) => x.auftrag === auftrag);
  const offene = a?.positionen.filter((p) => offenVon(p) > 0) ?? [];
  const gesamt = offene.reduce((n, p) => n + (zurueck[p.id] ?? 0), 0);
  const setzen = (id: number, n: number) => { setFehler(''); setZurueck((z) => ({ ...z, [id]: n })); };
  const oeffnen = (x: Ausleihe, ids?: Set<number>) => {
    setAuftrag(x.auftrag); setSchritt(2); setFehler(''); setGescannte(null); setSuche('');
    setZurueck(Object.fromEntries(x.positionen.filter((p) => ids && p.gegenstand && ids.has(p.gegenstand)).map((p) => [p.id, ids!.size > 1 ? offenVon(p) : 1]))); // ganze Box gescannt: alles daraus
  };
  const [sucht, setSucht] = useState(false); const [erneut, setErneut] = useState<{ f: Fund; code: string } | null>(null);
  const scan = (f: Fund, code = '', nachgesehen = false) => {
    if (laeuft || sucht && !nachgesehen || fertig || schritt > 2) return;
    if (!f) return setFehler(unbekannt(code));
    if (f.art !== 'box' && f.art !== 'gegenstand') return setFehler('Scanne bitte den Code auf der Box oder dem Gegenstand.');
    const ids = new Set(f.art === 'box' ? lage.gegenstaende.filter((g) => g.box === f.box.id).map((g) => g.id) : [f.gegenstand.id]);
    const was = f.art === 'box' ? f.box.name : f.gegenstand.name;
    if (schritt === 2 && a) {
      const p = offene.filter((x) => x.gegenstand && ids.has(x.gegenstand));
      if (!p.length) return setFehler(`„${was}“ gehört nicht zu dieser Ausleihe. Schließ sie erst ab und scanne es danach noch einmal.`);
      setFehler('');
      return setZurueck((z) => ({ ...z, ...Object.fromEntries(p.map((x) => [x.id, f.art === 'box' ? offenVon(x) : Math.min(offenVon(x), (z[x.id] ?? 0) + 1)])) }));
    }
    const treffer = lage.ausleihen.filter((x) => enthaelt(x, ids));
    if (!treffer.length && !nachgesehen) { setFehler(''); setSucht(true); return void nachladen().then(() => { setSucht(false); setErneut({ f, code }); }); } // vielleicht gerade erst an einem anderen Tablet ausgeliehen
    if (!treffer.length) return setFehler(`„${was}“ ist laut Liste gar nicht ausgeliehen. Leg es bitte hierhin: ${woLiegt(f.art === 'box' ? { box: f.box.id, platz: null } : f.gegenstand, lage)}.`);
    if (treffer.length === 1) return oeffnen(treffer[0]!, ids);
    setFehler(''); setSuche(''); setGescannte(ids);
  };
  useScan(scan);
  useEffect(() => { if (anfang) scan(anfang); }, []);
  useEffect(() => { if (erneut) scan(erneut.f, erneut.code, true); }, [erneut]);

  const weiter = () => {
    setFehler('');
    if (problem && text.trim().length < 3) return setFehler(problem === 'kaputt' ? 'Schreib bitte kurz dazu, was kaputt ist.' : 'Schreib bitte kurz dazu, was fehlt.');
    setSchritt(3);
  };
  const abschliessen = async () => {
    setLaeuft(true); setFehler('');
    const wahl = offene.filter((p) => zurueck[p.id]); const zeit = uhrzeit();
    try {
      const auf = await auftragBauen('POST rueckgaben', async (nr) => ({
        zeit, positionen: wahl.map((p) => ({ ...(p.id < 0 ? { ausleihe: a!.auftrag, gegenstand: p.gegenstand } : { position: p.id }), menge: zurueck[p.id]! })),
        ...(problem ? { kaputt: problem === 'kaputt', geheim: await verschliessen({ name: namen.get(a!.auftrag) ?? '', meldung_details: text.trim() }, sitzung.schluessel!.schloss, nr) } : {}),
      }));
      const { gebucht } = await buchen(auf, zeit, { art: 'rueckgabe', positionen: wahl.map((p) => ({ position: p.id, ausleihe: a!.auftrag, gegenstand: p.gegenstand, menge: zurueck[p.id]!, verbraucht: 0 })) }, lage.verbindung !== 'da');
      const rest = offene.reduce((n, p) => n + (ding(p.gegenstand)?.verbrauch ? 0 : offenVon(p) - (zurueck[p.id] ?? 0)), 0);
      setText(''); setFertig({ gebucht, stueck: gesamt, rest, gemeldet: !!problem }); void nachladen();
    } catch (e) { setFehler((e as Error).message); setSchritt(2); void auffrischen(); }
    setLaeuft(false);
  };

  if (fertig) return <Seite bereich="zurueck" mitte={<Schritte aktiv={4} />}><Geschafft titel="Danke!" text={`${stueck(fertig.stueck)} zurückgegeben.${fertig.rest ? ` ${stueck(fertig.rest)} ${fertig.rest === 1 ? 'ist' : 'sind'} noch ausgeliehen.` : ' Damit ist alles wieder da.'}`}>
    {fertig.gemeldet && <Hinweis>Das Team weiß Bescheid und kümmert sich darum.</Hinweis>}{!fertig.gebucht && <Hinweis art="achtung">{NOCH_NICHT}</Hinweis>}<FertigKnopf zurStartseite={zurStartseite} /></Geschafft></Seite>;

  const t = suche.trim().toLowerCase();
  const nachName = (x: Ausleihe) => t.length >= 2 && (namen.get(x.auftrag) ?? '').toLowerCase().split(/[\s–—-]+/).some((w) => w.startsWith(t.split(/\s+/)[0]!)) && (namen.get(x.auftrag) ?? '').toLowerCase().includes(t);
  const liste = [...lage.ausleihen].sort((x, y) => (x.rueckgabe_geplant ?? '9999').localeCompare(y.rueckgabe_geplant ?? '9999')).filter((x) => (gescannte ? enthaelt(x, gescannte) : !t || nachName(x) || x.positionen.some((p) => offenVon(p) > 0 && p.name.toLowerCase().includes(t))));
  const dinge = (x: Ausleihe) => { const n = x.positionen.filter((p) => offenVon(p) > 0).map((p) => p.name); return n.length > 3 ? `${n.slice(0, 3).join(', ')} und ${n.length - 3} mehr` : n.join(', '); };
  const plaetze = offene.filter((p) => zurueck[p.id]).map((p) => ({ p, g: ding(p.gegenstand), wo: ding(p.gegenstand) ? woLiegt(ding(p.gegenstand)!, lage) : 'Leg es bitte zum Team' })).sort((x, y) => x.wo.localeCompare(y.wo, 'de', { numeric: true }));
  const rest = offene.reduce((n, p) => n + offenVon(p) - (zurueck[p.id] ?? 0), 0); const ziele = imPlan(lage.plan, plaetze.map(({ g }) => g && platzVon(g, lage)).filter((x) => x !== undefined));
  return (
    <Seite bereich="zurueck" links={<Knopf symbol="x" aus={laeuft} onClick={() => (schritt > 1 ? setVerwerfen(true) : zurStartseite())}>Abbrechen</Knopf>} mitte={<Schritte aktiv={schritt} />} fuss={schritt === 1 ? <><span /><span class="leise">Tippe deine Ausleihe an oder scanne einen Code</span><span /></> : <>
      <Knopf symbol="zurueck" aus={laeuft} onClick={() => { setFehler(''); setSchritt(schritt - 1); }}>Zurück</Knopf><span class="leise">{laeuft ? 'Wird gespeichert …' : ''}</span>
      {schritt === 2 ? <Knopf art="haupt" symbolRechts="weiter" aus={!gesamt} onClick={weiter}>Weiter</Knopf> : <Knopf art="haupt" symbol="ok" aus={laeuft} onClick={abschliessen}>Rückgabe abschließen</Knopf>}</>}>
      {fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : sucht ? <Hinweis>Einen Moment, die App sieht nach …</Hinweis> : schritt === 1 && <Notbetrieb lage={lage} />}
      {schritt === 1 && <><h1>{gescannte ? 'Wessen Rückgabe ist das?' : 'Was bringst du zurück?'}</h1>
        <div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Dein Name oder der Gegenstand" wert={suche} setzen={(x) => { setGescannte(null); setSuche(x); }} />{gescannte && <Knopf onClick={() => setGescannte(null)}>Alle zeigen</Knopf>}</div>
        {liste.length ? <div class="liste">{liste.map((x) => { const zeigen = (gescannte || nachName(x)) && namen.get(x.auftrag); return <Zeile key={x.auftrag} symbol="hoch" titel={zeigen ? `${namen.get(x.auftrag)}: ${dinge(x)}` : dinge(x)} text={`ausgeliehen am ${kurz(x.datum)}${x.id < 0 ? ' · noch nicht übertragen' : ''}`} onClick={() => oeffnen(x, gescannte ?? undefined)}
          rechts={x.rueckgabe_geplant && <Kennzeichen art={x.rueckgabe_geplant < tag(0) ? 'gefahr' : undefined}>{x.rueckgabe_geplant < tag(0) ? 'war fällig am' : 'bis'} {kurz(x.rueckgabe_geplant)}</Kennzeichen>} />; })}</div>
          : <Leer symbol="ok" titel={lage.verbindung === 'laedt' && !lage.zuletzt ? 'Einen Moment …' : t ? 'Dazu passt nichts' : 'Gerade ist nichts ausgeliehen'}><p>{t ? 'Versuch es mit einem anderen Wort oder scanne den Code.' : 'Alles ist da, wo es hingehört.'}</p></Leer>}</>}
      {schritt === 2 && <div class="spalten"><Karte><div class="reihe"><h1 class="dehnen">Was ist dabei?</h1><Knopf symbol="ok" onClick={() => { setFehler(''); setZurueck(Object.fromEntries(offene.map((p) => [p.id, offenVon(p)]))); }}>Alles dabei</Knopf></div>
        <div class="liste">{offene.map((p) => { const g = ding(p.gegenstand); return <Zeile key={p.id} symbol={symbolVon(g ?? { art: null })} foto={foto(g?.foto)} farbe={g?.hex} titel={p.name} text={g?.verbrauch ? `${offenVon(p)} mitgenommen. Was leer ist, zählst du nicht mit` : `${stueck(offenVon(p))} ausgeliehen`} rechts={<Zaehler was={p.name} wert={zurueck[p.id] ?? 0} bis={offenVon(p)} setzen={(n) => setzen(p.id, n)} />} />; })}</div></Karte>
        <Karte><h2>Ist etwas kaputt oder fehlt etwas?</h2><div class="reihe"><Chip an={!problem} onClick={() => { setProblem(''); setText(''); setFehler(''); }}>Alles heil</Chip><Chip an={problem === 'kaputt'} onClick={() => setProblem('kaputt')}>Kaputt</Chip><Chip an={problem === 'fehlt'} onClick={() => setProblem('fehlt')}>Fehlt</Chip></div>
          {problem ? <Feld gross mehrzeilig name={problem === 'kaputt' ? 'Was ist kaputt?' : 'Was fehlt?'} platzhalter="z. B. Beim Beamer fehlt das Stromkabel" wert={text} setzen={(x) => { setFehler(''); setText(x); }} /> : <p class="leise">Sag ruhig Bescheid, niemand ist dir böse. So kann das Team es reparieren.</p>}</Karte></div>}
      {schritt === 3 && <><div class="reihe"><h1 class="dehnen">Bring alles an seinen Platz</h1>{!!ziele.length && <Knopf symbol="plan" onClick={() => setWeg(true)}>Wo ist das?</Knopf>}</div><Karte><div class="liste">{plaetze.map(({ p, g, wo }) => <Zeile key={p.id} symbol={symbolVon(g ?? { art: null })} foto={foto(g?.foto)} farbe={g?.hex} titel={p.name} text={[g?.box && lage.boxen.get(g.box)?.name, wo].filter(Boolean).join(' · ')} rechts={<b>{stueck(zurueck[p.id]!)}</b>} haken={weggelegt.has(p.id)} onClick={() => setWeggelegt((x) => { const y = new Set(x); if (!y.delete(p.id)) y.add(p.id); return y; })} />)}</div></Karte>
        {problem && <Hinweis art="achtung">{problem === 'kaputt' ? 'Kaputt' : 'Fehlt'}: {text}</Hinweis>}{!!rest && <Hinweis>{stueck(rest)} {rest === 1 ? 'fehlt' : 'fehlen'} noch. Was nicht aufgebraucht ist, bleibt auf deinen Namen ausgeliehen.</Hinweis>}</>}
      {weg && lage.plan && <Wegweiser plan={lage.plan} ziele={ziele} zu={() => setWeg(false)} />}
      {verwerfen && <Rueckfrage titel="Rückgabe verwerfen?" text="Es wurde noch nichts gespeichert. Alles bleibt ausgeliehen." ok="Verwerfen" nein="Weiter zurückgeben" gefahr zu={() => setVerwerfen(false)} ja={zurStartseite} />}
    </Seite>
  );
}
