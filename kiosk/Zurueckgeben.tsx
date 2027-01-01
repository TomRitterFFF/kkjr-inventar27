/* Zurückgeben, auch mehrere Ausleihen auf einmal. Die Liste zeigt nur Gegenstände und Datum. Namen erscheinen erst nach dem Scannen oder ab zwei Buchstaben */
import { farbSchluessel, gleiche, istDose } from '../kern/farben.ts';
import { useEffect, useState } from 'preact/hooks';
import { auffrischen, dingeVon, faecherVon, mitZusatz, nachladen, nameVonFund, orteText, woLiegt, type Ausleihe, type Fund, type Gegenstand, type Position } from '../abgleich/bestand.ts';
import { dochNicht, gleichMelden } from '../geraet/signal.ts';
import { auftragBauen, auftragSenden, pinSperren } from '../abgleich/server.ts';
import { VERTRAG, vertragLesen } from '../abgleich/vertrag.ts';
import { Platzkarte } from '../bausteine/Platzkarte.tsx';
import { wegZu, Wegweiser } from '../bausteine/Raumbild.tsx';
import { buchen, uhrzeit } from '../abgleich/warteschlange.ts';
import { Handgriff, Chip, Feld, Fenster, Geschafft, Hinweis, Karte, Kennzeichen, Knopf, Leer, Rueckfrage, Schritte, Seite, Zaehler, Zeile } from '../bausteine/index.tsx';
import { fachVon, platzText, rueckgabe, type OffenePosition } from '../kern/regeln.ts';
import { verschliessen } from '../kern/schluessel.ts';
import { anleitungenZu, pruefpunkte } from './Anleitungen.tsx';
import { FertigKnopf, foto, KameraKnopf, kurz, NOCH_NICHT, Notbetrieb, stueck, symbolVon, tag, unbekannt, useFehlteSchon, useNamen, useScan, useWeggehen, type KioskAngaben } from './gemeinsam.tsx';
import { PinFenster } from './Team.tsx';

const offenVon = (p: Position) => p.menge - p.menge_zurueck;
export const enthaelt = (a: Ausleihe, ids: Set<number>) => a.positionen.some((p) => p.gegenstand && ids.has(p.gegenstand) && offenVon(p) > 0);

/** Eine Position, die noch offen ist. k bleibt gleich, auch wenn die Ausleihe währenddessen erst beim Server ankommt */
interface Offen { k: string; a: Ausleihe; p: Position; n: number; g?: Gegenstand; dose: boolean }
interface Problem { kaputt?: string; fehlt?: string }
/** Eine Station beim Wegräumen: eine ganze Box, die Spraydosen einer Box oder Ebene, eine Farbe in ihrem Fach oder ein Gegenstand */
interface Station { k: string; box?: number; ding?: Gegenstand; titel: string; text: string; /** wohin damit */ wo: string; menge: string; /** Jeder davon ist richtig */ plaetze: string[]; ids: Set<number> }
const BITTEN: [string, string][] = [['auffuellen', 'Bitte auffüllen'], ['reinigen', 'Bitte reinigen'], ['neu', 'Neues Teil nötig'], ['sonst', 'Etwas anderes']];
const umschalten = <T,>(s: Set<T>, x: T): Set<T> => { const y = new Set(s); if (!y.delete(x)) y.add(x); return y; };

