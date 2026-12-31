/* Was der Server jemandem zeigt, der nur den Link hat. Ohne Anmeldung, ohne Namen, ohne Plätze */
import { useEffect, useState } from 'preact/hooks';
import type { Dosenangabe } from '../kern/farben.ts';
import { freiImZeitraum, type Belegt, type Vorgemerkt } from '../kern/regeln.ts';
import { codeKennwert, pruefwert, verschliessen, zeichenNeu } from '../kern/schluessel.ts';
import { auftragBauen, auftragSenden, lesen, senden, ServerAbsage, type Auftrag } from './server.ts';

export { codeKennwert };
export interface Katalogding { id: number; name: string; beschreibung: string | null; foto: string | null; gesamtzahl: number; frei: number; art: string | null; fsk: number; hex: string | null; dose?: Dosenangabe | null; autoren: string | null; box: number | null; /** gerade gesperrt */ pause: boolean; weg: Belegt[]; vor: Vorgemerkt[] }
export interface Katalogbox { id: number; name: string; foto: string | null }
export interface Katalog { stand: string; kontakt: string; gegenstaende: Katalogding[]; boxen: Katalogbox[] }
export interface Kataloglage { katalog: Katalog | null; lage: 'laedt' | 'da' | 'weg' | 'zu'; zuletzt: Date | null; nachladen: () => Promise<void> }

export const freiVon = (g: Katalogding, von: string, bis: string, heute: string): number => freiImZeitraum({ gesamtzahl: g.gesamtzahl, status: 'verfuegbar', gesperrt: g.pause }, g.weg, g.vor, von, bis, heute);

export function useKatalog(): Kataloglage {
  const [z, setZ] = useState<Omit<Kataloglage, 'nachladen'>>({ katalog: null, lage: 'laedt', zuletzt: null });
  const [holen] = useState(() => { let stand = ''; return async () => {
    try {
      const a = await lesen<Katalog & { unveraendert?: true }>(`katalog?seit=${encodeURIComponent(stand)}`); stand = a.stand;
      if (!a.unveraendert) a.gegenstaende.sort((x, y) => x.name.localeCompare(y.name, 'de', { numeric: true }));
      setZ((x) => ({ katalog: a.unveraendert ? x.katalog : a, lage: 'da', zuletzt: new Date() }));
    } catch (e) { const zu = e instanceof ServerAbsage && e.art === 'katalog_zu'; if (zu) stand = ''; setZ((x) => ({ ...x, lage: zu ? 'zu' : 'weg', ...(zu ? { katalog: null } : {}) })); }
  }; });
  useEffect(() => {
    void holen(); const u = setInterval(() => { if (!document.hidden) void holen(); }, 60000);
    const h = () => { if (!document.hidden) void holen(); }; document.addEventListener('visibilitychange', h);
    return () => { clearInterval(u); document.removeEventListener('visibilitychange', h); };
  }, []);
  return { ...z, nachladen: holen };
}

// ---------- Reservieren ----------
export interface Antrag { auftrag: Auftrag; zeichen: string }
/** Der Name wird hier verschlüsselt. Lesen können ihn nur Geräte mit dem Schlüssel des Teams */
export async function antragBauen(d: { code: string; von: string; bis: string; name: string; positionen: { gegenstand: number; menge: number }[] }): Promise<Antrag> {
  const zeichen = zeichenNeu(); const schein = await pruefwert(zeichen); const { name, ...rest } = d;
  return { zeichen, auftrag: await auftragBauen('POST reservierungen', async (nr) => ({ ...rest, schein, geheim: await verschliessen({ name }, __SCHLOSS__, nr) })) };
}
export const reservieren = (a: Antrag) => auftragSenden<{ ok: true }>(a.auftrag);
export type Grund = 'kaputt' | 'gebraucht' | 'melden';
export interface Reservierung { von: string; bis: string; status: 'aktiv' | 'vorbei' | 'abgeholt' | 'storniert'; positionen: { id: number; name: string; menge: number }[]; selbst: boolean; grund: Grund | null; geaendert: ('zeit' | 'menge')[]; geaendertAm: string | null }
export const reservierungLesen = (zeichen: string) => senden<Reservierung>('reservierung', { zeichen });
export const absageBauen = (zeichen: string) => auftragBauen('POST reservierung-absagen', () => ({ zeichen }));

// ---------- Was dieses Handy sich merkt: die eigenen Links und den Gruppen-Code. Kein Name ----------
export interface Eigene { zeichen: string; von: string; bis: string }
const lager = <T,>(k: string, leer: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? leer; } catch { return leer; } };
const ablegen = (k: string, x: unknown) => { try { localStorage.setItem(k, JSON.stringify(x)); } catch { /* privates Fenster: dann eben ohne */ } };
export const eigene = (): Eigene[] => lager<Eigene[]>('verleih-reservierungen', []);
export const eigeneMerken = (e: Eigene) => ablegen('verleih-reservierungen', [...eigene().filter((x) => x.zeichen !== e.zeichen), e].slice(-20));
export const eigeneVergessen = (zeichen: string) => ablegen('verleih-reservierungen', eigene().filter((x) => x.zeichen !== zeichen));
export const codeGemerkt = (): string => lager('verleih-gruppe', '');
export const codeMerken = (c: string) => ablegen('verleih-gruppe', c);

/** Adresse der App ohne das, was hinter # steht */
export const appAdresse = () => `${location.origin}${location.pathname}`.replace(/\/(index\.html)?$/, '');
export const katalogLink = (code = '') => `${appAdresse()}/#/katalog${code ? `/${code}` : ''}`;
export const reservierungLink = (zeichen: string) => `${appAdresse()}/#/reservierung/${zeichen}`;
