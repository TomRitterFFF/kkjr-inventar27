/*
 * Schaltet Lichtbänder am Regal über WLED (freie Software auf einem ESP32, https://kno.wled.ge/interfaces/json-api/).
 * Die App spricht direkt mit den Geräten im WLAN, nie über das Internet. Chrome fragt dafür einmal je Tablet um Erlaubnis. Das macht
 * das Team beim Einrichten; ohne Erlaubnis bleibt das Licht am Kiosk einfach aus. Das Licht ist nur eine Hilfe: Fällt es aus, merkt die Ausleihe nichts davon.
 */
import { abschnitte, KEIN_LICHT, type Regallicht } from '../kern/regallicht.ts';
import type { Lager } from '../kern/regeln.ts';

/** Nach so vielen Minuten schaltet WLED von selbst ab, falls sich das Tablet nicht mehr meldet */
const NACHLAUF = 2; const AUFFRISCHEN = 60_000; const GEDULD = 2500;
/** Ein Gerät, das nicht antwortet, lässt der Kiosk so lange in Ruhe */
const PAUSE = 30_000;

interface Segment { id: number; start: number; stop: number; on?: boolean; bri?: number; frz?: boolean }
interface Zustand { on: boolean; bri: number; seg: Segment[] }
export interface Auskunft { name: string; fassung: string; leds: number }
type Strecke = [von: number, bis: number];
export type Erlaubnis = 'ja' | 'fragen' | 'nein' | 'unmoeglich';

/** Darf diese Seite Geräte im WLAN ansprechen? Ältere Browser kennen die Frage nicht und sperren es ganz */
export async function erlaubnis(): Promise<Erlaubnis> {
  for (const name of ['local-network', 'local-network-access']) try { const s = (await navigator.permissions.query({ name: name as PermissionName })).state; return s === 'granted' ? 'ja' : s === 'denied' ? 'nein' : 'fragen'; } catch { /* kennt dieser Browser nicht */ }
  return 'unmoeglich';
}
async function rufen<T>(adresse: string, weg: string, inhalt?: object, geduld = GEDULD): Promise<T> {
  const r = await fetch(`http://${adresse}/json/${weg}`, { ...(inhalt ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inhalt) } : {}), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(geduld), targetAddressSpace: 'local' } as RequestInit);
  if (!r.ok) throw new Error(String(r.status));
  return await r.json() as T;
}

interface Merker { kette: Promise<unknown>; nr: number; /** wie es vorher war, solange die App das Band benutzt */ vorher?: Zustand; ausfall: number }
const merker = new Map<string, Merker>();
const von = (adresse: string): Merker => { let m = merker.get(adresse); if (!m) merker.set(adresse, m = { kette: Promise.resolve(), nr: 0, ausfall: 0 }); return m; };
/** Aufträge an ein Gerät nacheinander. Ist inzwischen ein neuerer da, entfällt der ältere */
function nacheinander<T>(adresse: string, tun: (m: Merker) => Promise<T>): Promise<T | undefined> {
  const m = von(adresse); const nr = ++m.nr; const lauf = m.kette.then(() => (nr === m.nr ? tun(m) : undefined)); m.kette = lauf.catch(() => undefined); return lauf;
}
const an = (adresse: string, strecken: Strecke[], farbe: string, hell: number, frisch: boolean) => nacheinander(adresse, async (m) => {
  if (!m.vorher) { const z = await rufen<Zustand>(adresse, 'state'); const rest = z.seg.some((s) => s.frz); m.vorher = { ...z, on: z.on && !rest, seg: z.seg.filter((s) => s.stop > s.start) }; } // eingefroren: war noch von uns an
  if (frisch) { await rufen(adresse, 'state', { nl: { on: false }, udpn: { nn: true } }); await new Promise((ok) => setTimeout(ok, 250)); } // sonst läuft die alte Frist weiter
  const rgb = farbe.slice(1).toUpperCase();
  await rufen(adresse, 'state', { on: true, bri: hell, tt: 0, udpn: { nn: true }, nl: { on: true, dur: NACHLAUF, mode: 0, tbri: 0 },
    seg: m.vorher.seg.map((s) => ({ id: s.id, on: true, bri: 255, i: [0, s.stop - s.start, '000000', ...strecken.flatMap(([a, b]) => { const x = Math.max(a, s.start) - s.start; const y = Math.min(b, s.stop) - s.start; return y > x ? [x, y, rgb] : []; })] })) });
  return true;
});
const aus = (adresse: string) => nacheinander(adresse, async (m) => {
  const v = m.vorher; if (!v) return true;
  await rufen(adresse, 'state', { on: v.on, bri: v.bri || 128, tt: 0, udpn: { nn: true }, nl: { on: false }, seg: v.seg.map((s) => ({ id: s.id, frz: false, on: s.on ?? true, bri: s.bri ?? 255 })) });
  m.vorher = undefined; return true;
});

