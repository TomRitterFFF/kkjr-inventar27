/* Was alle Seiten der Verwaltung brauchen */
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { plaetzeVon, platzVon, type Fund, type Gegenstand } from '../abgleich/bestand.ts';
import { auftragBauen, auftragSenden, hochladen, KeineVerbindung, ServerAbsage, type Auftrag } from '../abgleich/server.ts';
import { allesNachladen, type Mittelgeber, type Prueftermin, type VBox, type Verwaltungslage, type VGegenstand } from '../abgleich/verwaltung.ts';
import { Hinweis, Knopf, VerwaltungsSeite, type MenuePunkt, type Wahl } from '../bausteine/index.tsx';
import { gleiche } from '../kern/farben.ts';
import { codeForm, fachVon, plaetze, platzText, scanFormen } from '../kern/regeln.ts';
import { verschliessen } from '../kern/schluessel.ts';
import { einsetzen, gleich, zusammenfuehren, type Strittig } from '../kern/zusammen.ts';
import { tag } from '../kiosk/gemeinsam.tsx';

export type Ziel = { art: 'box' | 'gegenstand' | 'packliste' | 'reiter' | 'etikett' | 'anleitung' | 'neu'; id: number | string };
/** amTablet: hinter der PIN. Was nur die Leitung darf, geht dort nicht */
export interface Rahmen { punkte: MenuePunkt[]; aktiv: string; wahl: (id: string, ziel?: Ziel) => void; sitzung: Sitzung; amTablet: boolean; v: Verwaltungslage; ziel?: Ziel; /** öffnet die Kamera, fehlt am Tablet */ scannen?: () => void }

export const VSeite = ({ r, titel, text, oben, reiter, fenster, tun, children }: { r: Rahmen; titel: string; text: string; oben?: ComponentChildren; reiter?: ComponentChildren; fenster?: ComponentChildren; tun?: Tun; children?: ComponentChildren }) => (
  <VerwaltungsSeite punkte={r.punkte} aktiv={r.aktiv} wahl={r.wahl} titel={titel} text={text} oben={oben} reiter={reiter} fenster={fenster} scannen={r.scannen}>
    {r.v.lage.verbindung === 'weg' && <Hinweis art="achtung">Der Server antwortet gerade nicht. Was ihr seht, kann veraltet sein, und Ändern geht erst wieder mit Internet.</Hinweis>}
    {tun?.anzeige}{children}
  </VerwaltungsSeite>
);

export interface Tun { laeuft: boolean; fehler: string; /** liefert false, damit ein Scan gleich „hat nicht geklappt“ melden kann */ setFehler: (t: string) => false; setGut: (t: string) => void; anzeige: ComponentChildren; los: (was: () => Promise<string | void>) => Promise<boolean>; senden: <T = { fassung: number }>(weg: string, d: object, geheim?: { inhalt: object | null; zu?: string }) => Promise<T> }
/** Ändern: „Gespeichert“ erst, wenn der Server geantwortet hat und die neue Liste da ist. Kam keine Antwort, zählt derselbe Auftrag beim nächsten Versuch nur einmal */
export function useTun(sitzung: Sitzung): Tun {
  const [laeuft, setLaeuft] = useState(false); const [fehler, zeigeFehler] = useState(''); const setFehler = (t: string) => { zeigeFehler(t); return false as const; }; const [gut, setGut] = useState('');
  const offen = useRef<{ kennung: string; auftrag: Auftrag } | null>(null); const gerade = useRef(false);
  const senden: Tun['senden'] = async <T,>(weg: string, d: object, geheim?: { inhalt: object | null; zu?: string }) => {
    const kennung = JSON.stringify([weg, d, geheim]);
    const auftrag = offen.current?.kennung === kennung ? offen.current.auftrag : await auftragBauen(weg, async (nr) => ({ ...d, ...(geheim ? { geheim: geheim.inhalt && await verschliessen(geheim.inhalt, sitzung.schluessel!.schloss, geheim.zu ?? nr) } : {}) }));
    offen.current = { kennung, auftrag };
    try { const r = await auftragSenden<T>(auftrag); offen.current = null; await allesNachladen(); return r; } catch (e) { if (!(e instanceof KeineVerbindung)) { offen.current = null; await allesNachladen(); } throw e; }
  };
  const los: Tun['los'] = async (was) => {
    if (gerade.current) return false;
    gerade.current = true; setLaeuft(true); setFehler(''); setGut('');
    try { const t = await was(); if (t) setGut(t); return true; } catch (e) { setFehler(e instanceof KeineVerbindung ? 'Keine Antwort vom Server. Versucht es bitte noch einmal, es zählt nur einmal.' : (e as Error).message); return false; } finally { gerade.current = false; setLaeuft(false); }
  };
  return { laeuft, fehler, setFehler, setGut, los, senden, anzeige: fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : gut ? <Hinweis art="gut">{gut}</Hinweis> : null };
}

