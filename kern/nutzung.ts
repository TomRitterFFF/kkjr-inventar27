/*
 * Auswertung des Verleihs für einen Zeitraum: Dauer, Pünktlichkeit, Auslastung, Wochentage, Boxen, Packlisten, Gruppen, Farben.
 * Reine Rechenregeln wie in der früheren App, damit alte und neue Jahresberichte zusammenpassen. Gerechnet wird auf dem Gerät: Nur dort sind Namen lesbar
 */
import { familie, FAMILIEN, type Familie } from './farben.ts';

export interface Farbangabe { marke?: string | null; linie?: string | null; code?: string | null; name?: string | null; hex?: string | null }
export interface NPosition { gegenstand: number | null; name: string; menge: number; offen: number; /** was wann zurückkam oder aufgebraucht war */ zurueck: [tag: string, menge: number][]; farbe?: Farbangabe }
export interface NAusleihe { zu: string | null; datum: string; offen: boolean; geplant: string | null; geheim: string | null; boxen: number[]; pakete: { id: number; name: string }[]; positionen: NPosition[] }
export interface NVerbrauch { gegenstand: number | null; name: string; menge: number; am: string; farbe?: Farbangabe }
/** Der Stand eines Monats, einmal im Monat festgehalten. familien: Dosen je Farbe */
export interface Monatsstand { monat: string; je: Record<string, { eintraege: number; stueck: number }>; familien: Record<string, number> }
export interface Rohdaten { ausleihen: NAusleihe[]; verbrauch: NVerbrauch[]; farben: Record<string, Farbangabe>; staende: Monatsstand[] }
/** Was das Gerät über einen Gegenstand weiß */
export interface NDing { gesamtzahl: number; verbrauch?: boolean; box: number | null; mittelgeber?: number }
export interface Zaehlung { name: string; ausleihen: number; stueck: number; tage: number }

const nr = (d: string) => Math.round(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / 86400000);
const tagVon = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10);
const eins = (n: number) => Math.round(n * 10) / 10;
const schnitt = (l: number[]) => (l.length ? eins(l.reduce((a, b) => a + b, 0) / l.length) : 0);
const meiste = <T extends { name: string; ausleihen: number }>(l: Iterable<T>, wert: (x: T) => number = (x) => x.ausleihen): T[] => [...l].sort((a, b) => wert(b) - wert(a) || b.ausleihen - a.ausleihen || a.name.localeCompare(b.name, 'de'));
const holen = <K, T>(m: Map<K, T>, k: K, neu: () => T): T => { let x = m.get(k); if (!x) m.set(k, x = neu()); return x; };
/** Alle Monate von bis, auch leere. Höchstens zehn Jahre */
export function monateVon(von: string, bis: string): string[] {
  const l: string[] = []; let [j, m] = von.split('-').map(Number) as [number, number]; const ende = bis.slice(0, 7);
  for (let k = von.slice(0, 7); k <= ende && l.length < 120; k = `${j}-${String(m).padStart(2, '0')}`) { l.push(k); if (++m > 12) { m = 1; j++; } }
  return l;
}

/** „Max Muster – Jugendfeuerwehr“ gehört zur Jugendfeuerwehr. Ohne Trennstrich gilt der ganze Eintrag als Gruppe */
export function gruppeVon(name: string | null | undefined): string {
  const t = (name ?? '').trim().replace(/\s+/g, ' '); const teile = t.split(/\s+[–—-]\s+|\s*\/\s*/);
  return (teile.length > 1 ? teile.slice(1).join(' – ') : t).trim() || 'Ohne Angabe';
}

/**
 * Ausleihtage: Kalendertage, an denen etwas unterwegs war, nur im Zeitraum. Abholtag und Rückgabetag zählen mit.
 * von: null = seit der ersten Ausleihe
 */
