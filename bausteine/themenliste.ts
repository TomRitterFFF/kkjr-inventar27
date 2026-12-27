/* Name, Logo und Texte je Einrichtung. Auch das Bauen liest diese Liste, für den Namen der App auf dem Startbildschirm */
export interface Thema { kurz: string; app: string; zusatz: string; organisation: string; logoHell: string; logoDunkel: string }
export const THEMEN: Record<string, Thema> = {
  neutral: { kurz: 'Verleih', app: 'Verleih Inventar', zusatz: 'Inventar', organisation: 'Unser Verleih', logoHell: 'neutral-hell.svg', logoDunkel: 'neutral-dunkel.svg' },
  kkjr: { kurz: 'KKJR', app: 'KKJR Inventar', zusatz: 'Inventar', organisation: 'Kreisjugendring (KKJR)', logoHell: 'kkjr-hell.png', logoDunkel: 'kkjr-dunkel.png' },
};
