/* Was alle Kiosk-Seiten brauchen */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { finden, nameVonFund, type Ausleihe, type Fund, type Gegenstand, type Lage } from '../abgleich/bestand.ts';
import { BEREICH } from '../abgleich/server.ts';
import { useOffen } from '../abgleich/verwaltung.ts';
import { Hinweis, Knopf, type SymbolName } from '../bausteine/index.tsx';
import { Platzkarte } from '../bausteine/Platzkarte.tsx';
import { erlaubnis, leuchten, verloeschen } from '../geraet/regallicht.ts';
import { gleichMelden } from '../geraet/signal.ts';
import { istDose } from '../kern/farben.ts';
import { doseImBestand, dosenLaden, eanGut } from '../kern/medien.ts';
import { abschnitte } from '../kern/regallicht.ts';
import { oeffnen } from '../kern/schluessel.ts';

/** In Sekunden. Wie lange die App auf jemanden wartet, stellt das Team ein: lage.wartezeiten */
export const ZEITEN = { fertig: 10, fertigMitCode: 30, nochDaFrage: 25 };
const z2 = (n: number) => String(n).padStart(2, '0');
export const alsTag = (d: Date) => `${d.getFullYear()}-${z2(d.getMonth() + 1)}-${z2(d.getDate())}`;
export const tag = (n: number, ab = new Date()) => { const d = new Date(ab); d.setDate(d.getDate() + n); return alsTag(d); };
export const schoen = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
export const kurz = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
export const uhr = (d: Date) => `${alsTag(d) === tag(0) ? '' : `${kurz(alsTag(d))}, `}${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
export const stueck = (n: number) => `${n} Stück`;
export const foto = (id: string | null | undefined) => (id ? `${__SERVER__}/v1/fotos/${id}?bereich=${BEREICH}` : null);
/** Ohne Foto hilft ein Bild zum Namen beim Wiederfinden. Gilt nur für die Anzeige. Der erste Treffer zählt, sonst das Schild */
const NACH_NAME: [SymbolName, RegExp][] = [
  ['musik', /lautsprecher|mikro|mischpult|musik|gitarre|trommel(?!.*\d+ ?m)|megafon|kopfh(ö|oe)rer/i], ['strom', /kabel|lichter|lampe|strahler|beamer|steckdose|verl(ä|ae)ngerung|akku|ladeger(ä|ae)t/i],
  ['ball', /ball|frisbee|slackline|springseil|boule|wikinger|federball|jongl/i], ['basteln', /schere|bastel|knete|button|pinsel|kleber|stift|papier|farbkasten|schablone/i],
  ['zelt', /zelt(?!garnitur)|pavillon|schlafsack|isomatte|hering|plane/i], ['moebel', /garnitur|tisch|\bbank\b|b(ä|ae)nke|stuhl|st(ü|ue)hle|hocker/i], ['werkzeug', /werkzeug|hammer|zange|schrauber|bohrer/i],
];
export const symbolVon = (g: Pick<Gegenstand, 'art'> & { name?: string }): SymbolName => (g.art === 'buch' ? 'buch' : g.art === 'film' ? 'film' : NACH_NAME.find(([, r]) => r.test(g.name ?? ''))?.[0] ?? 'teil');
export const kaputt = (g: Gegenstand) => (g.gesperrt ? 'muss erst geprüft werden' : g.status !== 'verfuegbar' ? 'gerade kaputt' : null);

/** Läuft die Zeit ab, weil jemand gegangen ist, geschieht das hier, statt alles zu verwerfen. Gesetzt nur, solange es etwas zu retten gibt */
let retten: (() => void) | null = null;
export const beimWeggehen = (): (() => void) | null => retten;
export function useWeggehen(tun: (() => void) | null): void { const r = useRef(tun); r.current = tun; const an = !!tun; useEffect(() => { if (!an) return; const h = () => r.current?.(); retten = h; return () => { if (retten === h) retten = null; }; }, [an]); }

/** kamera öffnet und schließt die Kamera. Fehlt am Wand-Tablet, dort liegt der Scanner */
export interface KioskAngaben { sitzung: Sitzung; lage: Lage; zurStartseite: () => void; kamera?: (an: boolean) => void }
export const KameraKnopf = ({ kamera }: Pick<KioskAngaben, 'kamera'>) => (kamera ? <Knopf symbol="kamera" onClick={() => kamera(true)}>Mit Kamera scannen</Knopf> : null);

// ---------- Scannen: Es gilt immer die Seite, die gerade zu sehen ist ----------
/** Sagt, ob der Scan geklappt hat, danach richten sich Ton und Aufleuchten. Ohne Antwort zählt, ob die App den Code kennt. null: still, weil gerade nicht gescannt wird */
type Antwort = boolean | null | void;
export type Gelesen = (f: Fund, code: string) => Antwort | Promise<Antwort>;
const hoerer: { tun: Gelesen; farbe: boolean }[] = [];
/** Was aus einem Scan wurde. gut ist null, wenn die Seite gerade keinen annimmt */
export interface Ergebnis { fund: Fund; gut: boolean | null }
const uebergeben = (h: (typeof hoerer)[number] | undefined, f: Fund, code: string): Promise<Ergebnis> => {
  if (!h) return Promise.resolve({ fund: f, gut: null }); const a = h.tun(f, code); const melden = (x: Antwort): Ergebnis => { const gut = x === null ? null : x ?? !!f; if (gut !== null) gleichMelden(gut); return { fund: f, gut }; };
  return a instanceof Promise ? a.then(melden) : Promise.resolve(melden(a));
};
/** Hilft bei der Fehlersuche, wenn „der Scanner nichts macht“. Bleibt nur bis zum Neuladen */
let letzter: { code: string; was: string; zeit: Date } | null = null;
export const zuletztGescannt = () => letzter;
export function gescannt(code: string, lage: Lage): Promise<Ergebnis> {
  const f = finden(code, lage); letzter = { code: code.slice(0, 40), was: f?.art === 'platz' ? 'ein Platz' : nameVonFund(f), zeit: new Date() }; const h = hoerer.at(-1);
  if (f || !h?.farbe || !eanGut(code.trim()) || !lage.gegenstaende.some(istDose)) return uebergeben(h, f, code);
  return dosenLaden().then((alle) => doseImBestand(alle, code, lage.gegenstaende), () => []).then((l) => { const g = l.find((x) => x.ausgeliehen) ?? l.find((x) => x.frei) ?? l[0]; return uebergeben(hoerer.includes(h) ? h : hoerer.at(-1), g ? { art: 'gegenstand', gegenstand: g } : null, code); });
}
/** farbe: Auf jeder Spraydose steht der Strichcode des Herstellers. Mit true meint er eine Dose dieser Farbe, egal aus welcher Box */
export function useScan(tun: Gelesen, farbe = false): void {
  const r = useRef({ tun, farbe }); r.current.tun = tun;
  useLayoutEffect(() => { const h = r.current; hoerer.push(h); return () => { hoerer.splice(hoerer.indexOf(h), 1); }; }, []);
}
export const unbekannt = (code: string) => `Den Code „${code.slice(0, 30)}“ kenne ich nicht. Such bitte nach dem Namen oder tippe die Nummer vom Etikett in die Suche.`;

/** Zu welcher Ausleihe gehört welcher Name? Nur auf diesem Gerät geöffnet */
export function useNamen(ausleihen: Ausleihe[], sitzung: Sitzung): Map<string, string> {
  const [namen, setNamen] = useState(new Map<string, string>());
  useEffect(() => {
    const neu = ausleihen.filter((a) => a.geheim && !namen.has(a.auftrag));
    if (!neu.length || !sitzung.schluessel) return;
    let da = true;
    void Promise.all(neu.map(async (a) => [a.auftrag, (await oeffnen<{ name?: string }>(a.geheim!, sitzung.schluessel!, a.auftrag).catch(() => null))?.name ?? ''] as const)).then((x) => { if (da) setNamen((n) => new Map([...n, ...x])); });
    return () => { da = false; };
  }, [ausleihen]);
  return namen;
}
/** In der früheren App stand „Fehlte schon beim Ausleihen“ im verschlüsselten Teil */
export interface AltFehlt { fehlteile_bei_ausleihe?: { menge?: number; artikel_name?: string }[] }
export const altFehlt = (x: AltFehlt | null | undefined): { menge: number; name: string }[] => (Array.isArray(x?.fehlteile_bei_ausleihe) ? x.fehlteile_bei_ausleihe.map((f) => ({ menge: f.menge ?? 1, name: f.artikel_name ?? 'etwas' })) : []);
export function useFehlteSchon(ausleihen: Ausleihe[], sitzung: Sitzung): Map<string, { menge: number; name: string }[]> {
  const offen = useOffen<AltFehlt>(ausleihen.map((a) => ({ zu: a.auftrag, geheim: a.geheim })), sitzung.schluessel);
  return useMemo(() => new Map([...offen].map(([k, x]) => [k, altFehlt(x)])), [offen]);
}
export const Notbetrieb = ({ lage }: { lage: Lage }) => {
  const n = lage.wartend.length; const warten = n ? `${n === 1 ? '1 Buchung ist' : `${n} Buchungen sind`} noch nicht übertragen` : '';
  if (lage.speicherVoll) return <Hinweis art="gefahr">Der Speicher dieses Tablets ist voll. Sag bitte dem Team Bescheid.</Hinweis>;
  if (lage.verbindung === 'weg') return <Hinweis art="achtung"><b>Gerade kein Internet.</b> Ausleihen und Zurückgeben geht trotzdem.{lage.zuletzt && ` Stand von ${uhr(lage.zuletzt)}.`}{warten && ` ${warten}.`}</Hinweis>;
  return n ? <Hinweis>{warten}. Das passiert von selbst.</Hinweis> : null;
};
/** Letzter Schritt: geht nach einer Weile von selbst zur Startseite */
export function FertigKnopf({ zurStartseite, sekunden = ZEITEN.fertig, children }: { zurStartseite: () => void; sekunden?: number; children?: ComponentChildren }) {
  const [rest, setRest] = useState(sekunden);
  useEffect(() => { if (rest <= 0) return zurStartseite(); const u = setTimeout(() => setRest(rest - 1), 1000); return () => clearTimeout(u); }, [rest]);
  return <>{children}<Knopf art="haupt" symbol="ok" onClick={zurStartseite}>Fertig – zur Startseite</Knopf><p class="leise">Geht in {rest} Sekunden von selbst zur Startseite.</p></>;
}
/** Lässt die Plätze am echten Regal leuchten, solange sie auf dem Bildschirm dran sind. Nur wo das Team die Lichter mit diesem Gerät gekoppelt hat. Liefert, ob etwas leuchtet */
export function useRegallicht(lage: Lage, plaetze: string[], weg = false): boolean {
  const [an, setAn] = useState(false); const { licht, lager } = lage; const ziele = licht.baender.length ? plaetze.filter((p) => abschnitte(licht, lager, p).length) : []; const k = JSON.stringify([ziele, licht, weg]);
  useEffect(() => {
    setAn(false); if (!ziele.length) return;
    let gilt = true; let brennt = false;
    void erlaubnis().then(async (e) => { if (!gilt || e !== 'ja') return; brennt = true; const r = await leuchten(licht, lager, ziele, weg ? licht.weg : licht.holen); if (gilt) setAn(r.an > 0); });
    return () => { gilt = false; if (brennt) verloeschen(); };
  }, [k]);
  return an;
}
/** Der Wegweiser, und dazu das Licht am echten Regal: türkis zum Abholen, rot zum Wegbringen, wenn das Team nichts anderes einstellt */
export const PlatzkarteMitLicht = ({ lage, ...x }: { lage: Lage } & Omit<Parameters<typeof Platzkarte>[0], 'lager' | 'leuchtet'>) => <Platzkarte {...x} lager={lage.lager} leuchtet={useRegallicht(lage, x.jetzt?.plaetze ?? [], !x.holen)} />;
export const NOCH_NICHT = 'Gerade ist kein Internet da. Deine Buchung ist auf diesem Tablet gespeichert und wird von selbst nachgetragen.';
