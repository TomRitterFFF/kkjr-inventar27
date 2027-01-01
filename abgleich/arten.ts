/* Wie die Daten vom Server aussehen. Beschreibung: docs/schnittstelle.md */
import type { Dosenangabe } from '../kern/farben.ts';
import type { Fehlteil, Lager, Status } from '../kern/regeln.ts';

export interface Gegenstand {
  id: number; code: string | null; name: string; gesamtzahl: number; ausgeliehen: number; frei: number; box: number | null; platz: string | null; /** Weitere Fächer, in denen dasselbe steht. Wie viel in welchem Fach steht, führt die App nicht */ auch?: string[]; /** Wo genau, z. B. „links hinten“ */ zusatz?: string | null; status: Status; beschreibung: string | null; foto: string | null;
  unterwegs: boolean; gesperrt: boolean; verbrauch: boolean; art: string | null; fsk: number; hex: string | null; /** Nur bei Spraydosen: Marke, Linie, Farbnummer, Farbname */ dose?: Dosenangabe | null; autoren: string | null; fassung: number; geloescht: boolean;
}
export interface Box { id: number; code: string; name: string; platz: string | null; zusatz?: string | null; foto: string | null; fassung: number; geloescht: boolean }
export interface Position { id: number; gegenstand: number | null; name: string; menge: number; menge_zurueck: number; /** nur im Verlauf bei Rückgaben */ verbraucht?: number | null }
/** Nummern unter 0: von diesem Gerät, noch nicht übertragen. boxen: ganze Boxen, nicht_dabei: was darin schon beim Ausleihen fehlte */
export interface Ausleihe { id: number; auftrag: string; datum: string; status: string; rueckgabe_geplant: string | null; geheim: string | null; positionen: Position[]; boxen?: number[]; nicht_dabei?: Fehlteil[] }
export interface Eintrag { art: 'packliste' | 'anleitung' | 'vormerkung' | 'klaerung' | 'druckauftrag'; id: number; inhalt: string; geheim: string | null; zu: string | null; fassung: number; geloescht: boolean }
export type Verweis = { typ: 'box' | 'artikel'; id: number; menge?: number };
export interface Packliste { id: number; name: string; barcode?: string; beschreibung?: string; eintraege: Verweis[] }
export interface Anleitung { id: number; titel: string; text?: string; zu?: Verweis[]; stil?: Stil; erstellt_am?: string; geaendert_am?: string }
/** Aussehen einer Anleitung */
export interface Stil { farbe?: string; gross?: boolean; foto?: boolean; strichcode?: boolean; personen?: string; dauer?: string; alter?: string; zeichen?: string[]; layout?: string; thema?: string }
/** schein und gruppe: von unterwegs reserviert */
export interface Vormerkung { id: number; fassung: number; schein?: string; gruppe?: number; von: string; bis: string; status: string; box_id?: number; geheim: string | null; zu: string; positionen: { artikel_id: number; artikel_name: string; menge: number }[] }
export interface Klaerung { id: number; was: 'ausleihe' | 'rueckgabe'; vorgang: number | null; zeit: string; erledigt_am?: string; punkte: { art: string; gegenstand?: number; name: string | null; menge: number }[] }
export interface Bestandsantwort { stand: string; unveraendert?: true; alles: boolean; gegenstaende: Gegenstand[]; boxen: Box[]; eintraege: Eintrag[]; bilder: Record<string, string | null>; vertrag?: string | null; lager?: Lager; raumplan?: string | null; wartezeiten?: Wartezeiten | null; niimbot?: string | null; regallicht?: unknown; mails?: Mitgliedermail[] }
/** Was sich Ausleihende am Tablet zuschicken lassen können */
export type Mitgliedermail = 'erinnerung' | 'katalog';
/** Etiketten, die ein Laptop ans Tablet geschickt hat. key: „b3“, „g7“, „p2“ oder ein Platz */
export interface Druckauftrag { id: number; zeit: string; format: string; kopfzeile?: string; praefix?: string; name?: boolean; je: number; stuecke: { key: string; titel?: string; code: string; foerderung?: string; inhalt?: string }[] }
/** In Minuten. nachfrage: „Bist du noch da?“, ruhe: Ruhebildschirm auf der Startseite, 0 ist aus */
export interface Wartezeiten { nachfrage: number; ruhe: number }
/** Maße in Zentimetern. bezug: Kennung des Regals oder Ortes */
export interface Ding { id: string; art: 'regal' | 'ort' | 'tuer' | 'fenster' | 'moebel' | 'tablet'; bezug?: string | null; name: string; x: number; y: number; b: number; t: number }
export interface Raum { id: string; name: string; x: number; y: number; b: number; t: number }
export interface Plan { raeume: Raum[]; dinge: Ding[] }
