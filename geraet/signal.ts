/* Ton und Aufleuchten nach einem Scan: hoch und grün = hat geklappt, tief und rot = Meldung lesen. Ohne Ton oder ohne Erlaubnis dafür geht alles andere weiter */
const ORT = 'toene';
export const toeneAn = (): boolean => { try { return localStorage.getItem(ORT) !== 'aus'; } catch { return true; } };
export const toeneSetzen = (an: boolean): void => { try { if (an) localStorage.removeItem(ORT); else localStorage.setItem(ORT, 'aus'); } catch { /* gesperrter Speicher: gilt dann eben nicht */ } };

interface Ton { hz: number; ab: number; dauer: number; laut: number; form: OscillatorType }
export const TOENE: Record<'gut' | 'schlecht', Ton[]> = {
  gut: [{ hz: 1046, ab: 0, dauer: 0.08, laut: 0.2, form: 'sine' }, { hz: 1568, ab: 0.08, dauer: 0.14, laut: 0.2, form: 'sine' }],
  schlecht: [{ hz: 196, ab: 0, dauer: 0.35, laut: 0.12, form: 'square' }],
};
let ton: AudioContext | undefined;
async function spielen(was: Ton[]): Promise<void> {
  if (typeof AudioContext === 'undefined' || navigator.userActivation?.hasBeenActive === false) return; // Vor der ersten Berührung verbietet der Browser Töne
  ton ??= new AudioContext();
  if (ton.state !== 'running') { const vorher = Date.now(); await ton.resume(); if (Date.now() - vorher > 400) return; } // lieber gar nicht als verspätet
  for (const t of was) {
    const o = ton.createOscillator(); const l = ton.createGain(); const a = ton.currentTime + t.ab;
    o.type = t.form; o.frequency.value = t.hz; l.gain.setValueAtTime(t.laut, a); l.gain.exponentialRampToValueAtTime(0.001, a + t.dauer);
    o.connect(l).connect(ton.destination); o.start(a); o.stop(a + t.dauer);
  }
}
let weg: ReturnType<typeof setTimeout> | undefined;
function leuchten(art: 'gut' | 'schlecht'): void {
  document.querySelector('.aufleuchten')?.remove(); clearTimeout(weg);
  const e = document.createElement('div'); e.className = `aufleuchten ${art}`; e.setAttribute('aria-hidden', 'true'); document.body.append(e); weg = setTimeout(() => e.remove(), 700);
}
export function signal(gut: boolean): void {
  const art = gut ? 'gut' : 'schlecht'; leuchten(art);
  if (!toeneAn()) return;
  spielen(TOENE[art]).catch(() => undefined);
  if (!gut) try { navigator.vibrate?.(250); } catch { /* kann nicht jedes Gerät */ }
}

let steht: { gut: boolean } | undefined;
/** Kurz gewartet, weil manchmal erst die nächste Seite merkt, dass etwas nicht geht */
export function gleichMelden(gut: boolean): void { if (steht) { steht.gut = gut; return; } const s = { gut }; steht = s; setTimeout(() => { steht = undefined; signal(s.gut); }, 60); }
/** Die Seite nach dem Scan stellt fest: geht doch nicht. Wurde nicht gescannt, sondern getippt, bleibt es still */
export const dochNicht = (): void => { if (steht) steht.gut = false; };
