/*
 * Regeln der Ausleihe für die Geräte. Entscheiden tut der Server (server/programm/Regeln.php), hier wird nur vorab geprüft,
 * damit Fehler sofort auffallen. Beide müssen kern/prueffaelle/regeln.json erfüllen. Neue Regel = neuer Prüffall dort.
 */
export type Status = 'verfuegbar' | 'defekt' | 'ausgemustert';
export interface Bestandszahl { name: string; gesamtzahl: number; ausgeliehen: number; status: Status; gesperrt?: boolean }
/** verbrauch: Verbrauchsmaterial, box: in welcher Box es wohnt */
export interface OffenePosition { vorgang: number; name: string; menge: number; menge_zurueck: number; verbrauch?: boolean; box?: number | null }
/** Was nach einem Ausfall nicht zusammenpasst. Das Team sieht es unter „Zu klären“ */
export interface Klaeren { art: string; gegenstand?: number; position?: number; name: string | null; menge: number }

export class Absage extends Error {
  constructor(public art: string, text: string, public mehr: Record<string, unknown> = {}) { super(text); }
}
const HOECHSTMENGE = 100000;
const zahl = (v: unknown): number | null => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1000000 ? (v as number) : null);

/** Verfügbar wird immer berechnet, nie gespeichert */
export const verfuegbar = (g: Bestandszahl): number => (g.status === 'verfuegbar' && !g.gesperrt ? Math.max(0, g.gesamtzahl - g.ausgeliehen) : 0);

export interface Pruefung { sperren?: unknown; faellig?: unknown }
/** Sperrt eine überfällige Prüfung? pruefungen: die Termine des Gegenstands und seiner Box */
export const gesperrt = (pruefungen: Pruefung[], heute: string): boolean => pruefungen.some((p) => !!p?.sperren && typeof p.faellig === 'string' && p.faellig !== '' && p.faellig < heute);

const noch = (n: number) => (n === 1 ? 'ist nur noch 1' : `sind nur noch ${n}`);

function mengen(positionen: unknown, schluessel: 'gegenstand' | 'position', verbraucht?: Map<number, number>): Map<number, number> {
  if (!Array.isArray(positionen) || !positionen.length) throw new Absage('leer', schluessel === 'gegenstand' ? 'Du hast noch nichts ausgewählt.' : 'Stell ein, wie viele Stück du zurückgibst.');
  if (positionen.length > 500) throw new Absage('zu_viele', 'Das sind zu viele auf einmal.');
  const m = new Map<number, number>();
  for (const p of positionen) {
    const id = zahl(p?.[schluessel]);
    const n = zahl(p?.menge);
    const v = verbraucht ? zahl(p?.verbraucht ?? 0) : 0;
    if (!id || n === null || v === null || n + v < 1 || n + v > HOECHSTMENGE) throw new Absage('menge', 'Eine Menge stimmt nicht.');
    m.set(id, (m.get(id) ?? 0) + n);
    if (v) verbraucht!.set(id, (verbraucht!.get(id) ?? 0) + v);
  }
  return m;
}

export function ausleihe(positionen: unknown, bestand: Map<number, Bestandszahl>): Map<number, number> {
  const m = mengen(positionen, 'gegenstand');
  for (const [id, n] of m) {
    const g = bestand.get(id);
    if (!g) throw new Absage('gibt_es_nicht', 'Einen Gegenstand gibt es nicht mehr. Fang bitte noch einmal an.', { gegenstand: id });
    if (g.status !== 'verfuegbar') throw new Absage('nicht_ausleihbar', `„${g.name}“ ist ${g.status === 'defekt' ? 'gerade kaputt' : 'nicht mehr im Verleih'}.`, { gegenstand: id });
    if (g.gesperrt) throw new Absage('nicht_ausleihbar', `„${g.name}“ muss erst geprüft werden und bleibt so lange hier.`, { gegenstand: id });
    const frei = verfuegbar(g);
    if (n > frei) throw new Absage('nicht_frei', frei ? `Von „${g.name}“ ${noch(frei)} Stück frei.` : `„${g.name}“ ist leider nicht mehr frei.`, { gegenstand: id, frei });
  }
  return m;
}

