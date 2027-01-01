/* Strichcode für Papier. Lässt sich am Tablet scannen wie ein Etikett */
import { code128, laenge } from '../geraet/strichcode.ts';

export function Strichcode({ code }: { code: string }) {
  let b: number[]; try { b = code128(code); } catch { return null; } // Ein fremder Code, den es als Strichcode nicht gibt
  let x = 10; const striche = b.flatMap((n, i) => { const s = i % 2 ? [] : [<rect key={i} x={x} y={0} width={n} height={50} />]; x += n; return s; });
  return <div class="strichcode"><svg viewBox={`0 0 ${laenge(b) + 20} 50`} preserveAspectRatio="none" role="img" aria-label={`Strichcode ${code}`} shape-rendering="crispEdges">{striche}</svg><small>{code}</small></div>;
}
