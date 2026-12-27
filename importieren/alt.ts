/*
 * Liest Sicherungen der bisherigen App: die JSON-Datei (auch ältere Fassungen) und die verschlüsselte Notfall-Kopie. Läuft nur auf dem Gerät.
 * Geändert wird hier nichts, außer dass fremde Texte und Bilder entschärft werden.
 */
import { codeForm, platzAusCode, platzText, scanFormen, type Lager } from '../kern/regeln.ts';
import { vonB64, zuB64 } from '../kern/schluessel.ts';

export type Zeile = Record<string, unknown> & { id: number };
export const PFLICHT = ['euroboxen', 'artikel', 'vorgaenge', 'vorgang_positionen'] as const;
const SPAETER = ['foerderer', 'vormerkungen', 'pakete', 'inventuren', 'anleitungen'] as const; // gibt es in älteren Sicherungen noch nicht
export const TABELLEN = [...PFLICHT, ...SPAETER];
export type Tabelle = (typeof TABELLEN)[number];
export interface Alt {
  tabellen: Record<Tabelle, Zeile[]>;
  einstellungen: { name: string; wert: unknown }[];
  fotos: { name: string; bild: string }[];
  lager: Lager & Record<string, unknown>;
  stand: string | null;
  /** Was die Datei enthält, aber niemand kennt oder zuordnen kann. Wird verschlüsselt aufgehoben */
  rest: { woher: string; inhalt: unknown }[];
  hinweise: Hinweise;
}
export class DateiFehler extends Error { constructor(text: string, public brauchtSchluessel = false) { super(text); } }

/** Bericht: gleiche Auffälligkeiten zusammengefasst. Nie Namen von Menschen hineinschreiben */
export class Hinweise {
  private m = new Map<string, string[]>();
  merken(text: string, beispiel?: string) { const l = this.m.get(text) ?? []; if (beispiel) l.push(beispiel); this.m.set(text, l); }
  get liste(): { text: string; anzahl: number; beispiele: string[] }[] { return [...this.m].map(([text, b]) => ({ text, anzahl: b.length, beispiele: b.slice(0, 12) })); }
  kopie(): Hinweise { const h = new Hinweise(); for (const [k, l] of this.m) h.m.set(k, [...l]); return h; }
}

// ---------- Entschärfen, wie es die bisherige App mit fremden Dateien macht ----------
const FREITEXT = new Set(['name', 'titel', 'text', 'bezeichnung', 'barcode', 'person', 'telefon', 'kontakt', 'bemerkung', 'anmerkungen', 'anmerkung', 'notiz', 'wunsch', 'zustand_rueckgabe', 'kaputt', 'lagerort', 'beschreibung',
  'artikel_name', 'box_name', 'grund', 'projekt', 'aktenzeichen', 'ansprechpartner', 'autoren', 'verlag', 'regie', 'genres', 'bedingungen', 'organisation', 'anschrift', 'ablage', 'kopfzeile']);
