/*
 * Kopie der Daten außerhalb des Servers: prüfen, als Datei speichern, wieder einlesen. Namen und Notizen sind darin verschlüsselt.
 * Auf einem neuen Server gilt ein neuer Schlüssel. Dann öffnet der Wiederherstellungsschlüssel vom Papier die Kopie, und dieses Gerät
 * verschlüsselt sie für den neuen Server. Eingelesen wird auf demselben Weg wie die Daten der bisherigen App: alles oder nichts.
 */
import { codeForm } from '../kern/regeln.ts';
import * as S from '../kern/schluessel.ts';
import { nacheinander, teileSenden, type Weg } from './uebernehmen.ts';

type Werte = Record<string, unknown>;
export interface Kopie { art: 'Verleih-Sicherung'; fassung: number; zeit: string; bereich: string; schloss: string; notTresor: string | null; zeilen: [string, Werte][]; fotos: string[]; bilder?: Record<string, string> }
export class KopieFehler extends Error { constructor(text: string, public brauchtSchluessel = false) { super(text); } }

/** Woran der verschlüsselte Teil gebunden ist */
export function zuVon(tabelle: string, z: Werte): string {
  switch (tabelle) {
    case 'boxen': return (z.zu as string) ?? `box:${z.id}`;
    case 'gegenstaende': return (z.zu as string) ?? `gegenstand:${z.id}`;
    case 'vorgaenge': return z.auftrag as string;
    case 'positionen': return `position:${z.id}`;
    case 'eintraege': return (z.zu as string) ?? `${z.art}:${z.id}`;
    case 'einstellungen': return `einstellung:${z.name}`;
    default: return `bild:${z.name}`;
  }
}
export function lesbar(d: unknown): Kopie {
  const k = d as Kopie | null;
  if (!k || k.art !== 'Verleih-Sicherung' || !Array.isArray(k.zeilen) || !Array.isArray(k.fotos) || !k.schloss) throw new KopieFehler('Das ist keine Sicherung dieser App.');
  if (k.fassung > 1) throw new KopieFehler('Diese Sicherung ist neuer als die App. Aktualisiert zuerst die App.');
  if (k.zeilen.some((z) => !Array.isArray(z) || typeof z[0] !== 'string' || !z[1] || typeof z[1] !== 'object')) throw new KopieFehler('Diese Sicherung ist beschädigt.');
  return k;
}
/** Eine Kopie zählt erst, wenn sie sich öffnen lässt. Probiert verschlüsselte Teile quer durch alle Arten */
export async function pruefen(d: unknown, schluessel: S.Schluessel): Promise<Kopie> {
  const k = lesbar(d); const je = new Map<string, number>();
  for (const [t, z] of k.zeilen) {
    if (typeof z.geheim !== 'string' || (je.get(t) ?? 0) >= 5) continue;
    je.set(t, (je.get(t) ?? 0) + 1);
    await S.oeffnen(z.geheim, schluessel, zuVon(t, z)).catch(() => { throw new KopieFehler(`Ein verschlüsselter Teil lässt sich nicht öffnen (${t}).`); });
  }
  return k;
}
export const anzahl = (k: Kopie) => {
  const n = (t: string, f: (z: Werte) => boolean = () => true) => k.zeilen.filter(([x, z]) => x === t && !z.geloescht && f(z)).length;
  return { boxen: n('boxen'), gegenstaende: n('gegenstaende'), ausgeliehen: n('vorgaenge', (z) => z.art === 'ausleihe' && ['offen', 'teilweise'].includes(z.status as string)), vorgaenge: n('vorgaenge'), fotos: k.fotos.length };
};
/** Als Datei, die Fotos stückweise: So passt auch eine große Sicherung in den Speicher */
export async function alsDatei(k: Kopie, foto: (id: string) => Promise<Uint8Array>, sagen: (t: string) => void): Promise<Blob> {
  const stuecke: BlobPart[] = [`${JSON.stringify(k).slice(0, -1)},"bilder":{`]; let erstes = true;
  await nacheinander(k.fotos, 4, async (id) => { const b = S.zuB64(await foto(id)); stuecke.push(new Blob([`${erstes ? '' : ','}"${id}":"${b}"`])); erstes = false; }, (n) => sagen(`Fotos werden geholt: ${n} von ${k.fotos.length}`));
  return new Blob([...stuecke, '}}'], { type: 'application/json' });
}
/** Passt der Schlüssel dieses Geräts nicht, braucht es den vom Papier */
export async function zumOeffnen(k: Kopie, mein: S.Schluessel, papier: string, fruehere?: Map<string, S.Schluessel>): Promise<S.Schluessel | null> {
  const kennung = await S.kennung(k.schloss); if (kennung === await S.kennung(mein.schloss)) return null;
  const alt = fruehere?.get(kennung); if (alt) return alt; // von diesem Server, aus der Zeit vor einem Schlüsselwechsel
  if (!papier.trim()) throw new KopieFehler('Diese Sicherung kommt von einem anderen Server. Dafür braucht ihr den Wiederherstellungsschlüssel vom Papier.', true);
  if (!k.notTresor) throw new KopieFehler('In dieser Sicherung fehlt der Teil, den der Wiederherstellungsschlüssel öffnet.');
  try { return await S.schluesselLaden(await S.tresorOeffnen(k.notTresor, await S.ausWiederherstellung(papier))); } catch { throw new KopieFehler('Der Wiederherstellungsschlüssel passt nicht zu dieser Sicherung. Prüft bitte jedes Zeichen.', true); }
}
/** Was nach dem Einlesen gelten muss. Der Server vergleicht das, bevor er etwas ersetzt */
function erwartet(k: Kopie): object[] {
  const da = (t: string) => k.zeilen.filter(([x, z]) => x === t && !z.geloescht).map(([, z]) => z);
  const leihen = new Set(da('vorgaenge').filter((v) => v.art === 'ausleihe').map((v) => v.id)); const weg = new Map<unknown, number>();
  for (const p of da('positionen')) if (p.gegenstand && leihen.has(p.vorgang)) weg.set(p.gegenstand, (weg.get(p.gegenstand) ?? 0) + (p.menge as number) - ((p.menge_zurueck as number) ?? 0));
  const code = (c: unknown, ist: string) => (typeof c === 'string' && !codeForm(c).startsWith('PLATZ-') ? [{ code: c, ist }] : []);
  return [
    ...[...new Set(k.zeilen.map(([t]) => t))].map((tabelle) => ({ tabelle, ist: k.zeilen.filter(([t]) => t === tabelle).length })),
    ...da('gegenstaende').map((g) => ({ gegenstand: g.id, ist: [g.gesamtzahl, weg.get(g.id) ?? 0, g.platz ?? null] })),
    ...da('boxen').flatMap((b) => code(b.code, `box:${b.id}`)), ...da('gegenstaende').flatMap((g) => code(g.code, `gegenstand:${g.id}`)),
    ...da('eintraege').filter((e) => e.art === 'packliste').flatMap((e) => code((JSON.parse(e.inhalt as string) as Werte).barcode, `packliste:${e.id}`)),
  ];
}
export async function einlesenVorbereiten(k: Kopie, alt: S.Schluessel | null, schloss: string, weg: Weg, sagen: (t: string) => void): Promise<string[]> {
  const bilder = Object.entries(k.bilder ?? {});
  await nacheinander(bilder, 3, async ([id, b]) => { if (await weg.foto(S.vonB64(b)) !== id) throw new KopieFehler('Ein Foto in dieser Sicherung ist beschädigt.'); }, (n) => sagen(`Fotos werden übertragen: ${n} von ${bilder.length}`));
  const zeilen: string[] = new Array(k.zeilen.length);
  await nacheinander(k.zeilen.map((z, i) => ({ z, i })), 32, async ({ z: [t, w], i }) => {
    const neu = alt && typeof w.geheim === 'string' ? { ...w, geheim: await S.verschliessen(await S.oeffnen(w.geheim, alt, zuVon(t, w)).catch(() => { throw new KopieFehler(`Ein verschlüsselter Teil lässt sich nicht öffnen (${t}).`); }), schloss, zuVon(t, w)) } : w;
    zeilen[i] = JSON.stringify([t, neu]);
  }, (n) => { if (alt && n % 200 === 0) sagen(`Namen werden neu verschlüsselt: ${n} von ${k.zeilen.length}`); });
  return teileSenden([...zeilen, ...erwartet(k).map((x) => JSON.stringify(['soll', x]))], weg, sagen);
}
