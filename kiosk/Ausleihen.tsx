/* Ausleihen und Vormerken: vier Schritte, dieselbe Auswahl. Vormerken fragt nach dem Zeitraum und geht nur mit Verbindung */
import { QrCode } from '../bausteine/QrCode.tsx';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { auffrischen, nachladen, personen, vorschlaege, faecherVon, mitZusatz, orteText, platzVon, woLiegt, type Fund, type Gegenstand, type Person } from '../abgleich/bestand.ts';
import { dochNicht } from '../geraet/signal.ts';
import { auftragBauen, auftragSenden, KeineVerbindung, ServerAbsage, type Auftrag } from '../abgleich/server.ts';
import { buchen, uhrzeit } from '../abgleich/warteschlange.ts';
import { Chip, Farbwahl, Feld, Fenster, Geschafft, Hinweis, Karte, Knopf, Rueckfrage, Schritte, Seite, Steckbrief, Unterschrift, Zaehler, Zeile, type Strich } from '../bausteine/index.tsx';
import { THEMA } from '../bausteine/themen.ts';
import { dosenKurz, enthaelt, familie, familienVon, farblich, farbworte, gleiche, inhaltText, istDose, verteilen, zusammen } from '../kern/farben.ts';
import { fachVon, freiImZeitraum, nichtDabei, platzText, type Fehlteil } from '../kern/regeln.ts';
import { wegZu, Wegweiser } from '../bausteine/Raumbild.tsx';
import { drucken } from '../bausteine/drucken.ts';
import { Vertragsblatt, type Blattangaben } from '../bausteine/Vertragsblatt.tsx';
import { VERTRAG, vertragLesen, type Vertrag } from '../abgleich/vertrag.ts';
import { verschliessen } from '../kern/schluessel.ts';
import { FertigKnopf, foto, kaputt, NOCH_NICHT, kurz, Notbetrieb, schoen, stueck, symbolVon, tag, unbekannt, useScan, ZEITEN, type KioskAngaben } from './gemeinsam.tsx';

export interface Anfang { fund?: Fund; vormerkung?: number }