/** Nachtragen nach einem Ausfall: Was jemand mitgenommen hat, geht vor. Es wird gebucht, und was nicht passt, steht unter „Zu klären“ */
export function ausleiheNachtrag(positionen: unknown, bestand: Map<number, Bestandszahl>): { mengen: Map<number, number>; klaeren: Klaeren[] } {
  const m = mengen(positionen, 'gegenstand'); const klaeren: Klaeren[] = [];
  for (const [id, n] of [...m]) {
    const g = bestand.get(id);
    if (!g) { m.delete(id); klaeren.push({ art: 'gibt_es_nicht', gegenstand: id, name: null, menge: n }); continue; }
    const frei = verfuegbar(g);
    if (n > frei) klaeren.push({ art: g.status !== 'verfuegbar' || g.gesperrt ? 'nicht_ausleihbar' : 'nicht_frei', gegenstand: id, name: g.name, menge: n - frei });
  }
  return { mengen: m, klaeren };
}

export interface Zurueck { mengen: Map<number, number>; verbraucht: Map<number, number>; status: Map<number, 'teilweise' | 'abgeschlossen'> }
/** offen: alle Positionen der betroffenen Ausleihen */
export function rueckgabe(positionen: unknown, offen: Map<number, OffenePosition>): Zurueck {
  const verbraucht = new Map<number, number>();
  const m = mengen(positionen, 'position', verbraucht);
  for (const [id, n] of m) {
    const p = offen.get(id);
    if (!p) throw new Absage('gibt_es_nicht', 'Diese Ausleihe gibt es nicht.', { position: id });
    if (verbraucht.has(id) && !p.verbrauch) throw new Absage('kein_verbrauch', `„${p.name}“ ist kein Verbrauchsmaterial.`, { position: id });
    const da = p.menge - p.menge_zurueck;
    if (n + (verbraucht.get(id) ?? 0) > da) throw new Absage('schon_zurueck', da ? `Von „${p.name}“ ${noch(da)} Stück ausgeliehen.` : `„${p.name}“ ist schon zurückgegeben.`, { position: id, offen: da });
  }
  return abrechnen(m, verbraucht, offen);
}
/** Nachtragen nach einem Ausfall: Es zählt, was noch offen ist */
export function rueckgabeNachtrag(positionen: unknown, offen: Map<number, OffenePosition>): Zurueck & { klaeren: Klaeren[] } {
  const verbraucht = new Map<number, number>();
  const m = mengen(positionen, 'position', verbraucht); const klaeren: Klaeren[] = [];
  for (const [id, n] of [...m]) {
    const p = offen.get(id); const v = p?.verbrauch ? verbraucht.get(id) ?? 0 : 0;
    const da = p ? p.menge - p.menge_zurueck : 0; const zurueck = Math.min(n, da); const weg = Math.min(v, da - zurueck);
    if (n + v > zurueck + weg) klaeren.push({ art: p ? 'schon_zurueck' : 'gibt_es_nicht', position: id, name: p?.name ?? null, menge: n + v - zurueck - weg });
    if (zurueck + weg) m.set(id, zurueck); else m.delete(id);
    if (weg) verbraucht.set(id, weg); else verbraucht.delete(id);
  }
  return { ...abrechnen(m, verbraucht, offen), klaeren };
}
/**
 * Verbrauchsmaterial, das nicht zurückkommt, gilt als aufgebraucht, wenn es Teil dieser Rückgabe ist, seine Box gerade zurückkommt
 * oder sonst nichts mehr offen ist. Sonst blieben Ausleihen für immer offen
 */
function abrechnen(m: Map<number, number>, verbraucht: Map<number, number>, offen: Map<number, OffenePosition>): Zurueck {
  const rest = (id: number, p: OffenePosition) => p.menge - p.menge_zurueck - (m.get(id) ?? 0) - (verbraucht.get(id) ?? 0);
  const vorgaenge = [...new Set([...m.keys()].map((id) => offen.get(id)!.vorgang))];
  const boxen = new Set([...m.keys()].map((id) => offen.get(id)!).filter((p) => p.box).map((p) => `${p.vorgang}:${p.box}`));
  const status: Zurueck['status'] = new Map();
  for (const v of vorgaenge) {
    const alle = [...offen].filter(([, p]) => p.vorgang === v);
    const nurVerbrauch = alle.every(([id, p]) => !rest(id, p) || p.verbrauch);
    for (const [id, p] of alle) if (p.verbrauch && rest(id, p) && (nurVerbrauch || m.has(id) || boxen.has(`${v}:${p.box}`))) { verbraucht.set(id, (verbraucht.get(id) ?? 0) + rest(id, p)); if (!m.has(id)) m.set(id, 0); }
    status.set(v, alle.some(([id, p]) => rest(id, p)) ? 'teilweise' : 'abgeschlossen');
  }
  return { mengen: m, verbraucht, status };
}