export function Zurueckgeben({ sitzung, lage, zurStartseite, kamera, anfang }: KioskAngaben & { anfang?: Fund }) {
  const namen = useNamen(lage.ausleihen, sitzung); const fehlteSchon = useFehlteSchon(lage.ausleihen, sitzung);
  const [schritt, setSchritt] = useState(1);
  const [suche, setSuche] = useState('');
  const [gescannte, setGescannte] = useState<Set<number> | null>(null); // Gegenstände hinter dem gescannten Code
  const [auftraege, setAuftraege] = useState<string[]>([]);
  const [zurueck, setZurueck] = useState<Record<string, number>>({});
  const [leer, setLeer] = useState(new Set<string>()); // Verbrauchsmaterial, von dem nichts übrig ist
  const [dosenDa, setDosenDa] = useState(new Set<string>()); const [leereDosen, setLeereDosen] = useState<Record<string, number>>({}); // Dosen zählt niemand: Alle gelten als zurück, außer den leeren
  const [dosenZaehlen, setDosenZaehlen] = useState<string | null>(null);
  const [probleme, setProbleme] = useState<Record<string, Problem>>({}); const [melden, setMelden] = useState<Offen | null>(null);
  const [bitten, setBitten] = useState(new Set<string>()); const [text, setText] = useState('');
  const [auch, setAuch] = useState<{ was: string; ids: Set<number>; liste: Ausleihe[] } | null>(null); // gehört zu einer anderen Ausleihe
  const [geprueft, setGeprueft] = useState(new Set<string>());
  const [weggelegt, setWeggelegt] = useState(new Set<string>()); const [aktuell, setAktuell] = useState<string | null>(null); const [dazu, setDazu] = useState<string[]>([]); // davor gescannt und für denselben Platz
  const [falsch, setFalsch] = useState<{ k: string; platz: string } | null>(null); const [pinFuer, setPinFuer] = useState<{ k: string; platz: string } | null>(null);
  const [fehler, zeigeFehler] = useState(''); const setFehler = (t: string) => { zeigeFehler(t); return false as const; }; const [meldung, setMeldung] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [weg, setWeg] = useState(false);
  const [verwerfen, setVerwerfen] = useState(false);
  const [fertig, setFertig] = useState<{ gebucht: boolean; stueck: number; rest: number; gemeldet: boolean } | null>(null);
  const ruhig = () => { setFehler(''); setMeldung(''); setFalsch(null); };

  const alsOffen = (a: Ausleihe): Offen[] => a.positionen.map((p, i) => { const g = lage.gegenstaende.find((x) => x.id === p.gegenstand); return { k: `${a.auftrag}:${i}`, a, p, n: offenVon(p), g, dose: g?.art === 'spray' && g.verbrauch }; }).filter((o) => o.n > 0);
  const ausleihen = auftraege.map((x) => lage.ausleihen.find((a) => a.auftrag === x)).filter((a) => !!a); const offene = ausleihen.flatMap(alsOffen);
  /** Wie viel kommt zurück, wie viel ist aufgebraucht? */
  const gezaehlt = (o: Offen): { menge: number; verbraucht: number } => {
    if (o.dose) { const n = Math.min(o.n, leereDosen[o.k] ?? 0); return dosenDa.has(o.a.auftrag) ? { menge: o.n - n, verbraucht: n } : { menge: 0, verbraucht: 0 }; }
    const menge = Math.min(o.n, zurueck[o.k] ?? 0); return { menge, verbraucht: !menge && leer.has(o.k) ? o.n : 0 };
  };
  const dabei = offene.filter((o) => { const z = gezaehlt(o); return z.menge + z.verbraucht > 0; });
  const gesamt = dabei.reduce((n, o) => n + gezaehlt(o).menge, 0);
  /** Dieselbe Rechnung wie auf dem Server: Was gilt als aufgebraucht, was bleibt ausgeliehen? */
  const abrechnung = () => {
    const nr = new Map(offene.map((o, i) => [o.k, i + 1]));
    const r = rueckgabe(dabei.map((o) => ({ position: nr.get(o.k), ...gezaehlt(o) })), new Map(offene.map((o): [number, OffenePosition] => [nr.get(o.k)!, { vorgang: auftraege.indexOf(o.a.auftrag), name: o.p.name, menge: o.n, menge_zurueck: 0, verbrauch: o.g?.verbrauch, box: o.g?.box }])));
    const auf = (o: Offen) => r.verbraucht.get(nr.get(o.k)!) ?? 0;
    return { rest: offene.reduce((n, o) => n + o.n - (r.mengen.get(nr.get(o.k)!) ?? 0) - auf(o), 0), verbraucht: offene.filter(auf).map((o) => `${auf(o)} × ${o.p.name}`) };
  };

  const setzen = (o: Offen, n: number) => { ruhig(); setZurueck((z) => ({ ...z, [o.k]: n })); setLeer((l) => new Set([...l].filter((k) => k !== o.k))); };
  const oeffnen = (x: Ausleihe, ids?: Set<number>, ganz = (ids?.size ?? 0) > 1) => {
    setAuftraege((l) => (l.includes(x.auftrag) ? l : dabei.length ? [...l, x.auftrag] : [x.auftrag])); // vertippt und noch nichts gezählt: die neue Ausleihe ersetzt die alte
    setSchritt(2); ruhig(); setGescannte(null); setSuche(''); setAuch(null);
    if (ids) dazuzaehlen(alsOffen(x).filter((o) => o.p.gegenstand && ids.has(o.p.gegenstand)), ganz);
  };
  const dazuzaehlen = (l: Offen[], alles: boolean) => {
    if (l.some((o) => o.dose)) setDosenDa((d) => new Set([...d, ...l.filter((o) => o.dose).map((o) => o.a.auftrag)]));
    setZurueck((z) => ({ ...z, ...Object.fromEntries(l.filter((o) => !o.dose).map((o) => [o.k, alles ? o.n : Math.min(o.n, (z[o.k] ?? 0) + 1)])) }));
    setLeer((s) => new Set([...s].filter((k) => !l.some((o) => o.k === k))));
  };
  const doseLeer = (g: Gegenstand): boolean => { // Dieselbe Farbe aus einer anderen Box zählt genauso
    const o = offene.filter((x) => x.dose && farbSchluessel(x.g!) === farbSchluessel(g)).sort((x, y) => Number(y.g!.id === g.id) - Number(x.g!.id === g.id)).find((x) => (leereDosen[x.k] ?? 0) < x.n);
    if (!o) return false;
    setDosenDa((d) => new Set([...d, o.a.auftrag])); setLeereDosen((l) => ({ ...l, [o.k]: (l[o.k] ?? 0) + 1 })); setMeldung(`„${o.p.name}“ ist leer, das ist gezählt.`); return true;
  };

  // ---------- Wegräumen ----------
  const [ablage, setAblage] = useState(VERTRAG.ruecklaeufer); useEffect(() => { void vertragLesen(lage.vertrag, sitzung.schluessel).then((x) => setAblage(x.ruecklaeufer), () => undefined); }, [lage.vertrag]);
  const boxWeg = (id: number) => lage.ausleihen.some((a) => !auftraege.includes(a.auftrag) && a.boxen?.includes(id));
  const stationen = (): Station[] => {
    const m = new Map<string, { box?: number; ganz?: boolean; l: Offen[] }>();
    for (const o of dabei.filter((x) => gezaehlt(x).menge)) {
      const box = o.g?.box ?? undefined; const ganz = !!box && !!o.a.boxen?.includes(box); const k = ganz ? `b${box}` : o.dose && !fachVon(o.g?.platz) ? `d${box ?? o.g?.platz ?? ''}` : `g${o.p.gegenstand ?? o.k}`;
      const da = m.get(k); if (da) da.l.push(o); else m.set(k, { box, ganz, l: [o] });
    }
    return [...m].map(([k, { box, ganz, l }]): Station => {
      const g = l[0]!.g; const n = l.reduce((x, o) => x + gezaehlt(o).menge, 0); const name = box ? lage.boxen.get(box)?.name ?? 'Box' : ''; const verliehen = !!box && !ganz && boxWeg(box); const dosen = k.startsWith('d');
      const wo = !g ? 'Leg es bitte zum Team' : verliehen ? `Die Box „${name}“ ist gerade verliehen. Leg es bitte ${ablage ? `hierhin: ${ablage}` : 'zum Team'}` : mitZusatz(orteText(faecherVon(g, lage), lage), g, lage);
      return { k, box, ding: ganz || dosen ? undefined : g, titel: ganz ? name : dosen ? 'Spraydosen' : l[0]!.p.name, text: ganz ? `Ganze Box · ${wo}` : [!verliehen && name, wo].filter(Boolean).join(' · '), wo: !ganz && !verliehen && name ? `In die Box „${name}“ · ${wo}` : wo, menge: stueck(n), plaetze: verliehen || !g ? [] : faecherVon(g, lage), ids: new Set(l.map((o) => o.p.gegenstand!)) };
    }).sort((x, y) => (x.plaetze[0] ?? 'zz').localeCompare(y.plaetze[0] ?? 'zz', 'de', { numeric: true }));
  };
  const raeumen = (f: NonNullable<Fund>) => {
    const alle = stationen(); const jetzt = alle.find((s) => s.k === aktuell); ruhig(); const erledigt = (l: Station[], sagt: string) => { setWeggelegt((w) => new Set([...w, ...l.map((s) => s.k)])); setAktuell(null); setMeldung(sagt); };
    if (f.art === 'platz') {
      const hier = platzText(f.platz, lage.lager) ?? 'Dieser Platz';
      if (!jetzt) { const l = alle.filter((s) => s.plaetze.includes(f.platz) && !weggelegt.has(s.k)); return l.length ? setMeldung(`Auf „${hier}“ gehört: ${l.map((s) => s.titel).join(', ')}.`) : setFehler('Hierhin gehört nichts aus deiner Rückgabe. Scanne zuerst, was du wegräumst.'); }
      return jetzt.plaetze.includes(f.platz) ? (() => { const l = [...alle.filter((s) => dazu.includes(s.k) && s.k !== jetzt.k && s.plaetze.includes(f.platz)), jetzt]; erledigt(l, l.length > 1 ? `Richtig! Hier stehen jetzt: ${l.map((s) => s.titel).join(', ')}.` : `Richtig! „${jetzt.titel}“ liegt an seinem Platz.`); })() : (setFalsch({ k: jetzt.k, platz: f.platz }), false as const);
    }
    if (f.art === 'packliste') return setFehler('Scanne bitte den Code auf der Box, dem Gegenstand oder am Platz.');
    if (f.art === 'box') { const hinein = alle.filter((s) => s.k !== `b${f.box.id}` && s.box === f.box.id && !boxWeg(f.box.id)); if (hinein.length && !alle.some((s) => s.k === `b${f.box.id}`)) return erledigt(hinein, `Richtig! In „${f.box.name}“ gehört: ${hinein.map((s) => s.titel).join(', ')}.`); }
    const s = alle.find((x) => (f.art === 'box' ? x.k === `b${f.box.id}` : x.ids.has(f.gegenstand.id))) ?? (f.art === 'gegenstand' ? alle.find((x) => gleiche(f.gegenstand, lage.gegenstaende).some((g) => x.ids.has(g.id))) : undefined); // dieselbe Farbe aus einem anderen Fach
    if (!s) return setFehler(`„${f.art === 'box' ? f.box.name : f.gegenstand.name}“ ist nicht in deiner Rückgabe. Tippe auf „Zurück“, wenn es dazugehört.`);
    setDazu(jetzt?.plaetze.some((p) => s.plaetze.includes(p)) ? [...new Set([...dazu, jetzt.k])] : []); setAktuell(s.k); setMeldung(s.plaetze.length || s.ding && !s.box ? `Jetzt „${s.titel}“ wegräumen und den Code am Platz scannen.` : `Für „${s.titel}“ gibt es keinen Platz zum Scannen. ${s.text}.`);
  };
  const platzMerken = async ({ k, platz }: { k: string; platz: string }) => {
    setPinFuer(null); setLaeuft(true); const s = stationen().find((x) => x.k === k);
    try {
      if (!s) return; const auchHier = !!s.ding && istDose(s.ding) && !!fachVon(s.ding.platz) && !!fachVon(platz); // eine Farbe darf in mehreren Fächern stehen
      await auftragSenden(await auftragBauen('POST umraeumen', () => Promise.resolve({ platz, ...(auchHier ? { wie: 'dazu' } : {}), ...(s.ding ? { gegenstaende: [s.ding.id] } : { boxen: [s.box] }) })));
      await nachladen(); setFalsch(null); setAktuell(null); setWeggelegt((w) => new Set([...w, k])); setMeldung(`Gemerkt: „${s.titel}“ liegt ab jetzt ${auchHier ? 'auch ' : ''}auf „${platzText(platz, lage.lager)}“.`);
    } catch (e) { setFehler((e as Error).message); } finally { pinSperren(); setLaeuft(false); }
  };

  // ---------- Scannen ----------
  const [sucht, setSucht] = useState(false); const [erneut, setErneut] = useState<{ f: Fund; code: string } | null>(null);
  const scan = (f: Fund, code = '', nachgesehen = false) => {
    if (laeuft || sucht && !nachgesehen || fertig || melden || auch || pinFuer) return null;
    if (!f) return setFehler(unbekannt(code));
    if (schritt === 3) return raeumen(f);
    if (f.art === 'platz') return setFehler('Das ist der Code eines Platzes. Scanne bitte den Code auf der Box oder dem Gegenstand.');
    const ganz = f.art !== 'gegenstand'; const ids = new Set(ganz ? dingeVon(f, lage).map((g) => g.id) : lage.ausleihen.some((x) => enthaelt(x, new Set([f.gegenstand.id]))) ? [f.gegenstand.id] : gleiche(f.gegenstand, lage.gegenstaende).map((g) => g.id)); // Dosen: Dieselbe Farbe aus einer anderen Box zählt genauso
    const was = nameVonFund(f); ruhig();
    if (schritt === 2 && f.art === 'gegenstand' && offene.some((o) => o.dose) && f.gegenstand.art === 'spray') {
      if (!doseLeer(f.gegenstand)) return setFehler(offene.some((o) => o.dose && o.p.gegenstand === f.gegenstand.id) ? `Mehr Dosen von „${was}“ gehören nicht zu dieser Rückgabe.` : `„${was}“ gehört nicht zu dieser Rückgabe. Stell die Dose bitte zum Team.`);
      return;
    }
    if (schritt === 2 && ausleihen.length) {
      const o = offene.filter((x) => x.p.gegenstand && ids.has(x.p.gegenstand)); const noch = o.find((x) => gezaehlt(x).menge < x.n);
      if (o.length && (ganz || noch)) return dazuzaehlen(ganz ? o : [noch!], ganz);
    }
    let treffer = lage.ausleihen.filter((x) => !(schritt === 2 && auftraege.includes(x.auftrag)) && enthaelt(x, ids));
    if (f.art === 'box' && treffer.some((x) => x.boxen?.includes(f.box.id))) treffer = treffer.filter((x) => x.boxen?.includes(f.box.id)); // Einzelteile derselben Box bei anderen bleiben unberührt
    if (schritt === 2 && ausleihen.length) {
      if (treffer.length) return setAuch({ was, ids, liste: treffer });
      return setFehler(offene.some((x) => x.p.gegenstand && ids.has(x.p.gegenstand)) ? `Mehr von „${was}“ ist nicht ausgeliehen.` : `„${was}“ ist laut Liste gar nicht ausgeliehen.`);
    }
    if (!treffer.length && !nachgesehen) { setSucht(true); void nachladen().then(() => { setSucht(false); setErneut({ f, code }); }); return null; } // vielleicht gerade erst an einem anderen Tablet ausgeliehen
    if (!treffer.length) return setFehler(f.art === 'packliste' ? `Von „${was}“ ist laut Liste gar nichts ausgeliehen.` : `„${was}“ ist laut Liste gar nicht ausgeliehen. Leg es bitte hierhin: ${woLiegt(f.art === 'box' ? { box: f.box.id, platz: null } : f.gegenstand, lage)}.`);
    if (treffer.length === 1) return oeffnen(treffer[0]!, ids, ganz || ids.size > 1);
    setSuche(''); setGescannte(ids);
  };
  useScan(scan, true);
  useEffect(() => { if (fertig) kamera?.(false); }, [!!fertig]);
  useEffect(() => { if (anfang && scan(anfang) === false) dochNicht(); }, []);
  useEffect(() => { if (erneut) gleichMelden(scan(erneut.f, erneut.code, true) !== false); }, [erneut]);

  const gemeldete = dabei.concat(offene.filter((o) => !dabei.includes(o))).filter((o) => probleme[o.k]);
  const meldetext = () => [...gemeldete.flatMap((o) => { const x = probleme[o.k]!; return [x.kaputt !== undefined && `${o.p.name}: kaputt – ${x.kaputt}`, x.fehlt !== undefined && `${o.p.name}: fehlt – ${x.fehlt}`]; }), ...BITTEN.filter(([b]) => bitten.has(b)).map(([b, t]) => (b === 'sonst' ? text.trim() : t))].filter(Boolean).join('\n');
  const weiter = () => {
    ruhig();
    if (bitten.has('sonst') && text.trim().length < 3) return setFehler('Schreib bitte kurz dazu, was das Team wissen soll.');
    setSchritt(3);
  };
  const abschliessen = async () => {
    setLaeuft(true); ruhig(); const zeit = uhrzeit(); const t = meldetext(); const { rest } = abrechnung();
    const wer = [...new Set(ausleihen.map((a) => namen.get(a.auftrag)).filter(Boolean))].join(', ');
    try {
      const auf = await auftragBauen('POST rueckgaben', async (nr) => ({
        zeit, positionen: dabei.map((o) => ({ ...(o.p.id < 0 ? { ausleihe: o.a.auftrag, gegenstand: o.p.gegenstand } : { position: o.p.id }), ...gezaehlt(o) })),
        ...(t ? { gemeldet: gemeldete.filter((o) => o.p.gegenstand).map((o) => ({ gegenstand: o.p.gegenstand, kaputt: probleme[o.k]!.kaputt !== undefined, fehlt: probleme[o.k]!.fehlt !== undefined })), bitten: [...bitten], geheim: await verschliessen({ name: wer, meldung_details: t }, sitzung.schluessel!.schloss, nr) } : {}),
      }));
      const { gebucht } = await buchen(auf, zeit, { art: 'rueckgabe', positionen: dabei.map((o) => ({ position: o.p.id, ausleihe: o.a.auftrag, gegenstand: o.p.gegenstand, ...gezaehlt(o) })) }, lage.verbindung !== 'da');
      setText(''); setProbleme({}); setFertig({ gebucht, stueck: gesamt, rest, gemeldet: !!t }); void nachladen();
    } catch (e) { setFehler((e as Error).message); setSchritt(2); void auffrischen(); }
    setLaeuft(false);
  };
  useWeggehen(schritt === 3 && !fertig && !laeuft && dabei.length ? () => { setPinFuer(null); setWeg(false); setVerwerfen(false); void abschliessen(); } : null); // Wer schon wegräumt und geht, hat alles angegeben

  if (fertig) return <Seite hilfe={null} bereich="zurueck" mitte={<Schritte aktiv={4} />}><Geschafft titel="Danke!" text={`${fertig.stueck ? `${stueck(fertig.stueck)} zurückgegeben.` : 'Alles ist aufgebraucht, das ist vermerkt.'}${fertig.rest ? ` ${stueck(fertig.rest)} ${fertig.rest === 1 ? 'ist' : 'sind'} noch ausgeliehen.` : fertig.stueck ? ' Damit ist alles wieder da.' : ''}`}>
    {fertig.gemeldet && <Hinweis art="gut">Das Team weiß Bescheid und kümmert sich darum.</Hinweis>}{!fertig.gebucht && <Hinweis art="achtung">{NOCH_NICHT}</Hinweis>}<FertigKnopf zurStartseite={zurStartseite} /></Geschafft></Seite>;

  const t = suche.trim().toLowerCase();
  const codesVon = (id: number | null) => { const g = lage.gegenstaende.find((x) => x.id === id); const b = g?.box ? lage.boxen.get(g.box) : undefined; return [g?.code, b?.code, b?.name].filter((x): x is string => !!x).map((x) => x.toLowerCase()); }; // zerkratztes Etikett: Nummer abtippen
  const nachName = (x: Ausleihe) => t.length >= 2 && (namen.get(x.auftrag) ?? '').toLowerCase().split(/[\s–—-]+/).some((w) => w.startsWith(t.split(/\s+/)[0]!)) && (namen.get(x.auftrag) ?? '').toLowerCase().includes(t);
  const liste = [...lage.ausleihen].sort((x, y) => (x.rueckgabe_geplant ?? '9999').localeCompare(y.rueckgabe_geplant ?? '9999')).filter((x) => (gescannte ? enthaelt(x, gescannte) : !t || nachName(x) || x.positionen.some((p) => offenVon(p) > 0 && (p.name.toLowerCase().includes(t) || t.length > 2 && codesVon(p.gegenstand).some((c) => c.includes(t))))));
  const dinge = (x: Ausleihe) => { const l = alsOffen(x); const dosen = l.filter((o) => o.dose).reduce((n, o) => n + o.n, 0); const n = [...l.filter((o) => !o.dose).map((o) => o.p.name), ...(dosen ? [`${dosen} Spraydosen`] : [])]; return n.length > 3 ? `${n.slice(0, 3).join(', ')} und ${n.length - 3} mehr` : n.join(', '); };
  const mitName = (x: Ausleihe) => (namen.get(x.auftrag) ? `${namen.get(x.auftrag)}: ${dinge(x)}` : dinge(x));
  const pruefen = schritt === 3 ? pruefpunkte(anleitungenZu(lage, new Set(dabei.flatMap((o) => o.p.gegenstand ?? [])), new Set(dabei.flatMap((o) => (o.g?.box && o.a.boxen?.includes(o.g.box) ? o.g.box : []))))) : [];
  const raeum = schritt === 3 ? stationen() : []; const ab = schritt === 3 && dabei.length ? abrechnung() : { rest: 0, verbraucht: [] as string[] }; const dorthin = wegZu(lage.plan, lage.lager, raeum.flatMap((s) => s.plaetze.map((platz) => ({ platz, name: s.titel, hex: s.ding?.hex })))); const falschBei = falsch && raeum.find((s) => s.k === falsch.k);
  const offen = raeum.filter((s) => !weggelegt.has(s.k)); const dran = raeum.find((s) => s.k === aktuell) ?? offen[0]; // gescannt geht vor
  const wohin = <Platzkarte lager={lage.lager} noch={offen.length} fertig="Schließ die Rückgabe jetzt noch ab, erst dann gilt sie." erledigt={() => { ruhig(); setAktuell(null); setWeggelegt((w) => new Set([...w, dran!.k])); }}
    jetzt={dran && { titel: dran.titel, text: dran.wo, plaetze: dran.plaetze, symbol: dran.box ? 'box' : symbolVon(dran.ding ?? { art: null }), farbe: dran.ding?.hex }} />;
  const platzkarte = <Karte><div class="liste">{raeum.map((s) => <Zeile key={s.k} symbol={s.k.startsWith('b') ? 'box' : symbolVon(s.ding ?? { art: null })} foto={foto(s.ding ? s.ding.foto : s.box && s.k.startsWith('b') ? lage.boxen.get(s.box)?.foto : null)} farbe={s.ding?.hex} titel={s.titel} text={s.text} rechts={<b>{s.menge}</b>} aktiv={s === dran} haken={weggelegt.has(s.k)} onClick={() => { ruhig(); setWeggelegt((w) => umschalten(w, s.k)); }} />)}</div></Karte>;
  const fehlen = ausleihen.flatMap((a) => (a.nicht_dabei?.length ? a.nicht_dabei : fehlteSchon.get(a.auftrag) ?? [])).map((x) => `${x.menge} × ${x.name}`); const zaehlen = dosenZaehlen ? offene.filter((o) => o.dose && o.a.auftrag === dosenZaehlen) : [];
  const dosenZeile = (a: Ausleihe) => { const l = offene.filter((o) => o.dose && o.a === a); if (!l.length) return null; const n = l.reduce((x, o) => x + o.n, 0); const da = dosenDa.has(a.auftrag); const leere = l.reduce((x, o) => x + gezaehlt(o).verbraucht, 0);
    return <Zeile key={`dosen${a.auftrag}`} symbol="teil" titel={`${n} Spraydosen`} text={da ? `${leere} leer, ${n - leere} kommen zurück. Scanne nur die leeren` : 'Scanne nur die leeren Dosen, volle zählen von selbst mit'} rechts={<><Knopf onClick={() => { ruhig(); setDosenDa((d) => new Set([...d, a.auftrag])); setDosenZaehlen(a.auftrag); }}>Leere zählen</Knopf><Chip an={da} onClick={() => { ruhig(); setDosenDa((d) => umschalten(d, a.auftrag)); }}>Dabei</Chip></>} />; };
  return (
    <Seite hilfe={schritt === 1 ? 'zurueck' : schritt === 2 ? 'zurueckZaehlen' : 'wegraeumen'} bereich="zurueck" links={<Knopf symbol="x" aus={laeuft} onClick={() => (auftraege.length ? setVerwerfen(true) : zurStartseite())}>Abbrechen</Knopf>} mitte={<Schritte aktiv={schritt} />} fuss={schritt === 1 ? <><span /><span class="leise">Tippe deine Ausleihe an oder scanne einen Code</span>{ausleihen.length ? <Knopf art="haupt" symbolRechts="weiter" onClick={() => { ruhig(); setGescannte(null); setSchritt(2); }}>Weiter</Knopf> : <span />}</> : <>
      <Knopf symbol="zurueck" aus={laeuft} onClick={() => { ruhig(); setAktuell(null); setSchritt(schritt - 1); }}>Zurück</Knopf><span class="leise">{laeuft ? 'Wird gespeichert …' : schritt === 2 ? 'Noch mehr dabei? Einfach weiter scannen' : ''}</span>
      {schritt === 2 ? <Knopf art="haupt" symbolRechts="weiter" aus={!dabei.length} onClick={weiter}>Weiter</Knopf> : <Knopf art="haupt" symbol="ok" aus={laeuft} onClick={abschliessen}>Rückgabe abschließen</Knopf>}</>}>
      {fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : falschBei ? <Hinweis art="achtung" rechts={(falschBei.ding && !falschBei.box || falschBei.k.startsWith('b')) && lage.verbindung === 'da' && <Knopf aus={laeuft} onClick={() => setPinFuer(falsch)}>Neuen Platz merken</Knopf>}>{falschBei.plaetze.length ? `Das ist „${platzText(falsch!.platz, lage.lager)}“. „${falschBei.titel}“ gehört auf „${orteText(falschBei.plaetze, lage)}“.` : `Für „${falschBei.titel}“ ist noch kein Platz eingetragen.`} Neue Plätze merkt nur das Team.</Hinweis>
        : meldung ? <Hinweis art="gut">{meldung}</Hinweis> : sucht ? <Hinweis>Einen Moment, die App sieht nach …</Hinweis> : schritt === 1 && <Notbetrieb lage={lage} />}
      {schritt === 1 && <><div class="reihe"><h1 class="dehnen">{gescannte ? 'Wessen Rückgabe ist das?' : 'Was bringst du zurück?'}</h1><KameraKnopf kamera={kamera} /></div>{!gescannte && !!liste.length && !suche && <Handgriff bild="scannen">Scanne etwas, das du zurückbringst. Oder tippe deine Ausleihe an.</Handgriff>}
        <div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Dein Name, der Gegenstand oder die Nummer auf dem Etikett" wert={suche} setzen={(x) => { setGescannte(null); setSuche(x); }} />{gescannte && <Knopf onClick={() => setGescannte(null)}>Alle zeigen</Knopf>}</div>
        {liste.length ? <div class="liste">{liste.map((x) => <Zeile key={x.auftrag} symbol="hoch" aktiv={auftraege.includes(x.auftrag)} titel={gescannte || nachName(x) ? mitName(x) : dinge(x)} text={`ausgeliehen am ${kurz(x.datum)}${x.id < 0 ? ' · noch nicht übertragen' : ''}${auftraege.includes(x.auftrag) ? ' · schon ausgewählt' : ''}`} onClick={() => oeffnen(x, gescannte ?? undefined)}
          rechts={x.rueckgabe_geplant && <Kennzeichen art={x.rueckgabe_geplant < tag(0) ? 'gefahr' : undefined}>{x.rueckgabe_geplant < tag(0) ? 'war fällig am' : 'bis'} {kurz(x.rueckgabe_geplant)}</Kennzeichen>} />)}</div>
          : <Leer symbol="ok" titel={lage.verbindung === 'laedt' && !lage.zuletzt ? 'Einen Moment …' : t ? 'Dazu passt nichts' : 'Gerade ist nichts ausgeliehen'}><p>{t ? 'Versuch es mit einem anderen Wort oder scanne den Code.' : 'Alles ist da, wo es hingehört.'}</p></Leer>}</>}
      {schritt === 2 && <div class="spalten"><Karte><div class="reihe"><h1 class="dehnen">Was ist dabei?</h1><KameraKnopf kamera={kamera} /><Knopf symbol="ok" onClick={() => { ruhig(); setZurueck(Object.fromEntries(offene.filter((o) => !o.dose && !leer.has(o.k)).map((o) => [o.k, o.n]))); setDosenDa(new Set(auftraege)); }}>Alles dabei</Knopf></div>
        <div class="liste">{ausleihen.map((a) => <>{ausleihen.length > 1 && <div class="reihe" key={a.auftrag}><b class="dehnen">Ausgeliehen am {kurz(a.datum)}</b><Knopf onClick={() => { ruhig(); setAuftraege((l) => l.filter((x) => x !== a.auftrag)); }}>Weglassen</Knopf></div>}{dosenZeile(a)}
          {offene.filter((o) => o.a === a && !o.dose).map((o) => { const { g, p, k } = o; const x = probleme[k]; const n = gezaehlt(o).menge; return <Zeile key={k} symbol={symbolVon(g ?? { art: null })} foto={foto(g?.foto)} farbe={g?.hex} titel={p.name}
            text={x ? [x.kaputt !== undefined && 'kaputt', x.fehlt !== undefined && 'etwas fehlt'].filter(Boolean).join(', ') + ' – ist notiert' : g?.verbrauch ? `${o.n} mitgenommen. Was leer ist, zählst du nicht mit` : `${stueck(o.n)} ausgeliehen`}
            rechts={<>{g?.verbrauch ? !n && <Chip an={leer.has(k)} onClick={() => { ruhig(); setLeer((l) => umschalten(l, k)); }}>Alles leer</Chip> : <Knopf name={`${p.name}: etwas melden`} onClick={() => { ruhig(); setMelden(o); }}>{x ? 'Ändern' : 'Melden'}</Knopf>}<Zaehler was={p.name} wert={n} bis={o.n} setzen={(m) => setzen(o, m)} /></>} />; })}</>)}</div></Karte>
        <Karte><h2>Ist etwas kaputt oder fehlt etwas?</h2><p class="leise">Tippe beim Gegenstand auf „Melden“. Niemand ist dir böse, so kann das Team es reparieren.</p>{!!fehlen.length && <Hinweis>Darf in der Box fehlen, das musst du nicht suchen: {fehlen.join(', ')}</Hinweis>}
          <h2>Noch etwas fürs Team?</h2><div class="umbruch">{BITTEN.map(([b, x]) => <Chip key={b} an={bitten.has(b)} onClick={() => { ruhig(); setBitten((s) => umschalten(s, b)); }}>{x}</Chip>)}</div>
          {bitten.has('sonst') && <Feld gross mehrzeilig name="Was soll das Team wissen?" wert={text} setzen={(x) => { setFehler(''); setText(x); }} />}</Karte></div>}
      {schritt === 3 && <><div class="reihe"><h1 class="dehnen">{raeum.length ? 'Bring alles an seinen Platz' : 'Stimmt das so?'}</h1>{!!raeum.length && <KameraKnopf kamera={kamera} />}{dorthin && <Knopf symbol="plan" onClick={() => setWeg(true)}>Wo ist das?</Knopf>}</div>{!!raeum.length && <><p>Tippe an, was du weggeräumt hast. Oder scanne erst die Sache und dann den Code am Platz.</p>{pruefen.length ? <div class="spalten drei">{platzkarte}{wohin}<Karte><h2>Kurz prüfen</h2><div class="umbruch">{pruefen.map((x) => <Chip key={x} an={geprueft.has(x)} onClick={() => { ruhig(); setGeprueft((s) => umschalten(s, x)); }}>{x}</Chip>)}</div></Karte></div> : <div class="spalten">{platzkarte}{wohin}</div>}</>}
        {!!ab.verbraucht.length && <Hinweis>Aufgebraucht: {ab.verbraucht.length > 4 ? `${ab.verbraucht.slice(0, 4).join(', ')} und ${ab.verbraucht.length - 4} mehr` : ab.verbraucht.join(', ')}</Hinweis>}
        {!!meldetext() && <Hinweis art="achtung">Fürs Team: {meldetext().split('\n').slice(0, 2).join(' · ')}{meldetext().split('\n').length > 2 && ` und ${meldetext().split('\n').length - 2} mehr`}</Hinweis>}{!!ab.rest && <Hinweis>{stueck(ab.rest)} {ab.rest === 1 ? 'fehlt' : 'fehlen'} noch und {ab.rest === 1 ? 'bleibt' : 'bleiben'} auf deinen Namen ausgeliehen.</Hinweis>}</>}
      {melden && <Melden o={melden} alt={probleme[melden.k]} zu={() => setMelden(null)} merken={(x) => { setProbleme(({ [melden.k]: _, ...rest }) => (x ? { ...rest, [melden.k]: x } : rest)); setMelden(null); }} />}
      {!!zaehlen.length && <Fenster titel="Welche Dosen sind leer?" fuss={<Knopf art="tat" onClick={() => setDosenZaehlen(null)}>Fertig gezählt</Knopf>}><p>Am schnellsten scannst du jede leere Dose einmal. Alle anderen gelten als zurückgebracht.</p>{fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : meldung && <Hinweis art="gut">{meldung}</Hinweis>}<div class="liste">{zaehlen.map((o) => <Zeile key={o.k} symbol="teil" farbe={o.g?.hex} titel={o.p.name} text={`${stueck(o.n)} mitgenommen`} rechts={<Zaehler was={`${o.p.name} leer`} wert={leereDosen[o.k] ?? 0} bis={o.n} setzen={(n) => { ruhig(); setLeereDosen((l) => ({ ...l, [o.k]: n })); }} />} />)}</div></Fenster>}
      {auch && <Fenster titel={`Auch „${auch.was}“ zurückgeben?`} fuss={<Knopf onClick={() => setAuch(null)}>Nicht dazunehmen</Knopf>}><p>Das gehört zu einer anderen Ausleihe. Tippe sie an, wenn du sie auch zurückbringst.</p><div class="liste">{auch.liste.map((x) => <Zeile key={x.auftrag} symbol="hoch" titel={mitName(x)} text={`ausgeliehen am ${kurz(x.datum)}`} onClick={() => oeffnen(x, auch.ids)} />)}</div></Fenster>}
      {pinFuer && <PinFenster zu={() => setPinFuer(null)} gesperrt={() => {}} offen={() => void platzMerken(pinFuer)} />}
      {weg && dorthin && <Wegweiser weg={dorthin} zu={() => setWeg(false)} />}
      {verwerfen && <Rueckfrage titel="Rückgabe verwerfen?" text="Es wurde noch nichts gespeichert. Alles bleibt ausgeliehen." ok="Verwerfen" nein="Weiter zurückgeben" gefahr zu={() => setVerwerfen(false)} ja={zurStartseite} />}
    </Seite>
  );
}

