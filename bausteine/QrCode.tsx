/* Code zum Abfotografieren mit dem Handy, z. B. für Kalender oder Adresse */
import { useMemo } from 'preact/hooks';
import qrcode from 'qrcode-generator';

export function QrCode({ text, name }: { text: string; name: string }) {
  const q = useMemo(() => { const x = qrcode(0, 'L'); x.addData(String.fromCharCode(...new TextEncoder().encode(text)), 'Byte'); x.make(); return x; }, [text]);
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return <svg class="qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label={name} shape-rendering="crispEdges"><path d={d} /></svg>;
}
