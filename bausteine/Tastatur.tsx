/*
 * Eigene Bildschirmtastatur fürs Wand-Tablet. Der Scanner gilt dort als Tastatur, deshalb zeigt Android seine eigene nicht an.
 * Sie geht nur auf, wenn jemand ein Feld antippt, und liegt nie über dem Feld: Die Seite wird darüber kleiner.
 */
import { useEffect, useState } from 'preact/hooks';

type Eingabe = HTMLInputElement | HTMLTextAreaElement;
const BUCHSTABEN = ['1234567890ß', 'qwertzuiopü', 'asdfghjklöä', 'yxcvbnm-.,@'];
const ZEICHEN = ['1234567890!', '"§$%&/()=?+', "*#'_:;<>|~°", '€²³{}[]\\^`´'];
const ZIFFERN = ['123', '456', '789', '0'];
const HOEHE = 330;
const passt = (e: EventTarget | null): e is Eingabe => e instanceof Element && e.matches('input:not([type=date],[type=file],[type=checkbox]), textarea') && !(e as Eingabe).disabled;
export const eigeneTastatur = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) >= 600;

export function tippen(f: Eingabe, zeichen: string | null): void {
  if (f.selectionStart === null) f.value = zeichen === null ? f.value.slice(0, -1) : f.value + zeichen; // Zahlenfelder kennen keine Stelle
  else {
    const [a, b] = [f.selectionStart, f.selectionEnd!];
    if (zeichen !== null) { if (f.maxLength > 0 && f.value.length - (b - a) >= f.maxLength) return; f.setRangeText(zeichen, a, b, 'end'); }
    else if (b > a) f.setRangeText('', a, b, 'end');
    else if (a) f.setRangeText('', a - ([...f.value.slice(0, a)].at(-1)?.length ?? 1), a, 'end');
  }
  f.dispatchEvent(new Event('input', { bubbles: true }));
}
/** Anfang eines Wortes in einem Feld für Namen oder Sätze: groß weiter */
const wortanfang = (f: Eingabe) => f.dataset.gross !== undefined && /(^|\s)$/.test(f.value.slice(0, f.selectionStart ?? undefined));

export function Tastatur() {
  const [feld, setFeld] = useState<Eingabe | null>(null);
  const [gross, setGross] = useState(false);
  const [zeichen, setZeichen] = useState(false);
  useEffect(() => {
    let getippt = -Infinity;
    const runter = (e: Event) => { const f = (e.target as Element | null)?.closest?.('label')?.querySelector('input, textarea') ?? e.target; if (passt(f)) { f.inputMode = 'none'; getippt = performance.now(); } };
    const rein = (e: Event) => { if (passt(e.target) && performance.now() - getippt < 1500) { setFeld(e.target); setZeichen(false); setGross(wortanfang(e.target)); } };
    const raus = () => setTimeout(() => { if (!passt(document.activeElement)) setFeld(null); });
    addEventListener('pointerdown', runter, true); addEventListener('focusin', rein); addEventListener('focusout', raus);
    return () => { removeEventListener('pointerdown', runter, true); removeEventListener('focusin', rein); removeEventListener('focusout', raus); };
  }, []);
  useEffect(() => {
    const w = document.documentElement;
    if (!feld) return;
    w.dataset.tastatur = ''; w.style.setProperty('--tastatur', `${HOEHE}px`);
    feld.scrollIntoView({ block: 'center' });
    const da = setInterval(() => { if (!feld.isConnected) setFeld(null); }, 300); // die Seite hat gewechselt
    return () => { clearInterval(da); delete w.dataset.tastatur; w.style.removeProperty('--tastatur'); };
  }, [feld]);
  if (!feld) return null;
  const druck = (z: string | null) => { tippen(feld, z); setGross(wortanfang(feld)); };
  const taste = (name: string, tun: () => void, klasse?: string, an?: boolean) => <button key={name} type="button" class={klasse} aria-pressed={an} tabIndex={-1} onClick={tun}>{name}</button>;
  const ziffern = feld.type === 'number';
  const reihen = ziffern ? ZIFFERN : zeichen ? ZEICHEN : BUCHSTABEN;
  // Wer eine Taste antippt, soll das Feld nicht verlassen
  return <div class="tastatur" role="group" aria-label="Tastatur" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
    {reihen.map((r, i) => <div key={i}>{[...r].map((z) => { const g = gross && !zeichen && z !== 'ß' ? z.toUpperCase() : z; return taste(g, () => druck(g)); })}
      {i === 0 && <button type="button" class="breit" tabIndex={-1} aria-label="Löschen" onClick={() => druck(null)}>⌫</button>}</div>)}
    <div>{!ziffern && taste('Groß', () => setGross(!gross), 'breit', gross)}{!ziffern && taste(zeichen ? 'abc' : '?!%', () => setZeichen(!zeichen), 'breit')}
      {!ziffern && <button type="button" class="leertaste" tabIndex={-1} aria-label="Leerzeichen" onClick={() => druck(' ')} />}
      {feld.tagName === 'TEXTAREA' && taste('Neue Zeile', () => druck('\n'), 'breit')}{taste('Fertig', () => feld.blur(), 'fertig')}</div>
  </div>;
}
