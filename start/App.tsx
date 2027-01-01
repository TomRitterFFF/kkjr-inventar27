import { useEffect, useState } from 'preact/hooks';
import { sitzungLesen, type Sitzung } from '../abgleich/ablage.ts';
import { ausleiheOffen, bestandVergessen, standLaden } from '../abgleich/bestand.ts';
import { kopieDatum, taeglicheKopie } from '../abgleich/kopie.ts';
import { verwaltungVergessen } from '../abgleich/verwaltung.ts';
import { schlangeLaden, wartende } from '../abgleich/warteschlange.ts';
import { abmelden, dienst, geraetMelden, KeineVerbindung, sitzungSetzen } from '../abgleich/server.ts';
import { eigeneTastatur, Tastatur } from '../bausteine/Tastatur.tsx';
import { Knopf, Leer, Seite } from '../bausteine/index.tsx';
import { probeBericht } from '../geraet/laufen.ts';
import { Kiosk } from '../kiosk/Kiosk.tsx';
import { Geraeteprobe } from '../probe/Geraeteprobe.tsx';
import { Unterwegs, vonAussen } from '../unterwegs/Unterwegs.tsx';
import { Verwaltung } from '../verwaltung/Verwaltung.tsx';
import { Anmelden } from './Anmelden.tsx';
import { Baukasten } from './Baukasten.tsx';
import { Einrichten } from './Einrichten.tsx';
import { Uebung } from './Uebung.tsx';

type Zustand = { art: 'laedt' | 'weg' | 'speicher' | 'ohneServer' | 'einrichten' } | { art: 'anmelden'; grund?: string } | { art: 'da'; sitzung: Sitzung };

const TASTATUR = eigeneTastatur();
/** Wer nur den Katalog ansieht, ist nirgends angemeldet. Von der übrigen App läuft dann nichts */
export function App() {
  const [weg, setWeg] = useState(location.hash);
  useEffect(() => { const h = () => setWeg(location.hash); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  return vonAussen(weg) ? <Unterwegs weg={weg} /> : <><Uebung><Inhalt /></Uebung>{TASTATUR && <Tastatur />}</>;
}
/** Laptop oder Handy mit eigenem Zugang: die Verwaltung, auf Wunsch auch die Ausleihe wie am Tablet */
function MitKonto({ sitzung, abmelden: raus }: { sitzung: Sitzung; abmelden: () => void }) {
  const [leihen, setLeihen] = useState(false); const wechseln = (an: boolean) => { ausleiheOffen(an); setLeihen(an); };
  return leihen ? <Kiosk sitzung={sitzung} abmelden={raus} zurVerwaltung={() => wechseln(false)} /> : <Verwaltung sitzung={sitzung} abmelden={raus} ausleihe={() => wechseln(true)} />;
}
function Inhalt() {
  const [weg, setWeg] = useState(location.hash);
  const [z, setZ] = useState<Zustand>({ art: 'laedt' });
  useEffect(() => { const h = () => setWeg(location.hash); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);

  const drin = async (sitzung: Sitzung) => {
    await standLaden(sitzung.rolle === 'tablet');
    sitzungSetzen(sitzung, (grund) => { bestandVergessen(); verwaltungVergessen(); setZ({ art: 'anmelden', grund }); });
    setZ({ art: 'da', sitzung });
  };
  const beginnen = async () => {
    if (!__SERVER__) return setZ({ art: 'ohneServer' });
    setZ({ art: 'laedt' });
    let s: Sitzung | undefined;
    // Klemmt der Speicher, nie so tun, als wäre das Gerät neu: Vielleicht warten dort noch Buchungen
    try { s = await sitzungLesen(); await schlangeLaden(); } catch (e) { console.warn(e); return setZ({ art: 'speicher' }); }
    if (s) return drin(s);
    try { setZ({ art: (await dienst()).bereit ? 'anmelden' : 'einrichten' }); } catch (e) { if (!(e instanceof KeineVerbindung)) console.error(e); setZ({ art: 'weg' }); }
  };
  useEffect(() => { void beginnen(); }, []);
  const da = z.art === 'da';
  useEffect(() => {
    if (!da) return;
    const tablet = z.sitzung.rolle === 'tablet'; const schluessel = z.sitzung.schluessel;
    const melden = async () => {
      const kopie = tablet ? await taeglicheKopie(schluessel).catch((e) => { console.warn(e); return kopieDatum().catch(() => undefined); }) : undefined;
      await geraetMelden(wartende().length, probeBericht(), kopie).catch(() => undefined);
    };
    void melden();
    const u = setInterval(melden, 5 * 60 * 1000);
    return () => clearInterval(u);
  }, [da]);

  if (weg.startsWith('#/baukasten')) return <Baukasten muster={weg.split('/')[2] ?? ''} />;
  if (weg.startsWith('#/geraeteprobe')) return <Geraeteprobe angemeldet={da} />;
  const raus = async () => { await abmelden(); bestandVergessen(); verwaltungVergessen(); setZ({ art: 'anmelden' }); };
  switch (z.art) {
    case 'laedt': return <Seite hilfe={null}><p class="leise">Einen Moment …</p></Seite>;
    case 'weg': return <Seite hilfe={null}><Leer symbol="info" titel="Der Server ist nicht erreichbar"><p>Prüft bitte das Internet und versucht es dann noch einmal.</p><Knopf art="tat" onClick={beginnen}>Noch einmal versuchen</Knopf></Leer></Seite>;
    case 'speicher': return <Seite hilfe={null}><Leer symbol="info" titel="Der Speicher dieses Geräts antwortet nicht"><p>Startet das Gerät bitte neu. Hilft das nicht, löscht nichts, sondern holt euch Hilfe: Vielleicht warten hier noch Buchungen.</p><Knopf art="tat" onClick={beginnen}>Noch einmal versuchen</Knopf></Leer></Seite>;
    case 'ohneServer': return <Seite hilfe={null}><Leer symbol="info" titel="Noch kein Server eingetragen"><p>Die App ist da, aber sie weiß noch nicht, wo euer Server liegt. Wie das geht, steht in docs/einrichten.md.</p><Knopf symbol="farbe" onClick={() => { location.hash = '#/baukasten'; }}>Baukasten ansehen</Knopf></Leer></Seite>;
    case 'einrichten': return <Einrichten fertig={() => setZ({ art: 'anmelden' })} />;
    case 'anmelden': return <Anmelden grund={z.grund} fertig={(s) => void drin(s)} />;
    case 'da': return z.sitzung.rolle === 'tablet' ? <Kiosk sitzung={z.sitzung} abmelden={raus} /> : <MitKonto sitzung={z.sitzung} abmelden={raus} />;
  }
}
