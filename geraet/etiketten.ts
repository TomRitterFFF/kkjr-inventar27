/* Etiketten zeichnen: für den Niimbot und für Bögen in A4 dasselbe Bild. Was die Vorschau zeigt, wird gedruckt */
import { code128, laenge } from './strichcode.ts';

/** rolle: anderer Etikettendrucker, der wie ein normaler Drucker im Druckfenster steht. Jedes Etikett ist dort eine eigene Seite */
export interface Format { name: string; b: number; h: number; rolle?: true; bogen?: { spalten: number; zeilen: number; oben: number; links: number } }
/** Maße in Millimetern. Die Kennungen stammen aus der bisherigen App und stehen in den übernommenen Einstellungen */
export const FORMATE: Record<string, Format> = {
  'niimbot-50x30': { name: 'Niimbot, 50 × 30 mm', b: 50, h: 30 }, 'niimbot-40x30': { name: 'Niimbot, 40 × 30 mm', b: 40, h: 30 }, 'niimbot-50x40': { name: 'Niimbot, 50 × 40 mm', b: 50, h: 40 },
  'niimbot-50x25': { name: 'Niimbot, 50 × 25 mm', b: 50, h: 25 }, 'niimbot-50x80': { name: 'Niimbot, 50 × 80 mm mit Inhalt', b: 50, h: 80 },
  'rolle-57x32': { name: 'Rolle, 57 × 32 mm', b: 57, h: 32, rolle: true }, 'rolle-62x29': { name: 'Rolle, 62 × 29 mm (Brother DK-11209)', b: 62, h: 29, rolle: true }, 'rolle-102x51': { name: 'Rolle, 102 × 51 mm', b: 102, h: 51, rolle: true },
  'a4-70x37': { name: 'A4-Bogen, 24 Stück (70 × 37 mm)', b: 70, h: 37, bogen: { spalten: 3, zeilen: 8, oben: 0.5, links: 0 } },
  'a4-105x48': { name: 'A4-Bogen, 12 Stück (105 × 48 mm)', b: 105, h: 48, bogen: { spalten: 2, zeilen: 6, oben: 4.5, links: 0 } },
  'a4-48x25': { name: 'A4-Bogen, 40 Stück (48,5 × 25,4 mm)', b: 48.5, h: 25.4, bogen: { spalten: 4, zeilen: 10, oben: 21.5, links: 8 } },
};
/** Wird über das Druckfenster gedruckt, nicht über Bluetooth */
export const aufPapier = (f: Format) => !!(f.bogen || f.rolle);
export interface Etikett { titel: string; code: string; foerderung?: string; inhalt?: string[] }
export interface Gestaltung { kopfzeile: string; praefix: string; name: boolean }