export function nutzung(d: Pick<Rohdaten, 'ausleihen'>, dinge: Map<number, NDing>, von: string | null, bis: string, heute: string) {
  const ab = nr(von ?? d.ausleihen.map((a) => a.datum).sort()[0] ?? heute); const h = nr(heute); const ende = Math.min(nr(bis), h); const tage = Math.max(1, ende - ab + 1);
  const imZeitraum = (a: number, b: number) => Math.max(0, Math.min(b, ende) - Math.max(a, ab) + 1);
  const teile = new Map<number | string, Zaehlung & { id: number | null; stuecktage: number; dauern: number[] }>(); const boxen = new Map<number, { id: number; ausleihen: number; ganz: number }>(); const pakete = new Map<number, { name: string; ausleihen: number }>();
  const geber = new Map<number, { id: number; ausleihen: number; stueck: number; tage: number }>(); const wochentage = [0, 0, 0, 0, 0, 0, 0]; const dauern: number[] = []; let ausleihen = 0; let stueck = 0; let mitTermin = 0; let puenktlich = 0; let ausleihtage = 0;
  const monate = new Map(ab > ende ? [] : monateVon(tagVon(ab), tagVon(ende)).map((m) => [m, { ausleihen: 0, stueck: 0 }] as [string, { ausleihen: number; stueck: number }]));
  for (const a of d.ausleihen) {
    const start = nr(a.datum); const drin = start >= ab && start <= ende;
    const letzte = a.offen ? h : Math.max(start, ...a.positionen.flatMap((p) => p.zurueck.map(([t]) => nr(t)))); const unterwegs = imZeitraum(start, letzte);
    if (!drin && !unterwegs) continue;
    ausleihtage += unterwegs; const kisten = new Set(a.boxen); const jeGeber = new Map<number, { stueck: number; tage: number }>(); let n = 0;
    for (const p of a.positionen) {
      const g = p.gegenstand === null ? undefined : dinge.get(p.gegenstand);
      const bisTag = p.offen > 0 ? h : Math.max(start, ...p.zurueck.map(([t]) => nr(t))); const t = imZeitraum(start, bisTag);
      const e = holen(teile, p.gegenstand ?? `weg:${p.name}`, () => ({ id: p.gegenstand, name: p.name, ausleihen: 0, stueck: 0, tage: 0, stuecktage: 0, dauern: [] }));
      e.tage += t; e.stuecktage += p.zurueck.reduce((s, [wann, m]) => s + m * imZeitraum(start, nr(wann)), 0) + p.offen * imZeitraum(start, h);
      if (!drin) continue;
      e.ausleihen++; e.stueck += p.menge; e.dauern.push(bisTag - start + 1); n += p.menge;
      if (g?.box) kisten.add(g.box);
      const m = holen(jeGeber, g?.mittelgeber ?? 0, () => ({ stueck: 0, tage: 0 })); m.stueck += p.menge; m.tage = Math.max(m.tage, t);
    }
    if (!drin) continue;
    ausleihen++; stueck += n; dauern.push(letzte - start + 1); wochentage[(new Date(start * 86400000).getUTCDay() + 6) % 7]!++;
    const m = monate.get(a.datum.slice(0, 7)); if (m) { m.ausleihen++; m.stueck += n; }
    for (const p of a.pakete) holen(pakete, p.id, () => ({ name: p.name, ausleihen: 0 })).ausleihen++;
    for (const id of kisten) { const b = holen(boxen, id, () => ({ id, ausleihen: 0, ganz: 0 })); b.ausleihen++; if (a.boxen.includes(id)) b.ganz++; }
    for (const [id, x] of jeGeber) { const e = holen(geber, id, () => ({ id, ausleihen: 0, stueck: 0, tage: 0 })); e.ausleihen++; e.stueck += x.stueck; e.tage += x.tage; }
    if (a.geplant && !a.offen) { mitTermin++; if (letzte <= nr(a.geplant)) puenktlich++; }
  }
  return {
    tage, ausleihen, stueck, ausleihtage, dauer: schnitt(dauern), mitTermin, /** in Prozent, null ohne Ausleihe mit Termin */ puenktlich: mitTermin ? Math.round((puenktlich / mitTermin) * 100) : null,
    /** Montag zuerst */ wochentage, monate: [...monate].map(([monat, x]) => ({ monat, ...x })), boxen: [...boxen.values()].sort((a, b) => b.ausleihen - a.ausleihen || a.id - b.id), pakete: meiste(pakete.values()), geber: [...geber.values()].sort((a, b) => b.ausleihen - a.ausleihen || a.id - b.id),
    teile: meiste([...teile.values()].map(({ stuecktage, dauern: l, ...e }) => { const g = e.id === null ? undefined : dinge.get(e.id);
      // Verbrauchsmaterial hat keine Auslastung: Aufgebrauchtes ist nicht knapp, und der Bestand sinkt dabei
      return { ...e, dauer: schnitt(l), /** wie viel Prozent der Zeit unterwegs */ auslastung: !g || g.verbrauch || !g.gesamtzahl ? null : Math.min(100, eins((stuecktage / (g.gesamtzahl * tage)) * 100)) }; })),
  };
}
export type Nutzung = ReturnType<typeof nutzung>;
/** Was im Zeitraum am meisten unterwegs war */
export const auslastung = (n: Nutzung) => meiste(n.teile.filter((x) => x.auslastung), (x) => x.auslastung!);

