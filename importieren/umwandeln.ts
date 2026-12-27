/*
 * Wandelt die Daten der bisherigen App in die neuen Tabellen um, noch ohne Verschlüsselung. Alle Nummern bleiben.
 * Offen bleibt nur, was in OFFEN steht. Alles andere, auch jedes unbekannte Feld, kommt nach „geheim“: Im Zweifel ist es verschlüsselt.
 */
import { codeForm, platzAusCode, platzText } from '../kern/regeln.ts';
import { allePlaetze, altScanner, platzEtikett, text, type Alt, type Hinweise, type Zeile } from './alt.ts';

export interface Neu { tabelle: string; werte: Record<string, unknown>; offen?: { spalte: 'mehr' | 'inhalt'; inhalt: unknown }; geheim?: unknown; zu: string }
export interface Soll { ist: unknown; code?: string; gegenstand?: number; platz?: string; tabelle?: string }
export interface Ergebnis { neu: Neu[]; soll: Soll[]; hinweise: Hinweise }

/** true = einfacher Wert oder Liste davon, Liste = erlaubte Felder darin */
type Plan = Record<string, true | string[]>;
const PRUEFUNGEN = ['id', 'bezeichnung', 'art', 'faellig', 'intervall_monate', 'sperren'];
const STAMM: Plan = { foerderer_id: true, erstellt_am: true, etikett_am: true, pruefungen: PRUEFUNGEN };
const FARBE = ['marke', 'linie', 'code', 'name', 'hex', 'deckkraft', 'effekt'];
const OFFEN = {
  box: STAMM,
  gegenstand: { ...STAMM, anschaffung: true, preis: true, verbrauch: true, mindestbestand: true, art: true, farbe: FARBE, buch: ['isbn', 'autoren', 'verlag', 'jahr', 'seiten', 'sprache', 'beschreibung'],
    film: ['jahr', 'fsk', 'medium', 'dauer', 'regie', 'genres', 'beschreibung', 'serie', 'wikidata'] },
  vorgang: { defekt: true, ganze_box_id: true, ganze_box_ids: true, pakete: ['id', 'name'], schaden_erledigt: true, wunsch_erledigt: true, erledigt_am: true, fsk_bestaetigt: true, vormerkung_id: true },
  position: { verbraucht: true, merkmal: ['art', ...FARBE] },
  packliste: { name: true, barcode: true, beschreibung: true, erstellt_am: true, etikett_am: true, eintraege: ['typ', 'id', 'menge'] },
  vormerkung: { von: true, bis: true, status: true, box_id: true, erstellt_am: true, vorgang_id: true, abgeholt_am: true, storniert_am: true, positionen: ['artikel_id', 'artikel_name', 'menge'] },
  mittelgeber: { name: true, jahr: true, zweckbindung_bis: true, erstellt_am: true },
  inventur: { bereich: true, mit_inhalt: true, status: true, start: true, ende: true },
  anleitung: { titel: true, text: true, seiten: true, erstellt_am: true, geaendert_am: true, zu: ['typ', 'id'], stil: ['farbe', 'gross', 'strichcode', 'thema', 'layout', 'foto', 'personen', 'dauer', 'alter', 'zeichen'] },
  wunsch: { schluessel: true, zeit: true, art: true, stimmen: true, status: true, hex: true, erledigt_am: true, anleitung: true },
} satisfies Record<string, Plan>;
/** Bekannt und mit Absicht verschlüsselt. Was in keiner Liste steht, nennt der Bericht */
const GEHEIM = new Set(['name', 'person', 'bemerkung', 'wunsch', 'zustand_rueckgabe', 'unterschrift', 'meldung_details', 'fehlteile_bei_ausleihe', 'dosen_fremd', 'anmerkungen', 'historie', 'lagerort', 'projekt', 'aktenzeichen', 'ansprechpartner',
  'funde', 'ergebnis', 'text', 'notiz', 'platz_alt', 'barcode_alt', 'status_alt', 'zahl_alt', 'telefon', 'kontakt']);
const EINSTELLUNGEN_OFFEN = /^(raumplan|etiketten|thema|anleitung_frei|anleitung_aufrufe|statistik:\d{4}-\d\d)$/;

const leer = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
const einfach = (v: unknown): boolean => (Array.isArray(v) ? v.every((x) => x === null || typeof x !== 'object') : v === null || typeof v !== 'object');
const nur = (v: unknown, felder: string[]): unknown => (Array.isArray(v) ? v.map((x) => nur(x, felder)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => felder.includes(k) && einfach(x))) : null);