const KOPF = 48; // Der Niimbot druckt nur 48 mm breit, auch auf breiteren Rollen
export function zeichnen(e: Etikett, f: Format, g: Gestaltung): HTMLCanvasElement {
  const papier = aufPapier(f); const d = papier ? 12 : 8; // Punkte je Millimeter: Papier mit rund 300 dpi, Niimbot mit 203 dpi
  const c = document.createElement('canvas'); c.width = Math.round((papier ? f.b : Math.min(f.b, KOPF)) * d); c.height = Math.round(f.h * d);
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'top';
  const s = Math.min(1.35, Math.min(f.h, 40) / 30, f.b / 50); const mm = (n: number) => Math.round(n * s * d); const mitte = c.width / 2; const rand = Math.round((papier ? 3 : 2) * d); const innen = c.width - 2 * rand;
  const kuerzen = (t: string) => { if (x.measureText(t).width <= innen) return t; let k = t; while (k.length > 1 && x.measureText(`${k}…`).width > innen) k = k.slice(0, -1); return `${k.trimEnd()}…`; };
  const schrift = (n: number, fettDruck = true) => { x.font = `${fettDruck ? 700 : 400} ${mm(n)}px Arial, sans-serif`; };
  const zeile = (t: string, n: number, y: number, fettDruck = true) => { schrift(n, fettDruck); x.fillText(kuerzen(t), mitte, y); };
  let oben = Math.round((f.bogen ? 2.5 : 1.5) * d); let unten = c.height - oben;
  if (g.kopfzeile) { zeile(g.kopfzeile.toUpperCase(), 2.2, oben, false); oben += mm(2.8); }
  if (g.name) {
    schrift(3.6); // Lange Namen auf zwei Zeilen, wenn die Höhe reicht
    const worte = e.titel.split(' '); let a = e.titel; let b = '';
    if (x.measureText(e.titel).width > innen && f.h >= 30 && worte.length > 1) { a = worte.shift()!; while (worte.length && x.measureText(`${a} ${worte[0]}`).width <= innen) a += ` ${worte.shift()}`; b = worte.join(' '); }
    zeile(a, 3.6, oben); oben += mm(4.2); if (b) { zeile(b, 3.6, oben); oben += mm(4.2); }
  }
  if (e.foerderung) { unten -= mm(2.3); zeile(`${g.praefix} ${e.foerderung}`.trim(), 2, unten, false); unten -= mm(0.8); }
  if (e.inhalt && f.h >= 60) { // Großes Etikett für Boxen: Was gehört hinein?
    const platz = Math.max(0, Math.floor((unten - oben - 24 * d) / mm(3.3))); const zeigen = e.inhalt.length > platz ? [...e.inhalt.slice(0, platz - 1), `und ${e.inhalt.length - platz + 1} weitere`] : e.inhalt;
    let y = unten - zeigen.length * mm(3.3); unten = y - mm(1.5); x.textAlign = 'left'; schrift(2.6, false);
    for (const t of zeigen) { x.fillText(kuerzen(t), rand, y); y += mm(3.3); } x.textAlign = 'center';
  }
  unten -= mm(3.1); zeile(e.code, 3, unten); unten -= mm(0.6); oben += mm(0.4);
  const striche = code128(e.code); const module = laenge(striche); const punkt = Math.min(Math.floor((c.width - 2) / (module + 20)), d); // 10 Striche Ruhe an jeder Seite, ganze Punkte: So bleibt es scharf
  if (punkt < 2) throw new Error(`Der Barcode „${e.code}“ ist zu lang für dieses Etikett. Nehmt ein breiteres.`);
  if (unten - oben < 5 * d) throw new Error('Auf dieses Etikett passt nicht alles. Lasst die Kopfzeile weg oder nehmt ein größeres.');
  let l = Math.round(mitte - (module * punkt) / 2);
  striche.forEach((n, i) => { if (i % 2 === 0) x.fillRect(l, oben, n * punkt, unten - oben); l += n * punkt; });
  const bild = x.getImageData(0, 0, c.width, c.height); // Der Drucker kennt nur Schwarz und Weiß
  for (let i = 0; i < bild.data.length; i += 4) bild.data[i] = bild.data[i + 1] = bild.data[i + 2] = bild.data[i]! < 150 ? 0 : 255;
  x.putImageData(bild, 0, 0);
  return c;
}
/** Verteilt Bilder auf Bögen. ab: erstes freies Feld, damit angefangene Bögen aufgebraucht werden */
export function bogen(bilder: string[], f: Format, ab = 1): { bild: string; x: number; y: number }[][] {
  const { spalten, zeilen, oben, links } = f.bogen!; const je = spalten * zeilen; const r: { bild: string; x: number; y: number }[][] = [];
  bilder.forEach((bild, i) => { const n = i + ab - 1; const feld = n % je; (r[Math.floor(n / je)] ??= []).push({ bild, x: links + (feld % spalten) * f.b, y: oben + Math.floor(feld / spalten) * f.h }); });
  return r;
}