/** Wer leiht aus? namen: geöffnete Namen je Ausleihe. frueher: Namen aus der Zeit vor dem Zeitraum, für „zum ersten Mal“ */
export function gruppen(d: Pick<Rohdaten, 'ausleihen'>, namen: Map<string, string>, frueher: Iterable<string>, von: string, bis: string) {
  const alt = new Set([...frueher].map((n) => gruppeVon(n).toLowerCase())); const m = new Map<string, { name: string; ausleihen: number; stueck: number; personen: Set<string>; neu: boolean }>();
  for (const a of d.ausleihen) {
    if (a.datum < von || a.datum > bis) continue; const wer = (a.zu && namen.get(a.zu)) || ''; const name = gruppeVon(wer); const k = name.toLowerCase();
    const e = holen(m, k, () => ({ name, ausleihen: 0, stueck: 0, personen: new Set<string>(), neu: !!wer && !alt.has(k) })); e.ausleihen++; e.stueck += a.positionen.reduce((s, p) => s + p.menge, 0); if (wer) e.personen.add(wer.trim().toLowerCase());
  }
  return meiste([...m.values()].map((e) => ({ ...e, personen: e.personen.size })));
}

/** Spraydosen: welche Farbe in welchem Monat? „da“ kommt aus den Monatsständen, null = damals nicht festgehalten */
export function farbmonate(d: Rohdaten, von: string, bis: string) {
  const monate = monateVon(von, bis); const stelle = new Map(monate.map((m, i) => [m, i])); const leer = () => monate.map(() => 0);
  const dosen = new Map<string, { schluessel: string; name: string; hex: string | null; ausgeliehen: number; verbraucht: number }>(); const je = new Map<Familie, { ausgeliehen: number[]; verbraucht: number[] }>(); const paare = new Map<string, { a: string; b: string; mal: number }>();
  const farbeVon = (x: { gegenstand: number | null; farbe?: Farbangabe }) => (x.gegenstand !== null ? d.farben[x.gegenstand] : undefined) ?? x.farbe;
  const buchen = (x: { gegenstand: number | null; name: string; menge: number; farbe?: Farbangabe }, am: string, feld: 'ausgeliehen' | 'verbraucht') => {
    const f = farbeVon(x); const i = stelle.get(am.slice(0, 7)); if (!f || i === undefined || am < von || am > bis) return null;
    // Dieselbe Farbe steht oft in mehreren Fächern oder Boxen, zählt aber als eine
    const schluessel = f.code ? `${f.marke}|${f.linie}|${f.code}`.toLowerCase() : `${x.gegenstand ?? x.name}`;
    const z = holen(dosen, schluessel, () => ({ schluessel, name: [f.code, f.name || (f.code ? '' : x.name)].filter(Boolean).join(' '), hex: f.hex ?? null, ausgeliehen: 0, verbraucht: 0 })); z[feld] += x.menge;
    const fam = familie(f.hex); if (fam) holen(je, fam, () => ({ ausgeliehen: leer(), verbraucht: leer() }))[feld][i]! += x.menge;
    return schluessel;
  };
  for (const a of d.ausleihen) {
    const hier = [...new Set(a.positionen.map((p) => buchen(p, a.datum, 'ausgeliehen')).filter((x) => x !== null))].sort();
    hier.forEach((x, i) => hier.slice(i + 1).forEach((y) => { holen(paare, `${x}\n${y}`, () => ({ a: x, b: y, mal: 0 })).mal++; }));
  }
  for (const v of d.verbrauch) buchen(v, v.am, 'verbraucht');
  const staende = new Map(d.staende.map((s) => [s.monat, s.familien]));
  const da = (f: Familie) => monate.map((m) => { const s = staende.get(m); return s ? s[f] ?? 0 : null; });
  return {
    monate, familien: FAMILIEN.map((f) => ({ ...f, ausgeliehen: je.get(f.id)?.ausgeliehen ?? leer(), verbraucht: je.get(f.id)?.verbraucht ?? leer(), da: da(f.id) })),
    dosen: [...dosen.values()].sort((a, b) => b.ausgeliehen - a.ausgeliehen || b.verbraucht - a.verbraucht || a.name.localeCompare(b.name, 'de', { numeric: true })),
    paare: [...paare.values()].filter((p) => p.mal > 1).sort((a, b) => b.mal - a.mal).slice(0, 5).map((p) => ({ a: dosen.get(p.a)!, b: dosen.get(p.b)!, mal: p.mal })),
  };
}
export type Farbmonate = ReturnType<typeof farbmonate>;
