import { useEffect, useState } from 'preact/hooks';
import { sitzungLesen, type Sitzung } from '../abgleich/ablage.ts';
import { bestandVergessen } from '../abgleich/bestand.ts';
import { abmelden, dienst, geraetMelden, KeineVerbindung, sitzungSetzen } from '../abgleich/server.ts';
import { Knopf, Leer, Seite } from '../bausteine/index.tsx';
import { probeBericht } from '../geraet/laufen.ts';
import { Kiosk } from '../kiosk/Kiosk.tsx';
import { Geraeteprobe } from '../probe/Geraeteprobe.tsx';
import { Verwaltung } from '../verwaltung/Verwaltung.tsx';
import { Anmelden } from './Anmelden.tsx';
import { Baukasten } from './Baukasten.tsx';
import { Einrichten } from './Einrichten.tsx';

type Zustand = { art: 'laedt' | 'weg' | 'ohneServer' | 'einrichten' } | { art: 'anmelden'; grund?: string } | { art: 'da'; sitzung: Sitzung };

export function App() {
  const [weg, setWeg] = useState(location.hash);
  const [z, setZ] = useState<Zustand>({ art: 'laedt' });
  useEffect(() => { const h = () => setWeg(location.hash); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);

  const drin = (sitzung: Sitzung) => {
    sitzungSetzen(sitzung, (grund) => { bestandVergessen(); setZ({ art: 'anmelden', grund }); });
    setZ({ art: 'da', sitzung });
  };
  const beginnen = async () => {
    if (!__SERVER__) return setZ({ art: 'ohneServer' });
    setZ({ art: 'laedt' });
    const s = await sitzungLesen().catch(() => undefined);
    if (s) return drin(s);
    try { setZ({ art: (await dienst()).bereit ? 'anmelden' : 'einrichten' }); } catch (e) { if (!(e instanceof KeineVerbindung)) console.error(e); setZ({ art: 'weg' }); }
  };
  useEffect(() => { void beginnen(); }, []);
  const da = z.art === 'da';
  useEffect(() => {
    if (!da) return;
    const melden = () => void geraetMelden(probeBericht()).catch(() => undefined);
    melden();
    const u = setInterval(melden, 5 * 60 * 1000);
    return () => clearInterval(u);
  }, [da]);

  if (weg.startsWith('#/baukasten')) return <Baukasten muster={weg.split('/')[2] ?? ''} />;
  if (weg.startsWith('#/geraeteprobe')) return <Geraeteprobe angemeldet={da} />;
  const raus = async () => { await abmelden(); bestandVergessen(); setZ({ art: 'anmelden' }); };
  switch (z.art) {
    case 'laedt': return <Seite><p class="leise">Einen Moment …</p></Seite>;
    case 'weg': return <Seite><Leer symbol="info" titel="Der Server ist nicht erreichbar"><p>Prüft bitte das Internet und versucht es dann noch einmal.</p><Knopf art="tat" onClick={beginnen}>Noch einmal versuchen</Knopf></Leer></Seite>;
    case 'ohneServer': return <Seite><Leer symbol="info" titel="Noch kein Server eingetragen"><p>Die App ist da, aber sie weiß noch nicht, wo euer Server liegt. Wie das geht, steht in docs/einrichten.md.</p><Knopf symbol="farbe" onClick={() => { location.hash = '#/baukasten'; }}>Baukasten ansehen</Knopf></Leer></Seite>;
    case 'einrichten': return <Einrichten fertig={() => setZ({ art: 'anmelden' })} />;
    case 'anmelden': return <Anmelden grund={z.grund} fertig={drin} />;
    case 'da': return z.sitzung.rolle === 'tablet' ? <Kiosk sitzung={z.sitzung} abmelden={raus} /> : <Verwaltung sitzung={z.sitzung} abmelden={raus} />;
  }
}
