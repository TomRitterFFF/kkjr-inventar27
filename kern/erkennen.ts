/* Schon Erfasstes nachträglich als Buch, Film oder Spraydose erkennen: am Barcode oder am Namen */
import { doseName, doseZuCode, isbn, MEDIEN, type Dose } from './medien.ts';

export interface Erkennbar { id: number; name: string; code: string | null; status: string; mehr: { art?: string } }
export type Fund = { id: number; name: string } & ({ art: 'buch'; isbn: string } | { art: 'spray'; dose: Dose } | { art: 'film'; medium: string; titel: string });
const form = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const MEDIUM = /\b(dvd|blu-?ray|4k|uhd|vhs)s?\b/i;
/** Geräte und Zubehör sind keine Filme */
const GERAET = /player|spieler|re[ck]order|rohling|laufwerk|brenner|fernseher|beamer|kabel|adapter|monitor|kamera|hülle|regal|ständer|sammlung|leer|reinig/i;
/** Was wie ein Buch, eine Dose oder ein Film aussieht und noch keine Art hat. Der Barcode zählt mehr als der Name */
export function erkennen(dinge: Erkennbar[], dosen: Dose[]): Fund[] {
  const jeName = new Map(dosen.map((d) => [form(doseName(d)), d]));
  return dinge.filter((g) => !g.mehr.art && g.status !== 'ausgemustert').flatMap((g): Fund[] => {
    const wer = { id: g.id, name: g.name }; const nr = g.code && isbn(g.code); if (nr) return [{ ...wer, art: 'buch', isbn: nr }];
    const dose = (g.code && doseZuCode(dosen, g.code)) || jeName.get(form(g.name)); if (dose) return [{ ...wer, art: 'spray', dose }];
    const m = MEDIUM.exec(g.name)?.[1]; if (!m || GERAET.test(g.name)) return [];
    const titel = g.name.replace(new RegExp(MEDIUM, 'gi'), ' ').replace(/[([]\s*[)\]]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:,–-]+|[\s:,–-]+$/g, ''); if (titel.length < 2) return [];
    return [{ ...wer, art: 'film', medium: /uhd/i.test(m) ? '4K' : MEDIEN.find((x) => form(x) === form(m)) ?? 'DVD', titel }];
  });
}
/** Nur wenn der Titel ganz genau passt und es nur einen solchen Film gibt. Sonst sucht ihn besser ein Mensch aus */
export const genauer = <T extends { titel: string }>(titel: string, l: T[]): T | null => { const gleich = l.filter((x) => form(x.titel) === form(titel)); return gleich.length === 1 ? gleich[0]! : null; };
