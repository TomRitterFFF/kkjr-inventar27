/*
 * Licht am Regal: rechnet aus, welche Lämpchen (LEDs) eines WLED-Lichtbands zu einem Platz gehören. Angesteuert wird es in geraet/regallicht.ts.
 * Ein Band läuft an den Ebenen entlang, von Ebene „von“ bis Ebene „bis“. Die Fächer einer Ebene teilen sich ihre Lämpchen gleichmäßig.
 */
import { lichtadresse, type Lager } from './regeln.ts';

export interface Lichtgeraet { id: string; name: string; /** IP-Adresse im WLAN, z. B. 192.168.1.50 */ adresse: string }
/**
 * art: „regal“ leuchtet immer ganz, „ebenen“ je Ebene und Fach. erste: erstes Lämpchen, ab 1 gezählt. leds: je Ebene, bei „regal“ für alles.
 * luecke: Lämpchen zwischen zwei Ebenen, die dunkel bleiben. rechts: fängt rechts an. wechsel: läuft hin und her
 */
export interface Lichtband { id: string; regal: string; geraet: string; art: 'regal' | 'ebenen'; erste: number; leds: number; luecke: number; von: number; bis: number; rechts: boolean; wechsel: boolean }
/** hell: 1 bis 255 */
export interface Regallicht { geraete: Lichtgeraet[]; baender: Lichtband[]; holen: string; weg: string; hell: number }
export const KEIN_LICHT: Regallicht = { geraete: [], baender: [], holen: '#00c8b4', weg: '#ff3c28', hell: 160 };
/** So viele Lämpchen darf ein Band höchstens haben */
export const LEDS_MAX = 2000;

/** Was vom Server kommt. Eine unlesbare Angabe schaltet nur das Licht aus, nie die App */
export function lichtLesen(x: unknown): Regallicht {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<Regallicht>;
  const geraete = (Array.isArray(o.geraete) ? o.geraete : []).filter((g) => { try { return !!g?.id && lichtadresse(g.adresse) === g.adresse; } catch { return false; } });
  const baender = (Array.isArray(o.baender) ? o.baender : []).filter((b) => geraete.some((g) => g.id === b?.geraet) && b.erste > 0 && b.leds > 0).map((b) => ({ ...b, luecke: b.luecke ?? 0, von: b.von ?? 1, bis: b.bis ?? 1, rechts: !!b.rechts, wechsel: !!b.wechsel }));
  return { geraete, baender, holen: o.holen ?? KEIN_LICHT.holen, weg: o.weg ?? KEIN_LICHT.weg, hell: o.hell ?? KEIN_LICHT.hell };
}

/** von einschließlich, bis ausschließlich, ab 0 gezählt wie in WLED */
export interface Abschnitt { geraet: string; von: number; bis: number }
/** platz: „R:A“ (ganzes Regal), „R:A:3“ (Ebene) oder „R:A:3:5“ (Fach) */
export function abschnitte(licht: Regallicht, lager: Lager, platz: string): Abschnitt[] {
  const m = /^R:([^:]+)(?::(\d+)(?::(\d+))?)?$/.exec(platz); const regal = m && lager.regale.find((r) => r.id === m[1]);
  if (!regal) return [];
  const ebene = m[2] ? Number(m[2]) : 0; const fach = m[3] ? Number(m[3]) : 0; const faecher = regal.faecher ?? 1;
  return licht.baender.filter((b) => b.regal === regal.id).flatMap((b) => {
    const ab = b.erste - 1;
    if (b.art === 'regal') return [{ geraet: b.geraet, von: ab, bis: ab + b.leds }];
    const richtung = b.bis < b.von ? -1 : 1; const reihen = Array.from({ length: Math.abs(b.bis - b.von) + 1 }, (_, i) => ({ e: b.von + i * richtung, i }));
    return reihen.filter(({ e }) => !ebene || e === ebene).map(({ i }) => {
      const start = ab + i * (b.leds + b.luecke); if (!ebene || !fach || fach > faecher) return { geraet: b.geraet, von: start, bis: start + b.leds };
      const k = b.rechts !== (b.wechsel && i % 2 === 1) ? faecher - fach : fach - 1; // das wievielte Fach in Laufrichtung
      const von = Math.floor((k * b.leds) / faecher); return { geraet: b.geraet, von: start + von, bis: start + Math.max(von + 1, Math.floor(((k + 1) * b.leds) / faecher)) };
    });
  });
}
/** Das letzte Lämpchen eines Bandes, ab 1 gezählt */
export const letzte = (b: Lichtband) => b.erste - 1 + (b.art === 'regal' ? b.leds : (Math.abs(b.bis - b.von) + 1) * (b.leds + b.luecke) - b.luecke);
