import { expect, test } from 'vitest';
import { kabelplan, verbindungen } from './kabelplan.ts';

test('Verbindungen lesen: Anschlüsse, Ketten, Kabelart auch ohne Angabe', () => {
  expect(verbindungen('1. Mikrofon 1 -> Mischpult (Kanal 1): XLR')).toEqual([{ von: 'Mikrofon 1', vonAn: '', nach: 'Mischpult', nachAn: 'Kanal 1', typ: 'XLR', art: 'xlr' }]);
  expect(verbindungen('Pult (Main) → Endstufe => Box links: Speakon').map((v) => [v.von, v.nach, v.art])).toEqual([['Pult', 'Endstufe', 'speakon'], ['Endstufe', 'Box links', 'speakon']]);
  expect(verbindungen('Steckdose -> Beamer')[0]).toMatchObject({ art: 'strom' }); expect(verbindungen('Nur ein Satz: ohne Pfeil')).toEqual([]); expect(verbindungen('-> nichts')).toEqual([]);
});
test('Plan: Quellen links, Strom unten, nichts liegt übereinander, auch bei Schleifen', () => {
  const p = kabelplan(['Mikrofon 1 -> Mischpult (Kanal 1): XLR', 'Mikrofon 2 -> Mischpult (Kanal 2): XLR', 'Mischpult -> Box links: XLR', 'Mischpult -> Box rechts: XLR', 'Steckdose -> Mischpult: Strom', 'Steckdose -> Box links: Strom', 'Box rechts -> Mischpult: Klinke'])!;
  const k = (n: string) => p.kaesten.find((x) => x.zeilen.join(' ') === n)!; expect(k('Mikrofon 1').x).toBeLessThan(k('Mischpult').x); expect(k('Steckdose').strom).toBe(true); expect(k('Steckdose').y).toBeGreaterThan(Math.max(...p.kaesten.filter((x) => !x.strom).map((x) => x.y + x.h)));
  for (const a of p.kaesten) for (const b of p.kaesten) if (a !== b) expect(a.x + a.b <= b.x || b.x + b.b <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.zeilen} und ${b.zeilen}`).toBe(true);
  for (const a of p.kaesten) expect(a.x >= 0 && a.y >= 0 && a.x + a.b <= p.b && a.y + a.h <= p.h).toBe(true); expect(p.linien).toHaveLength(7); expect(JSON.stringify(p)).not.toMatch(/NaN|null/);
  // Kein Stromkabel läuft durch ein anderes Gerät: Box links steht über Box rechts und bekommt den Strom von der Seite
  const q = kabelplan(['Pult -> Links: XLR', 'Pult -> Rechts: XLR', 'Steckdose -> Links: Strom', 'Steckdose -> Rechts: Strom'])!; for (const l of q.linien.filter((x) => x.art === 'strom')) { let x = 0; let y = 0; for (const [, c, a, b] of l.d.matchAll(/([MVH])([\d.]+),?([\d.]+)?/g)) { const [x0, y0] = [x, y]; if (c === 'M') { x = Number(a); y = Number(b); continue; } if (c === 'V') y = Number(a); else x = Number(a); expect(q.kaesten.filter((k) => !k.strom).some((k) => Math.max(x0, x) > k.x && Math.min(x0, x) < k.x + k.b && Math.max(y0, y) > k.y && Math.min(y0, y) < k.y + k.h), l.d).toBe(false); } }
  expect(kabelplan(['kein Plan'])).toBeNull(); expect(kabelplan(['A -> B: USB', 'B -> A: USB'])!.kaesten).toHaveLength(2); expect(kabelplan(['A -> A: USB'])!.kaesten).toHaveLength(1);
});
