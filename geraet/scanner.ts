/*
 * Der Scanner meldet sich wie eine Tastatur: Er „tippt“ den Code sehr schnell und drückt am Ende Enter oder Tab.
 * Kein Feld braucht dafür den Fokus, sonst ginge am Tablet die Bildschirmtastatur auf.
 */
export interface Scan { code: string; ms: number; ende: 'Enter' | 'Tab' }
const PAUSE = 400; // so lange darf zwischen zwei Zeichen höchstens vergehen, sonst beginnt ein neuer Code

export class Sammler {
  private text = ''; private start = 0; private zuletzt = 0;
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
const tippbar = (e: EventTarget | null) => e instanceof HTMLElement && e.matches('input, textarea, select, [contenteditable]');
export function scannerHoeren(tun: (s: Scan) => void): () => void {
  const s = new Sammler();
  const h = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey || tippbar(e.target)) return;
    const r = s.taste(e.key, performance.now());
    if (r || e.key.length === 1) e.preventDefault(); // sonst löst Enter den Knopf aus, der zuletzt angetippt wurde
    if (r) tun(r);
  };
  addEventListener('keydown', h, true);
  return () => removeEventListener('keydown', h, true);
}
/** Steht der Scanner auf Englisch, das Tablet aber auf Deutsch, wird aus „-“ ein „ß“, und Y und Z sind vertauscht */
export const entzerren = (c: string) => c.replace(/ß/g, '-').replace(/[yzYZ]/g, (z) => ({ y: 'z', z: 'y', Y: 'Z', Z: 'Y' })[z]!);
