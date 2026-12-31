/* Ruhebildschirm: nur auf der Startseite, wenn lange niemand da war. Antippen oder ein Scan weckt die App */
import { useEffect, useState } from 'preact/hooks';
import { THEMA } from '../bausteine/themen.ts';

/** Jede Minute woanders, damit sich nichts in den Bildschirm einbrennt */
const WO = [[0, 0], [-22, -16], [20, 14], [-14, 18], [24, -14], [-26, 4], [10, -20], [4, 20]] as const;
export function Ruhe({ zu }: { zu: () => void }) {
  const [jetzt, setJetzt] = useState(new Date()); useEffect(() => { const u = setInterval(() => setJetzt(new Date()), 1000); return () => clearInterval(u); }, []);
  const [x, y] = WO[Math.floor(jetzt.getTime() / 60000) % WO.length]!;
  return <button type="button" class="ruhe" onClick={zu}><span style={{ transform: `translate(${x}vw, ${y}vh)` }}><img src={`./logos/${THEMA.logoHell}`} alt={THEMA.kurz} /><b>{jetzt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</b><span>{jetzt.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</span><span>Zum Starten antippen oder etwas scannen</span></span></button>;
}