export interface Fehlteil { gegenstand: number; name: string; menge: number; grund: 'verliehen' | 'defekt' | 'weggelassen' }
/** Eine ganze Box geht mit: Was ist nicht dabei, und warum? Danach muss bei der Rückgabe niemand suchen. mengen: was mitgeht */
export function nichtDabei(inhalt: (Bestandszahl & { id: number })[], mengen: Map<number, number>): Fehlteil[] {
  return inhalt.filter((g) => g.status !== 'ausgemustert' && g.gesamtzahl > (mengen.get(g.id) ?? 0))
    .map((g) => ({ gegenstand: g.id, name: g.name, menge: g.gesamtzahl - (mengen.get(g.id) ?? 0), grund: g.status !== 'verfuegbar' || g.gesperrt ? 'defekt' : g.ausgeliehen ? 'verliehen' : 'weggelassen' }));
}

export interface Belegt { menge: number; bis: string | null }
export interface Vorgemerkt { menge: number; von: string; bis: string }
/** Wie viele Stück sind an jedem Tag von … bis frei? Wer überfällig ist oder keinen Rückgabetag hat, kommt vielleicht gar nicht: gilt als weg */
export function freiImZeitraum(g: Pick<Bestandszahl, 'gesamtzahl' | 'status' | 'gesperrt'>, ausleihen: Belegt[], vormerkungen: Vorgemerkt[], von: string, bis: string, heute: string): number {
  if (g.status !== 'verfuegbar' || g.gesperrt) return 0;
  const weg = ausleihen.reduce((n, a) => n + (!a.bis || a.bis < heute || a.bis >= von ? a.menge : 0), 0);
  const vorgemerkt = vormerkungen.reduce((n, v) => n + (v.von <= bis && v.bis >= von ? v.menge : 0), 0);
  return Math.max(0, g.gesamtzahl - weg - vorgemerkt);
}

/** Grenzen für Reservierungen von unterwegs, damit niemand das ganze Lager auf Monate belegt */
export const UNTERWEGS = { tage: 28, voraus: 180, stueck: 100, verschiedene: 20 };
/** Liefert die Zahl der Tage. Ob etwas frei ist, prüft freiImZeitraum */
export function reservierung(von: string, bis: string, mengen: number[], heute: string): number {
  const tag = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86400000;
  if (bis < von) throw new Absage('datum', 'Der letzte Tag liegt vor dem ersten. Schau bitte noch einmal nach.');
  if (von < heute) throw new Absage('datum_vorbei', 'Dieser Tag ist schon vorbei. Nimm bitte einen späteren.');
  if (tag(von) - tag(heute) > UNTERWEGS.voraus) throw new Absage('zu_frueh', 'So weit im Voraus geht es noch nicht. Möglich ist ein halbes Jahr.');
  const tage = tag(bis) - tag(von) + 1;
  if (tage > UNTERWEGS.tage) throw new Absage('zu_lang', 'Das ist zu lang. Von unterwegs gehen höchstens vier Wochen, für länger frag bitte das Team.');
  if (mengen.length > UNTERWEGS.verschiedene || mengen.reduce((a, b) => a + b, 0) > UNTERWEGS.stueck) throw new Absage('zu_viele', `Das ist zu viel auf einmal. Von unterwegs gehen höchstens ${UNTERWEGS.verschiedene} verschiedene Gegenstände und ${UNTERWEGS.stueck} Stück.`);
  return tage;
}

/** Die Gesamtzahl darf nicht unter die ausgeliehene Menge fallen */
export function gesamtzahl(neu: unknown, ausgeliehen: number): number {
  const n = zahl(neu);
  if (n === null || n > HOECHSTMENGE) throw new Absage('menge', 'Die Anzahl stimmt nicht.');
  if (n < ausgeliehen) throw new Absage('noch_ausgeliehen', `Es sind gerade ${ausgeliehen} Stück ausgeliehen. Weniger geht nicht.`, { ausgeliehen });
  return n;
}

