/* Verkabelungsplan: aus „Mikrofon -> Mischpult (Kanal 1): XLR“ wird eine Zeichnung. Hier nur die Maße, gezeichnet wird in bausteine/Kabelplan.tsx */
export interface Kabelart { name: string; farbe: string; strich?: string; breite: number; such?: RegExp }
/** Farbe und Strichart je Kabel, damit der Plan auch schwarz-weiß gedruckt lesbar bleibt */
export const KABEL: Record<string, Kabelart> = {
  strom: { name: 'Strom (230 V)', farbe: '#b02a1b', breite: 3.2, such: /strom|230|netz(?!werk)|schuko|kaltger|powercon|steckdose/i }, xlr: { name: 'XLR', farbe: '#1d5fb8', breite: 2.6, such: /xlr|mikrofonkabel|mic-kabel/i },
  klinke: { name: 'Klinke', farbe: '#2e7d32', strich: '9 4', breite: 2.6, such: /klinke|jack|6[,.]3|3[,.]5|aux/i }, cinch: { name: 'Cinch', farbe: '#a85400', strich: '4 3', breite: 2.6, such: /cinch|rca/i },
  speakon: { name: 'Speakon / Boxenkabel', farbe: '#8121c0', strich: '12 3 3 3', breite: 3, such: /speakon|lautsprecherkabel|boxenkabel/i }, dmx: { name: 'DMX (Licht)', farbe: '#8a5300', strich: '2 3', breite: 2.8, such: /dmx/i },
  netz: { name: 'Netzwerk', farbe: '#0e7490', strich: '6 2 2 2', breite: 2.4, such: /\blan\b|netzwerk|ethernet|rj45|cat ?\d/i }, usb: { name: 'USB', farbe: '#4b5563', strich: '1 3', breite: 2.4, such: /usb/i },
  hdmi: { name: 'HDMI', farbe: '#111827', strich: '8 2 1 2', breite: 2.4, such: /hdmi|vga|displayport/i }, funk: { name: 'Funk / Bluetooth', farbe: '#5b6270', strich: '1 5', breite: 2, such: /funk|bluetooth|wlan|kabellos|drahtlos/i }, sonst: { name: 'Kabel', farbe: '#374151', breite: 2 },
};
export const kabelArt = (t: string): string => Object.keys(KABEL).find((k) => KABEL[k]!.such?.test(t)) ?? 'sonst';
export interface Verbindung { von: string; vonAn: string; nach: string; nachAn: string; typ: string; art: string }
const PFEIL = /\s*(?:-{1,2}>|=>|→|⟶|➜)\s*/;
/** „A (Ausgang) -> B (Eingang) -> C: Kabel“. Leer, wenn die Zeile keine Verbindung ist */
export function verbindungen(zeile: string): Verbindung[] {
  let z = zeile.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '').replace(/\*\*|`/g, '').trim(); if (!PFEIL.test(z)) return [];
  let typ = ''; const m = /^(.*?)\s*\[([^\]]+)\]\s*$/.exec(z); const i = z.lastIndexOf(':');
  if (m) { z = m[1]!; typ = m[2]!; } else if (i > 0 && !PFEIL.test(z.slice(i + 1))) { typ = z.slice(i + 1).trim(); z = z.slice(0, i); }
  const p = z.split(PFEIL).map((t) => { const x = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(t.trim()); return x ? { name: x[1]!.trim(), an: x[2]!.trim() } : { name: t.trim(), an: '' }; });
  if (p.length < 2 || p.some((x) => !x.name)) return [];
  const art = kabelArt(typ || z); return p.slice(1).map((x, j) => ({ von: p[j]!.name, vonAn: p[j]!.an, nach: x.name, nachAn: x.an, typ: typ || KABEL[art]!.name, art }));
}

interface Kante extends Verbindung { a: Knoten; b: Knoten }
interface Knoten { name: string; nr: number; ein: Kante[]; aus: Kante[]; unten: boolean; spalte: number; x: number; y: number; h: number }
export interface Schild { x: number; y: number; text: string; farbe?: string; wo?: 'start' | 'end' }
export interface Plan { b: number; h: number; kaesten: { x: number; y: number; b: number; h: number; zeilen: string[]; strom: boolean }[]; linien: { d: string; art: string }[]; schilder: Schild[]; legende: { x: number; y: number; art: string }[] }
const B = 184; const H = 62; const LUECKE = 190; const AB = 28; const RAND = 18;
const umbrechen = (t: string): string[] => { const r: string[] = []; for (const w of t.split(/\s+/)) { const l = r.at(-1); if (l !== undefined && `${l} ${w}`.length <= 19) r[r.length - 1] = `${l} ${w}`; else r.push(w); } return r.length > 3 ? [...r.slice(0, 2), `${r[2]!} …`] : r; };

/** Geräte als Kästen: links die Quellen, Strom kommt von unten. null, wenn keine Zeile eine Verbindung ist */
export function kabelplan(zeilen: string[]): Plan | null {
  const knoten = new Map<string, Knoten>(); const k = (name: string) => { let n = knoten.get(name.toLowerCase()); if (!n) knoten.set(name.toLowerCase(), (n = { name, nr: knoten.size, ein: [], aus: [], unten: false, spalte: 0, x: 0, y: 0, h: H })); return n; };
  const kanten = zeilen.flatMap(verbindungen).map((v): Kante => { const e = { ...v, a: k(v.von), b: k(v.nach) }; e.a.aus.push(e); e.b.ein.push(e); return e; }); if (!kanten.length) return null;
  const alle = [...knoten.values()];
  for (const n of alle) n.unten = !n.ein.length && n.aus.every((e) => e.art === 'strom');
  // Viele Anschlüsse an einer Seite: Kasten höher, damit die Beschriftungen nicht übereinanderliegen
  for (const n of alle) if (!n.unten) n.h = Math.max(H, (Math.max(n.ein.filter((e) => !e.a.unten).length, n.aus.length) + 1) * 26);
  const oben = alle.filter((n) => !n.unten); const unten = alle.filter((n) => n.unten);
  // Spalte: längster Weg über die Signalkabel. Die Zahl der Runden begrenzt Schleifen
  for (let r = 0; r < oben.length; r++) for (const e of kanten) if (!e.a.unten && e.a !== e.b && (e.art !== 'strom' || e.a.ein.length) && e.b.spalte <= e.a.spalte && e.a.spalte + 1 < oben.length) e.b.spalte = e.a.spalte + 1;
  const benutzt = [...new Set(oben.map((n) => n.spalte))].sort((x, y) => x - y); const spalten = benutzt.map((s) => oben.filter((n) => n.spalte === s));
  const hoch = (l: Knoten[]) => l.reduce((s, n) => s + n.h + AB, -AB); const voll = Math.max(H, ...spalten.map(hoch));
  spalten.forEach((l, s) => {
    const mitte = (n: Knoten) => { const v = n.ein.filter((e) => !e.a.unten && benutzt.indexOf(e.a.spalte) < s).map((e) => e.a.y); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 1e6 + n.nr; };
    if (s) l.sort((x, y) => mitte(x) - mitte(y)); let y = RAND + (voll - hoch(l)) / 2; for (const n of l) { n.x = RAND + s * (B + LUECKE); n.y = y; y += n.h + AB; }
  });
  const bUnten = unten.length * (B + 40) - 40; const innen = Math.max(spalten.length * (B + LUECKE) - LUECKE, bUnten, B); const strom = kanten.filter((e) => e.a.unten).length;
  const yUnten = RAND + voll + 52 + Math.min(8, strom) * 12; unten.forEach((n, i) => { n.x = RAND + (innen - bUnten) / 2 + i * (B + 40); n.y = yUnten; });
  // Steht im selben Stapel noch etwas darunter, kommt der Strom von rechts. Sonst liefe er hinter dem unteren Gerät durch und sähe aus, als käme er von dort
  const verdeckt = (n: Knoten) => oben.some((o) => o !== n && o.x === n.x && o.y > n.y); const neben = new Map<number, number>(); let rechts = 0;
  const anteil = (l: Kante[], e: Kante) => (l.indexOf(e) + 1) / (l.length + 1);
  const linien: Plan['linien'] = []; const schilder: Schild[] = []; const proSpalte = new Map<number, number>(); let nr = 0;
  for (const e of kanten) {
    let mx: number; let my: number;
    if (e.a.unten) {
      const x1 = e.a.x + B * anteil(e.a.aus, e); const l = e.b.ein.filter((x) => x.a.unten); const x2 = e.b.x + B * anteil(l, e); const ym = yUnten - 22 - (nr++ % 8) * 12;
      if (verdeckt(e.b)) {
        const i = neben.get(e.b.x) ?? 0; neben.set(e.b.x, i + 1); const xr = e.b.x + B + 18 + (i % 4) * 9; const y = e.b.y + e.b.h - 10 - (l.indexOf(e) % 3) * 12; rechts = Math.max(rechts, xr);
        linien.push({ d: `M${x1},${e.a.y} V${ym} H${xr} V${y} H${e.b.x + B + 8}`, art: e.art }); mx = (x1 + xr) / 2; my = ym; if (e.nachAn) schilder.push({ x: xr + 5, y: y + 5, text: e.nachAn });
      } else {
        linien.push({ d: `M${x1},${e.a.y} V${ym} H${x2} V${e.b.y + e.b.h + 8}`, art: e.art }); mx = (x1 + x2) / 2; my = ym; if (e.nachAn) schilder.push({ x: x2 + 6, y: e.b.y + e.b.h + 18, text: e.nachAn });
      }
    } else {
      const x1 = e.a.x + B; const y1 = e.a.y + e.a.h * anteil(e.a.aus, e); const x2 = e.b.x; const y2 = e.b.y + e.b.h * anteil(e.b.ein.filter((x) => !x.a.unten), e); const i = proSpalte.get(e.a.x) ?? 0; proSpalte.set(e.a.x, i + 1);
      const vor = x2 > x1 + 40; const xm = vor ? Math.min(x1 + 60 + (i % 6) * 14, x2 - 30) : x1 + 22;
      linien.push({ d: vor ? `M${x1},${y1} H${xm} V${y2} H${x2 - 8}` : `M${x1},${y1} H${xm} V${Math.max(e.a.y + e.a.h, e.b.y + e.b.h) + 14} H${x2 - 22} V${y2} H${x2 - 8}`, art: e.art });
      if (!vor) { mx = (xm + x2 - 22) / 2; my = Math.max(e.a.y + e.a.h, e.b.y + e.b.h) + 14; } else if (Math.abs(y2 - y1) > 34) { mx = xm; my = (y1 + y2) / 2; } else { mx = (x1 + x2) / 2; my = y2; }
      if (e.vonAn) schilder.push({ x: x1 + 5, y: y1 - 6, text: e.vonAn }); if (e.nachAn) schilder.push({ x: x2 - 10, y: y2 - 6, text: e.nachAn, wo: 'end' });
    }
    if (!/^strom$/i.test(e.typ)) schilder.push({ x: mx, y: my, text: e.typ.length > 22 ? `${e.typ.slice(0, 21)}…` : e.typ, farbe: KABEL[e.art]!.farbe }); // „Strom“ erklärt schon die Legende
  }
  const ly = (unten.length ? yUnten + H : RAND + voll) + (kanten.some((e) => !e.a.unten && e.b.x <= e.a.x) ? 52 : 36); let x = RAND; let y = ly; const ganz = innen + 2 * RAND;
  const legende = [...new Set(kanten.map((e) => e.art))].map((art) => { const b = 46 + KABEL[art]!.name.length * 8.4 + 22; if (x > RAND && x + b > ganz) { x = RAND; y += 26; } const l = { x, y, art }; x += b; return l; });
  return { b: Math.round(Math.max(ganz, rechts + RAND, ...legende.map((l) => l.x + 46 + KABEL[l.art]!.name.length * 8.4 + RAND))), h: Math.round(y + 20), linien, schilder, legende, kaesten: alle.map((n) => ({ x: n.x, y: n.y, b: B, h: n.h, zeilen: umbrechen(n.name), strom: n.unten })) };
}
