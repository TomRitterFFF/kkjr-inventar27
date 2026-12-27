/* Was alle Seiten der Verwaltung brauchen */
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { platzVon, type Fund, type Gegenstand } from '../abgleich/bestand.ts';
import { auftragBauen, auftragSenden, hochladen, KeineVerbindung, type Auftrag } from '../abgleich/server.ts';
import { allesNachladen, type Verwaltungslage } from '../abgleich/verwaltung.ts';
import { Hinweis, Karte, Knopf, VerwaltungsSeite, type MenuePunkt, type Wahl } from '../bausteine/index.tsx';
import { plaetze, platzText } from '../kern/regeln.ts';
import { verschliessen } from '../kern/schluessel.ts';
import { tag } from '../kiosk/gemeinsam.tsx';

export type Ziel = { art: 'box' | 'gegenstand' | 'packliste' | 'reiter' | 'etikett'; id: number | string };
/** amTablet: hinter der PIN. Was nur die Leitung darf, geht dort nicht */
export interface Rahmen { punkte: MenuePunkt[]; aktiv: string; wahl: (id: string, ziel?: Ziel) => void; sitzung: Sitzung; amTablet: boolean; v: Verwaltungslage; ziel?: Ziel }

export const VSeite = ({ r, titel, text, oben, fenster, tun, children }: { r: Rahmen; titel: string; text: string; oben?: ComponentChildren; fenster?: ComponentChildren; tun?: Tun; children?: ComponentChildren }) => (
  <VerwaltungsSeite punkte={r.punkte} aktiv={r.aktiv} wahl={r.wahl} titel={titel} text={text} oben={oben} fenster={fenster}>
    {r.v.lage.verbindung === 'weg' && <Hinweis art="achtung">Der Server antwortet gerade nicht. Was ihr seht, kann veraltet sein, und Ändern geht erst wieder mit Internet.</Hinweis>}
    {tun?.anzeige}{children}
  </VerwaltungsSeite>
);

export interface Tun { laeuft: boolean; fehler: string; setFehler: (t: string) => void; setGut: (t: string) => void; anzeige: ComponentChildren; los: (was: () => Promise<string | void>) => Promise<boolean>; senden: <T = { fassung: number }>(weg: string, d: object, geheim?: { inhalt: object | null; zu?: string }) => Promise<T> }
/** Ändern: „Gespeichert“ erst, wenn der Server geantwortet hat und die neue Liste da ist. Kam keine Antwort, zählt derselbe Auftrag beim nächsten Versuch nur einmal */
export function useTun(sitzung: Sitzung): Tun {
  const [laeuft, setLaeuft] = useState(false); const [fehler, setFehler] = useState(''); const [gut, setGut] = useState('');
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

export const passt = (suche: string, ...x: (string | number | null | undefined)[]) => { const w = suche.trim().toLowerCase().split(/\s+/); const t = x.filter(Boolean).join(' ').toLowerCase(); return w.every((y) => t.includes(y)); };
export const datum = (d: string | null | undefined) => (d ? new Date(d.length > 10 ? d.replace(' ', 'T') : `${d}T12:00:00`).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–');
export const zeitpunkt = (d: string) => `${new Date(d.replace(' ', 'T')).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })} Uhr`;
export const mehrzahl = (n: number, eins: string, viele: string) => `${n.toLocaleString('de-DE')} ${n === 1 ? eins : viele}`;
export const euro = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
export const nameVon = (m: Map<string, { name?: string }>, zu: string, sitzung: Sitzung) => (sitzung.schluessel ? m.get(zu)?.name?.trim() || 'ohne Namen' : 'Name nicht sichtbar');
export const Tippt = ({ was }: { was: string }) => <Karte><p class="leise">Tippt in der Liste auf {was}.</p></Karte>;

export const platzWahl = (v: Verwaltungslage): Wahl[] => plaetze(v.lage.lager).map((p) => ({ wert: p.platz, name: platzText(p.platz, v.lage.lager)!, gruppe: p.platz.startsWith('R:') ? 'Regale' : 'Sonstige Orte' }));
export const boxWahl = (v: Verwaltungslage): Wahl[] => v.boxen.map((b) => ({ wert: `B:${b.id}`, name: b.name, gruppe: 'In einer Box' }));
export const ohnePlatz = (v: Verwaltungslage) => ({ boxen: v.boxen.filter((b) => !b.platz), dinge: v.gegenstaende.filter((g) => !g.box && !g.platz && g.status !== 'ausgemustert') });
export const imRegal = (v: Verwaltungslage, platz: string) => ({ boxen: v.boxen.filter((b) => b.platz === platz), dinge: v.gegenstaende.filter((g) => !g.box && g.platz === platz) });
export const faelligBis = tag(30);
/** Prüftermine aller Boxen und Gegenstände, der dringendste zuerst */
export const pruefungen = (v: Verwaltungslage) => [...v.boxen.map((x) => ({ art: 'box' as const, x })), ...v.gegenstaende.filter((g) => g.status !== 'ausgemustert').map((x) => ({ art: 'gegenstand' as const, x }))]
  .flatMap(({ art, x }) => (x.mehr.pruefungen ?? []).filter((p) => p.faellig).map((p) => ({ art, id: x.id, name: x.name, p }))).sort((a, b) => a.p.faellig!.localeCompare(b.p.faellig!));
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
export const Weiterknopf = ({ r, zu, ziel, children }: { r: Rahmen; zu: string; ziel?: Ziel; children: ComponentChildren }) => <Knopf dehnen onClick={() => r.wahl(zu, ziel)}>{children}</Knopf>;
