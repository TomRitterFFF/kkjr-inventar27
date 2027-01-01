/* Der Leihvertrag: Einstellung des Teams, verschlüsselt gespeichert, denn sie kann Namen und Anschriften nennen */
import { THEMA } from '../bausteine/themen.ts';
import { oeffnen, type Schluessel } from '../kern/schluessel.ts';

export interface Vertrag { aktiv: boolean; unterschriftArt: string; organisation: string; anschrift: string; bedingungen: string; /** Auf Papier: Druckfenster gleich öffnen */ automatisch: boolean; /** Wohin der unterschriebene Vertrag kommt */ fach: string; /** Wohin Einzelteile kommen, deren Box gerade unterwegs ist */ ruecklaeufer: string; /** zweites Feld für uns. Der Name stammt aus der früheren App */ unterschriftKkjr: boolean }
export const VERTRAG: Vertrag = { aktiv: true, unterschriftArt: 'tablet', organisation: THEMA.organisation, anschrift: '', automatisch: true, fach: 'Fach „Leihverträge“ neben dem Tablet', ruecklaeufer: 'Kiste „Rückläufer“ neben dem Tablet', unterschriftKkjr: false, bedingungen: [
  '1. Die aufgeführten Gegenstände werden unentgeltlich für Zwecke der Kinder- und Jugendarbeit ausgeliehen.',
  '2. Die entleihende Person behandelt die Gegenstände sorgfältig und gibt sie vollständig und sauber bis zum vereinbarten Datum zurück.',
  '3. Schäden oder fehlende Teile werden bei der Rückgabe gemeldet. Bei Verlust oder Beschädigung durch grobe Fahrlässigkeit oder Vorsatz kann Ersatz verlangt werden.',
  `4. Eine Weitergabe an Dritte ist nur nach Absprache mit dem ${THEMA.kurz} erlaubt.`].join('\n') };
/** Übernommene Einstellungen haben noch weitere Felder und stecken manchmal als Text ineinander. alles: damit beim Speichern nichts verloren geht */
export async function vertragLesen(geheim: string | null | undefined, schluessel: Schluessel | undefined): Promise<Vertrag & Record<string, unknown>> {
  if (!geheim || !schluessel) return { ...VERTRAG };
  const auf = (x: unknown): Record<string, unknown> => { const o = (typeof x === 'string' ? JSON.parse(x) : x) as Record<string, unknown> | null; return o && 'wert' in o ? auf(o.wert) : o ?? {}; };
  return { ...VERTRAG, ...auf(await oeffnen<unknown>(geheim, schluessel, 'einstellung:vertrag')) };
}