type Art = 'einzeln' | 'dosen' | 'boxen' | 'packlisten';
export function Ausleihen({ sitzung, lage, zurStartseite, vormerken, anfang }: KioskAngaben & { vormerken?: boolean; anfang?: Anfang }) {
  const { gegenstaende, boxen, packlisten } = lage;
  const heute = tag(0);
  const nachNummer = useMemo(() => new Map(gegenstaende.map((g) => [g.id, g])), [gegenstaende]);
  const [wahl, setWahl] = useState<Record<number, number>>({});
  const [ganze, setGanze] = useState<{ boxen: number[]; packlisten: number[] }>({ boxen: [], packlisten: [] });
  const [art, setArt] = useState<Art>('einzeln');
  const [farbe, setFarbe] = useState<string | null>(null);
  const [suche, setSuche] = useState('');
  const [schritt, setSchritt] = useState(1);
  const [name, setName] = useState('');
  const [leute, setLeute] = useState<Person[]>([]);
  const [von, setVon] = useState(vormerken ? '' : heute);
  const [bis, setBis] = useState('');
  const [gepackt, setGepackt] = useState<Record<string, number>>({}); const [trotzdem, setTrotzdem] = useState(false);
  const [bemerkung, setBemerkung] = useState<string | null>(null); const [aufPapier, setAufPapier] = useState(false);
  const [alt, setAlt] = useState(false);
  const [striche, setStriche] = useState<Strich[]>([]);
  const [vertrag, setVertrag] = useState<Vertrag>(VERTRAG);
  const [lesen, setLesen] = useState(false);
  const [fehler, zeigeFehler] = useState(''); const setFehler = (t: string) => { zeigeFehler(t); return false as const; };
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
  /** Gleiche Dosen aus mehreren Boxen sind eine Zeile. Aus welcher Box sie kommen, rechnet die App aus */
  const waehlen = (l: Gegenstand[], n: number) => { setFehler(''); setMeldung(''); setWahl((w) => ({ ...w, ...verteilen(n, l.map((g) => ({ id: g.id, jetzt: w[g.id] ?? 0, frei: hoechstens(g) }))) })); };
  const summe = (l: Gegenstand[], was: (g: Gegenstand) => number = (g) => wahl[g.id] ?? 0) => l.reduce((n, g) => n + was(g), 0);
  /** Mehrere auf einmal, z. B. eine ganze Box. Was nicht mehr frei ist, bleibt weg und wird gesagt */
  const dazu = (was: string, dinge: [number, number][]) => {
    const fehlt: string[] = []; const neu = { ...wahl };
    for (const [id, n] of dinge) { const g = nachNummer.get(id); if (!g) continue; const geht = Math.min(Math.max(n, neu[id] ?? 0), hoechstens(g)); if (geht < n) fehlt.push(g.name); if (geht) neu[id] = geht; }
    setWahl(neu); setFehler(''); setMeldung(fehlt.length ? `„${was}“ ist nicht ganz vollständig. Gerade nicht genug da: ${fehlt.join(', ')}.` : `„${was}“ ist dabei.`);
  };
  const woVon = (platz: string | null) => woLiegt({ box: null, platz }, lage);
  const inBox = (id: number) => gegenstaende.filter((g) => g.box === id);
  /** Ganze Boxen, aus denen wirklich etwas mitgeht, und was darin fehlt */
  const ganzeBoxen = ganze.boxen.filter((id) => inBox(id).some((g) => wahl[g.id])); const fehltIn = (id: number, m = wahl) => nichtDabei(inBox(id), new Map(Object.entries(m).map(([k, n]) => [Number(k), n])));
  const fehlt = ganzeBoxen.flatMap((id) => fehltIn(id));
  const warum = (x: Fehlteil) => { const da = lage.ausleihen.filter((a) => a.rueckgabe_geplant && a.rueckgabe_geplant >= heute && a.positionen.some((p) => p.gegenstand === x.gegenstand && p.menge > p.menge_zurueck)).map((a) => a.rueckgabe_geplant!).sort()[0]; return `${x.menge} × ${x.name} (${x.grund === 'defekt' ? 'gerade kaputt' : x.grund === 'verliehen' ? `gerade ausgeliehen${da ? `, zurück etwa am ${kurz(da)}` : ''}` : 'bleibt hier'})`; };
  const boxDazu = (id: number) => {
    setGanze((x) => ({ ...x, boxen: [...new Set([...x.boxen, id])] })); const was = boxen.get(id)?.name ?? 'Box'; const neu = { ...wahl, ...Object.fromEntries(inBox(id).map((g) => [g.id, Math.max(wahl[g.id] ?? 0, hoechstens(g))])) };
    setWahl(neu); setFehler(''); const weg = vormerken ? [] : fehltIn(id, neu); setMeldung(weg.length ? `„${was}“ ist nicht ganz vollständig. Nicht dabei: ${weg.slice(0, 3).map(warum).join(', ')}${weg.length > 3 ? ` und ${weg.length - 3} mehr` : ''}.` : `„${was}“ ist dabei.`);
  };
  const packlisteDazu = (id: number) => {
    const p = packlisten.find((x) => x.id === id); if (!p) return;
    setGanze((x) => ({ boxen: [...new Set([...x.boxen, ...p.eintraege.filter((e) => e.typ === 'box').map((e) => e.id)])], packlisten: [...new Set([...x.packlisten, id])] }));
    dazu(p.name, p.eintraege.flatMap((e): [number, number][] => (e.typ === 'box' ? inBox(e.id).map((g) => [g.id, g.gesamtzahl]) : [[e.id, e.menge ?? 1]])));
  };
  const nehmen = (f: Fund, code = '') => {
    if (!f) return setFehler(unbekannt(code));
    if (f.art === 'platz') return setFehler('Das ist der Code eines Platzes. Scanne bitte den Code auf der Box oder dem Gegenstand.');
    if (f.art === 'box') return boxDazu(f.box.id);
    if (f.art === 'packliste') return packlisteDazu(f.packliste.id);
    const g = f.gegenstand; const l = [g, ...gleiche(g, gegenstaende).filter((x) => x.id !== g.id)]; const nimm = l.find((x) => (wahl[x.id] ?? 0) < hoechstens(x));
    if (!nimm) { setMeldung(''); return setFehler(kaputt(g) ? `„${g.name}“ ${kaputt(g)}. Nimm bitte etwas anderes.` : summe(l) ? `Mehr von „${g.name}“ ist gerade nicht frei.` : `„${g.name}“ ist gerade nicht frei.`); }
    setFehler(''); setWahl({ ...wahl, [nimm.id]: (wahl[nimm.id] ?? 0) + 1 }); setMeldung(`„${g.name}“ ist dabei.`);
  };
  /** Mehrere einzelne Dosen aus derselben Box: beim Einpacken eine Zeile. Aus Regalfächern steht jede Farbe für sich, auch wenn verschiedene Farben und Marken in einem Fach stehen */
  const dosenstapel = [...liste.filter((g) => istDose(g) && !ganzeBoxen.includes(g.box ?? 0) && !fachVon(platzVon(g, lage))).reduce((m, g) => { const k = `d${g.box ?? g.platz ?? ''}`; m.set(k, [...(m.get(k) ?? []), g]); return m; }, new Map<string, Gegenstand[]>())].filter(([, l]) => l.length > 1); const imStapel = new Set(dosenstapel.flatMap(([, l]) => l.map((g) => g.id)));
  /** Zum Einpacken: Eine ganze Box ist ein Eintrag, alles andere einzeln. Von Verbrauchsmaterial wird nicht jedes Stück gescannt */
  const eintraege = [...ganzeBoxen.map((id) => { const b = boxen.get(id)!; const l = liste.filter((g) => g.box === id); return { k: `b${id}`, box: b, ding: undefined, dosen: undefined as Gegenstand[] | undefined, titel: b?.name ?? 'Box', text: `${woLiegt({ box: id, platz: null }, lage)} · mit ${inhaltText(l, 3)}`, plaetze: b?.platz ? [b.platz] : [], stueck: l.reduce((n, g) => n + wahl[g.id]!, 0), soll: 1 }; }),
    ...dosenstapel.map(([k, l]) => ({ k, box: undefined, ding: undefined, dosen: l, titel: l[0]!.box ? `Spraydosen aus „${boxen.get(l[0]!.box)?.name ?? 'Box'}“` : 'Spraydosen', text: `${woLiegt(l[0]!, lage)} · ${farblich(l).map((g) => `${wahl[g.id]} × ${dosenKurz(g)}`).join(', ')}`, plaetze: faecherVon(l[0]!, lage), stueck: summe(l), soll: l.length })),
    ...liste.filter((g) => !ganzeBoxen.includes(g.box ?? 0) && !imStapel.has(g.id)).map((g) => ({ k: `g${g.id}`, box: undefined, ding: g, dosen: undefined, titel: g.name, text: [g.box && boxen.get(g.box)?.name, mitZusatz(orteText(faecherVon(g, lage, true), lage), g, lage)].filter(Boolean).join(' · '), plaetze: faecherVon(g, lage, true), stueck: wahl[g.id]!, soll: g.verbrauch ? 1 : wahl[g.id]! }))]
    .sort((a, b) => woVon(a.plaetze[0] ?? null).localeCompare(woVon(b.plaetze[0] ?? null), 'de', { numeric: true })); const hat = (e: (typeof eintraege)[number]) => (e.dosen ? e.dosen.filter((g) => gepackt[`g${g.id}`]).length : gepackt[e.k] ?? 0); const ungepackt = eintraege.filter((e) => hat(e) < e.soll);
  const abhaken = (e: (typeof eintraege)[number], n: number) => setGepackt((x) => ({ ...x, ...(e.dosen ? Object.fromEntries(e.dosen.map((g) => [`g${g.id}`, n ? 1 : 0])) : { [e.k]: n }) }));
  const einpacken = (f: Fund, code: string) => {
    setFehler(''); setMeldung('');
    if (!f) return setFehler(unbekannt(code));
    if (f.art === 'packliste') return setFehler('Scanne bitte den Code auf der Box oder dem Gegenstand.');
    if (f.art === 'platz') { const l = ungepackt.filter((e) => e.plaetze.includes(f.platz)); return l.length ? setMeldung(`Hier bist du richtig: ${l.map((e) => e.titel).join(', ')}.`) : setFehler(`Auf „${platzText(f.platz, lage.lager)}“ liegt nichts mehr aus deiner Auswahl.`); }
    const inGanzer = f.art === 'gegenstand' && wahl[f.gegenstand.id] && ganzeBoxen.includes(f.gegenstand.box ?? 0);
    if (inGanzer) return setFehler(`„${f.gegenstand.name}“ ist schon in der Box „${boxen.get(f.gegenstand.box!)?.name}“. Scanne einfach die Box.`);
    if (f.art === 'box') { const e = eintraege.find((x) => x.dosen?.[0]!.box === f.box.id); if (e && liste.every((g) => g.box !== f.box.id || istDose(g))) { abhaken(e, e.soll); return setMeldung(`Die Dosen aus „${f.box.name}“ sind eingepackt.`); } }
    if (f.art === 'gegenstand' && istDose(f.gegenstand)) { // Dieselbe Farbe aus einer anderen Box ist auch richtig. Dann zählt sie dort
      const g = f.gegenstand; const s = wahl[g.id] ? g : gleiche(g, liste).find((x) => !ganzeBoxen.includes(x.box ?? 0) && !gepackt[`g${x.id}`]);
      if (s) { if (gepackt[`g${s.id}`]) return setMeldung(`„${s.name}“ ist schon abgehakt.`); const da = s.id !== g.id && g.frei >= wahl[s.id]! ? g : s; if (da !== s) setWahl({ ...wahl, [s.id]: 0, [da.id]: wahl[s.id]! }); setGepackt((x) => ({ ...x, [`g${da.id}`]: 1 })); return setMeldung(`„${s.name}“ ist eingepackt.`); }
    }
    const e = eintraege.find((x) => (f.art === 'box' ? x.box?.id === f.box.id : x.ding?.id === f.gegenstand.id)); const was = f.art === 'box' ? f.box.name : f.gegenstand.name;
    if (!e) return setFehler(f.art === 'box' && liste.some((g) => g.box === f.box.id) ? `Aus „${was}“ nimmst du nur einzelne Sachen mit. Scanne bitte die.` : `„${was}“ ist nicht in deiner Auswahl. Tippe auf „Zurück“, wenn du es auch mitnehmen willst.`);
    const n = Math.min(e.soll, (gepackt[e.k] ?? 0) + 1); if ((gepackt[e.k] ?? 0) >= e.soll) return setMeldung(`„${was}“ ist schon abgehakt.`);
    setGepackt((x) => ({ ...x, [e.k]: n })); setMeldung(n < e.soll ? `„${was}“: ${n} von ${e.soll} gescannt.` : `„${was}“ ist eingepackt.`);
  };
  useScan((f, code) => (laeuft || offen || fertig || trotzdem || lesen ? null : schritt === 1 ? nehmen(f, code) : schritt === 3 && !vormerken ? einpacken(f, code) : null), true);
  useEffect(() => {
    if (anfang?.fund && nehmen(anfang.fund) === false) dochNicht();
    const v = lage.vormerkungen.find((x) => x.id === anfang?.vormerkung);
    if (v) { dazu('Dein Vorgemerktes', v.positionen.map((p) => [p.artikel_id, p.menge])); if (v.bis >= heute) setBis(v.bis); }
    if (sitzung.schluessel) void personen(sitzung.schluessel).then(setLeute);
    void vertragLesen(lage.vertrag, sitzung.schluessel).then(setVertrag, () => undefined);
  }, []);

  const amTablet = !vormerken && vertrag.aktiv && vertrag.unterschriftArt === 'tablet'; const unterschreiben = amTablet && !aufPapier;
  const fsk = vormerken ? 0 : Math.max(0, ...liste.map((g) => g.fsk));
  const zuWenig = schritt > 1 && bis ? zusammen(gegenstaende).filter((l) => summe(l) && summe(l) > summe(l, (g) => frei(g))).map((l) => l[0]!) : [];
  const abschliessen = async (sicher = false) => {
    setMeldung(''); if (unterschreiben && !striche.length) return setFehler('Unterschreibe bitte noch mit dem Finger.');
    if (!vormerken && ungepackt.length && !sicher) return setTrotzdem(true);
    setTrotzdem(false);
    setLaeuft(true); setFehler('');
    const positionen = liste.map((g) => ({ gegenstand: g.id, name: g.name, menge: wahl[g.id]! })); const schloss = sitzung.schluessel!.schloss;
    const geheim = (nr: string) => verschliessen({ name: name.trim().replace(/\s+/g, ' '), ...(bemerkung?.trim() ? { bemerkung: bemerkung.trim() } : {}) }, schloss, nr);
    const nackt = positionen.map(({ gegenstand, menge }) => ({ gegenstand, menge }));
    let a = offen;
    try {
      let gebucht = true; let papier: Blattangaben | undefined;
      if (vormerken) {
        a ??= await auftragBauen('POST vormerkungen', async (nr) => ({ von, bis, positionen: nackt, geheim: await geheim(nr) }));
        await auftragSenden(a, 8000, [500, 1500]);
      } else {
        const zeit = uhrzeit(); let g = '';
        if (vertrag.aktiv && !unterschreiben) papier = { nichtDabei: fehlt, vertrag, name: name.trim(), datum: zeit, bis, zeilen: liste.map((x) => ({ menge: wahl[x.id]!, name: x.name, code: x.code, box: x.box ? boxen.get(x.box)?.name : '' })) };
        const auftrag = await auftragBauen('POST ausleihen', async (nr) => ({
          zeit, positionen: nackt, rueckgabeGeplant: bis, geheim: g = await geheim(nr), boxen: ganzeBoxen, packlisten: ganze.packlisten, ...(anfang?.vormerkung ? { vormerkung: anfang.vormerkung } : {}), ...(fsk >= 12 ? { fsk } : {}),
          ...(unterschreiben && striche.length ? { unterschrift: await verschliessen({ striche }, schloss, `bild:unterschrift:${nr}`) } : {}),
        }));
        gebucht = (await buchen(auftrag, zeit, { art: 'ausleihe', bis, geheim: g, boxen: ganzeBoxen, nicht_dabei: fehlt, positionen }, lage.verbindung !== 'da')).gebucht;
      }
      setOffen(null); setName(''); setBemerkung(null); setStriche([]); setFertig({ gebucht, termin: termin(bis, positionen), papier }); if (papier) void drucken(<Vertragsblatt {...papier} />); void nachladen();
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
      if (vormerken && zuWenig.length) return setFehler(`In dieser Zeit ist nicht genug frei: ${zuWenig.map((g) => `${g.name} (noch ${summe(gleiche(g, gegenstaende), (x) => frei(x))})`).join(', ')}. Nimm andere Tage oder weniger.`);
      if (vormerken) setWahl({ ...wahl, ...Object.assign({}, ...zusammen(gegenstaende).filter((l) => l.length > 1 && summe(l)).map((l) => verteilen(summe(l), l.map((g) => ({ id: g.id, jetzt: wahl[g.id] ?? 0, frei: frei(g) }))))) }); // an diesen Tagen kann eine andere Box die Dosen haben
    }
    setSchritt(schritt + 1);
  };

  if (fertig) return (
    <Seite hilfe={null} bereich={vormerken ? 'stoebern' : undefined} mitte={<Schritte aktiv={4} />}><Geschafft titel={vormerken ? 'Ist vorgemerkt!' : 'Viel Spaß damit!'} text={vormerken ? `Hol es ${von === bis ? `am ${schoen(von)}` : `ab ${schoen(von)}`} hier ab.` : `${stueck(gesamt)} ausgeliehen. Bring ${gesamt === 1 ? 'es' : 'alles'} bitte bis ${schoen(bis)} zurück.`}>
      {fertig.papier && <Hinweis rechts={<Knopf symbol="druck" onClick={() => void drucken(<Vertragsblatt {...fertig.papier!} />)}>Noch einmal drucken</Knopf>}>Unterschreib bitte noch den Leihvertrag aus dem Drucker und gib ihn dem Team.</Hinweis>}
      {!fertig.gebucht && <Hinweis art="achtung">{NOCH_NICHT}</Hinweis>}
      <FertigKnopf zurStartseite={zurStartseite} sekunden={vormerken ? ZEITEN.fertig : ZEITEN.fertigMitCode}>{!vormerken && <><QrCode name="Code für deinen Kalender" text={fertig.termin} /><p>Mit dem Handy abfotografieren: Der Rückgabetag kommt in deinen Kalender.</p></>}</FertigKnopf></Geschafft></Seite>
  );
  const t = suche.trim(); const passt = (...x: (string | null | undefined)[]) => enthaelt(t, ...x); const findet = (g: Gegenstand) => passt(g.name, g.code, g.box ? boxen.get(g.box)?.name : null, farbworte(g));
  const dosen = gegenstaende.filter(istDose); const farbig = zusammen(dosen).length > 1; const inBoxen = (l: Gegenstand[]) => [...new Set(l.map((g) => g.box && boxen.get(g.box)?.name).filter(Boolean))].join(', ');
  const gruppen = art === 'dosen' ? zusammen(farblich(dosen.filter((g) => findet(g) && (!farbe || familie(g.hex) === farbe)))) : art === 'einzeln' ? zusammen(gegenstaende.filter(findet)) : [];
  const ohneSchluessel = !sitzung.schluessel; const vorgeschlagen = vorschlaege(leute, name).filter((p) => p.name !== name).slice(0, 4);
  const bemerkungsfeld = bemerkung === null ? <Knopf onClick={() => setBemerkung('')}>Bemerkung dazuschreiben</Knopf> : <Feld gross mehrzeilig reihen={2} name="Bemerkung fürs Team" wert={bemerkung} setzen={setBemerkung} />;
  const chip = (text: string, an: boolean, tun: () => void) => <Chip key={text} an={an} onClick={() => { setFehler(''); tun(); }}>{text}</Chip>;
  const dorthin = wegZu(lage.plan, lage.lager, liste.flatMap((g) => faecherVon(g, lage, true).map((platz) => ({ platz, name: g.name, hex: g.hex }))));
  return (
    <Seite hilfe={schritt === 1 ? 'auswahl' : schritt === 2 ? 'angaben' : vormerken ? 'vormerkenPruefen' : 'einpacken'} bereich={vormerken ? 'stoebern' : undefined} links={<Knopf symbol="x" aus={laeuft || !!offen} onClick={() => (gesamt ? setVerwerfen(true) : zurStartseite())}>Abbrechen</Knopf>} mitte={<Schritte aktiv={schritt} />} fuss={<>
      {schritt > 1 ? <Knopf symbol="zurueck" aus={laeuft || !!offen} onClick={() => { setFehler(''); setMeldung(''); setSchritt(schritt - 1); }}>Zurück</Knopf> : <span />}
      <span class="leise">{laeuft ? 'Wird gespeichert …' : schritt === 1 && gesamt ? `${stueck(gesamt)} ausgewählt` : ''}</span>
      {schritt < 3 ? <Knopf art="haupt" symbolRechts="weiter" aus={!gesamt || ohneSchluessel} onClick={weiter}>Weiter</Knopf> : <Knopf art="haupt" symbol="ok" aus={laeuft} onClick={() => void abschliessen()}>{offen ? 'Noch einmal versuchen' : vormerken ? 'Jetzt vormerken' : 'Ausleihe abschließen'}</Knopf>}</>}>
      {fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : meldung ? <Hinweis art="gut">{meldung}</Hinweis> : schritt === 1 && <Notbetrieb lage={lage} />}
      {ohneSchluessel && <Hinweis art="gefahr">Diesem Zugang fehlt der Schlüssel für Namen. Bitte meldet das Tablet mit einem anderen Zugang an.</Hinweis>}
      {schritt === 1 && <div class="spalten"><Karte><div class="reihe"><h1>{vormerken ? 'Was brauchst du?' : 'Was nimmst du mit?'}</h1><Feld name="Suchen" ohneTitel art="search" platzhalter="Suchen" wert={suche} setzen={setSuche} /></div>
        <div class="reihe">{chip('Gegenstände', art === 'einzeln', () => setArt('einzeln'))}{farbig && chip('Spraydosen', art === 'dosen', () => setArt('dosen'))}{chip('Ganze Boxen', art === 'boxen', () => setArt('boxen'))}{!!packlisten.length && chip('Packlisten', art === 'packlisten', () => setArt('packlisten'))}</div>
        {art === 'dosen' && <Farbwahl farben={familienVon(dosen)} aktiv={farbe} wahl={setFarbe} />}
        <div class="liste">{gruppen.map((l) => ({ l, g: l.find((x) => !kaputt(x)) ?? l[0]!, da: summe(l, (x) => (vormerken ? x.gesamtzahl : x.frei)) })).map(({ l, g, da }) => (
          <Zeile key={l[0]!.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={[kaputt(g) ?? (vormerken ? `${da} da` : da ? `noch ${da} frei` : 'gerade nichts frei'), inBoxen(l)].filter(Boolean).join(' · ')} rechts={<Zaehler was={g.name} wert={summe(l)} bis={summe(l, hoechstens)} setzen={(n) => waehlen(l, n)} />} />))}
          {art === 'boxen' && [...boxen.values()].filter((b) => inBox(b.id).length && passt(b.name, b.code)).map((b) => { const alles = inBox(b.id); const da = alles.filter((g) => hoechstens(g)).length; return <Zeile key={b.id} symbol="box" foto={foto(b.foto)} titel={b.name} text={da === alles.length ? inhaltText(alles) : `${da} von ${alles.length} Gegenständen sind da`} rechts={<Knopf aus={!da} onClick={() => boxDazu(b.id)}>Ganze Box</Knopf>} />; })}
          {art === 'packlisten' && packlisten.filter((p) => passt(p.name, p.barcode)).map((p) => <Zeile key={p.id} symbol="buch" titel={p.name} text={p.beschreibung} rechts={<Knopf onClick={() => packlisteDazu(p.id)}>Alles nehmen</Knopf>} />)}
          {!gegenstaende.length ? <p class="leise">{lage.verbindung === 'laedt' ? 'Einen Moment …' : 'Hier ist noch nichts. Das Team legt gerade alles an.'}</p> : (t || farbe) && (art === 'einzeln' || art === 'dosen') && !gruppen.length && <p class="leise">Dazu passt nichts. Versuch es mit einem anderen Wort.</p>}</div></Karte>
        <Karte><h2>Deine Auswahl</h2><div class="liste">{zusammen(liste).map((l) => ({ l, g: l[0]! })).map(({ l, g }) => <Zeile key={g.id} symbol={symbolVon(g)} farbe={g.hex} titel={g.name} text={stueck(summe(l))} rechts={<Knopf onClick={() => waehlen(l, 0)}>Weg</Knopf>} />)}{!liste.length && <p class="leise">Tippe links auf „+“ oder scanne einen Code.</p>}</div></Karte></div>}
      {schritt === 2 && <div class="spalten"><Karte><h1>{vormerken ? 'Für wen ist es?' : 'Wer leiht aus?'}</h1><Feld gross name="Dein Name oder deine Gruppe" wert={name} setzen={(x) => { setFehler(''); setName(x); }} platzhalter="z. B. Jugendclub Nord" />
          {!!vorgeschlagen.length && <div class="umbruch">{vorgeschlagen.map((p) => chip(p.name, false, () => setName(p.name)))}</div>}
          {fsk >= 12 && <><p>Der Film ist erst ab {fsk} Jahren. Stimmt das für eure Gruppe?</p>{chip(`Ja, alle sind mindestens ${fsk}`, alt, () => setAlt(!alt))}</>}</Karte>
        <Karte>{vormerken ? <><h2>Wann brauchst du es?</h2><Feld name="Erster Tag" art="date" ab={heute} wert={von} setzen={(x) => { setFehler(''); setVon(x); if (!bis || bis < x) setBis(x); }} /><Feld name="Letzter Tag" art="date" ab={von || heute} wert={bis} setzen={(x) => { setFehler(''); setBis(x); }} />{bemerkungsfeld}</>
          : <><h2>Wann bringst du es zurück?</h2><Feld name="Tag" art="date" ab={heute} wert={bis} setzen={(x) => { setFehler(''); setBis(x); }} />
            <div class="umbruch">{([['Heute noch', 0], ['Morgen', 1], ['In einer Woche', 7], ['In zwei Wochen', 14]] as const).map(([x, n]) => chip(x, bis === tag(n), () => setBis(tag(n))))}</div>
            {bemerkungsfeld}
            {!!zuWenig.length && <Hinweis art="achtung">Bis dahin schon für andere vorgemerkt: {zuWenig.map((g) => g.name).join(', ')}. Bring es bitte früher zurück.</Hinweis>}</>}</Karte></div>}
      {schritt === 3 && !vormerken && !!fehlt.length && <Hinweis art="achtung">Nicht mit dabei: {fehlt.slice(0, 3).map(warum).join(', ')}{fehlt.length > 3 && ` und ${fehlt.length - 3} mehr`}. Das musst du auch nicht zurückbringen.</Hinweis>}
      {schritt === 3 && <><div class="reihe"><h1 class="dehnen">Stimmt das so?</h1>{!vormerken && dorthin && <Knopf symbol="plan" onClick={() => setWeg(true)}>Wo ist das?</Knopf>}</div><div class="spalten"><Karte><h2>{vormerken ? 'Das merkst du vor' : 'Einpacken und abhaken'}</h2><div class="liste">{vormerken ? zusammen(liste).map((l) => ({ l, g: l[0]! })).map(({ l, g }) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} rechts={<b>{stueck(summe(l))}</b>} />)
        : eintraege.map((e) => { const n = hat(e); return <Zeile key={e.k} symbol={e.ding ? symbolVon(e.ding) : e.dosen ? 'farbe' : 'box'} foto={foto((e.ding ?? e.box)?.foto)} farbe={e.ding?.hex} titel={e.titel} text={e.text} rechts={<b>{n && n < e.soll ? `${n} von ${e.soll}${e.dosen ? ' Farben' : ''}` : stueck(e.stueck)}</b>} haken={n >= e.soll} onClick={() => { setFehler(''); setMeldung(''); abhaken(e, n >= e.soll ? 0 : e.soll); }} />; })}</div></Karte>
        <Karte><h2>Angaben</h2><Steckbrief zeilen={vormerken ? [['Wer', name], ['Von', schoen(von)], ['Bis', schoen(bis)]] : [['Wer', name], ['Zurück am', schoen(bis)]]} />
          {unterschreiben ? <><Unterschrift striche={striche} setzen={(s) => { setFehler(''); setStriche(s); }} /><div class="reihe"><Knopf dehnen onClick={() => setLesen(true)}>Bedingungen</Knopf><Knopf dehnen aus={!striche.length} onClick={() => setStriche([])}>Neu schreiben</Knopf><Knopf dehnen onClick={() => { setFehler(''); setStriche([]); setAufPapier(true); }}>Auf Papier</Knopf></div></> : amTablet ? <><Hinweis>Nach dem Abschließen wird der Leihvertrag gedruckt. Unterschreib ihn und gib ihn dem Team.</Hinweis><Knopf onClick={() => setAufPapier(false)}>Doch hier unterschreiben</Knopf></> : <Hinweis>{vormerken ? 'Beim Abholen leihst du es ganz normal aus.' : 'Schau kurz nach, ob alles heil ist.'}</Hinweis>}</Karte></div></>}
      {trotzdem && <Rueckfrage titel="Hast du alles eingepackt?" text={`Noch nicht abgehakt: ${ungepackt.slice(0, 4).map((e) => e.titel).join(', ')}${ungepackt.length > 4 ? ` und ${ungepackt.length - 4} mehr` : ''}.`} ok="Ja, alles dabei" nein="Weiter einpacken" zu={() => setTrotzdem(false)} ja={() => void abschliessen(true)} />}
      {lesen && <Fenster titel="Unsere Bedingungen" fuss={<Knopf art="tat" onClick={() => setLesen(false)}>Schließen</Knopf>}><p class="absatz">{vertrag.bedingungen}</p></Fenster>}
      {weg && dorthin && <Wegweiser weg={dorthin} zu={() => setWeg(false)} />}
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
