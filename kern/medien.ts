/*
 * Bücher, Filme und Sprühdosen erkennen und nachschlagen. An fremde Dienste geht nur die ISBN oder der Filmtitel, sonst nichts,
 * und nur, wenn jemand in der Verwaltung auf „Nachschlagen“ tippt.
 */
import { istDose, type Dosenangabe, type Dosending } from './farben.ts';

export interface Buch { isbn?: string; autoren?: string; verlag?: string; jahr?: string; seiten?: number; sprache?: string; beschreibung?: string }
export interface Film { jahr?: string; fsk?: number; medium?: string; dauer?: number; regie?: string; genres?: string; beschreibung?: string; serie?: boolean; wikidata?: string }
export interface Farbe { marke?: string; linie?: string; code?: string; name?: string; hex?: string; deckkraft?: string; effekt?: string }

const pruefziffer = (z: string) => String((10 - ([...z.slice(0, 12)].reduce((s, x, i) => s + Number(x) * (i % 2 ? 3 : 1), 0) % 10)) % 10);
export const eanGut = (e: string) => /^\d{13}$/.test(e) && pruefziffer(e) === e[12];
/** ISBN mit 13 Ziffern, auch aus einer alten mit 10 Zeichen. null, wenn es keine ist */
export function isbn(code: string): string | null {
  let c = code.replace(/[\s-]/g, '').toUpperCase();
  if (/^97[89]\d{10}(\d{2}|\d{5})$/.test(c)) c = c.slice(0, 13); // dahinter steht manchmal der Preis
  if (/^97[89]\d{10}$/.test(c)) return eanGut(c) ? c : null;
  if (!/^\d{9}[\dX]$/.test(c) || [...c].reduce((s, x, i) => s + (x === 'X' ? 10 : Number(x)) * (10 - i), 0) % 11) return null;
  const z = `978${c.slice(0, 9)}`; return z + pruefziffer(z);
}
export type Holen = (url: string) => Promise<string>;
export const holen: Holen = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!r.ok) throw new Error(String(r.status));
  return r.text();
};
const SPRACHEN: Record<string, string> = { ger: 'Deutsch', deu: 'Deutsch', de: 'Deutsch', eng: 'Englisch', en: 'Englisch', fre: 'Französisch', fra: 'Französisch', fr: 'Französisch', spa: 'Spanisch', es: 'Spanisch', ita: 'Italienisch', it: 'Italienisch', tur: 'Türkisch', tr: 'Türkisch', ara: 'Arabisch', ar: 'Arabisch', pol: 'Polnisch', pl: 'Polnisch', rus: 'Russisch', ru: 'Russisch', ukr: 'Ukrainisch', uk: 'Ukrainisch' };
const jahrAus = (s: unknown) => /\b(1[5-9]\d\d|20\d\d)\b/.exec(String(s ?? ''))?.[1];
const person = (s: string) => { const n = s.replace(/\[[^\]]*\]/g, '').trim(); const m = /^([^,]+),\s*(.+)$/.exec(n); return m ? `${m[2]} ${m[1]}` : n; };
const kurztext = (t: unknown): string | undefined => {
  const s = String(t ?? '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  return (s.length <= 1500 ? s : `${s.slice(0, Math.max(s.slice(0, 1500).lastIndexOf('. ') + 1, 1200))} …`) || undefined;
};
const entziffern = (t: string) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, x: string) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (_, x: string) => String.fromCodePoint(Number(x))).replace(/&amp;/g, '&');
type Fund = Omit<Buch, 'isbn'> & { titel?: string; bild?: string };