/** Vergleichsform eines Codes: Groß- und Kleinschreibung ist egal */
export const codeForm = (code: string): string => code.trim().toUpperCase();
export function code(roh: string): string {
  const c = roh.trim();
  if (!c || [...c].length > 128 || /[\x00-\x1f\x7f]/.test(c)) throw new Absage('code', 'Dieser Barcode geht nicht.');
  if (codeForm(c).startsWith('PLATZ-')) throw new Absage('code_platz', 'Codes mit „PLATZ-“ gehören zu den Regalen. Nehmt bitte einen anderen.');
  return c;
}

const tauschen = (c: string) => c.replace(/[yzYZ]/g, (z) => ({ y: 'z', z: 'y', Y: 'Z', Z: 'Y' })[z]!);
/** In welchen Schreibweisen ein gescannter Code gesucht wird, in dieser Reihenfolge. Falsch eingestellte Scanner machen aus „-“ ein „ß“ und vertauschen Y und Z */
export const scanFormen = (code: string): string[] => {
  const strich = code.replace(/ß/g, '-');
  return [...new Set([code, strich, tauschen(code), tauschen(strich)].map(codeForm))];
};

/** faecher: So viele Fächer hat jede Ebene nebeneinander. Fehlt die Zahl, ist die Ebene nicht unterteilt */
export interface Regal { id: string; name: string; ebenen: number; faecher?: number }
/** ebene1: Wo ist Ebene 1? Fehlt die Angabe, unten */
export interface Lager { regale: Regal[]; orte: { id: string; name: string }[]; ebene1?: 'unten' | 'oben' }
/** „PLATZ-A12“ kann Regal A, Ebene 12 oder Regal A1, Ebene 2 sein: Es gilt das erste passende Regal der Liste, deshalb nie umsortieren */
export function platzAusCode(form: string, lager: Lager): string | null {
  if (!form.startsWith('PLATZ-')) return null;
  for (const r of lager.regale) for (let e = 1; e <= r.ebenen; e++) {
    const ebene = codeForm(`PLATZ-${r.id}${e}`); if (form === ebene) return `R:${r.id}:${e}`;
    if (r.faecher && form.startsWith(`${ebene}-`)) for (let f = 1; f <= r.faecher; f++) if (form === `${ebene}-${f}`) return `R:${r.id}:${e}:${f}`;
  }
  for (const o of lager.orte) if (form === codeForm(`PLATZ-O-${o.id}`)) return `O:${o.id}`;
  return null;
}
/** „R:G:3:5“ in Teilen. Ebene 1 ist unten, Fach 1 ist links */
export function fachVon(platz: string | null | undefined): { regal: string; ebene: number; fach: number } | null {
  const m = /^R:([^:]+):(\d{1,3}):(\d{1,3})$/.exec(platz ?? ''); return m && { regal: m[1]!, ebene: Number(m[2]), fach: Number(m[3]) };
}
/** „Regal A · Ebene 3“, „Graffitiregal · Ebene 3, Fach 5“ oder null, wenn es den Platz nicht gibt */
export function platzText(platz: string, lager: Lager): string | null {
  const m = /^R:([^:]+):(\d{1,3})(?::(\d{1,3}))?$/.exec(platz);
  if (m) {
    const r = lager.regale.find((x) => x.id === m[1]); const e = Number(m[2]); if (!r || e < 1 || e > r.ebenen) return null;
    const f = m[3] === undefined ? null : Number(m[3]); if (f !== null && (f < 1 || f > (r.faecher ?? 0))) return null;
    return `${r.name} · Ebene ${e}${f === null ? '' : `, Fach ${f}`}`;
  }
  return lager.orte.find((o) => `O:${o.id}` === platz)?.name ?? null;
}