interface Offen<F> { fassung: number; alt: F; f: F; wartet: boolean; hinweis: boolean; strittig: Strittig[] }
/** Ein Formular, das auch jemand anderes offen haben kann. Kommt ihm jemand zuvor, stehen danach beide Änderungen im Formular, und nur bei derselben Angabe wird gefragt. jetzt: der gespeicherte Stand, fehlt bei Neuem */
export function useGemeinsam<F extends object>(anfang: { fassung: number; form: F; /** Entwurf, der schon weiter war */ f?: F }, jetzt: { fassung: number; form: F } | undefined, name: (pfad: string[]) => string | undefined, wert?: (pfad: string[], meins: unknown) => string | undefined) {
  const [s, set] = useState<Offen<F>>({ fassung: anfang.fassung, alt: anfang.form, f: anfang.f ?? anfang.form, wartet: false, hinweis: false, strittig: [] });
  if (jetzt && (jetzt.fassung !== s.fassung || !gleich(jetzt.form, s.alt)) && (jetzt.fassung === s.fassung || s.wartet || (jetzt.fassung > s.fassung && gleich(s.f, s.alt)))) {
    const z = zusammenfuehren(s.alt, s.f, jetzt.form); const neu = (x: Strittig) => !z.strittig.some((y) => gleich(y.pfad, x.pfad));
    set({ ...s, fassung: jetzt.fassung, alt: jetzt.form, f: z.ergebnis, wartet: false, strittig: [...s.strittig.filter(neu), ...z.strittig] });
  }
  const zeigen = (x: Strittig) => wert?.(x.pfad, x.meins) ?? (x.meins === undefined || x.meins === null || x.meins === '' ? 'nichts' : typeof x.meins === 'boolean' ? (x.meins ? 'Ja' : 'Nein') : typeof x.meins === 'object' ? '' : String(x.meins));
  return {
    f: s.f, fassung: s.fassung, alt: s.alt, geaendert: !gleich(s.f, s.alt),
    setF: (tun: (a: F) => F) => set((x) => ({ ...x, f: tun(x.f) })), setzen: (neu: Partial<F>) => set((x) => ({ ...x, f: { ...x.f, ...neu } })),
    verwerfen: () => set((x) => ({ ...x, f: x.alt, hinweis: false, strittig: [] })),
    /** Ist gespeichert, das Formular bleibt aber offen */
    fertig: (fassung: number) => set((x) => ({ ...x, fassung, alt: x.f, hinweis: false, strittig: [] })),
    /** Umschließt das Senden: War jemand schneller, wird zusammengeführt statt abgebrochen */
    sicher: async <T,>(was: () => Promise<T>): Promise<T> => { try { return await was(); } catch (e) { if (!(e instanceof ServerAbsage) || e.art !== 'veraltet') throw e; set((x) => ({ ...x, wartet: true, hinweis: true })); throw new Error(''); } },
    anzeige: s.hinweis || s.strittig.length ? <><Hinweis art="achtung">Jemand anderes hat das gerade geändert. Es steht jetzt mit im Formular, eure eigenen Änderungen sind noch da. Schaut kurz drüber und speichert dann noch einmal.</Hinweis>
      {s.strittig.map((x) => { const t = zeigen(x); return <Hinweis key={x.pfad.join()} art="achtung" rechts={<Knopf onClick={() => set((y) => ({ ...y, f: einsetzen(y.f, x), strittig: y.strittig.filter((z) => z !== x) }))}>Meins nehmen</Knopf>}><b>{name(x.pfad) ?? 'Eine Angabe'}</b> habt ihr beide geändert.{t && ` Bei euch stand: ${t.length > 80 ? `${t.slice(0, 80)} …` : t}`}</Hinweis>; })}</> : null,
  };
}

