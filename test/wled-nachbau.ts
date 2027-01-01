/* Nachgebautes WLED. Verhält sich bei allem, was die App braucht, wie der Quelltext von WLED (wled00/json.cpp): einzelne LEDs, Einfrieren, Auftauen beim Einschalten, Nachtlicht */
import type { Page } from 'playwright';

export class Wled {
  on = false; bri = 128; leds: string[]; nl = { on: false, dur: 60 }; da = true; rufe: string[] = []; seg: { id: number; start: number; stop: number; on: boolean; bri: number; frz: boolean }[];
  constructor(public name: string, public anzahl: number, teile: number[] = [0, anzahl]) { this.leds = Array(anzahl).fill('000000'); this.seg = teile.slice(1).map((stop, id) => ({ id, start: teile[id]!, stop, on: true, bri: 255, frz: false })); }
  private alles() { return { on: this.on, bri: this.bri, nl: this.nl, seg: this.seg }; }
  private setzen(d: any): void {
    const vorher = this.on; if (d.bri !== undefined) { this.bri = d.bri; this.on = d.bri > 0; } if (d.on !== undefined) this.on = d.on;
    if (this.on && !vorher) for (const s of this.seg) s.frz = false; // taut beim Einschalten auf
    if (d.nl) Object.assign(this.nl, d.nl);
    for (const x of d.seg ?? []) {
      const s = this.seg.find((y) => y.id === x.id)!; for (const k of ['on', 'bri', 'frz'] as const) if (x[k] !== undefined) (s as any)[k] = x[k];
      if (!x.i) continue;
      if (!s.frz) { s.frz = true; this.leds.fill('000000', s.start, s.stop); }
      let a = -1; let b = -1; for (const y of x.i) if (typeof y === 'number') { if (a < 0) a = y; else b = y; } else { this.leds.fill(y, s.start + a, Math.min(s.stop, s.start + (b < 0 ? a + 1 : b))); a = b = -1; }
    }
  }
  /** Was gerade leuchtet, als „100–104 00C8B4“, ab 0 gezählt */
  get hell(): string { if (!this.on) return 'aus'; if (this.seg.every((s) => !s.frz)) return 'Effekt'; const r: string[] = []; for (let i = 0; i < this.anzahl; i++) { const f = this.leds[i]!; if (f === '000000') continue; const ab = i; while (this.leds[i + 1] === f) i++; r.push(`${ab}–${i} ${f}`); } return r.join(', ') || 'dunkel'; }
  async anschliessen(p: Page, adresse: string): Promise<void> {
    await p.context().route(`http://${adresse}/**`, async (w) => {
      const q = w.request(); const kopf = { 'access-control-allow-origin': '*', 'access-control-allow-methods': '*', 'access-control-allow-headers': '*' }; this.rufe.push(`${q.method()} ${new URL(q.url()).pathname}`);
      if (!this.da) return w.abort('addressunreachable');
      if (q.method() === 'OPTIONS') return w.fulfill({ status: 200, headers: kopf });
      if (q.method() === 'POST') { this.setzen(q.postDataJSON()); return w.fulfill({ status: 200, headers: kopf, json: { success: true } }); }
      return w.fulfill({ status: 200, headers: kopf, json: q.url().endsWith('/info') ? { name: this.name, ver: '0.15.3', leds: { count: this.anzahl } } : this.alles() });
    });
  }
}
