/* Scannen mit der Handykamera. Bleibt unten offen, während oben weitergearbeitet wird */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { bildLesen } from '../geraet/kamera-lesen.ts';
import { Knopf } from './index.tsx';

export const kameraDa = () => !!navigator.mediaDevices?.getUserMedia;
export const KameraRahmen = ({ text, treffer, zu, children }: { text: string; treffer?: boolean; zu?: () => void; children?: ComponentChildren }) => (
  <section class={treffer ? 'kamera treffer' : 'kamera'} aria-label="Kamera"><div class="kamera-bild">{children}</div><div class="reihe"><span class="dehnen" role="status">{text}</span><Knopf onClick={zu}>Kamera schließen</Knopf></div></section>
);

interface Erkenner { detect(b: HTMLVideoElement): Promise<{ rawValue: string }[]> }
/** Android kann Strichcodes selbst erkennen, sonst liest unser eigenes Programm */
async function erkenner(): Promise<Erkenner | null> {
  const B = (globalThis as { BarcodeDetector?: { new (o: object): Erkenner; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  try { const da = await B?.getSupportedFormats(); const formats = ['code_128', 'ean_13', 'ean_8', 'upc_a'].filter((f) => da?.includes(f)); return formats.includes('code_128') ? new B!({ formats }) : null; } catch { return null; }
}
const WEG = 1200; // so lange muss ein Code aus dem Bild sein, bevor er noch einmal zählt

/** gelesen liefert, was dazu angezeigt wird. du: an der Ausleihe heißt es „du“, in der Verwaltung „ihr“ */
export function Kamera({ gelesen, zu, du }: { gelesen: (code: string) => string | Promise<string>; zu: () => void; du?: boolean }) {
  const video = useRef<HTMLVideoElement>(null); const [text, setText] = useState(du ? 'Halte die Kamera auf einen Code.' : 'Haltet die Kamera auf einen Barcode.'); const [treffer, setTreffer] = useState(false); const tun = useRef(gelesen); tun.current = gelesen;
  useEffect(() => {
    let strom: MediaStream | undefined; let ende = false; let uhr = 0; let blitz = 0; let letzter = ''; let gesehen = 0;
    const melden = (code: string) => {
      const jetzt = Date.now(); const neu = code !== letzter || jetzt - gesehen > WEG; letzter = code; gesehen = jetzt; if (!neu) return;
      void Promise.resolve(tun.current(code)).then((t) => { if (!ende) setText(t); }); setTreffer(true); clearTimeout(blitz); blitz = window.setTimeout(() => setTreffer(false), 600); navigator.vibrate?.(60);
    };
    void (async () => {
      try {
        strom = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
        const v = video.current; if (ende || !v) return strom.getTracks().forEach((t) => t.stop());
        v.srcObject = strom; await v.play();
        let e = await erkenner(); const c = document.createElement('canvas'); const x = c.getContext('2d', { willReadFrequently: true })!;
        const schauen = async () => {
          if (ende) return;
          if (v.videoWidth && !document.hidden) {
            let code: string | null | undefined;
            if (e) try { code = (await e.detect(v))[0]?.rawValue; } catch { e = null; } // fehlt der Dienst dafür doch, übernimmt das eigene Programm
            else { const m = Math.min(1, 1280 / v.videoWidth); c.width = Math.round(v.videoWidth * m); c.height = Math.round(v.videoHeight * m); x.drawImage(v, 0, 0, c.width, c.height); code = bildLesen(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); }
            if (code && !ende) melden(code);
          }
          uhr = window.setTimeout(schauen, 120);
        };
        void schauen();
      } catch (f) { if (!ende) setText((f as Error).name === 'NotAllowedError' ? `Die App darf die Kamera nicht benutzen. ${du ? 'Erlaube es in den Einstellungen des Browsers und öffne' : 'Erlaubt es in den Einstellungen des Browsers und öffnet'} sie noch einmal.` : `Die Kamera lässt sich nicht öffnen. ${du ? 'Such' : 'Sucht'} bitte nach dem Namen.`); }
    })();
    return () => { ende = true; clearTimeout(uhr); clearTimeout(blitz); strom?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return <KameraRahmen text={text} treffer={treffer} zu={zu}><video ref={video} muted playsInline /></KameraRahmen>;
}