/** Adresse eines Lichtgeräts am Regal. Nur Adressen im eigenen WLAN, damit die App nie etwas ins Internet schickt */
export function lichtadresse(a: unknown): string {
  const t = typeof a === 'string' ? a.trim().replace(/^http:\/\//i, '').replace(/\/$/, '') : ''; const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{1,5}))?$/.exec(t); const [e, z, d, v, tor] = (m ?? []).slice(1).map((x) => (x === undefined ? 80 : Number(x))) as [number, number, number, number, number];
  if (!m || [e, z, d, v].some((x) => x > 255) || tor < 1 || tor > 65535) throw new Absage('adresse', 'Die Adresse stimmt nicht. Sie sieht so aus: 192.168.1.50');
  if (!(e === 10 || (e === 172 && z >= 16 && z <= 31) || (e === 192 && z === 168))) throw new Absage('adresse', 'Diese Adresse gehört nicht zu eurem WLAN. Sie fängt meistens mit 192.168 an.');
  return `${e}.${z}.${d}.${v}${tor === 80 ? '' : `:${tor}`}`;
}
/** PIN fürs Team am Tablet */
export function pin(p: unknown): string {
  if (typeof p !== 'string' || !/^\d{4}$/.test(p)) throw new Absage('pin', 'Die PIN braucht genau 4 Ziffern.');
  if (p === '1234') throw new Absage('pin', '1234 errät jeder sofort. Nehmt bitte eine andere PIN.');
  return p;
}
/** Alle Plätze mit dem Code auf ihrem Etikett, in der Reihenfolge der Regale. Auch die ganze Ebene bleibt ein Platz, wenn sie Fächer hat: Was dort schon lag, geht so nie verloren */
export const plaetze = (l: Lager): { platz: string; code: string }[] => [
  ...l.regale.flatMap((r) => Array.from({ length: r.ebenen }, (_, i) => [{ platz: `R:${r.id}:${i + 1}`, code: `PLATZ-${r.id}${i + 1}` }, ...Array.from({ length: r.faecher ?? 0 }, (_, f) => ({ platz: `R:${r.id}:${i + 1}:${f + 1}`, code: `PLATZ-${r.id}${i + 1}-${f + 1}` }))]).flat()),
  ...l.orte.map((o) => ({ platz: `O:${o.id}`, code: `PLATZ-O-${o.id}` })),
];
/**
 * Regale und Orte ändern. Kennungen kleben auf Etiketten: Sie bleiben, wie sie sind, und kein neuer Platz darf wie ein anderer heißen.
 * belegt: Plätze, an denen etwas liegt
 */
export function lagerAendern(alt: Lager, neu: Lager, belegt: string[]): Lager {
  const pruefen = <T extends { id: string; name: string }>(vorher: T[], liste: T[], form: RegExp, text: string): T[] => {
    const ids = vorher.map((x) => x.id); const da: string[] = []; let letzte = -1;
    return liste.map((x) => {
      const bekannt = ids.includes(x.id);
      if (da.includes(x.id) || (!bekannt && !form.test(x.id))) throw new Absage('kennung', text);
      const stelle = bekannt ? ids.indexOf(x.id) : ids.length;
      if (stelle < letzte) throw new Absage('reihenfolge', 'Neue Regale und Orte kommen immer ans Ende der Liste.');
      letzte = stelle; da.push(x.id);
      const name = x.name.trim(); if (!name) throw new Absage('name', 'Der Name fehlt.');
      if ('ebenen' in x && !((zahl(x.ebenen) ?? 0) >= 1 && (x.ebenen as number) <= 50)) throw new Absage('ebenen', 'Ein Regal hat 1 bis 50 Ebenen.');
      const { faecher, ...rest } = x as T & { faecher?: unknown }; const f = faecher === undefined ? 1 : zahl(faecher) ?? 0;
      if (f < 1 || f > 30) throw new Absage('faecher', 'Eine Ebene hat 1 bis 30 Fächer nebeneinander.');
      return { ...rest, name, ...(f > 1 ? { faecher: f } : {}) } as unknown as T;
    });
  };
  const sauber = {
    regale: pruefen(alt.regale, neu.regale, /^[A-Z][A-Z0-9]{0,2}$/, 'Die Kennung braucht 1 bis 3 Zeichen, beginnt mit einem Buchstaben und darf nur einmal vorkommen, z. B. „C“.'),
    orte: pruefen(alt.orte, neu.orte, /^[a-z0-9]{1,12}$/, 'Die Kennung des Ortes stimmt nicht.'),
  };
  const formen = (l: Lager) => new Map(plaetze(l).map((p) => [p.platz, codeForm(p.code)]));
  const jetzt = formen(sauber); const vorher = formen(alt);
  for (const p of belegt) if (vorher.has(p) && !jetzt.has(p)) throw new Absage('noch_belegt', `Auf „${platzText(p, alt)}“ liegt noch etwas. Räumt es zuerst um.`, { platz: p });
  for (const [p, f] of jetzt) if (!vorher.has(p)) for (const [q, andere] of jetzt) if (p !== q && f === andere) throw new Absage('verwechselbar', `Das Etikett von „${platzText(p, sauber)}“ wäre dasselbe wie von „${platzText(q, sauber)}“. Nehmt bitte eine andere Kennung.`);
  return sauber;
}
