/* Ausleihen und Vormerken: vier Schritte, dieselbe Auswahl. Vormerken fragt nach dem Zeitraum und geht nur mit Verbindung */
import { QrCode } from '../bausteine/QrCode.tsx';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { auffrischen, nachladen, personen, rueckgabetage, vorschlaege, wieLange, faecherVon, mitZusatz, orteText, platzVon, woLiegt, type Fund, type Gegenstand, type Person, type Verweis } from '../abgleich/bestand.ts';
import { dochNicht } from '../geraet/signal.ts';
import { auftragBauen, auftragSenden, KeineVerbindung, pinSperren, ServerAbsage, type Auftrag } from '../abgleich/server.ts';
import { useOffen } from '../abgleich/verwaltung.ts';
import { buchen, uhrzeit } from '../abgleich/warteschlange.ts';
import { Bewegt, Handgriff, Bild, Chip, Farbwahl, Feld, Fenster, Geschafft, Hinweis, Karte, Knopf, Rueckfrage, Schritte, Seite, Steckbrief, Unterschrift, Zaehler, Zeile, type Strich } from '../bausteine/index.tsx';
import { THEMA } from '../bausteine/themen.ts';
import { dosenKurz, enthaelt, familie, familienVon, farblich, farbworte, gleiche, inhaltText, istDose, verteilen, zusammen } from '../kern/farben.ts';
import { fachVon, freiImZeitraum, nichtDabei, platzText, type Fehlteil } from '../kern/regeln.ts';
import { Platzkarte } from '../bausteine/Platzkarte.tsx';
import { wegZu, Wegweiser } from '../bausteine/Raumbild.tsx';
import { drucken } from '../bausteine/drucken.ts';
import { Vertragsblatt, type Blattangaben } from '../bausteine/Vertragsblatt.tsx';
import { VERTRAG, vertragLesen, type Vertrag } from '../abgleich/vertrag.ts';
import { verschliessen } from '../kern/schluessel.ts';
import { AnleitungenFenster, anleitungenZu } from './Anleitungen.tsx';
import { FertigKnopf, foto, KameraKnopf, kaputt, NOCH_NICHT, kurz, Notbetrieb, schoen, stueck, symbolVon, tag, unbekannt, useNamen, useScan, ZEITEN, type KioskAngaben } from './gemeinsam.tsx';
import { vorgemerktes } from './Stoebern.tsx';
import { MailFenster } from './Mail.tsx';
import { PinFenster } from './Team.tsx';

export interface Anfang { fund?: Fund; vormerkung?: number; /** beim Vormerken: erster Tag */ von?: string }