/** Was stimmt mit diesem Gegenstand nicht? Kaputt und unvollständig geht auch zusammen */
function Melden({ o, alt, merken, zu }: { o: Offen; alt?: Problem; merken: (x: Problem | null) => void; zu: () => void }) {
  const [x, setX] = useState<Problem>(alt ?? {}); const [fehler, setFehler] = useState('');
  const chip = (art: keyof Problem, t: string) => <Chip an={x[art] !== undefined} onClick={() => { setFehler(''); setX(({ [art]: da, ...rest }) => (da === undefined ? { ...rest, [art]: '' } : rest)); }}>{t}</Chip>;
  const fertig = () => {
    if (x.kaputt === undefined && x.fehlt === undefined) return setFehler('Tippe bitte an, ob es kaputt ist oder etwas fehlt.');
    if (x.kaputt !== undefined && x.kaputt.trim().length < 3) return setFehler('Schreib bitte kurz dazu, was kaputt ist.');
    if (x.fehlt !== undefined && x.fehlt.trim().length < 3) return setFehler('Schreib bitte kurz dazu, was fehlt.');
    merken(Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v!.trim()])));
  };
  return <Fenster titel="Was stimmt nicht?" fuss={<>{alt ? <Knopf onClick={() => merken(null)}>Doch alles heil</Knopf> : <Knopf onClick={zu}>Abbrechen</Knopf>}<Knopf art="tat" onClick={fertig}>Notieren</Knopf></>}><div class="felder">{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}<b>{o.p.name}</b>
    <div class="reihe">{chip('kaputt', 'Kaputt')}{chip('fehlt', 'Etwas fehlt')}</div>
    {(['kaputt', 'fehlt'] as const).map((art) => x[art] !== undefined && <Feld key={art} gross mehrzeilig reihen={2} name={art === 'kaputt' ? 'Was ist kaputt?' : 'Was fehlt?'} platzhalter={art === 'kaputt' ? 'z. B. Der Stecker wackelt' : 'z. B. Das Stromkabel'} wert={x[art]!} setzen={(t) => { setFehler(''); setX((y) => ({ ...y, [art]: t })); }} />)}</div></Fenster>;
}