const BILD = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** Halbe Zeichen (abgeschnittene Emojis) kann der Server nicht lesen */
const ganz = (t: string) => t.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd');
const harmlos = (t: string) => ganz(t).replace(/[<>"`]/g, (c) => ({ '<': '‹', '>': '›', '"': '”', '`': '´' })[c]!);
export function sauber(v: unknown, feld = ''): unknown {
  if (Array.isArray(v)) return v.map((x) => sauber(x, feld));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__').map(([k, x]) => [harmlos(k), sauber(x, k)]));
  if (typeof v !== 'string') return v;
  if (FREITEXT.has(feld)) return ganz(v);
  if (feld === 'hex' && !/^#[0-9a-f]{3,8}$/i.test(v)) return null; // landet als Farbe in der Gestaltung
  return harmlos(v);
}

// ---------- Notfall-Kopie ----------
const s = crypto.subtle;
const KURVE = { name: 'ECDH', namedCurve: 'P-256' };
const ZWECK = 'KKJR Inventar Online-Sicherung'; // festes Kennwort des alten Formats, kein Name zum Anzeigen
const bytes = (t: string) => new TextEncoder().encode(t);
const nurZeichen = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
const hkdf = async (basis: BufferSource, salt: BufferSource, info: string) => s.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: bytes(info) }, await s.importKey('raw', basis, 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);

interface Kopie { art: string; schloss: string; tresor: string; daten: string; fotos: Record<string, string>; [k: string]: unknown }
export const istNotfallkopie = (d: unknown): d is Kopie => !!d && (d as Kopie).art === 'inventar-notfallkopie' && typeof (d as Kopie).tresor === 'string' && typeof (d as Kopie).daten === 'string';

async function auspacken(b: Uint8Array<ArrayBuffer>, privat: CryptoKey): Promise<any> {
  if (new TextDecoder().decode(b.slice(0, 5)) !== 'KKJR2') throw new DateiFehler('Diese Notfall-Kopie hat ein unbekanntes Format.');
  const vorn = b.slice(0, 70);
  const k = await hkdf(await s.deriveBits({ name: 'ECDH', public: await s.importKey('raw', b.slice(5, 70), KURVE, false, []) }, privat, 256), vorn, ZWECK);
  const gz = await s.decrypt({ name: 'AES-GCM', iv: b.slice(70, 82), additionalData: vorn }, k, b.slice(82));
  return JSON.parse(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
async function kopieOeffnen(d: Kopie, papier: string, h: Hinweise): Promise<unknown> {
  if (nurZeichen(papier).length !== 32) throw new DateiFehler('Der Wiederherstellungsschlüssel hat 32 Zeichen. Schaut bitte noch einmal auf das Blatt.', true);
  const roh = await s.decrypt({ name: 'AES-GCM', iv: vonB64(d.tresor.slice(0, 16)) as Uint8Array<ArrayBuffer> }, await hkdf(bytes(nurZeichen(papier)), bytes(ZWECK), 'tresor'), vonB64(d.tresor.slice(16)) as Uint8Array<ArrayBuffer>)
    .catch(() => { throw new DateiFehler('Dieser Wiederherstellungsschlüssel passt nicht zu der Kopie. Vergleicht ihn bitte mit dem Blatt.', true); });
  const j = await s.exportKey('jwk', await s.importKey('pkcs8', roh, KURVE, true, ['deriveBits']));
  const teil = (x: string) => vonB64(x.replace(/-/g, '+').replace(/_/g, '/'));
  if (zuB64(new Uint8Array([4, ...teil(j.x!), ...teil(j.y!)])) !== d.schloss) h.merken('Das Schloss in der Notfall-Kopie gehört nicht zu eurem Wiederherstellungsschlüssel. Jemand könnte die Datei verändert haben. Holt euch bitte Hilfe, bevor ihr die Daten benutzt.');
  const privat = await s.importKey('pkcs8', roh, KURVE, false, ['deriveBits']);
  const kaputt = () => new DateiFehler('Die Notfall-Kopie ist beschädigt. Nehmt bitte eine andere.');
  const { foto_ids: ids = [], ...rest } = await auspacken(vonB64(d.daten) as Uint8Array<ArrayBuffer>, privat).catch(() => { throw kaputt(); });
  const fotos: unknown[] = [];
  for (const id of ids as string[]) {
    try { fotos.push(await auspacken(vonB64(d.fotos[id]!) as Uint8Array<ArrayBuffer>, privat)); } catch { h.merken('Fotos fehlen in der Notfall-Kopie', `Foto ${fotos.length + 1}`); }
  }
  return { ...rest, fotos };
}

// ---------- Lesen ----------
const STANDARD: Lager & Record<string, unknown> = { regale: [{ id: 'A', name: 'Regal A', ebenen: 5 }, { id: 'B', name: 'Regal B', ebenen: 5 }], orte: [], ebene1: 'unten', farbe: 'blau' };
const alsJson = (t: unknown): unknown => { if (typeof t !== 'string') return t; try { return JSON.parse(t); } catch { return t; } };
const kennung = (x: any) => !!x && typeof x.id === 'string' && x.id !== '' && typeof x.name === 'string';

function lagerLesen(roh: unknown, h: Hinweise): Alt['lager'] {
  if (!roh || typeof roh !== 'object') { h.merken('Die Sicherung nennt keine Regale. Es gelten die üblichen: Regal A und Regal B mit je 5 Ebenen.'); return STANDARD; }
  const l = { ...STANDARD, ...(roh as object) } as Alt['lager'];
  const regale = (Array.isArray(l.regale) ? l.regale : []).filter((r) => kennung(r) && Number.isInteger(r.ebenen) && r.ebenen >= 1 && r.ebenen <= 99);
  const orte = (Array.isArray(l.orte) ? l.orte : []).filter(kennung);
  if (regale.length !== l.regale?.length || orte.length !== l.orte?.length) h.merken('Ein Regal oder Ort war unvollständig und fehlt jetzt. Prüft bitte eure Regale.');
  return { ...l, regale, orte };
}

/** @param papier Wiederherstellungsschlüssel, nur für die Notfall-Kopie */
export async function sicherungLesen(text: string, papier = ''): Promise<Alt> {
  const h = new Hinweise();
  let d: any;
  try { d = JSON.parse(text); } catch { throw new DateiFehler('Diese Datei ist keine Sicherung oder sie ist beschädigt.'); }
  if (istNotfallkopie(d)) {
    if (!papier) throw new DateiFehler('Das ist eine verschlüsselte Notfall-Kopie. Dafür braucht ihr den Wiederherstellungsschlüssel vom Blatt.', true);
    d = await kopieOeffnen(d, papier, h);
  }
  if (!d || typeof d !== 'object' || !PFLICHT.every((t) => Array.isArray(d[t]))) throw new DateiFehler('Das ist keine Sicherung der bisherigen App.');
  const rest: Alt['rest'] = [];
  const tabellen = {} as Alt['tabellen'];
  for (const t of TABELLEN) {
    const da = new Set<number>();
    tabellen[t] = [];
    for (const roh of Array.isArray(d[t]) ? d[t] : []) {
      const z = sauber(roh) as Zeile;
      if (!z || !Number.isInteger(z.id) || z.id < 1 || z.id > 1000000 || da.has(z.id)) { rest.push({ woher: t, inhalt: z }); h.merken('Einträge ohne gültige Nummer. Sie sind aufgehoben, erscheinen aber nirgends', t); continue; }
      da.add(z.id); tabellen[t].push(z);
    }
    tabellen[t].sort((a, b) => a.id - b.id);
  }
  const fotos: Alt['fotos'] = [];
  if (!Array.isArray(d.fotos)) h.merken('Diese Sicherung enthält keine Fotos und Unterschriften.');
  else for (const f of d.fotos) {
    if (typeof f?.id === 'string' && BILD.test(f.data) && !fotos.some((x) => x.name === f.id)) fotos.push({ name: harmlos(f.id), bild: f.data });
    else h.merken('Bilder, die sich nicht öffnen lassen, wurden weggelassen', typeof f?.id === 'string' ? harmlos(f.id) : 'ohne Nummer');
  }
  if (!Array.isArray(d.einstellungen)) h.merken('Diese Sicherung enthält keine Einstellungen: kein Raumplan, keine Wünsche, kein Leihvertrag.');
  const einstellungen: Alt['einstellungen'] = [];
  let lager: unknown;
  for (const r of Array.isArray(d.einstellungen) ? d.einstellungen : []) {
    if (typeof r?.schluessel !== 'string') continue;
    const name = harmlos(r.schluessel); const wert = sauber(alsJson(r.wert));
    if (name === 'lager') lager = wert;
    else if (/pin|passw|token|zugang|schluessel|kiosk|postfach/i.test(name)) h.merken('Geheime oder an das alte Tablet gebundene Einstellungen wurden nicht übernommen. Stellt sie neu ein', name);
    else einstellungen.push({ name, wert });
  }
  for (const [k, v] of Object.entries(d)) {
    if (['anwendung', 'version', 'exportiert_am', 'fotos', 'einstellungen', ...TABELLEN].includes(k)) continue;
    rest.push({ woher: harmlos(k), inhalt: sauber(v, k) }); h.merken('Unbekannte Bereiche. Sie sind verschlüsselt aufgehoben', harmlos(k));
  }
  return { tabellen, einstellungen, fotos, lager: lagerLesen(lager, h), stand: typeof d.exportiert_am === 'string' && !Number.isNaN(Date.parse(d.exportiert_am)) ? d.exportiert_am : null, rest, hinweise: h };
}

// ---------- So antwortet die bisherige App ----------
export const text = (v: unknown): string | null => (v === null || v === undefined || typeof v === 'object' ? null : String(v).trim() || null);
export type Treffer = { art: 'platz'; platz: string } | { art: 'box' | 'gegenstand' | 'packliste'; id: number } | null;
/** Wer den Code trägt: erst Plätze, dann Boxen, Gegenstände, Packlisten, jeweils der erste */
export function altScanner(a: Alt): (code: string) => Treffer {
  const m = new Map<string, Treffer>();
  for (const [art, t] of [['box', 'euroboxen'], ['gegenstand', 'artikel'], ['packliste', 'pakete']] as const) for (const z of a.tabellen[t]) {
    const c = text(z.barcode); if (c && !m.has(codeForm(c))) m.set(codeForm(c), { art, id: z.id });
  }
  return (code) => {
    for (const f of scanFormen(code)) { const p = platzAusCode(f, a.lager); if (p) return { art: 'platz', platz: p }; const t = m.get(f); if (t) return t; }
    return null;
  };
}
export const allePlaetze = (l: Lager): string[] => [...l.regale.flatMap((r) => Array.from({ length: r.ebenen }, (_, i) => `R:${r.id}:${i + 1}`)), ...l.orte.map((o) => `O:${o.id}`)];
export const platzEtikett = (p: string): string => { const [art, id, ebene] = p.split(':'); return art === 'R' ? `PLATZ-${id}${ebene}` : `PLATZ-O-${p.slice(2)}`; };

/** Für die Ansicht vor dem Übernehmen */
export function inhalt(a: Alt) {
  const t = a.tabellen;
  const plan = a.einstellungen.find((e) => e.name === 'raumplan')?.wert as { raeume?: unknown[] } | undefined;
  return {
    stand: a.stand, boxen: t.euroboxen.length, gegenstaende: t.artikel.length, stueck: t.artikel.reduce((n, x) => n + (Number(x.gesamtzahl) || 0), 0), packlisten: t.pakete.length,
    regale: a.lager.regale.map((r) => `${r.name} (${r.ebenen} Ebenen)`), orte: a.lager.orte.map((o) => o.name), raeume: Array.isArray(plan?.raeume) ? plan.raeume.length : 0,
    ausleihen: t.vorgaenge.filter((v) => v.typ === 'ausleihe').length, offen: t.vorgaenge.filter((v) => v.typ === 'ausleihe' && ['offen', 'teilweise'].includes(String(v.status))).length, rueckgaben: t.vorgaenge.filter((v) => v.typ === 'rueckgabe').length,
    vormerkungen: t.vormerkungen.length, inventuren: t.inventuren.length, mittelgeber: t.foerderer.length, anleitungen: t.anleitungen.length,
    wuensche: a.einstellungen.filter((e) => e.name.startsWith('wunsch:')).length, fotos: a.fotos.filter((f) => !f.name.startsWith('unterschrift:')).length, unterschriften: a.fotos.filter((f) => f.name.startsWith('unterschrift:')).length,
  };
}
export { platzText };