let leuchtet = new Set<string>(); let uhr: ReturnType<typeof setInterval> | undefined; let gleich: ReturnType<typeof setTimeout> | undefined;
/** Schaltet gleich aus. Kommt sofort der nächste Platz dran, geht das Licht dazwischen nicht kurz auf den alten Stand zurück */
export const verloeschen = () => { clearTimeout(gleich); if (leuchtet.size) gleich = setTimeout(() => void leuchten(KEIN_LICHT, { regale: [], orte: [] }, []), 400); };
/**
 * Lässt genau diese Plätze leuchten, alles andere geht aus. Ohne Plätze ist das Licht aus.
 * Liefert, wie viele Geräte mitmachen, und die Namen derer, die nicht antworten. geduldig: auch Geräte versuchen, die eben noch stumm waren
 */
export async function leuchten(licht: Regallicht, lager: Lager, plaetze: string[], farbe = licht.holen, geduldig = false): Promise<{ an: number; stumm: string[] }> {
  clearTimeout(gleich); const ziele = new Map<string, Strecke[]>();
  for (const a of plaetze.flatMap((p) => abschnitte(licht, lager, p))) { const g = licht.geraete.find((x) => x.id === a.geraet); if (g) ziele.set(g.adresse, [...(ziele.get(g.adresse) ?? []), [a.von, a.bis]]); }
  const weg = [...leuchtet].filter((x) => !ziele.has(x)); leuchtet = new Set(ziele.keys()); clearInterval(uhr); uhr = undefined;
  const stumm: string[] = []; let hell = 0;
  const alle = (frisch: boolean) => Promise.all([...ziele].map(async ([adresse, strecken]) => {
    const m = von(adresse); if (!geduldig && Date.now() - m.ausfall < PAUSE) return void stumm.push(adresse);
    try { if (await an(adresse, strecken, farbe, licht.hell, frisch)) hell++; m.ausfall = 0; } catch { m.ausfall = Date.now(); stumm.push(adresse); }
  }));
  const fertig = Promise.all([alle(false), ...weg.map((x) => aus(x).catch(() => { stumm.push(x); }))]);
  if (ziele.size) uhr = setInterval(() => void alle(true), AUFFRISCHEN);
  await fertig; return { an: hell, stumm: [...new Set(stumm)].map((x) => licht.geraete.find((g) => g.adresse === x)?.name ?? x) };
}
/** Beim Einrichten: Ist da ein WLED? Hier erscheint auch die Nachfrage von Chrome, deshalb mit viel Geduld */
export async function pruefen(adresse: string): Promise<Auskunft> {
  let x: { name?: string; ver?: string; leds?: { count?: number } };
  try { x = await rufen(adresse, 'info', undefined, (await erlaubnis()) === 'fragen' ? 30_000 : 5000); } catch {
    const e = await erlaubnis();
    throw new Error(e === 'nein' ? 'Chrome darf an diesem Gerät nichts im WLAN ansprechen. Tippt auf das Zeichen links neben der Adresse, dann auf „Berechtigungen“, und erlaubt dort „Lokales Netzwerk“.'
      : e === 'unmoeglich' ? 'Dieser Browser kann keine Geräte im WLAN ansprechen. Nehmt bitte ein aktuelles Chrome.' : `Unter ${adresse} antwortet nichts. Hat das Lichtgerät Strom, und ist es im selben WLAN wie dieses Gerät?`);
  }
  if (!x?.ver || !x.leds?.count) throw new Error(`Unter ${adresse} antwortet etwas, aber kein WLED. Prüft bitte die Adresse.`);
  von(adresse).ausfall = 0; return { name: x.name ?? 'WLED', fassung: x.ver, leds: x.leds.count };
}
