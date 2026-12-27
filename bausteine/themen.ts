/*
 * Themen: Name, Logo und Texte der Einrichtung. Die Farben stehen in gestaltung.css unter [data-thema="…"].
 * Welches gilt, legt die Installation beim Bauen fest (Variable THEMA). Namen nie fest ins Programm schreiben, sondern THEMA.kurz usw.
 * Das KKJR-Logo gehört dem KKJR und ist nicht Teil der freien Lizenz.
 */
export interface Thema { kurz: string; app: string; zusatz: string; organisation: string; logoHell: string; logoDunkel: string }
export const THEMEN: Record<string, Thema> = {
  neutral: { kurz: 'Verleih', app: 'Verleih Inventar', zusatz: 'Inventar', organisation: 'Unser Verleih', logoHell: 'neutral-hell.svg', logoDunkel: 'neutral-dunkel.svg' },
  kkjr: { kurz: 'KKJR', app: 'KKJR Inventar', zusatz: 'Inventar', organisation: 'Kreisjugendring (KKJR)', logoHell: 'kkjr-hell.png', logoDunkel: 'kkjr-dunkel.png' },
};
const name = THEMEN[__THEMA__] ? __THEMA__ : 'neutral';
export const THEMA: Thema = THEMEN[name]!;
export const themaAnwenden = () => { document.documentElement.dataset.thema = name; document.title = THEMA.app; };
