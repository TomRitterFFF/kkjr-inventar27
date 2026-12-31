/* Gespräch mit dem Server. Beschreibung der Schnittstelle: docs/schnittstelle.md */
import * as S from '../kern/schluessel.ts';
import { sitzungMerken, sitzungVergessen, type Rolle, type Sitzung } from './ablage.ts';

/** Womit diese Installation arbeitet. Bis zur Einführung der 1.0 nur mit Übungsdaten, danach legt die Angabe BEREICH beim Bauen „echt“ fest */
export const EINGEFUEHRT = __BEREICH__ === 'echt';
/** Übungsmodus nach der Einführung. Steht nur in diesem Fenster und endet nach 15 Minuten ohne Berührung (start/Uebung.tsx) */
const UEBEN_BIS = 'uebenBis';
export const UEBEN_MINUTEN = 15;
const uebenBis = (): number => { try { return Number(sessionStorage.getItem(UEBEN_BIS)) || 0; } catch { return 0; } };
export const UEBEN = EINGEFUEHRT && uebenBis() > Date.now();
export const uebenVerlaengern = () => { try { sessionStorage.setItem(UEBEN_BIS, String(Date.now() + UEBEN_MINUTEN * 60000)); } catch { /* dann bleibt es beim echten Bestand */ } };
export const uebenAbgelaufen = () => UEBEN && uebenBis() <= Date.now();
export function ueben(an: boolean): void { if (an) uebenVerlaengern(); else try { sessionStorage.removeItem(UEBEN_BIS); } catch { /* nichts gemerkt */ } location.reload(); }
export const BEREICH: 'echt' | 'probe' = EINGEFUEHRT && !UEBEN ? 'echt' : 'probe';
const WARTEN = 12000;

/** Absage des Servers: nichts ist passiert, der Text sagt warum */
export class ServerAbsage extends Error { constructor(public status: number, public art: string, text: string, public mehr: Record<string, any> = {}) { super(text); } }
/** Keine Antwort. Bei einer Buchung ist dann offen, ob sie ankam: mit derselben Auftragsnummer noch einmal senden */
export class KeineVerbindung extends Error { constructor() { super('Der Server ist gerade nicht erreichbar.'); } }

let sitzung: Sitzung | undefined;
/** Nach der PIN am Tablet. Steht nur im Arbeitsspeicher: Neuladen sperrt wieder */
let freigabe = ''; let gesperrt: () => void = () => {};
let abgemeldet: (grund: string) => void = () => {};
/** Während des Schlüsselwechsels meldet der Server alle ab, auch dieses Gerät. Es meldet sich dann gleich selbst neu an */
let wechselLaeuft = false;
export const meinSchluessel = () => sitzung?.schluessel;
export const wechselSetzen = (an: boolean, s?: Sitzung) => { wechselLaeuft = an; if (s) sitzung = s; };
export const sitzungSetzen = (s: Sitzung | undefined, beiAbmeldung: (grund: string) => void) => { sitzung = s; abgemeldet = beiAbmeldung; };

export async function rufen<T>(weg: string, inhalt?: string | Uint8Array<ArrayBuffer>, warten = WARTEN): Promise<T> {
  const [methode, pfad] = weg.split(' ') as [string, string];
  let r: Response; let t: string;
  try {
    r = await fetch(`${__SERVER__}/v1/${pfad}`, { method: methode, headers: { ...(sitzung ? { Authorization: `Bearer ${sitzung.zugang}` } : {}), ...(freigabe ? { 'X-Freigabe': freigabe } : {}) }, ...(inhalt === undefined ? {} : { body: inhalt }), signal: AbortSignal.timeout(warten), cache: 'no-store', credentials: 'omit' });
    t = await r.text();
  } catch { throw new KeineVerbindung(); }
  let d: any;
  try { d = JSON.parse(t); } catch { throw new KeineVerbindung(); } // z. B. eine Fehlerseite des Webspace
  if (r.ok) return d as T;
  if (r.status === 503 && d.art === 'beschaeftigt') throw new KeineVerbindung();
  if (r.status === 401 && sitzung && !wechselLaeuft && ['anmelden', 'gesperrt'].includes(d.art)) { sitzung = undefined; await sitzungVergessen(); abgemeldet(d.fehler); }
  if (d.art === 'pin_noetig' && freigabe) { freigabe = ''; gesperrt(); }
  const { art, fehler, ...mehr } = d;
  throw new ServerAbsage(r.status, art ?? 'server', fehler ?? 'Der Server hat gerade ein Problem.', mehr);
}
const bereich = (pfad: string) => `${pfad}${pfad.includes('?') ? '&' : '?'}bereich=${BEREICH}`;
export const lesen = <T>(pfad: string) => rufen<T>(`GET ${bereich(pfad)}`);
export const senden = <T>(pfad: string, d: object) => rufen<T>(`POST ${bereich(pfad)}`, JSON.stringify(d));

