/*
 * Der Scanner meldet sich wie eine Tastatur: Er „tippt“ den Code sehr schnell und drückt am Ende Enter oder Tab.
 * Kein Feld braucht dafür den Fokus, sonst ginge am Tablet die Bildschirmtastatur auf.
 */
export interface Scan { code: string; ms: number; ende: 'Enter' | 'Tab' }
const PAUSE = 400; // so lange darf zwischen zwei Zeichen höchstens vergehen, sonst beginnt ein neuer Code

export class Sammler {
  private text = ''; private start = 0; private zuletzt = 0;
  leeren(): void { this.text = ''; }
  /** Nimmt eine Taste an. Liefert den Scan, wenn er vollständig ist */
  taste(key: string, jetzt: number): Scan | null {
    if (jetzt - this.zuletzt > PAUSE) this.text = '';
    this.zuletzt = jetzt;
    if (key === 'Enter' || key === 'Tab') {
      const code = this.text.trim(); const ms = Math.round(jetzt - this.start);
      this.text = '';
      return code.length >= 3 ? { code, ms, ende: key } : null;
    }
    if (key.length !== 1) return null;
    if (!this.text) this.start = jetzt;
    this.text += key;
    return null;
  }
}
const tippbar = (e: EventTarget | null): e is HTMLInputElement => e instanceof HTMLElement && e.matches('input, textarea, select, [contenteditable]');
const SCHNELL = 35; // Millisekunden je Zeichen: So schnell tippt kein Mensch
/** Hört überall mit, auch wenn gerade ein Textfeld aktiv ist. Dort nimmt es den gescannten Code wieder heraus */
export function scannerHoeren(tun: (s: Scan) => void): () => void {
  const s = new Sammler();
  let vorher: { feld: HTMLInputElement; wert: string } | null = null; let zuletzt = 0;
  const h = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const jetzt = e.timeStamp; // wann getippt wurde, nicht wann die Seite dazu kam: Hakt das Tablet kurz, zerfiele der Code sonst
    const feld = tippbar(e.target) ? e.target : null;
    if (feld && e.key.length === 1 && (jetzt - zuletzt > 100 || vorher?.feld !== feld)) { vorher = { feld, wert: feld.value }; s.leeren(); }
    zuletzt = jetzt;
    const r = s.taste(e.key, jetzt);
    if (feld) {
      if (!r || !vorher || r.ms > r.code.length * SCHNELL) return; // jemand tippt selbst
      e.preventDefault(); e.stopPropagation();
      feld.value = vorher.wert; feld.dispatchEvent(new Event('input', { bubbles: true })); vorher = null;
      return tun(r);
    }
    if (r || e.key.length === 1) e.preventDefault(); // sonst löst Enter den Knopf aus, der zuletzt angetippt wurde
    if (r) tun(r);
  };
  addEventListener('keydown', h, true);
  return () => removeEventListener('keydown', h, true);
}
/** Steht der Scanner auf Englisch, das Tablet aber auf Deutsch, wird aus „-“ ein „ß“, und Y und Z sind vertauscht */
export const entzerren = (c: string) => c.replace(/ß/g, '-').replace(/[yzYZ]/g, (z) => ({ y: 'z', z: 'y', Y: 'Z', Z: 'Y' })[z]!);