export const passt = (suche: string, ...x: (string | number | null | undefined)[]) => { const w = suche.trim().toLowerCase().split(/\s+/); const t = x.filter(Boolean).join(' ').toLowerCase(); return w.every((y) => t.includes(y)); };
export const datum = (d: string | null | undefined) => (d ? new Date(d.length > 10 ? d.replace(' ', 'T') : `${d}T12:00:00`).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–');
export const zeitpunkt = (d: string) => `${new Date(d.replace(' ', 'T')).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })} Uhr`;
export const mehrzahl = (n: number, eins: string, viele: string) => `${n.toLocaleString('de-DE')} ${n === 1 ? eins : viele}`;
export const euro = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
export const nameVon = (m: Map<string, { name?: string }>, zu: string, sitzung: Sitzung) => (sitzung.schluessel ? m.get(zu)?.name?.trim() || 'ohne Namen' : 'Name nicht sichtbar');
export const Tippt = ({ was }: { was: string }) => <section class="karte nur-breit"><p class="leise">Tippt in der Liste auf {was}.</p></section>;

export const platzWahl = (v: Verwaltungslage): Wahl[] => plaetze(v.lage.lager).map((p) => ({ wert: p.platz, name: platzText(p.platz, v.lage.lager)!, gruppe: p.platz.startsWith('R:') ? (fachVon(p.platz) ? v.lage.lager.regale.find((x) => x.id === fachVon(p.platz)!.regal)!.name : 'Regale') : 'Sonstige Orte' }));
export const boxWahl = (v: Verwaltungslage): Wahl[] => v.boxen.map((b) => ({ wert: `B:${b.id}`, name: b.name, gruppe: 'In einer Box' }));
/** Der Strichcode des Herstellers steht auf jeder Dose einer Farbe. Hat ein Eintrag davon noch kein Fach, ist beim Einräumen der gemeint */
export const gemeint = (v: Verwaltungslage, g: Gegenstand, code: string): Gegenstand => (scanFormen(code).includes(codeForm(g.code ?? '')) || !fachVon(g.platz) ? g : gleiche(g, v.lage.gegenstaende).find((x) => !fachVon(x.platz)) ?? g);
export const ohnePlatz = (v: Verwaltungslage) => ({ boxen: v.boxen.filter((b) => !b.platz), dinge: v.gegenstaende.filter((g) => !g.box && !g.platz && g.status !== 'ausgemustert') });
export const imRegal = (v: Verwaltungslage, platz: string) => ({ boxen: v.boxen.filter((b) => b.platz === platz), dinge: v.gegenstaende.filter((g) => !g.box && plaetzeVon(g, v.lage).includes(platz)) });
export const faelligBis = tag(30);
/** Prüftermine aller Boxen und Gegenstände, der dringendste zuerst */
export const pruefungen = (v: Verwaltungslage) => [...v.boxen.map((x) => ({ art: 'box' as const, x })), ...v.gegenstaende.filter((g) => g.status !== 'ausgemustert').map((x) => ({ art: 'gegenstand' as const, x }))]
  .flatMap(({ art, x }) => (x.mehr.pruefungen ?? []).filter((p) => p.faellig).map((p) => ({ art, id: x.id, name: x.name, p }))).sort((a, b) => a.p.faellig!.localeCompare(b.p.faellig!));
/** „fällig am“ oder „läuft ab am“, und ob es schon vorbei ist */
export const terminText = (p: Prueftermin) => { const vorbei = !!p.faellig && p.faellig < tag(0); return p.faellig ? `${p.art === 'ablauf' ? (vorbei ? 'abgelaufen am' : 'läuft ab am') : vorbei ? 'war fällig am' : 'fällig am'} ${datum(p.faellig)}` : 'ohne Termin'; };
/** Etwas darin ist defekt oder aufgebraucht. Was nur ausgeliehen ist, kommt ja wieder */
export const unvollstaendig = (_: VBox, drin: VGegenstand[]) => drin.some((g) => g.status === 'defekt' || (g.status === 'verfuegbar' && !g.gesamtzahl));
/** Bis dahin darf nichts verkauft oder weggegeben werden. tage: wie lange vorher es schon auffallen soll */
export const bindungEndet = (m: Mittelgeber, tage: number) => !!m.zweckbindung_bis && m.zweckbindung_bis >= tag(0) && m.zweckbindung_bis <= tag(tage);
/** Alles, wovon weniger da ist, als das Team haben möchte */
export const nachkaufen = (v: Verwaltungslage) => v.gegenstaende.filter((g) => g.mehr.mindestbestand && g.status !== 'ausgemustert' && g.gesamtzahl < g.mehr.mindestbestand);
export const ding = (v: Verwaltungslage, id: number | null) => v.gegenstaende.find((g) => g.id === id);
export const zielAus = (f: Fund): [string, Ziel] | null => (f?.art === 'box' ? ['boxen', { art: 'box', id: f.box.id }] : f?.art === 'gegenstand' ? ['gegenstaende', { art: 'gegenstand', id: f.gegenstand.id }] : f?.art === 'packliste' ? ['packlisten', { art: 'packliste', id: f.packliste.id }] : null);
export const liegt = (g: Gegenstand, v: Verwaltungslage) => platzVon(g, v.lage);

/** Fotos vom Handy sind oft 5 MB groß: vorher verkleinern. Angaben zum Aufnahmeort fallen dabei weg */
export async function fotoHochladen(datei: Blob): Promise<string> {
  const b = await createImageBitmap(datei).catch(() => { throw new Error('Dieses Foto lässt sich nicht öffnen. Nehmt bitte ein anderes.'); });
  const m = Math.min(1, 1280 / Math.max(b.width, b.height)); const c = document.createElement('canvas'); c.width = Math.round(b.width * m); c.height = Math.round(b.height * m);
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close();
  const jpg = await new Promise<Blob | null>((ok) => { c.toBlob(ok, 'image/jpeg', 0.82); });
  return (await hochladen<{ foto: string }>('fotos', new Uint8Array(await jpg!.arrayBuffer()))).foto;
}
/** Titelbild zu einem Buch. undefined, wenn es keines gibt: Ohne Bild geht es auch */
export async function fotoAusNetz(adresse: string): Promise<string | undefined> {
  try { const t = await fetch(adresse, { signal: AbortSignal.timeout(10000), referrerPolicy: 'no-referrer', credentials: 'omit' }); return t.ok ? await fotoHochladen(await t.blob()) : undefined; } catch { return undefined; }
}
export const Weiterknopf = ({ r, zu, ziel, children }: { r: Rahmen; zu: string; ziel?: Ziel; children: ComponentChildren }) => <Knopf dehnen onClick={() => r.wahl(zu, ziel)}>{children}</Knopf>;
/** In Fenstern, die einen Barcode brauchen: am Handy geht das mit der Kamera */
export const Kameraknopf = ({ r }: { r: Rahmen }) => (r.scannen ? <span class="nur-handy"><Knopf symbol="kamera" onClick={r.scannen}>Mit der Kamera scannen</Knopf></span> : null);