type Art = 'einzeln' | 'dosen' | 'boxen' | 'packlisten' | 'vorgemerkt';
export function Ausleihen({ sitzung, lage, zurStartseite, kamera, vormerken, anfang }: KioskAngaben & { vormerken?: boolean; anfang?: Anfang }) {
  const { gegenstaende, boxen, packlisten } = lage;
  const heute = tag(0); const ausgeliehenAn = useNamen(lage.ausleihen, sitzung);
  const nachNummer = useMemo(() => new Map(gegenstaende.map((g) => [g.id, g])), [gegenstaende]);
  const [wahl, setWahl] = useState<Record<number, number>>({});
  const [ganze, setGanze] = useState<{ boxen: number[]; packlisten: number[] }>({ boxen: [], packlisten: [] });
  const [art, setArt] = useState<Art>('einzeln');
  const [farbe, setFarbe] = useState<string | null>(null);
  const [suche, setSuche] = useState('');
  const [schritt, setSchritt] = useState(1);
  const [name, setName] = useState('');
  const [leute, setLeute] = useState<Person[]>([]);
  const [von, setVon] = useState(vormerken ? anfang?.von ?? '' : heute);
  const [bis, setBis] = useState(vormerken ? anfang?.von ?? '' : ''); const [ohneTag, setOhneTag] = useState(false); const [vormerkung, setVormerkung] = useState(anfang?.vormerkung); // ohneTag: wer den Rückgabetag noch nicht weiß, sagt das. Dann ist bis leer
  const [bild, setBild] = useState<{ titel: string; foto: string } | null>(null); const [lesenAnl, setLesenAnl] = useState(false); const [packen, setPacken] = useState<'pin' | 'name' | null>(null);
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
  const [fertig, setFertig] = useState<{ gebucht: boolean; termin: string; papier?: Blattangaben; nummer?: string } | null>(null); const [mail, setMail] = useState<'' | 'offen' | 'bestellt'>('');

  const liste = gegenstaende.filter((g) => wahl[g.id]);
  const gesamt = liste.reduce((n, g) => n + wahl[g.id]!, 0);
  const frei = (g: Gegenstand, a = von || heute, b = bis || (ohneTag ? '9999-12-31' : a)) => (vormerken && !(von && schritt > 1) ? (kaputt(g) ? 0 : g.gesamtzahl) : vormerken || b > heute ? freiInZeit(g, a, b) : g.frei);
  const freiInZeit = (g: Gegenstand, a: string, b: string) => freiImZeitraum(g, lage.ausleihen.flatMap((x) => x.positionen.filter((p) => p.gegenstand === g.id).map((p) => ({ menge: p.menge - p.menge_zurueck, bis: x.rueckgabe_geplant }))),
    lage.vormerkungen.filter((v) => v.id !== vormerkung).flatMap((v) => v.positionen.filter((p) => p.artikel_id === g.id).map((p) => ({ menge: p.menge, von: v.von, bis: v.bis }))), a, b, heute);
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
  /** Abholbereites, ab dem Tag davor. Wer es vorgemerkt hat, steht nirgends */
  const abholbar = useMemo(() => (vormerken ? [] : lage.vormerkungen.filter((v) => v.bis >= heute && v.von <= tag(1)).sort((a, b) => a.von.localeCompare(b.von))), [lage.vormerkungen, vormerken, heute]);
  const abholNamen = useOffen<{ name?: string }>(abholbar, sitzung.schluessel);
  const gleicherName = (a = '', b = '') => { const f = (x: string) => x.trim().replace(/\s+/g, ' ').toLowerCase(); return !!f(a) && f(a) === f(b); };
  const meine = vormerkung ? undefined : abholbar.find((v) => gleicherName(abholNamen.get(v.zu)?.name, name));
  const abholen = (v: (typeof abholbar)[number]) => { setVormerkung(v.id); dazu('Dein Vorgemerktes', v.positionen.map((p) => [p.artikel_id, p.menge])); if (v.bis >= heute) { setBis(v.bis); setOhneTag(false); } };
  const dochNichtAbholen = (v: (typeof abholbar)[number]) => { setVormerkung(undefined); setBis(''); setWahl((w) => ({ ...w, ...Object.fromEntries(v.positionen.map((p) => [p.artikel_id, Math.max(0, (w[p.artikel_id] ?? 0) - p.menge)])) })); setFehler(''); setMeldung('Das Vorgemerkte ist wieder aus deiner Auswahl heraus.'); };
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
  const eintraege = [...ganzeBoxen.map((id) => { const b = boxen.get(id)!; const l = liste.filter((g) => g.box === id); return { k: `b${id}`, box: b, ding: undefined, dosen: undefined as Gegenstand[] | undefined, titel: b?.name ?? 'Box', text: `${woLiegt({ box: id, platz: null }, lage)} · mit ${inhaltText(l, 3)}`, wo: woLiegt({ box: id, platz: null }, lage), plaetze: b?.platz ? [b.platz] : [], stueck: l.reduce((n, g) => n + wahl[g.id]!, 0), soll: 1 }; }),
    ...dosenstapel.map(([k, l]) => ({ k, box: undefined, ding: undefined, dosen: l, titel: l[0]!.box ? `Spraydosen aus „${boxen.get(l[0]!.box)?.name ?? 'Box'}“` : 'Spraydosen', text: `${woLiegt(l[0]!, lage)} · ${farblich(l).map((g) => `${wahl[g.id]} × ${dosenKurz(g)}`).join(', ')}`, wo: woLiegt(l[0]!, lage), plaetze: faecherVon(l[0]!, lage), stueck: summe(l), soll: l.length })),
    ...liste.filter((g) => !ganzeBoxen.includes(g.box ?? 0) && !imStapel.has(g.id)).map((g) => ({ k: `g${g.id}`, box: undefined, ding: g, dosen: undefined, titel: g.name, text: [g.box && boxen.get(g.box)?.name, mitZusatz(orteText(faecherVon(g, lage, true), lage), g, lage)].filter(Boolean).join(' · '), wo: [g.box && `In der Box „${boxen.get(g.box)?.name ?? '?'}“`, mitZusatz(orteText(faecherVon(g, lage, true), lage), g, lage)].filter(Boolean).join(' · '), plaetze: faecherVon(g, lage, true), stueck: wahl[g.id]!, soll: g.verbrauch ? 1 : wahl[g.id]! }))]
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
  useScan((f, code) => (laeuft || offen || fertig || trotzdem || lesen || packen || bild ? null : schritt === 1 ? nehmen(f, code) : schritt === 3 && !vormerken ? einpacken(f, code) : null), true);
  const kameraStoert = schritt === 2 || !!fertig || (schritt === 3 && (vormerken || !ungepackt.length)); useEffect(() => { if (kameraStoert) kamera?.(false); }, [kameraStoert]); // Platz zum Schreiben und Unterschreiben
  useEffect(() => {
    if (anfang?.fund && nehmen(anfang.fund) === false) dochNicht();
    const v = lage.vormerkungen.find((x) => x.id === anfang?.vormerkung);
    if (v) abholen(v);
    if (sitzung.schluessel) void personen(sitzung.schluessel).then(setLeute);
    void vertragLesen(lage.vertrag, sitzung.schluessel).then(setVertrag, () => undefined);
  }, []);

  const amTablet = !vormerken && vertrag.aktiv && vertrag.unterschriftArt === 'tablet'; const unterschreiben = amTablet && !aufPapier;
  const fsk = vormerken ? 0 : Math.max(0, ...liste.map((g) => g.fsk));
  const zuWenig = schritt > 1 && (bis || ohneTag) ? zusammen(gegenstaende).filter((l) => summe(l) && summe(l) > summe(l, (g) => frei(g))).map((l) => l[0]!) : [];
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
      let gebucht = true; let papier: Blattangaben | undefined; let nummer: string | undefined;
      if (vormerken) {
        a ??= await auftragBauen('POST vormerkungen', async (nr) => ({ von, bis, positionen: nackt, geheim: await geheim(nr) }));
        await auftragSenden(a, 8000, [500, 1500]);
      } else {
        const zeit = uhrzeit(); let g = '';
        if (vertrag.aktiv && !unterschreiben) papier = { packlisten: ganze.packlisten.flatMap((id) => lage.packlisten.find((p) => p.id === id)?.name ?? []), boxen: ganzeBoxen.flatMap((id) => boxen.get(id)?.name ?? []), bemerkung: bemerkung?.trim() || undefined, nichtDabei: fehlt, vertrag, name: name.trim(), datum: zeit, bis, zeilen: liste.map((x) => ({ menge: wahl[x.id]!, name: x.name, code: x.code, box: x.box ? boxen.get(x.box)?.name : '' })) };
        const auftrag = await auftragBauen('POST ausleihen', async (nr) => ({
          zeit, positionen: nackt, rueckgabeGeplant: bis || null, geheim: g = await geheim(nr), boxen: ganzeBoxen, packlisten: ganze.packlisten, ...(vormerkung ? { vormerkung } : {}), ...(fsk >= 12 ? { fsk } : {}),
          ...(unterschreiben && striche.length ? { unterschrift: await verschliessen({ striche }, schloss, `bild:unterschrift:${nr}`) } : {}),
        }));
        gebucht = (await buchen(auftrag, zeit, { art: 'ausleihe', bis: bis || null, geheim: g, boxen: ganzeBoxen, nicht_dabei: fehlt, positionen }, lage.verbindung !== 'da')).gebucht; if (gebucht) nummer = auftrag.nummer;
      }
      setOffen(null); setName(''); setBemerkung(null); setStriche([]); setFertig({ gebucht, termin: bis && termin(bis, positionen), papier, nummer }); if (papier && vertrag.automatisch) void drucken(<Vertragsblatt {...papier} />); void nachladen();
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
      if (!bis && !ohneTag) return setFehler('Wähle bitte aus, wann du es zurückbringst.');
      if (von < heute || bis && bis < heute) return setFehler('Dieser Tag ist schon vorbei. Nimm bitte einen späteren.');
      if (bis && bis < von) return setFehler('Der letzte Tag liegt vor dem ersten. Schau bitte noch einmal nach.');
      if (vormerken && zuWenig.length) return setFehler(`In dieser Zeit ist nicht genug frei: ${zuWenig.map((g) => `${g.name} (noch ${summe(gleiche(g, gegenstaende), (x) => frei(x))})`).join(', ')}. Nimm andere Tage oder weniger.`);
      if (vormerken) setWahl({ ...wahl, ...Object.assign({}, ...zusammen(gegenstaende).filter((l) => l.length > 1 && summe(l)).map((l) => verteilen(summe(l), l.map((g) => ({ id: g.id, jetzt: wahl[g.id] ?? 0, frei: frei(g) }))))) }); // an diesen Tagen kann eine andere Box die Dosen haben
    }
    setSchritt(schritt + 1);
  };

  if (fertig) return (
    <Seite hilfe={null} bereich={vormerken ? 'stoebern' : undefined} mitte={<Schritte aktiv={4} />}><Geschafft titel={vormerken ? 'Ist vorgemerkt!' : 'Viel Spaß damit!'} text={vormerken ? `Hol es ${von === bis ? `am ${schoen(von)}` : `ab ${schoen(von)}`} hier ab.` : `${stueck(gesamt)} ausgeliehen. Bring ${gesamt === 1 ? 'es' : 'alles'} bitte ${bis ? `bis ${schoen(bis)} zurück` : 'zurück, sobald du es nicht mehr brauchst'}.`}>
      {fertig.papier && <Hinweis rechts={<Knopf symbol="druck" onClick={() => void drucken(<Vertragsblatt {...fertig.papier!} />)}>{vertrag.automatisch ? 'Noch einmal drucken' : 'Leihvertrag drucken'}</Knopf>}><span class="reihe eng"><Bewegt klein name="unterschreiben" />{vertrag.fach && <Bewegt klein name="ablegen" />}<span class="dehnen">{vertrag.automatisch ? 'Unterschreib bitte noch den Leihvertrag aus dem Drucker' : 'Druck bitte noch den Leihvertrag und unterschreib ihn'}. {vertrag.fach ? <>Leg ihn dann hierhin: <b>{vertrag.fach}</b></> : 'Gib ihn dann dem Team.'}</span></span></Hinweis>}
      {!fertig.gebucht && <Hinweis art="achtung">{NOCH_NICHT}</Hinweis>}
      {fertig.nummer && lage.mails.includes('erinnerung') && bis > tag(1) && (mail === 'bestellt' ? <p><b>Wir erinnern dich per Mail.</b></p> : <Knopf onClick={() => setMail('offen')}>Per Mail erinnern</Knopf>)}
      {mail === 'offen' && <MailFenster ausleihe={fertig.nummer} zu={(ja) => setMail(ja ? 'bestellt' : '')} />}
      {mail !== 'offen' && <FertigKnopf zurStartseite={zurStartseite} sekunden={vormerken ? ZEITEN.fertig : ZEITEN.fertigMitCode}>{!vormerken && fertig.termin && <><QrCode name="Code für deinen Kalender" text={fertig.termin} /><p>Mit dem Handy abfotografieren: Der Rückgabetag kommt in deinen Kalender.</p></>}</FertigKnopf>}</Geschafft></Seite>
  );
  const t = suche.trim(); const passt = (...x: (string | null | undefined)[]) => enthaelt(t, ...x); const findet = (g: Gegenstand) => passt(g.name, g.code, g.box ? boxen.get(g.box)?.name : null, farbworte(g));
  const dosen = gegenstaende.filter(istDose); const farbig = zusammen(dosen).length > 1; const inBoxen = (l: Gegenstand[]) => [...new Set(l.map((g) => g.box && boxen.get(g.box)?.name).filter(Boolean))].join(', ');
  const gruppen = art === 'dosen' ? zusammen(farblich(dosen.filter((g) => findet(g) && (!farbe || familie(g.hex) === farbe)))) : art === 'einzeln' ? zusammen(gegenstaende.filter(findet)) : [];
  const ohneSchluessel = !sitzung.schluessel; const vorgeschlagen = vorschlaege(leute, name).filter((p) => p.name !== name).slice(0, 4);
  const bemerkungsfeld = bemerkung === null ? <Knopf onClick={() => setBemerkung('')}>Bemerkung dazuschreiben</Knopf> : <Feld gross mehrzeilig reihen={2} name="Bemerkung fürs Team" wert={bemerkung} setzen={setBemerkung} />;
  const wann = rueckgabetage(lage, heute); const zurueck = (l: Gegenstand[]) => { const t = l.flatMap((g) => wann.get(g.id) ?? []).sort()[0]; return t ? `ausgeliehen bis etwa ${kurz(t)}` : 'gerade nichts frei'; };
  const hatEtwas = new Set([...ausgeliehenAn.values()].map((n) => n.trim().replace(/\s+/g, ' ').toLowerCase())); const anleitungen = anleitungenZu(lage, new Set(liste.map((g) => g.id)), new Set(ganzeBoxen));
  const alsPackliste: Verweis[] = [...ganzeBoxen.map((id) => ({ typ: 'box' as const, id })), ...liste.filter((g) => !ganzeBoxen.includes(g.box ?? 0)).map((g) => ({ typ: 'artikel' as const, id: g.id, menge: wahl[g.id]! }))];
  const chip = (text: string, an: boolean, tun: () => void) => <Chip key={text} an={an} onClick={() => { setFehler(''); tun(); }}>{text}</Chip>;
  const dorthin = wegZu(lage.plan, lage.lager, liste.flatMap((g) => faecherVon(g, lage, true).map((platz) => ({ platz, name: g.name, hex: g.hex }))));
  return (
    <Seite hilfe={schritt === 1 ? 'auswahl' : schritt === 2 ? 'angaben' : vormerken ? 'vormerkenPruefen' : 'einpacken'} bereich={vormerken ? 'stoebern' : undefined} links={<Knopf symbol="x" aus={laeuft || !!offen} onClick={() => (gesamt ? setVerwerfen(true) : zurStartseite())}>Abbrechen</Knopf>} mitte={<Schritte aktiv={schritt} />} fuss={<>
      {schritt > 1 ? <Knopf symbol="zurueck" aus={laeuft || !!offen} onClick={() => { setFehler(''); setMeldung(''); setSchritt(schritt - 1); }}>Zurück</Knopf> : <span />}
      <span class="leise">{laeuft ? 'Wird gespeichert …' : schritt === 1 && gesamt ? `${stueck(gesamt)} ausgewählt` : ''}</span>
      {schritt < 3 ? <Knopf art="haupt" symbolRechts="weiter" aus={!gesamt || ohneSchluessel} onClick={weiter}>Weiter</Knopf> : <Knopf art="haupt" symbol="ok" aus={laeuft} onClick={() => void abschliessen()}>{offen ? 'Noch einmal versuchen' : vormerken ? 'Jetzt vormerken' : 'Ausleihe abschließen'}</Knopf>}</>}>
      {fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : meldung ? <Hinweis art="gut">{meldung}</Hinweis> : schritt === 1 && <Notbetrieb lage={lage} />}
      {ohneSchluessel && <Hinweis art="gefahr">Diesem Zugang fehlt der Schlüssel für Namen. Bitte meldet das Tablet mit einem anderen Zugang an.</Hinweis>}
      {schritt === 1 && <div class="spalten"><Karte><div class="reihe"><h1>{vormerken ? 'Was brauchst du?' : 'Was nimmst du mit?'}</h1><Feld name="Suchen" ohneTitel art="search" platzhalter="Suchen" wert={suche} setzen={setSuche} /><KameraKnopf kamera={kamera} /></div>
        <div class="umbruch">{chip('Gegenstände', art === 'einzeln', () => setArt('einzeln'))}{farbig && chip('Spraydosen', art === 'dosen', () => setArt('dosen'))}{chip('Ganze Boxen', art === 'boxen', () => setArt('boxen'))}{!!packlisten.length && chip('Packlisten', art === 'packlisten', () => setArt('packlisten'))}{!!abholbar.length && chip('Vorgemerktes', art === 'vorgemerkt', () => setArt('vorgemerkt'))}</div>
        {art === 'dosen' && <Farbwahl farben={familienVon(dosen)} aktiv={farbe} wahl={setFarbe} />}
        <div class="liste">{gruppen.map((l) => ({ l, g: l.find((x) => !kaputt(x)) ?? l[0]!, da: summe(l, (x) => (vormerken ? x.gesamtzahl : x.frei)) })).map(({ l, g, da }) => (
          <Zeile key={l[0]!.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} onBild={g.foto ? () => setBild({ titel: g.name, foto: foto(g.foto)! }) : undefined} text={[kaputt(g) ?? (vormerken ? `${da} da` : da ? `noch ${da} frei` : zurueck(l)), inBoxen(l)].filter(Boolean).join(' · ')} rechts={<Zaehler was={g.name} wert={summe(l)} bis={summe(l, hoechstens)} setzen={(n) => waehlen(l, n)} />} />))}
          {art === 'boxen' && [...boxen.values()].filter((b) => inBox(b.id).length && passt(b.name, b.code)).map((b) => { const alles = inBox(b.id); const da = alles.filter((g) => hoechstens(g)).length; return <Zeile key={b.id} symbol="box" foto={foto(b.foto)} titel={b.name} onBild={b.foto ? () => setBild({ titel: b.name, foto: foto(b.foto)! }) : undefined} text={da === alles.length ? inhaltText(alles) : `${da} von ${alles.length} Gegenständen verfügbar`} rechts={<Knopf aus={!da} onClick={() => boxDazu(b.id)}>Ganze Box</Knopf>} />; })}
          {art === 'packlisten' && packlisten.filter((p) => passt(p.name, p.barcode)).map((p) => <Zeile key={p.id} symbol="buch" titel={p.name} text={p.beschreibung} rechts={<Knopf onClick={() => packlisteDazu(p.id)}>Alles nehmen</Knopf>} />)}
          {art === 'vorgemerkt' && abholbar.map((v) => <Zeile key={v.id} symbol="kalender" titel={vorgemerktes(v)} text={v.von === v.bis ? kurz(v.von) : `${kurz(v.von)} bis ${kurz(v.bis)}`} rechts={v.id === vormerkung ? <Knopf onClick={() => dochNichtAbholen(v)}>Doch nicht</Knopf> : <Knopf aus={!!vormerkung} onClick={() => abholen(v)}>Das bin ich</Knopf>} />)}
          {!gegenstaende.length ? <p class="leise">{lage.verbindung === 'laedt' ? 'Einen Moment …' : 'Hier ist noch nichts. Das Team legt gerade alles an.'}</p> : (t || farbe) && (art === 'einzeln' || art === 'dosen') && !gruppen.length && <p class="leise">Dazu passt nichts. Versuch es mit einem anderen Wort.</p>}</div></Karte>
        <Karte><div class="reihe"><h2 class="dehnen">Deine Auswahl</h2>{!!alsPackliste.length && lage.verbindung === 'da' && <Knopf onClick={() => setPacken('pin')}>Als Packliste merken</Knopf>}</div><div class="liste">{zusammen(liste).map((l) => ({ l, g: l[0]! })).map(({ l, g }) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={stueck(summe(l))} rechts={<Knopf onClick={() => waehlen(l, 0)}>Entfernen</Knopf>} />)}{!liste.length && <Handgriff bild="scannen">Scanne die Box oder den Gegenstand. Oder tippe in der Liste auf „+“.</Handgriff>}</div></Karte></div>}
      {schritt === 2 && <div class="spalten"><Karte><h1>{vormerken ? 'Für wen ist es?' : 'Wer leiht aus?'}</h1><Feld gross name="Dein Name oder deine Gruppe" wert={name} setzen={(x) => { setFehler(''); setName(x); }} platzhalter="z. B. Jugendclub Nord" />
          {!!vorgeschlagen.length && <div class="liste">{vorgeschlagen.map((p) => <Zeile key={p.name} symbol="person" titel={p.name} text={`zuletzt ${wieLange(p.letzte)}${hatEtwas.has(p.name.toLowerCase()) ? ' · hat gerade etwas' : ''}`} onClick={() => { setFehler(''); setName(p.name); }} />)}</div>}
          {meine && <Hinweis rechts={<Knopf onClick={() => abholen(meine)}>Das bin ich</Knopf>}>Auf diesen Namen ist etwas vorgemerkt: {vorgemerktes(meine)}</Hinweis>}
          {fsk >= 12 && <><p>Der Film ist erst ab {fsk} Jahren. Stimmt das für eure Gruppe?</p>{chip(`Ja, alle sind mindestens ${fsk}`, alt, () => setAlt(!alt))}</>}</Karte>
        <Karte>{vormerken ? <><h2>Wann brauchst du es?</h2><Feld name="Erster Tag" art="date" ab={heute} wert={von} setzen={(x) => { setFehler(''); setVon(x); if (!bis || bis < x) setBis(x); }} /><Feld name="Letzter Tag" art="date" ab={von || heute} wert={bis} setzen={(x) => { setFehler(''); setBis(x); }} />{bemerkungsfeld}</>
          : <><h2>Wann bringst du es zurück?</h2><Feld name="Tag" art="date" ab={heute} wert={bis} setzen={(x) => { setFehler(''); setBis(x); setOhneTag(false); }} />
            <div class="umbruch">{([['Heute', 0], ['Morgen', 1], ['In 1 Woche', 7], ['In 2 Wochen', 14]] as const).map(([x, n]) => chip(x, bis === tag(n), () => { setBis(tag(n)); setOhneTag(false); }))}{chip('Weiß ich noch nicht', ohneTag, () => { setFehler(''); setBis(''); setOhneTag(!ohneTag); })}</div>
            {bemerkungsfeld}
            {!!zuWenig.length && <Hinweis art="achtung">{ohneTag ? 'Später' : 'Bis dahin'} schon für andere vorgemerkt: {zuWenig.map((g) => g.name).join(', ')}. Bring es bitte früher zurück.</Hinweis>}</>}</Karte></div>}
      {schritt === 3 && !vormerken && !!fehlt.length && <Hinweis art="achtung">Nicht mit dabei: {fehlt.slice(0, 3).map(warum).join(', ')}{fehlt.length > 3 && ` und ${fehlt.length - 3} mehr`}. Das musst du auch nicht zurückbringen.</Hinweis>}
      {schritt === 3 && <><div class="reihe"><h1 class="dehnen">Stimmt das so?</h1>{!vormerken && !!ungepackt.length && <KameraKnopf kamera={kamera} />}{!vormerken && !!anleitungen.length && <Knopf symbol="buch" onClick={() => setLesenAnl(true)}>{anleitungen.length === 1 ? 'Anleitung' : 'Anleitungen'}</Knopf>}{!vormerken && dorthin && <Knopf symbol="plan" onClick={() => setWeg(true)}>Wo ist das?</Knopf>}</div><div class={vormerken || !ungepackt.length ? 'spalten' : 'spalten drei'}><Karte><h2>{vormerken ? 'Das merkst du vor' : 'Einpacken und abhaken'}</h2><div class="liste">{vormerken ? zusammen(liste).map((l) => ({ l, g: l[0]! })).map(({ l, g }) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} rechts={<b>{stueck(summe(l))}</b>} />)
        : eintraege.map((e) => { const n = hat(e); return <Zeile key={e.k} symbol={e.ding ? symbolVon(e.ding) : e.dosen ? 'farbe' : 'box'} foto={foto((e.ding ?? e.box)?.foto)} farbe={e.ding?.hex} titel={e.titel} text={e.text} rechts={<b>{n && n < e.soll ? `${n} von ${e.soll}${e.dosen ? ' Farben' : ''}` : stueck(e.stueck)}</b>} haken={n >= e.soll} onClick={() => { setFehler(''); setMeldung(''); abhaken(e, n >= e.soll ? 0 : e.soll); }} aktiv={e === ungepackt[0]} />; })}</div></Karte>
        {!vormerken && !!ungepackt.length && <Platzkarte holen lager={lage.lager} noch={ungepackt.length} erledigt={() => { setFehler(''); setMeldung(''); abhaken(ungepackt[0]!, ungepackt[0]!.soll); }}
          jetzt={ungepackt[0] && { titel: `${ungepackt[0].stueck > 1 && !ungepackt[0].box ? `${ungepackt[0].stueck} × ` : ''}${ungepackt[0].titel}`, text: ungepackt[0].wo, plaetze: ungepackt[0].plaetze, symbol: ungepackt[0].ding && !ungepackt[0].ding.box ? symbolVon(ungepackt[0].ding) : 'box', farbe: ungepackt[0].ding?.hex }} />}
        <Karte><h2>Angaben</h2><Steckbrief zeilen={vormerken ? [['Wer', name], ['Von', schoen(von)], ['Bis', schoen(bis)]] : [['Wer', name], ['Zurück am', bis ? schoen(bis) : 'weißt du noch nicht']]} />
          {unterschreiben ? <><div class="reihe eng"><h2 class="dehnen">Deine Unterschrift</h2><Knopf art="still" onClick={() => setLesen(true)}>Was steht drin?</Knopf></div><Unterschrift striche={striche} setzen={(s) => { setFehler(''); setStriche(s); }} /><div class="reihe eng"><Knopf art="still" aus={!striche.length} onClick={() => setStriche([])}>Neu schreiben</Knopf><span class="dehnen" /><Knopf art="still" onClick={() => { setFehler(''); setStriche([]); setAufPapier(true); }}>Lieber auf Papier</Knopf></div></> : amTablet ? <><Hinweis>Nach dem Abschließen wird der Leihvertrag gedruckt. Unterschreib ihn und gib ihn dem Team.</Hinweis><Knopf onClick={() => setAufPapier(false)}>Doch hier unterschreiben</Knopf></> : <Hinweis>{vormerken ? 'Beim Abholen leihst du es ganz normal aus.' : 'Schau kurz nach, ob alles heil ist.'}</Hinweis>}</Karte></div></>}
      {trotzdem && <Rueckfrage titel="Hast du alles eingepackt?" text={`Noch nicht abgehakt: ${ungepackt.slice(0, 4).map((e) => e.titel).join(', ')}${ungepackt.length > 4 ? ` und ${ungepackt.length - 4} mehr` : ''}.`} ok="Ja, vollständig" nein="Weiter einpacken" zu={() => setTrotzdem(false)} ja={() => void abschliessen(true)} />}
      {lesen && <Fenster titel="Das unterschreibst du" fuss={<Knopf art="tat" onClick={() => setLesen(false)}>Schließen</Knopf>}><p class="absatz">{vertrag.bedingungen}</p></Fenster>}
      {bild && <Fenster titel={bild.titel} fuss={<Knopf art="tat" onClick={() => setBild(null)}>Schließen</Knopf>}><div class="grossbild ganz"><Bild symbol="teil" foto={bild.foto} /></div></Fenster>}
      {lesenAnl && <AnleitungenFenster lage={lage} sitzung={sitzung} liste={anleitungen} zu={() => setLesenAnl(false)} />}
      {packen === 'pin' && <PinFenster zu={() => setPacken(null)} offen={() => setPacken('name')} gesperrt={() => { setPacken(null); setFehler('Das hat zu lange gedauert. Gebt die PIN bitte noch einmal ein.'); }} />}
      {packen === 'name' && <PacklisteMerken eintraege={alsPackliste} was={zusammen(liste).map((l) => `${summe(l)} × ${l[0]!.name}`)} vergeben={packlisten.map((p) => p.name)} zu={(t) => { pinSperren(); setPacken(null); if (t) { setFehler(''); setMeldung(t); } }} />}
      {weg && dorthin && <Wegweiser weg={dorthin} zu={() => setWeg(false)} />}
      {verwerfen && <Rueckfrage titel={vormerken ? 'Vormerkung verwerfen?' : 'Ausleihe verwerfen?'} text="Es wurde noch nichts gespeichert. Deine Auswahl geht verloren." ok="Verwerfen" nein={vormerken ? 'Weiter vormerken' : 'Weiter ausleihen'} gefahr zu={() => setVerwerfen(false)} ja={zurStartseite} />}
    </Seite>
  );
}
/** Der Name steht für alle lesbar am Tablet. Deshalb legt nur das Team Packlisten an */
function PacklisteMerken({ eintraege, was, vergeben, zu }: { eintraege: Verweis[]; was: string[]; vergeben: string[]; zu: (gemerkt?: string) => void }) {
  const [name, setName] = useState(''); const [text, setText] = useState(''); const [fehler, setFehler] = useState(''); const [laeuft, setLaeuft] = useState(false); const [offen, setOffen] = useState<Auftrag | null>(null);
  const los = async () => {
    const n = name.trim(); if (!n) return setFehler('Gebt der Packliste bitte einen Namen.');
    if (vergeben.some((x) => x.trim().toLowerCase() === n.toLowerCase())) return setFehler(`Die Packliste „${n}“ gibt es schon. Nehmt bitte einen anderen Namen.`);
    setLaeuft(true); setFehler(''); let a = offen;
    try { a ??= await auftragBauen('POST eintraege', () => Promise.resolve({ art: 'packliste', inhalt: { name: n, beschreibung: text.trim() || null, eintraege } })); await auftragSenden(a, 8000, [500]); void nachladen(); zu(`Die Packliste „${n}“ ist gemerkt.`); }
    catch (e) { setOffen(e instanceof KeineVerbindung ? a : null); setFehler(e instanceof KeineVerbindung ? 'Keine Antwort vom Server. Versucht es bitte noch einmal, sie wird nur einmal angelegt.' : (e as Error).message); setLaeuft(false); }
  };
  const anders = (tun: (x: string) => void) => (x: string) => { setOffen(null); setFehler(''); tun(x); };
  return <Fenster titel="Als Packliste merken" fuss={<><Knopf aus={laeuft} onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={laeuft} onClick={() => void los()}>Packliste speichern</Knopf></>}><div class="felder">{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
    <Feld name="Name der Packliste" platzhalter="z. B. Sommerfest" wert={name} setzen={anders(setName)} /><Feld name="Wofür ist sie?" platzhalter="muss nicht sein" wert={text} setzen={anders(setText)} /><p class="leise">Dabei: {was.slice(0, 5).join(', ')}{was.length > 5 && ` und ${was.length - 5} mehr`}. Beim nächsten Mal reicht ein Tipp.</p></div></Fenster>;
}
/** Kalendertermin für den Rückgabetag, ohne Namen */
export function termin(bis: string, positionen: { name: string; menge: number }[]): string {
  const ics = (t: string) => t.replace(/\\/g, '\\\\').replace(/[;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
  let was = positionen.map((p) => `${p.menge}x ${p.name}`).join(', '); if (was.length > 160) was = `${was.slice(0, 157)}…`;
  return ['BEGIN:VEVENT', `SUMMARY:${ics(`${THEMA.kurz}: Ausgeliehenes zurückgeben`)}`, `DTSTART;VALUE=DATE:${bis.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${tag(1, new Date(`${bis}T12:00:00`)).replace(/-/g, '')}`, `DESCRIPTION:${ics(was)}`, 'END:VEVENT'].join('\n');
}