async function ausDnb(i: string, h: Holen): Promise<Fund | null> {
  const x = await h(`https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&query=isbn%3D${i}&recordSchema=oai_dc&maximumRecords=1`);
  const alle = (n: string) => [...x.matchAll(new RegExp(`<dc:${n}\\b[^>]*>([^<]*)</dc:${n}>`, 'g'))].map((m) => entziffern(m[1]!).trim()).filter(Boolean);
  const titel = alle('title')[0]; if (!titel) return null;
  const leute = alle('creator'); const verfasser = leute.filter((c) => !/\[/.test(c) || /verfasser|herausgeber|autor/i.test(c)); const seiten = /(\d+)\s*(S\.|Seiten)/.exec(alle('format').join(' '))?.[1];
  return { titel: titel.split(' / ')[0]!.replace(' : ', ' – ').trim(), autoren: (verfasser.length ? verfasser : leute).map(person).join(', ') || undefined, verlag: alle('publisher')[0]?.split(' : ').pop()?.trim(), jahr: jahrAus(alle('date')[0]), seiten: seiten ? Number(seiten) : undefined, sprache: SPRACHEN[alle('language')[0] ?? ''] };
}
async function ausOpenLibrary(i: string, h: Holen): Promise<Fund | null> {
  const b = JSON.parse(await h(`https://openlibrary.org/api/books?bibkeys=ISBN:${i}&format=json&jscmd=data`))[`ISBN:${i}`];
  return b ? { titel: [b.title, b.subtitle].filter(Boolean).join(' – '), autoren: (b.authors ?? []).map((a: { name: string }) => a.name).join(', ') || undefined, verlag: b.publishers?.[0]?.name, jahr: jahrAus(b.publish_date), seiten: b.number_of_pages, bild: b.cover?.medium ?? b.cover?.large } : null;
}
async function ausGoogle(i: string, h: Holen): Promise<Fund | null> {
  const v = JSON.parse(await h(`https://www.googleapis.com/books/v1/volumes?q=isbn:${i}&maxResults=1`)).items?.[0]?.volumeInfo;
  return v ? { titel: [v.title, v.subtitle].filter(Boolean).join(' – '), autoren: v.authors?.join(', '), verlag: v.publisher, jahr: jahrAus(v.publishedDate), seiten: v.pageCount || undefined, sprache: SPRACHEN[v.language], beschreibung: kurztext(v.description) } : null;
}
export interface BuchFund { name: string; buch: Buch; bild: string }
/** Fragt drei Büchereien gleichzeitig, die Deutsche Nationalbibliothek hat Vorrang. null: nirgends bekannt */
export async function buchSuchen(code: string, h: Holen = holen): Promise<BuchFund | null> {
  const i = isbn(code); if (!i) throw new Error('Das ist keine ISBN. Sie steht hinten auf dem Buch, hat 13 Ziffern und beginnt mit 978 oder 979.');
  const r = await Promise.allSettled([ausDnb(i, h), ausOpenLibrary(i, h), ausGoogle(i, h)]);
  const q = r.flatMap((x) => (x.status === 'fulfilled' && x.value ? [x.value] : []));
  if (!q.length) { if (r.every((x) => x.status === 'rejected')) throw new Error('Die Büchereien antworten gerade nicht. Tragt das Buch von Hand ein oder versucht es später.'); return null; }
  const erstes = <K extends keyof Fund>(k: K): Fund[K] => q.find((x) => x[k])?.[k];
  const name = erstes('titel') ?? ''; const b = { isbn: i, autoren: erstes('autoren')?.slice(0, 300), verlag: erstes('verlag')?.slice(0, 120), jahr: erstes('jahr'), seiten: erstes('seiten'), sprache: erstes('sprache'), beschreibung: erstes('beschreibung') };
  return { name: name.length > 110 ? name.split(' – ')[0]!.slice(0, 120) : name, buch: Object.fromEntries(Object.entries(b).filter(([, v]) => v)), bild: erstes('bild') ?? `https://covers.openlibrary.org/b/isbn/${i}-M.jpg?default=false` };
}

export const FSK = [0, 6, 12, 16, 18]; export const MEDIEN = ['DVD', 'Blu-ray', '4K', 'VHS'];
export interface FilmFund { titel: string; film: Film; seite: string }
export async function filmSuchen(suche: string, h: Holen = holen): Promise<FilmFund[]> {
  const q = suche.replace(/\[[^\]]*\]|\([^)]*(dvd|blu|4k|uhd|edition|fsk)[^)]*\)/gi, ' ').replace(/\b(dvd|blu-?ray|4k|uhd|steelbook|special edition)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  if (q.length < 2) throw new Error('Tragt zuerst den Titel ein.');
  const frage = `SELECT ?item (SAMPLE(COALESCE(?t, ?te)) AS ?titel) (MIN(?j) AS ?jahr) (SAMPLE(?du) AS ?dauer) (SAMPLE(?fl) AS ?fsk) (SAMPLE(?ar) AS ?wiki) (MAX(?s) AS ?serie) (MIN(?rang) AS ?r) (GROUP_CONCAT(DISTINCT ?rl; separator=", ") AS ?regie) (GROUP_CONCAT(DISTINCT ?gl; separator=", ") AS ?genres) WHERE {
SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search ${JSON.stringify(q)}; mwapi:language "de"; mwapi:limit "30". ?item wikibase:apiOutputItem mwapi:item. ?rang wikibase:apiOrdinal true. }
?item wdt:P31 ?i. ?i wdt:P279* ?typ. VALUES ?typ { wd:Q11424 wd:Q5398426 } BIND(IF(?typ = wd:Q5398426, 1, 0) AS ?s)
OPTIONAL { ?item rdfs:label ?t FILTER(lang(?t)="de") } OPTIONAL { ?item rdfs:label ?te FILTER(lang(?te)="en") } OPTIONAL { ?item wdt:P577 ?d. BIND(YEAR(?d) AS ?j) } OPTIONAL { ?item wdt:P2047 ?du }
OPTIONAL { ?item wdt:P1981 ?f. ?f rdfs:label ?fl FILTER(lang(?fl)="de") } OPTIONAL { ?item wdt:P57 ?rr. ?rr rdfs:label ?rl FILTER(lang(?rl)="de") } OPTIONAL { ?item wdt:P136 ?g. ?g rdfs:label ?gl FILTER(lang(?gl)="de") }
OPTIONAL { ?ar schema:about ?item; schema:isPartOf <https://de.wikipedia.org/> } } GROUP BY ?item ORDER BY ?r LIMIT 8`;
  let d: { results?: { bindings?: Record<string, { value: string }>[] } };
  try { d = JSON.parse(await h(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(frage)}`)); } catch { throw new Error('Die Filmsuche antwortet gerade nicht. Tragt den Film von Hand ein oder versucht es später.'); }
  return (d.results?.bindings ?? []).filter((b) => b.titel).map((b) => {
    const v = (k: string) => b[k]?.value || undefined; const fsk = /\d+/.exec(v('fsk') ?? '')?.[0];
    const f: Film = { jahr: v('jahr'), fsk: fsk && FSK.includes(Number(fsk)) ? Number(fsk) : undefined, dauer: v('dauer') ? Math.round(Number(v('dauer'))) : undefined, regie: v('regie')?.slice(0, 200), genres: v('genres')?.split(', ').slice(0, 4).join(', '), serie: v('serie') === '1' || undefined, wikidata: v('item')?.split('/').pop() };
    return { titel: v('titel')!, seite: v('wiki') ?? '', film: Object.fromEntries(Object.entries(f).filter(([, x]) => x !== undefined)) };
  });
}
export async function filmBeschreibung(f: FilmFund, h: Holen = holen): Promise<string | undefined> {
  if (!f.seite) return undefined;
  try { return kurztext(JSON.parse(await h(`https://de.wikipedia.org/api/rest_v1/page/summary/${f.seite.split('/wiki/').pop()}`)).extract); } catch { return undefined; }
}

// ---------- Sprühdosen ----------
export const MARKEN: Record<string, string> = { montana: 'Montana', loop: 'Loop', molotow: 'Molotow', andere: 'Andere Marke' };
interface Tabelle { stand: string; montana: string[][]; loop: (string | number)[][]; molotow: string[][] }
export interface Dose extends Farbe { ean: string; kurz: string }
export const linieKurz = (l: string) => { const ml = /(\d+)\s?ml/i.exec(l)?.[1]; const s = l.replace(/\s*\d+\s?ml\b/i, ' ').replace(/\s+-\s+/, ' ').replace(/\b(Colors|Effect)\b/gi, ' ').replace(/\s+/g, ' ').trim(); return ml && ml !== '400' ? `${s} ${ml}ml` : s; };
const effekt = (t: string) => (/fluo|neon|flash|infra/i.test(t) ? 'neon' : /transparent|candy/i.test(t) ? 'transparent' : /chrome|metal|glitter|silver|copper/i.test(t) ? 'metallic' : /marble|crackle|granit|concrete|rust|chalk|nightglow|varnish/i.test(t) ? 'effekt' : undefined);
const DECK: Record<string, string> = { opaque: 'deckend', 'semi-opaque': 'halbdeckend', transparent: 'transparent' };
export function dosen(t: Tabelle): Dose[] {
  const eine = (marke: string, [ean, linie, code, name, hex, deck]: string[]): Dose => ({ marke, ean: ean!, linie: linie!, kurz: linieKurz(linie!), code: code || undefined, name, hex: hex || undefined, deckkraft: marke === 'loop' ? undefined : DECK[String(deck).toLowerCase()], effekt: effekt(`${linie} ${marke === 'molotow' ? name!.replace(/marble|granite/i, '') : name}`) });
  return [...t.montana.map((z) => eine('montana', z)), ...t.loop.map((z) => eine('loop', ['', ...z.map(String)])), ...t.molotow.map((z) => eine('molotow', z))];
}
export const doseName = (d: Dose) => [d.kurz, d.code, d.name].filter(Boolean).join(' ').slice(0, 120);
/** Dose zum Strichcode des Herstellers. Loop druckt seine Farbnummer in den Strichcode */
export function doseZuCode(alle: Dose[], code: string): Dose | null {
  const c = code.trim(); if (!eanGut(c)) return null;
  const da = alle.find((d) => d.ean === c); if (da) return da;
  if (!/^80210250[08]/.test(c)) return null;
  const maxi = c[8] === '8'; const passt = alle.filter((d) => d.marke === 'loop' && d.code?.replace(/\D/g, '') === c.slice(9, 12) && /^LP/i.test(d.code));
  return passt.find((d) => /MAXI/i.test(d.linie!) === maxi) ?? null;
}
const suchform = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function dosenSuchen(alle: Dose[], suche: string, hoechstens = 40): Dose[] {
  const w = suche.split(/\s+/).map(suchform).filter(Boolean); if (!w.length) return [];
  return alle.filter((d) => { const t = suchform(`${d.marke} ${d.linie} ${d.code ?? ''} ${d.name}`); return w.every((x) => t.includes(x)); }).slice(0, hoechstens);
}
/** Welche Dosen im Bestand meint der Strichcode des Herstellers? Marke und Farbnummer müssen stimmen, dieselbe Linie geht vor */
export function doseImBestand<T extends Dosending>(alle: Dose[], code: string, bestand: T[]): T[] {
  const d = doseZuCode(alle, code); if (!d?.code) return [];
  const l = bestand.filter((g) => istDose(g) && g.dose?.marke === d.marke && suchform(g.dose?.code ?? '') === suchform(d.code!)); const genau = l.filter((g) => suchform(g.dose?.linie ?? '') === suchform(d.linie!));
  return genau.length ? genau : l;
}
/** Für die Nachkaufliste: Strichcode und Artikelnummer des Herstellers, soweit bekannt */
export function bestellnummer(alle: Dose[], f: Farbe | Dosenangabe, code: string | null): { ean: string; nummer: string } {
  const passt = alle.filter((d) => f.code && d.marke === f.marke && suchform(d.code ?? '') === suchform(f.code)); const d = passt.find((x) => suchform(x.linie!) === suchform(f.linie ?? '')) ?? (passt.length === 1 ? passt[0] : undefined);
  const lp = f.marke === 'loop' ? /^LP\D*(\d{3})$/i.exec(f.code ?? '')?.[1] : undefined; const roh = lp && `80210250${/MAXI/i.test(f.linie ?? '') ? 8 : 0}${lp}`;
  const ean = d?.ean || (roh ? roh + pruefziffer(roh) : eanGut(code ?? '') ? code! : '');
  return { ean, nummer: f.marke === 'montana' && ean.startsWith('4048500') ? ean.slice(7) : '' };
}
let tabelle: Promise<Dose[]> | undefined;
export const dosenLaden = (): Promise<Dose[]> => (tabelle ??= fetch('./farbtabellen.json').then((r) => r.json()).then(dosen).catch(() => { tabelle = undefined; throw new Error('Die Farbtabelle lässt sich gerade nicht laden.'); }));
