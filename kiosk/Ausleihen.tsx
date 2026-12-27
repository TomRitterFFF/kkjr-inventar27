/* Ausleihen und Vormerken: vier Schritte, dieselbe Auswahl. Vormerken fragt nach dem Zeitraum und geht nur mit Verbindung */
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { auffrischen, personen, vorschlaege, platzVon, woLiegt, type Fund, type Gegenstand, type Person } from '../abgleich/bestand.ts';
import { auftragBauen, auftragSenden, KeineVerbindung, ServerAbsage, type Auftrag } from '../abgleich/server.ts';
import { buchen, uhrzeit } from '../abgleich/warteschlange.ts';
import { Chip, Feld, Fenster, Geschafft, Hinweis, Karte, Knopf, Rueckfrage, Schritte, Seite, Steckbrief, Unterschrift, Zaehler, Zeile, type Strich } from '../bausteine/index.tsx';
import { THEMA } from '../bausteine/themen.ts';
import { freiImZeitraum } from '../kern/regeln.ts';
import { imPlan, Wegweiser } from '../bausteine/Raumbild.tsx';
import { drucken } from '../bausteine/drucken.ts';
import { Vertragsblatt, type Blattangaben } from '../bausteine/Vertragsblatt.tsx';
import { VERTRAG, vertragLesen, type Vertrag } from '../abgleich/vertrag.ts';
import { verschliessen } from '../kern/schluessel.ts';
import { FertigKnopf, foto, kaputt, NOCH_NICHT, Notbetrieb, schoen, stueck, symbolVon, tag, unbekannt, useScan, ZEITEN, type KioskAngaben } from './gemeinsam.tsx';

export interface Anfang { fund?: Fund; vormerkung?: number }