export function umwandeln(a: Alt, fotoNummer: Map<string, string>): Ergebnis {
  const h = a.hinweise.kopie(); const neu: Neu[] = []; const soll: Soll[] = []; const t = a.tabellen;
  const scan = altScanner(a);
  const boxen = new Map(t.euroboxen.map((b) => [b.id, b])); const teile = new Map(t.artikel.map((x) => [x.id, x])); const vorgaenge = new Map(t.vorgaenge.map((v) => [v.id, v]));
  const nummer = (v: unknown, da: Map<number, unknown>): number | null => (typeof v === 'number' && da.has(v) ? v : null);

  const trennen = (art: keyof typeof OFFEN, z: Record<string, unknown>, vergeben: string[]) => {
    const plan: Plan = OFFEN[art]; const offen: Record<string, unknown> = {}; const geheim: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(z)) {
      if (leer(v) || vergeben.includes(k)) continue;
      const p = plan[k];
      if (p === true && einfach(v)) offen[k] = v;
      else if (Array.isArray(p)) { const x = nur(v, p); offen[k] = x; if (JSON.stringify(x) !== JSON.stringify(v)) geheim[k] = v; } // was dabei wegfiel, bleibt vollständig im verschlüsselten Teil
      else { geheim[k] = v; if (!GEHEIM.has(k)) h.merken('Unbekannte Angaben. Sie sind verschlüsselt aufgehoben', `${art}: ${k}`); }
    }
    return { offen, geheim };
  };
  const dazu = (tabelle: string, zu: string, werte: Record<string, unknown>, spalte: 'mehr' | 'inhalt', offen: unknown, geheim: Record<string, unknown>) =>
    neu.push({ tabelle, zu, werte, offen: { spalte, inhalt: offen }, ...(Object.keys(geheim).length ? { geheim } : {}) });
  const rest = [...a.rest];

  const zahl = (v: unknown, wo: string, geheim: Record<string, unknown>, feld: string): number => {
    const n = Number(v ?? 0);
    if (Number.isInteger(n) && n >= 0 && n <= 100000) return n;
    geheim.zahl_alt = { ...(geheim.zahl_alt as object), [feld]: v }; h.merken('Eine Anzahl war ungültig und wurde angepasst. Bitte nachzählen', wo);
    return Number.isFinite(n) ? Math.min(100000, Math.max(0, Math.floor(n))) : 0;
  };
  const name = (z: Record<string, unknown>, feld: string, was: string) => { const n = text(z[feld]); if (!n) h.merken('Einträge ohne Namen', `${was} ${z.id}`); return n ?? `${was} ${z.id} ohne Namen`; };
  /** Gibt es den Platz noch? Ganz alte Freitexte wie „Regal A 3“ werden zum Platz, wie es die bisherige App beim Start macht */
  const platz = (z: Zeile, wo: string, geheim: Record<string, unknown>): string | null => {
    const p = text(z.platz);
    if (p && platzText(p, a.lager)) return p;
    if (p) { geheim.platz_alt = p; h.merken('Der Platz existiert nicht mehr. Bitte neu zuordnen', wo); return null; }
    const m = /regal\s*([a-z0-9]{1,3})\s*[-.,/ ]*\s*(?:ebene\s*)?(\d{1,2})\b/i.exec(text(z.lagerort) ?? '');
    const q = m && `R:${m[1]!.toUpperCase()}:${Number(m[2])}`;
    return q && platzText(q, a.lager) ? q : null;
  };
  /** Trägt noch etwas anderes diesen Code, behält ihn, wer bisher beim Scannen erschien */
  const code = (z: Zeile, art: 'box' | 'gegenstand' | 'packliste', wo: string, geheim: Record<string, unknown>): string | null => {
    const c = text(z.barcode); if (!c) return null;
    const w = scan(c);
    if (w && w.art === art && 'id' in w && w.id === z.id) return c;
    geheim.barcode_alt = c; h.merken('Der Barcode gehörte schon etwas anderem und wurde entfernt. Hier braucht es ein neues Etikett', `${wo}: ${c}`);
    return null;
  };
  let naechsteBox = Math.max(0, ...[...t.euroboxen, ...t.artikel, ...t.pakete].map((b) => Number(/^BOX-(\d{1,12})$/.exec(codeForm(text(b.barcode) ?? ''))?.[1] ?? 0)));

  // ---------- Regale, Boxen, Gegenstände ----------
  dazu('einstellungen', 'einstellung:lager', { name: 'lager' }, 'inhalt', a.lager, {});
  for (const p of allePlaetze(a.lager)) {
    soll.push({ platz: p, ist: platzText(p, a.lager) });
    const e = platzEtikett(p); const w = platzAusCode(codeForm(e), a.lager)!;
    soll.push({ code: e, ist: `platz:${w}` });
    if (w !== p) h.merken('Zwei Regalfächer haben dasselbe Etikett. Beim Scannen gilt wie bisher das erste', `${e} meint ${platzText(w, a.lager)}, nicht ${platzText(p, a.lager)}`);
  }
  for (const b of t.euroboxen) {
    const n = name(b, 'name', 'Box'); const { offen, geheim } = trennen('box', b, ['id', 'barcode', 'name', 'platz']);
    let c = code(b, 'box', n, geheim);
    if (!c) { c = `BOX-${String(++naechsteBox).padStart(4, '0')}`; h.merken('Boxen ohne eigenen Barcode haben einen neuen bekommen. Bitte Etikett drucken', `${n}: ${c}`); }
    dazu('boxen', `box:${b.id}`, { id: b.id, code: c, name: n, platz: platz(b, n, geheim), foto: fotoNummer.get(`box:${b.id}`) ?? null }, 'mehr', offen, geheim);
  }
  const weg = new Map<number, number>();
  for (const x of t.artikel) {
    const n = name(x, 'name', 'Gegenstand'); const { offen, geheim } = trennen('gegenstand', x, ['id', 'barcode', 'name', 'gesamtzahl', 'eurobox_id', 'platz', 'status']);
    const box = nummer(x.eurobox_id, boxen);
    if (x.eurobox_id && !box) h.merken('Die Box dazu gibt es nicht mehr. Der Gegenstand liegt jetzt ohne Box', n);
    let status = String(x.status ?? 'verfuegbar');
    if (!['verfuegbar', 'defekt', 'ausgemustert'].includes(status)) { geheim.status_alt = status; status = 'defekt'; h.merken('Unbekannter Zustand. Gilt bis zur Klärung als defekt', n); }
    let p: string | null = null;
    if (!box) p = platz(x, n, geheim);
    else if (text(x.platz)) { geheim.platz_alt = x.platz; h.merken('Lag laut Sicherung in einer Box und zugleich an einem eigenen Platz. Es gilt die Box', n); }
    dazu('gegenstaende', `gegenstand:${x.id}`, { id: x.id, code: code(x, 'gegenstand', n, geheim), name: n, gesamtzahl: zahl(x.gesamtzahl, n, geheim, 'gesamtzahl'), box, platz: p, status, foto: fotoNummer.get(`artikel:${x.id}`) ?? null }, 'mehr', offen, geheim);
  }

  // ---------- Ausleihen und Rückgaben ----------
  const echt = new Set<number>();
  for (const v of t.vorgaenge) {
    if (v.typ !== 'ausleihe' && v.typ !== 'rueckgabe') { rest.push({ woher: 'vorgaenge', inhalt: v }); h.merken('Vorgänge unbekannter Art. Sie sind aufgehoben, zählen aber nicht mit', `Nr. ${v.id}`); continue; }
    echt.add(v.id);
    const { offen, geheim } = trennen('vorgang', v, ['id', 'typ', 'datum', 'status', 'rueckgabe_geplant', 'person']);
    if (!leer(v.person)) geheim.name = v.person; // heißt in der neuen App so
    const zu = `uebernahme:${v.id}`;
    dazu('vorgaenge', zu, { id: v.id, art: v.typ, auftrag: zu, datum: text(v.datum) ?? '', status: text(v.status) ?? 'abgeschlossen', rueckgabe_geplant: text(v.rueckgabe_geplant) }, 'mehr', offen, geheim);
  }
  const positionen = new Map(t.vorgang_positionen.filter((p) => echt.has(p.vorgang_id as number)).map((p) => [p.id, p]));
  for (const p of t.vorgang_positionen) {
    if (!positionen.has(p.id)) { rest.push({ woher: 'vorgang_positionen', inhalt: p }); h.merken('Zeilen einer Ausleihe, die es nicht mehr gibt. Sie sind aufgehoben, zählen aber nicht mit', `Nr. ${p.id}`); continue; }
    const wo = `Ausleihe ${p.vorgang_id}`; const { offen, geheim } = trennen('position', p, ['id', 'vorgang_id', 'artikel_id', 'artikel_name', 'menge', 'menge_zurueck', 'bezug_position_id']);
    const menge = zahl(p.menge, wo, geheim, 'menge'); let zurueck = zahl(p.menge_zurueck, wo, geheim, 'menge_zurueck');
    if (zurueck > menge) { geheim.zahl_alt = { ...(geheim.zahl_alt as object), menge_zurueck: zurueck }; zurueck = menge; h.merken('Mehr zurückgegeben als ausgeliehen. Gilt als vollständig zurück', wo); }
    const g = nummer(p.artikel_id, teile);
    if (g && vorgaenge.get(p.vorgang_id as number)!.typ === 'ausleihe') weg.set(g, (weg.get(g) ?? 0) + menge - zurueck);
    if (!g && menge > zurueck && ['offen', 'teilweise'].includes(String(vorgaenge.get(p.vorgang_id as number)!.status)) && vorgaenge.get(p.vorgang_id as number)!.typ === 'ausleihe') h.merken('Noch ausgeliehen, aber der Gegenstand ist gelöscht', `${wo}: ${text(p.artikel_name) ?? 'ohne Namen'}`);
    dazu('positionen', `position:${p.id}`, { id: p.id, vorgang: p.vorgang_id, gegenstand: g, name: text(p.artikel_name) ?? 'ohne Namen', menge, menge_zurueck: zurueck, bezug: nummer(p.bezug_position_id, positionen) }, 'mehr', offen, geheim);
  }
  for (const n of neu) if (n.tabelle === 'gegenstaende') {
    const w = n.werte as { id: number; name: string; gesamtzahl: number; platz: string | null }; const aus = weg.get(w.id) ?? 0;
    if (aus > w.gesamtzahl) h.merken('Mehr ausgeliehen als vorhanden. Bitte nachzählen', w.name);
    soll.push({ gegenstand: w.id, ist: [w.gesamtzahl, aus, w.platz] });
  }

  // ---------- Alles Übrige ----------
  for (const [art, tabelle] of [['packliste', 'pakete'], ['vormerkung', 'vormerkungen'], ['mittelgeber', 'foerderer'], ['inventur', 'inventuren'], ['anleitung', 'anleitungen']] as const) for (const z of t[tabelle]) {
    const { offen, geheim } = trennen(art, z, art === 'vormerkung' ? ['id', 'person'] : ['id']);
    if (art === 'vormerkung' && !leer(z.person)) geheim.name = z.person;
    if (art === 'packliste' && offen.barcode && !code(z, art, text(z.name) ?? `Packliste ${z.id}`, geheim)) delete offen.barcode;
    dazu('eintraege', `${art}:${z.id}`, { art, id: z.id, zu: `${art}:${z.id}` }, 'inhalt', offen, geheim);
  }
  let w = 0;
  for (const e of a.einstellungen) {
    if (e.name.startsWith('wunsch:') && e.wert && typeof e.wert === 'object') { const { offen, geheim } = trennen('wunsch', { ...e.wert, schluessel: e.name }, []); w++; dazu('eintraege', `wunsch:${w}`, { art: 'wunsch', id: w, zu: `wunsch:${w}` }, 'inhalt', offen, geheim); continue; }
    const offen = EINSTELLUNGEN_OFFEN.test(e.name);
    if (!offen && e.name !== 'vertrag') h.merken('Unbekannte Einstellungen. Sie sind verschlüsselt aufgehoben', e.name);
    dazu('einstellungen', `einstellung:${e.name}`, { name: e.name }, 'inhalt', offen ? e.wert : null, offen ? {} : { wert: e.wert });
  }
  for (const f of a.fotos) {
    const nr = fotoNummer.get(f.name);
    neu.push({ tabelle: 'bilder', zu: `bild:${f.name}`, werte: { name: f.name, ...(nr ? { foto: nr } : {}) }, ...(nr ? {} : { geheim: { bild: f.bild } }) });
    const m = /^(box|artikel|unterschrift|anleitung):(\d+)/.exec(f.name);
    const da = m && { box: boxen, artikel: teile, unterschrift: vorgaenge, anleitung: new Map(t.anleitungen.map((x) => [x.id, x])) }[m[1] as 'box']!.has(Number(m[2]));
    if (!da && !f.name.startsWith('anbild:')) h.merken('Bilder, zu denen nichts mehr gehört. Sie sind aufgehoben', f.name);
    else if (!nr && istOffenesBild(f.name)) h.merken('Fotos, die der Server nicht annimmt. Sie sind verschlüsselt aufgehoben, bitte neu fotografieren', f.name);
  }
  rest.forEach((r, i) => dazu('eintraege', `rest:${i + 1}`, { art: 'rest', id: i + 1, zu: `rest:${i + 1}` }, 'inhalt', {}, { woher: r.woher, inhalt: r.inhalt }));

  // ---------- Was danach gelten muss ----------
  for (const c of new Set([...t.euroboxen, ...t.artikel, ...t.pakete].map((z) => text(z.barcode)).filter((c): c is string => !!c && [...c].length <= 128))) {
    const x = scan(c)!; soll.push({ code: c, ist: x.art === 'platz' ? `platz:${x.platz}` : `${x.art}:${x.id}` });
  }
  for (const tabelle of ['boxen', 'gegenstaende', 'vorgaenge', 'positionen', 'eintraege', 'einstellungen', 'bilder']) soll.push({ tabelle, ist: neu.filter((n) => n.tabelle === tabelle).length });
  return { neu, soll, hinweise: h };
}
/** Diese Bilder zeigt später auch der Katalog, sie liegen offen auf dem Server. Unterschriften und alles Unbekannte nie */
export const istOffenesBild = (n: string): boolean => /^(box:\d+|artikel:\d+|anleitung:\d+:\d+|anbild:.+)$/.test(n);
