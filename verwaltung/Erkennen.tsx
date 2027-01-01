/* Viele auf einmal: Bücher, Filme und Spraydosen erkennen, die bisher nur als Ausstattung in der Liste stehen */
import { useState } from 'preact/hooks';
import { Chip, Fenster, FensterFertig, Hinweis, Knopf, Zeile } from '../bausteine/index.tsx';
import { genauer, type Fund } from '../kern/erkennen.ts';
import { buchSuchen, doseName, filmBeschreibung, filmSuchen, holen, MARKEN } from '../kern/medien.ts';
import { useScan } from '../kiosk/gemeinsam.tsx';
import { ding, fotoAusNetz, mehrzahl, useTun, type Rahmen } from './gemeinsam.tsx';

const WAS = { buch: ['Buch', 'Bücher'], film: ['Film', 'Filme'], spray: ['Spraydose', 'Spraydosen'] } as const;
const text = (x: Fund) => (x.art === 'buch' ? `Buch, ISBN ${x.isbn}` : x.art === 'film' ? `Film auf ${x.medium}: ${x.titel}` : `Spraydose von ${MARKEN[x.dose.marke!]}: ${doseName(x.dose)}`);
export function Erkennen({ r, funde, zu }: { r: Rahmen; funde: Fund[]; zu: () => void }) {
  const tun = useTun(r.sitzung); useScan(() => null); const [ohne, setOhne] = useState<ReadonlySet<number>>(new Set()); const [netz, setNetz] = useState(true); const [weit, setWeit] = useState<[number, number] | null>(null); const [fertig, setFertig] = useState('');
  const an = funde.filter((x) => !ohne.has(x.id)); const fragt = an.some((x) => x.art !== 'spray');
  /** Was sich im Internet findet. null: nichts Sicheres gefunden, dann bleibt es bei der Art */
  const nachschlagen = async (x: Fund, foto: boolean): Promise<{ mehr: object; foto?: string } | null> => {
    if (x.art === 'buch') { const d = await buchSuchen(x.isbn); return d && { mehr: { buch: d.buch }, ...(foto ? { foto: await fotoAusNetz(d.bild) } : {}) }; }
    if (x.art !== 'film') return null;
    const d = genauer(x.titel, await filmSuchen(x.titel, holen)); if (!d) return null;
    const beschreibung = await filmBeschreibung(d); return { mehr: { film: { medium: x.medium, ...d.film, ...(beschreibung ? { beschreibung } : {}) } } };
  };
  const los = () => tun.los(async () => {
    const l = an; const offen: string[] = [];
    try {
      for (const [i, x] of l.entries()) {
        setWeit([i + 1, l.length]); const mehr = x.art === 'spray' ? { art: 'spray', verbrauch: true, farbe: { marke: x.dose.marke, linie: x.dose.linie, ...Object.fromEntries((['code', 'name', 'hex', 'deckkraft', 'effekt'] as const).flatMap((k) => (x.dose[k] ? [[k, x.dose[k]]] : []))) } } : x.art === 'buch' ? { art: 'buch', buch: { isbn: x.isbn } } : { art: 'film', film: { medium: x.medium } };
        const da = netz && x.art !== 'spray' ? await nachschlagen(x, !ding(r.v, x.id)?.foto).catch(() => null) : null; if (netz && x.art !== 'spray' && !da) offen.push(x.name);
        await tun.senden(`PUT gegenstaende/${x.id}`, { mehr: { ...mehr, ...da?.mehr }, ...(da?.foto ? { foto: da.foto } : {}), fassung: ding(r.v, x.id)!.fassung });
      }
    } finally { setWeit(null); }
    const zahl = (Object.keys(WAS) as Fund['art'][]).flatMap((a) => { const n = l.filter((x) => x.art === a).length; return n ? [mehrzahl(n, WAS[a][0], WAS[a][1])] : []; }).join(', ');
    setFertig(`${zahl} eingetragen. ${offen.length ? `Ohne weitere Angaben: ${offen.slice(0, 4).map((n) => `„${n}“`).join(', ')}${offen.length > 4 ? ` und ${offen.length - 4} weitere` : ''}. Die könnt ihr beim Bearbeiten ergänzen.` : 'Am Tablet stehen sie jetzt beim Stöbern unter ihrer Art.'}`);
  });
  if (fertig) return <FensterFertig titel="Erkannt" text={fertig} zu={zu} />;
  return <Fenster breit titel="Bücher, Filme und Spraydosen erkennen" fuss={<><Knopf aus={tun.laeuft} onClick={zu}>Abbrechen</Knopf><Knopf art="tat" aus={!an.length || tun.laeuft} onClick={() => void los()}>{weit ? `${weit[0]} von ${weit[1]} …` : `${an.length} eintragen`}</Knopf></>}><div class="liste">{tun.anzeige}
    <p>Diese Gegenstände stehen bisher nur als Ausstattung da. Name, Anzahl und Platz bleiben, wie sie sind. Nehmt den Haken weg, wo die App falsch liegt.</p>
    {fragt && <><div class="reihe"><span class="dehnen">Autor, Altersfreigabe und mehr im Internet nachschlagen?</span><Chip an={netz} onClick={() => setNetz(true)}>Ja</Chip><Chip an={!netz} onClick={() => setNetz(false)}>Nein</Chip></div>{netz && <Hinweis>Dafür schickt die App nur die ISBN an Büchereien und den Filmtitel an Wikidata.</Hinweis>}</>}
    {funde.map((x) => <Zeile key={x.id} symbol={x.art === 'spray' ? 'farbe' : x.art} farbe={x.art === 'spray' ? x.dose.hex : undefined} titel={x.name} text={text(x)} haken={!ohne.has(x.id)} onClick={() => { if (tun.laeuft) return; const y = new Set(ohne); if (!y.delete(x.id)) y.add(x.id); setOhne(y); }} />)}</div></Fenster>;
}