type Art = 'einzeln' | 'boxen' | 'packlisten';
export function Ausleihen({ sitzung, lage, zurStartseite, vormerken, anfang }: KioskAngaben & { vormerken?: boolean; anfang?: Anfang }) {
  const { gegenstaende, boxen, packlisten } = lage;
  const heute = tag(0);
  const nachNummer = useMemo(() => new Map(gegenstaende.map((g) => [g.id, g])), [gegenstaende]);
  const [wahl, setWahl] = useState<Record<number, number>>({});
  const [ganze, setGanze] = useState<{ boxen: number[]; packlisten: number[] }>({ boxen: [], packlisten: [] });
  const [art, setArt] = useState<Art>('einzeln');
  const [suche, setSuche] = useState('');
  const [schritt, setSchritt] = useState(1);
  const [name, setName] = useState('');
  const [leute, setLeute] = useState<Person[]>([]);
  const [von, setVon] = useState(vormerken ? '' : heute);
  const [bis, setBis] = useState('');
  const [gepackt, setGepackt] = useState(new Set<number>());
  const [alt, setAlt] = useState(false);
  const [striche, setStriche] = useState<Strich[]>([]);
  const [vertrag, setVertrag] = useState<Vertrag>(VERTRAG);
  const [lesen, setLesen] = useState(false);
  const [fehler, setFehler] = useState('');
  const [meldung, setMeldung] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [offen, setOffen] = useState<Auftrag | null>(null); // Vormerkung gesendet, aber ohne Antwort: nur noch dieselbe wiederholen
  const [weg, setWeg] = useState(false);
  const [verwerfen, setVerwerfen] = useState(false);
  const [fertig, setFertig] = useState<{ gebucht: boolean; termin: string; papier?: Blattangaben } | null>(null);

  const liste = gegenstaende.filter((g) => wahl[g.id]);
  const gesamt = liste.reduce((n, g) => n + wahl[g.id]!, 0);
  const frei = (g: Gegenstand, a = von || heute, b = bis || a) => (vormerken && !(von && schritt > 1) ? (kaputt(g) ? 0 : g.gesamtzahl) : vormerken || b > heute ? freiInZeit(g, a, b) : g.frei);
  const freiInZeit = (g: Gegenstand, a: string, b: string) => freiImZeitraum(g, lage.ausleihen.flatMap((x) => x.positionen.filter((p) => p.gegenstand === g.id).map((p) => ({ menge: p.menge - p.menge_zurueck, bis: x.rueckgabe_geplant }))),
    lage.vormerkungen.filter((v) => v.id !== anfang?.vormerkung).flatMap((v) => v.positionen.filter((p) => p.artikel_id === g.id).map((p) => ({ menge: p.menge, von: v.von, bis: v.bis }))), a, b, heute);
  const hoechstens = (g: Gegenstand) => (vormerken ? (kaputt(g) ? 0 : g.gesamtzahl) : g.frei);
  const waehlen = (id: number, n: number) => { setFehler(''); setMeldung(''); setWahl((w) => ({ ...w, [id]: n })); };
  /** Mehrere auf einmal, z. B. eine ganze Box. Was nicht mehr frei ist, bleibt weg und wird gesagt */
  const dazu = (was: string, dinge: [number, number][]) => {
    const fehlt: string[] = []; const neu = { ...wahl };
    for (const [id, n] of dinge) { const g = nachNummer.get(id); if (!g) continue; const geht = Math.min(Math.max(n, neu[id] ?? 0), hoechstens(g)); if (geht < n) fehlt.push(g.name); if (geht) neu[id] = geht; }
    setWahl(neu); setFehler(''); setMeldung(fehlt.length ? `„${was}“ ist nicht ganz vollständig. Gerade nicht genug da: ${fehlt.join(', ')}.` : `„${was}“ ist dabei.`);
  };
  const inBox = (id: number) => gegenstaende.filter((g) => g.box === id);
  const boxDazu = (id: number) => { setGanze((x) => ({ ...x, boxen: [...new Set([...x.boxen, id])] })); dazu(boxen.get(id)?.name ?? 'Box', inBox(id).map((g) => [g.id, g.gesamtzahl])); };
  const packlisteDazu = (id: number) => {
    const p = packlisten.find((x) => x.id === id); if (!p) return;
    setGanze((x) => ({ ...x, packlisten: [...new Set([...x.packlisten, id])] }));
    dazu(p.name, p.eintraege.flatMap((e): [number, number][] => (e.typ === 'box' ? inBox(e.id).map((g) => [g.id, g.gesamtzahl]) : [[e.id, e.menge ?? 1]])));
  };
  const nehmen = (f: Fund, code = '') => {
    if (!f) return setFehler(unbekannt(code));
    if (f.art === 'platz') return setFehler('Das ist der Code eines Platzes. Scanne bitte den Code auf der Box oder dem Gegenstand.');
    if (f.art === 'box') return boxDazu(f.box.id);
    if (f.art === 'packliste') return packlisteDazu(f.packliste.id);
    const g = f.gegenstand; const n = (wahl[g.id] ?? 0) + 1;
    if (n > hoechstens(g)) { setMeldung(''); return setFehler(kaputt(g) ? `„${g.name}“ ${kaputt(g)}. Nimm bitte etwas anderes.` : wahl[g.id] ? `Mehr von „${g.name}“ ist gerade nicht frei.` : `„${g.name}“ ist gerade nicht frei.`); }
    waehlen(g.id, n); setMeldung(`„${g.name}“ ist dabei.`);
  };
  useScan((f, code) => { if (laeuft || offen || fertig) return; if (schritt === 1) nehmen(f, code); else if (schritt === 3 && f?.art === 'gegenstand' && wahl[f.gegenstand.id]) setGepackt((x) => new Set([...x, f.gegenstand.id])); });
  useEffect(() => {
    if (anfang?.fund) nehmen(anfang.fund);
    const v = lage.vormerkungen.find((x) => x.id === anfang?.vormerkung);
    if (v) { dazu('Dein Vorgemerktes', v.positionen.map((p) => [p.artikel_id, p.menge])); if (v.bis >= heute) setBis(v.bis); }
    if (sitzung.schluessel) void personen(sitzung.schluessel).then(setLeute);
    void vertragLesen(lage.vertrag, sitzung.schluessel).then(setVertrag, () => undefined);
  }, []);

  const unterschreiben = !vormerken && vertrag.aktiv && vertrag.unterschriftArt === 'tablet';
  const fsk = vormerken ? 0 : Math.max(0, ...liste.map((g) => g.fsk));
  const zuWenig = schritt > 1 && bis ? liste.filter((g) => wahl[g.id]! > frei(g)) : [];
  const abschliessen = async () => {
    if (unterschreiben && !striche.length) return setFehler('Unterschreibe bitte noch mit dem Finger.');
    setLaeuft(true); setFehler('');
    const positionen = liste.map((g) => ({ gegenstand: g.id, name: g.name, menge: wahl[g.id]! })); const schloss = sitzung.schluessel!.schloss;
    const geheim = (nr: string) => verschliessen({ name: name.trim().replace(/\s+/g, ' ') }, schloss, nr);
    const nackt = positionen.map(({ gegenstand, menge }) => ({ gegenstand, menge }));
    let a = offen;
    try {
      let gebucht = true; let papier: Blattangaben | undefined;
      if (vormerken) {
        a ??= await auftragBauen('POST vormerkungen', async (nr) => ({ von, bis, positionen: nackt, geheim: await geheim(nr) }));
        await auftragSenden(a, 8000, [500, 1500]);
      } else {
        const zeit = uhrzeit(); let g = '';
        if (vertrag.aktiv && vertrag.unterschriftArt === 'papier') papier = { vertrag, name: name.trim(), datum: zeit, bis, zeilen: liste.map((x) => ({ menge: wahl[x.id]!, name: x.name, code: x.code, box: x.box ? boxen.get(x.box)?.name : '' })) };
        const auftrag = await auftragBauen('POST ausleihen', async (nr) => ({
          zeit, positionen: nackt, rueckgabeGeplant: bis, geheim: g = await geheim(nr), boxen: ganze.boxen, packlisten: ganze.packlisten, ...(anfang?.vormerkung ? { vormerkung: anfang.vormerkung } : {}), ...(fsk >= 12 ? { fsk } : {}),
          ...(striche.length ? { unterschrift: await verschliessen({ striche }, schloss, `bild:unterschrift:${nr}`) } : {}),
        }));
        gebucht = (await buchen(auftrag, zeit, { art: 'ausleihe', bis, geheim: g, positionen }, lage.verbindung !== 'da')).gebucht;
      }
      setOffen(null); setName(''); setStriche([]); setFertig({ gebucht, termin: termin(bis, positionen), papier }); if (papier) void drucken(<Vertragsblatt {...papier} />); void auffrischen();
    } catch (e) {
      if (vormerken && e instanceof KeineVerbindung) { setOffen(a); setFehler('Keine Antwort vom Server. Es ist noch nicht sicher, ob du vorgemerkt bist. Tippe bitte auf „Noch einmal versuchen“, es zählt nur einmal.'); }
      else {
        setOffen(null); setFehler((e as Error).message);
        if (e instanceof ServerAbsage && e.mehr.gegenstand) { // zurück zur Auswahl, dort steht der neue Stand
          setWahl((w) => ({ ...w, [e.mehr.gegenstand]: Math.min(w[e.mehr.gegenstand] ?? 0, e.mehr.frei ?? 0) })); setSchritt(1); setMeldung(''); void auffrischen();
        }
      }
    }
    setLaeuft(false);
  };
  const weiter = () => {
    setFehler(''); setMeldung('');
    if (schritt === 2) {
      if (!name.trim()) return setFehler('Schreib bitte deinen Namen oder deine Gruppe dazu.');
      if (fsk >= 12 && !alt) return setFehler(`Bestätige bitte, dass alle, die mitschauen, mindestens ${fsk} Jahre alt sind.`);
      if (vormerken && !von) return setFehler('Wähle bitte aus, ab wann du es brauchst.');
      if (!bis) return setFehler('Wähle bitte aus, wann du es zurückbringst.');
      if (von < heute || bis < heute) return setFehler('Dieser Tag ist schon vorbei. Nimm bitte einen späteren.');
      if (bis < von) return setFehler('Der letzte Tag liegt vor dem ersten. Schau bitte noch einmal nach.');
      if (vormerken && zuWenig.length) return setFehler(`In dieser Zeit ist nicht genug frei: ${zuWenig.map((g) => `${g.name} (noch ${frei(g)})`).join(', ')}. Nimm andere Tage oder weniger.`);
    }
    setSchritt(schritt + 1);
  };

  if (fertig) return (
    <Seite bereich={vormerken ? 'stoebern' : undefined} mitte={<Schritte aktiv={4} />}><Geschafft titel={vormerken ? 'Ist vorgemerkt!' : 'Viel Spaß damit!'} text={vormerken ? `Hol es ${von === bis ? `am ${schoen(von)}` : `ab ${schoen(von)}`} hier ab.` : `${stueck(gesamt)} ausgeliehen. Bring ${gesamt === 1 ? 'es' : 'alles'} bitte bis ${schoen(bis)} zurück.`}>
      {fertig.papier && <Hinweis rechts={<Knopf symbol="druck" onClick={() => void drucken(<Vertragsblatt {...fertig.papier!} />)}>Noch einmal drucken</Knopf>}>Unterschreib bitte noch den Leihvertrag aus dem Drucker und gib ihn dem Team.</Hinweis>}
      {!fertig.gebucht && <Hinweis art="achtung">{NOCH_NICHT}</Hinweis>}
      <FertigKnopf zurStartseite={zurStartseite} sekunden={vormerken ? ZEITEN.fertig : ZEITEN.fertigMitCode}>{!vormerken && <><QrCode text={fertig.termin} /><p>Mit dem Handy abfotografieren: Der Rückgabetag kommt in deinen Kalender.</p></>}</FertigKnopf></Geschafft></Seite>
  );
  const t = suche.trim().toLowerCase(); const passt = (...x: (string | null | undefined)[]) => !t || x.some((y) => y?.toLowerCase().includes(t));
  const ohneSchluessel = !sitzung.schluessel; const vorgeschlagen = vorschlaege(leute, name).filter((p) => p.name !== name).slice(0, 4);
  const chip = (text: string, an: boolean, tun: () => void) => <Chip key={text} an={an} onClick={() => { setFehler(''); tun(); }}>{text}</Chip>;
  const amPlatz = [...liste].sort((a, b) => woLiegt(a, lage).localeCompare(woLiegt(b, lage), 'de', { numeric: true }));
  const ziele = imPlan(lage.plan, liste.map((g) => platzVon(g, lage)));
  return (
    <Seite bereich={vormerken ? 'stoebern' : undefined} links={<Knopf symbol="x" aus={laeuft || !!offen} onClick={() => (gesamt ? setVerwerfen(true) : zurStartseite())}>Abbrechen</Knopf>} mitte={<Schritte aktiv={schritt} />} fuss={<>
      {schritt > 1 ? <Knopf symbol="zurueck" aus={laeuft || !!offen} onClick={() => { setFehler(''); setSchritt(schritt - 1); }}>Zurück</Knopf> : <span />}
      <span class="leise">{laeuft ? 'Wird gespeichert …' : schritt === 1 && gesamt ? `${stueck(gesamt)} ausgewählt` : ''}</span>
      {schritt < 3 ? <Knopf art="haupt" symbolRechts="weiter" aus={!gesamt || ohneSchluessel} onClick={weiter}>Weiter</Knopf> : <Knopf art="haupt" symbol="ok" aus={laeuft} onClick={abschliessen}>{offen ? 'Noch einmal versuchen' : vormerken ? 'Jetzt vormerken' : 'Ausleihe abschließen'}</Knopf>}</>}>
      {fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : meldung ? <Hinweis art="gut">{meldung}</Hinweis> : schritt === 1 && <Notbetrieb lage={lage} />}
      {ohneSchluessel && <Hinweis art="gefahr">Diesem Zugang fehlt der Schlüssel für Namen. Bitte meldet das Tablet mit einem anderen Zugang an.</Hinweis>}
      {schritt === 1 && <div class="spalten"><Karte><h1>{vormerken ? 'Was brauchst du?' : 'Was nimmst du mit?'}</h1>
        <div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Name oder Code" wert={suche} setzen={setSuche} />{chip('Gegenstände', art === 'einzeln', () => setArt('einzeln'))}{chip('Ganze Boxen', art === 'boxen', () => setArt('boxen'))}{!!packlisten.length && chip('Packlisten', art === 'packlisten', () => setArt('packlisten'))}</div>
        <div class="liste">{art === 'einzeln' && gegenstaende.filter((g) => passt(g.name, g.code, g.box ? boxen.get(g.box)?.name : null)).map((g) => (
          <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={[kaputt(g) ?? (vormerken ? `${g.gesamtzahl} da` : g.frei ? `noch ${g.frei} frei` : 'gerade nichts frei'), g.box && boxen.get(g.box)?.name].filter(Boolean).join(' · ')} rechts={<Zaehler was={g.name} wert={wahl[g.id] ?? 0} bis={hoechstens(g)} setzen={(n) => waehlen(g.id, n)} />} />))}
          {art === 'boxen' && [...boxen.values()].filter((b) => inBox(b.id).length && passt(b.name, b.code)).map((b) => { const alles = inBox(b.id); const da = alles.filter((g) => hoechstens(g)).length; return <Zeile key={b.id} symbol="box" foto={foto(b.foto)} titel={b.name} text={da === alles.length ? alles.map((g) => g.name).join(', ') : `${da} von ${alles.length} Gegenständen sind da`} rechts={<Knopf aus={!da} onClick={() => boxDazu(b.id)}>Ganze Box</Knopf>} />; })}
          {art === 'packlisten' && packlisten.filter((p) => passt(p.name, p.barcode)).map((p) => <Zeile key={p.id} symbol="buch" titel={p.name} text={p.beschreibung} rechts={<Knopf onClick={() => packlisteDazu(p.id)}>Alles nehmen</Knopf>} />)}
          {!gegenstaende.length ? <p class="leise">{lage.verbindung === 'laedt' ? 'Einen Moment …' : 'Hier ist noch nichts. Das Team legt gerade alles an.'}</p> : t && art === 'einzeln' && !gegenstaende.some((g) => passt(g.name, g.code, g.box ? boxen.get(g.box)?.name : null)) && <p class="leise">Dazu passt nichts. Versuch es mit einem anderen Wort.</p>}</div></Karte>
        <Karte><h2>Deine Auswahl</h2><div class="liste">{liste.map((g) => <Zeile key={g.id} symbol={symbolVon(g)} titel={g.name} text={stueck(wahl[g.id]!)} rechts={<Knopf onClick={() => waehlen(g.id, 0)}>Weg</Knopf>} />)}{!liste.length && <p class="leise">Tippe links auf „+“ oder scanne einen Code.</p>}</div></Karte></div>}
      {schritt === 2 && <div class="spalten"><Karte><h1>{vormerken ? 'Für wen ist es?' : 'Wer leiht aus?'}</h1><Feld gross name="Dein Name oder deine Gruppe" wert={name} setzen={(x) => { setFehler(''); setName(x); }} platzhalter="z. B. Jugendclub Nord" />
          {!!vorgeschlagen.length && <div class="umbruch">{vorgeschlagen.map((p) => chip(p.name, false, () => setName(p.name)))}</div>}
          {fsk >= 12 && <><p>Der Film ist erst ab {fsk} Jahren. Stimmt das für eure Gruppe?</p>{chip(`Ja, alle sind mindestens ${fsk}`, alt, () => setAlt(!alt))}</>}</Karte>
        <Karte>{vormerken ? <><h2>Wann brauchst du es?</h2><Feld name="Erster Tag" art="date" ab={heute} wert={von} setzen={(x) => { setFehler(''); setVon(x); if (!bis || bis < x) setBis(x); }} /><Feld name="Letzter Tag" art="date" ab={von || heute} wert={bis} setzen={(x) => { setFehler(''); setBis(x); }} /></>
          : <><h2>Wann bringst du es zurück?</h2><Feld name="Tag" art="date" ab={heute} wert={bis} setzen={(x) => { setFehler(''); setBis(x); }} />
            <div class="umbruch">{([['Heute noch', 0], ['Morgen', 1], ['In einer Woche', 7], ['In zwei Wochen', 14]] as const).map(([x, n]) => chip(x, bis === tag(n), () => setBis(tag(n))))}</div>
            {!!zuWenig.length && <Hinweis art="achtung">Bis dahin schon für andere vorgemerkt: {zuWenig.map((g) => g.name).join(', ')}. Bring es bitte früher zurück.</Hinweis>}</>}</Karte></div>}
      {schritt === 3 && <><div class="reihe"><h1 class="dehnen">Stimmt das so?</h1>{!vormerken && !!ziele.length && <Knopf symbol="plan" onClick={() => setWeg(true)}>Wo ist das?</Knopf>}</div><div class="spalten"><Karte><h2>{vormerken ? 'Das merkst du vor' : 'Einpacken und abhaken'}</h2><div class="liste">{amPlatz.map((g) => vormerken ? <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} titel={g.name} rechts={<b>{stueck(wahl[g.id]!)}</b>} />
        : <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={[g.box && boxen.get(g.box)?.name, woLiegt(g, lage)].filter(Boolean).join(' · ')} rechts={<b>{stueck(wahl[g.id]!)}</b>} haken={gepackt.has(g.id)} onClick={() => setGepackt((x) => { const y = new Set(x); if (!y.delete(g.id)) y.add(g.id); return y; })} />)}</div></Karte>
        <Karte><h2>Angaben</h2><Steckbrief zeilen={vormerken ? [['Wer', name], ['Von', schoen(von)], ['Bis', schoen(bis)]] : [['Wer', name], ['Zurück am', schoen(bis)]]} />
          {unterschreiben ? <><Unterschrift striche={striche} setzen={(s) => { setFehler(''); setStriche(s); }} /><div class="reihe"><Knopf dehnen onClick={() => setLesen(true)}>Bedingungen</Knopf><Knopf dehnen aus={!striche.length} onClick={() => setStriche([])}>Neu schreiben</Knopf></div></> : <Hinweis>{vormerken ? 'Beim Abholen leihst du es ganz normal aus.' : 'Schau kurz nach, ob alles heil ist.'}</Hinweis>}</Karte></div></>}
      {lesen && <Fenster titel="Unsere Bedingungen" fuss={<Knopf art="tat" onClick={() => setLesen(false)}>Schließen</Knopf>}><p class="absatz">{vertrag.bedingungen}</p></Fenster>}
      {weg && lage.plan && <Wegweiser plan={lage.plan} ziele={ziele} zu={() => setWeg(false)} />}
      {verwerfen && <Rueckfrage titel={vormerken ? 'Vormerkung verwerfen?' : 'Ausleihe verwerfen?'} text="Es wurde noch nichts gespeichert. Deine Auswahl geht verloren." ok="Verwerfen" nein={vormerken ? 'Weiter vormerken' : 'Weiter ausleihen'} gefahr zu={() => setVerwerfen(false)} ja={zurStartseite} />}
    </Seite>
  );
}
/** Kalendertermin für den Rückgabetag, ohne Namen */
export function termin(bis: string, positionen: { name: string; menge: number }[]): string {
  const ics = (t: string) => t.replace(/\\/g, '\\\\').replace(/[;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
  let was = positionen.map((p) => `${p.menge}x ${p.name}`).join(', '); if (was.length > 160) was = `${was.slice(0, 157)}…`;
  return ['BEGIN:VEVENT', `SUMMARY:${ics(`${THEMA.kurz}: Ausgeliehenes zurückgeben`)}`, `DTSTART;VALUE=DATE:${bis.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${tag(1, new Date(`${bis}T12:00:00`)).replace(/-/g, '')}`, `DESCRIPTION:${ics(was)}`, 'END:VEVENT'].join('\n');
}
function QrCode({ text }: { text: string }) {
  const q = useMemo(() => { const x = qrcode(0, 'L'); x.addData(String.fromCharCode(...new TextEncoder().encode(text)), 'Byte'); x.make(); return x; }, [text]);
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return <svg class="qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label="Code für deinen Kalender" shape-rendering="crispEdges"><path d={d} /></svg>;
}