/** Ein Auftrag, der genau einmal zählt, egal wie oft er gesendet wird */
export interface Auftrag { weg: string; nummer: string; inhalt: string }
export async function auftragBauen(weg: string, bauen: (nummer: string) => Promise<object> | object): Promise<Auftrag> {
  const [m, p] = weg.split(' ') as [string, string];
  const nummer = crypto.randomUUID();
  return { weg: `${m} ${bereich(p)}`, nummer, inhalt: JSON.stringify({ auftrag: nummer, ...(await bauen(nummer)) }) };
}
export const auftragSenden = <T>(a: Auftrag, warten = WARTEN, pausen?: number[]): Promise<T> => mehrmals(() => rufen<T>(a.weg, a.inhalt, warten), pausen);
/** Für Fotos und Teile einer Übernahme. Darf ankommen, so oft es will: Die Nummer ist der Prüfwert des Inhalts */
export const hochladen = <T>(pfad: string, inhalt: Uint8Array): Promise<T> => mehrmals(() => rufen<T>(`POST ${bereich(pfad)}`, inhalt as Uint8Array<ArrayBuffer>, 60000));
async function mehrmals<T>(tun: () => Promise<T>, pausen = [500, 1500, 3000]): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await tun(); } catch (e) {
      if (!(e instanceof KeineVerbindung) || i >= pausen.length) throw e;
      await new Promise((r) => setTimeout(r, pausen[i]));
    }
  }
}

/** PIN eingeben. Danach darf dieses Tablet für kurze Zeit in die Verwaltung */
export async function pinEingeben(pin: string, beiSperre: () => void): Promise<void> { freigabe = (await rufen<{ freigabe: string }>('POST freigabe', JSON.stringify({ pin }))).freigabe; gesperrt = beiSperre; }
export function pinSperren(): void { if (!freigabe) return; void rufen('POST freigabe-ende', '{}').catch(() => undefined); freigabe = ''; }
export const pinSetzen = (pin: string) => rufen('POST pin', JSON.stringify({ pin }));

// ---------- Anmelden und Einrichten ----------
interface Dienst { bereit: boolean; salz: string; fassung: string }
export const dienst = () => rufen<Dienst>('GET ');

export async function anmelden(name: string, passwort: string, geraetName: string): Promise<Sitzung> {
  return anmeldenMit(name, await S.ausPasswort(name, passwort, (await dienst()).salz), geraetName);
}
export async function anmeldenMit(name: string, a: S.Anmeldung, geraetName: string): Promise<Sitzung> {
  const r = await rufen<{ zugang: string; geraet: number; konto: string; rolle: Rolle; tresor: string | null }>('POST anmelden', JSON.stringify({ name, beweis: a.beweis, geraet: geraetName, version: __VERSION__ }));
  const s: Sitzung = { zugang: r.zugang, geraet: r.geraet, konto: r.konto, rolle: r.rolle, geraetName, ...(r.tresor ? { schluessel: await S.schluesselLaden(await S.tresorOeffnen(r.tresor, a.tresorSchluessel)) } : {}) };
  await sitzungMerken(s);
  return s;
}
/** Legt den Zugang der Leitung und den Schlüssel für Namen an. Liefert den Wiederherstellungsschlüssel zum Aufschreiben */
export async function einrichten(code: string, name: string, passwort: string): Promise<string> {
  const { salz } = await dienst();
  const papier = S.wiederherstellungNeu();
  const [a, not, paar] = await Promise.all([S.ausPasswort(name, passwort, salz), S.ausWiederherstellung(papier), S.paarNeu()]);
  await rufen('POST einrichten', JSON.stringify({ code, name, beweis: a.beweis, schloss: paar.schloss, tresor: await S.tresorPacken(paar.privat, paar.schloss, a.tresorSchluessel), notTresor: await S.tresorPacken(paar.privat, paar.schloss, not) }));
  return papier;
}
/** Neuer Zugang (mit rolle) oder neues Passwort für einen vorhandenen. Der Schlüssel für Namen wird mit dem eigenen Passwort aus dem Tresor geholt und für den neuen Zugang umgepackt */
export async function zugangSpeichern(eigen: { name: string; passwort: string }, neu: { name: string; passwort: string; rolle?: Rolle; liestNamen: boolean }): Promise<void> {
  const { salz } = await dienst();
  const [ich, er] = await Promise.all([S.ausPasswort(eigen.name, eigen.passwort, salz), S.ausPasswort(neu.name, neu.passwort, salz)]);
  let tresor: string | null = null;
  if (neu.liestNamen) {
    const { tresor: meiner } = await rufen<{ tresor: string }>('POST tresor', JSON.stringify({ eigenerBeweis: ich.beweis }));
    const { privat, schloss } = await S.tresorOeffnen(meiner, ich.tresorSchluessel);
    tresor = await S.tresorPacken(privat, schloss, er.tresorSchluessel);
  }
  await rufen(neu.rolle ? 'POST konten' : 'POST passwort', JSON.stringify({ name: neu.name, ...(neu.rolle ? { rolle: neu.rolle } : {}), beweis: er.beweis, tresor, eigenerBeweis: ich.beweis }));
}
export async function geraetMelden(wartend: number, probe?: object, kopie?: string): Promise<void> {
  const e = await navigator.storage?.estimate?.().catch(() => undefined);
  const frei = e?.quota ? Math.min(1000000, Math.floor((e.quota - (e.usage ?? 0)) / 1048576)) : null;
  await rufen(`POST melden?bereich=${__BEREICH__}`, JSON.stringify({ version: __VERSION__, speicherFrei: frei, wartend, ...(probe ? { probe } : {}), ...(kopie ? { kopie } : {}) }));
}
export async function abmelden(): Promise<void> {
  await rufen('POST abmelden', '{}').catch(() => undefined);
  await sitzungVergessen();
  sitzung = undefined;
}
