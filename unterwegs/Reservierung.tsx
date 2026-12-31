/* Die eigene Reservierung hinter dem eigenen Link: ansehen, absagen, sehen, was das Team geändert hat */
import { useEffect, useRef, useState } from 'preact/hooks';
import { auftragSenden, KeineVerbindung, ServerAbsage, type Auftrag } from '../abgleich/server.ts';
import { absageBauen, eigeneMerken, eigeneVergessen, reservierungLesen, type Grund, type Reservierung } from '../abgleich/unterwegs.ts';
import { Hinweis, Karte, Knopf, Leer, Rueckfrage, Seite, Zeile } from '../bausteine/index.tsx';
import { kurz, stueck, tag } from '../kiosk/gemeinsam.tsx';
import { zeitraum } from './Unterwegs.tsx';

const GRUND: Record<Grund, string> = { kaputt: 'Etwas davon ist leider kaputtgegangen.', gebraucht: 'Wir brauchen es an diesen Tagen selbst.', melden: 'Melde dich bitte beim Team.' };

/** Teilen, wo das Handy das kann, sonst kopieren */
export function Linkknopf({ link }: { link: string }) {
  const [da, setDa] = useState(''); const teilbar = typeof navigator.share === 'function';
  const tun = async () => { try { if (teilbar) await navigator.share({ url: link }); else { await navigator.clipboard.writeText(link); setDa('Link ist kopiert'); } } catch (e) { if ((e as Error).name !== 'AbortError') setDa('Das ging nicht'); } };
  return <Knopf art="tat" symbol={da === 'Link ist kopiert' ? 'ok' : undefined} onClick={tun}>{da || (teilbar ? 'Link teilen' : 'Link kopieren')}</Knopf>;
}

export function Reservierungsseite({ zeichen }: { zeichen: string }) {
  const [r, setR] = useState<Reservierung | null>(null); const [lage, setLage] = useState<'laedt' | 'da' | 'weg' | 'fehlt'>('laedt'); const [frage, setFrage] = useState(false); const [laeuft, setLaeuft] = useState(false); const [fehler, setFehler] = useState(''); const offen = useRef<Auftrag | null>(null);
  const laden = () => reservierungLesen(zeichen).then((x) => { setR(x); setLage('da'); if (x.status === 'aktiv') eigeneMerken({ zeichen, von: x.von, bis: x.bis }); else eigeneVergessen(zeichen); }, (e) => { if (e instanceof ServerAbsage && e.status === 404) { eigeneVergessen(zeichen); setR(null); setLage('fehlt'); } else setLage('weg'); });
  useEffect(() => { void laden(); const u = setInterval(() => { if (!document.hidden) void laden(); }, 60000); return () => clearInterval(u); }, []);
  const absagen = async () => {
    setFrage(false); setLaeuft(true); setFehler('');
    try { offen.current ??= await absageBauen(zeichen); await auftragSenden(offen.current); offen.current = null; } catch (e) { if (!(e instanceof KeineVerbindung)) offen.current = null; setFehler(e instanceof KeineVerbindung ? 'Es kam keine Antwort. Versuch es bitte gleich noch einmal.' : (e as Error).message); }
    await laden(); setLaeuft(false);
  };
  const zurueck = <Knopf symbol="buch" onClick={() => { location.hash = '#/katalog'; }}>Zum Katalog</Knopf>;
  if (!r) return <Seite hilfe={null} bereich="stoebern" rechts={zurueck}>{lage === 'laedt' ? <p class="leise">Einen Moment …</p> : lage === 'fehlt' ? <Leer symbol="kalender" titel="Diese Reservierung gibt es nicht"><p>Vielleicht fehlt ein Stück vom Link, oder sie ist schon lange vorbei und wurde gelöscht.</p></Leer>
    : <Leer symbol="info" titel="Gerade nicht erreichbar"><p>Prüf bitte dein Internet und versuch es dann noch einmal.</p><Knopf art="tat" onClick={() => void laden()}>Noch einmal versuchen</Knopf></Leer>}</Seite>;
  const titel = { aktiv: 'Ist für dich reserviert', vorbei: 'Diese Reservierung ist vorbei', abgeholt: 'Schon abgeholt', storniert: r.selbst ? 'Du hast abgesagt' : 'Leider abgesagt' }[r.status];
  return <Seite hilfe="reservierung" bereich="stoebern" rechts={zurueck}><h1>{titel}</h1>
    {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}{lage === 'weg' && <Hinweis art="achtung"><b>Gerade kein Internet.</b> Was du siehst, kann veraltet sein.</Hinweis>}
    {r.status === 'storniert' && (r.selbst ? <Hinweis art="gut">Danke, dass du Bescheid gesagt hast. So kann es jemand anderes nehmen.</Hinweis> : <Hinweis art="gefahr"><b>Das Team musste absagen.</b> {r.grund ? GRUND[r.grund] : 'Frag dort bitte nach.'}</Hinweis>)}
    {r.status === 'aktiv' && !!r.geaendert.length && <Hinweis art="achtung"><b>Das Team hat etwas geändert{r.geaendertAm && `, am ${kurz(r.geaendertAm)}`}:</b> {r.geaendert.map((x) => (x === 'zeit' ? 'die Tage' : 'was du bekommst')).join(' und ')}. Hier steht, was jetzt gilt.</Hinweis>}
    <Karte schmal><h2>{zeitraum(r.von, r.bis)}</h2><div class="liste">{r.positionen.map((p) => <Zeile key={p.id} symbol="teil" titel={p.name} rechts={<b>{stueck(p.menge)}</b>} />)}</div>
      {r.status === 'aktiv' && <><p>{r.von <= tag(1) ? 'Hol es vor Ort am Tablet ab: Tippe dort auf „Was ist gerade frei?“ und dann auf „Jetzt abholen“.' : 'Hol es vor Ort am Tablet ab. Klappt es doch nicht, sag bitte ab.'}</p><div class="reihe unten"><Knopf dehnen aus={laeuft} onClick={() => setFrage(true)}>Reservierung absagen</Knopf></div></>}</Karte>
    {frage && <Rueckfrage titel="Wirklich absagen?" text="Danach kann es jemand anderes haben. Zurücknehmen lässt sich das nicht, du müsstest neu reservieren." ok="Reservierung absagen" nein="Behalten" zu={() => setFrage(false)} ja={absagen} />}
  </Seite>;
}
