/* Der Kiosk am Wand-Tablet: Startseite, Scannen und der Weg zu den Abläufen */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { useBestand, type Fund } from '../abgleich/bestand.ts';
import { Fenster, Hinweis, Kachel, Knopf, Rueckfrage, Seite } from '../bausteine/index.tsx';
import { scannerHoeren } from '../geraet/scanner.ts';
import { neueFassung } from '../start/offline.ts';
import { Ausleihen, type Anfang } from './Ausleihen.tsx';
import { gescannt, Notbetrieb, unbekannt, useScan, ZEITEN, type KioskAngaben } from './gemeinsam.tsx';
import { Kalender, Katalog } from './Stoebern.tsx';
import { enthaelt, Zurueckgeben } from './Zurueckgeben.tsx';

type Ort = { art: 'start' | 'katalog' | 'kalender' | 'vormerken' } | { art: 'ausleihen'; anfang?: Anfang } | { art: 'zurueckgeben'; anfang?: Fund };

export function Kiosk({ sitzung, abmelden }: { sitzung: Sitzung; abmelden: () => void }) {
  const lage = useBestand();
  const [ort, setOrt] = useState<Ort>({ art: 'start' });
  const [frage, setFrage] = useState(0); // Sekunden, bis es von selbst zur Startseite geht
  const jetzt = useRef(lage); jetzt.current = lage;
  const getan = useRef(Date.now());
  useEffect(() => scannerHoeren((s) => { getan.current = Date.now(); gescannt(s.code, jetzt.current); }), []);
  useEffect(() => { const h = () => { getan.current = Date.now(); }; addEventListener('pointerdown', h, true); addEventListener('keydown', h, true); return () => { removeEventListener('pointerdown', h, true); removeEventListener('keydown', h, true); }; }, []);
  const start = ort.art === 'start';
  useEffect(() => {
    setFrage(0);
    const u = setInterval(() => {
      const still = (Date.now() - getan.current) / 1000;
      if (start) { if (still > 30 && neueFassung() && jetzt.current.verbindung === 'da') location.reload(); return; } // neue Fassung nur, wenn gerade niemand da ist
      if (still > ZEITEN.nochDa + ZEITEN.nochDaFrage) setOrt({ art: 'start' }); else setFrage(still > ZEITEN.nochDa ? Math.ceil(ZEITEN.nochDa + ZEITEN.nochDaFrage - still) : 0);
    }, 1000);
    return () => clearInterval(u);
  }, [start]);
  const angaben: KioskAngaben = { sitzung, lage, zurStartseite: () => setOrt({ art: 'start' }) };
  const seite = () => {
    switch (ort.art) {
      case 'start': return <Start {...angaben} gehe={setOrt} abmelden={abmelden} />;
      case 'ausleihen': return <Ausleihen key="a" {...angaben} anfang={ort.anfang} />;
      case 'vormerken': return <Ausleihen key="v" {...angaben} vormerken />;
      case 'zurueckgeben': return <Zurueckgeben {...angaben} anfang={ort.anfang} />;
      case 'katalog': return <Katalog {...angaben} ausleihen={(g) => setOrt({ art: 'ausleihen', anfang: { fund: { art: 'gegenstand', gegenstand: g } } })} />;
      case 'kalender': return <Kalender {...angaben} vormerken={() => setOrt({ art: 'vormerken' })} abholen={(id) => setOrt({ art: 'ausleihen', anfang: { vormerkung: id } })} />;
    }
  };
  return <>{seite()}{!start && frage > 0 && <Rueckfrage titel="Bist du noch da?" text={`Sonst geht es in ${frage} Sekunden zur Startseite. Noch nicht Gespeichertes ist dann weg.`} ok="Ja, weitermachen" nein="Zur Startseite" zu={angaben.zurStartseite} ja={() => setFrage(0)} />}</>;
}

function Start({ lage, gehe, abmelden }: KioskAngaben & { gehe: (o: Ort) => void; abmelden: () => void }) {
  const [team, setTeam] = useState(false);
  const [fehler, setFehler] = useState('');
  const [beides, setBeides] = useState<Fund>(null);
  useScan((f, code) => {
    setFehler('');
    if (!f) return setFehler(unbekannt(code));
    if (f.art === 'platz') return setFehler('Das ist der Code eines Platzes. Scanne bitte den Code auf der Box oder dem Gegenstand.');
    if (f.art === 'packliste') return gehe({ art: 'ausleihen', anfang: { fund: f } });
    const dinge = f.art === 'box' ? lage.gegenstaende.filter((g) => g.box === f.box.id) : [f.gegenstand]; const ids = new Set(dinge.map((g) => g.id));
    const weg = lage.ausleihen.some((a) => enthaelt(a, ids)); const frei = dinge.some((g) => g.frei);
    if (weg && frei) setBeides(f); else gehe(weg ? { art: 'zurueckgeben', anfang: f } : { art: 'ausleihen', anfang: { fund: f } });
  });
  const wartend = lage.wartend.length;
  return (
    <Seite start rechts={<Knopf symbol="team" onClick={() => setTeam(true)}>Team</Knopf>}>
      {fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : <Notbetrieb lage={lage} />}
      <div class="reihe"><h1 class="dehnen">Was möchtest du tun?</h1><span class="leise">Zum Üben. Oder einfach einen Code scannen</span></div>
      <div class="kacheln"><Kachel symbol="hoch" titel="Etwas ausleihen" text="Box oder Gegenstand mitnehmen" onClick={() => gehe({ art: 'ausleihen' })} /><Kachel symbol="runter" bereich="zurueck" titel="Etwas zurückgeben" text="Ausgeliehenes zurückgeben" onClick={() => gehe({ art: 'zurueckgeben' })} /></div>
      <div class="reihe" data-bereich="stoebern"><Knopf dehnen symbol="kalender" onClick={() => gehe({ art: 'kalender' })}>Was ist gerade frei?</Knopf><Knopf dehnen symbol="buch" onClick={() => gehe({ art: 'katalog' })}>Katalog</Knopf></div>
      {beides && <Fenster titel={`Was möchtest du mit „${beides.art === 'box' ? beides.box.name : beides.art === 'gegenstand' ? beides.gegenstand.name : ''}“ tun?`} fuss={<><Knopf onClick={() => setBeides(null)}>Abbrechen</Knopf><Knopf onClick={() => gehe({ art: 'zurueckgeben', anfang: beides })}>Zurückgeben</Knopf><Knopf onClick={() => gehe({ art: 'ausleihen', anfang: { fund: beides } })}>Ausleihen</Knopf></>}><p>Einiges davon ist da, einiges ist ausgeliehen.</p></Fenster>}
      {team && <Fenster titel="Für das Team" fuss={<Knopf onClick={() => setTeam(false)}>Schließen</Knopf>}><div class="felder">{wartend ? <Hinweis art="achtung">Abmelden geht erst, wenn alles übertragen ist. Es {wartend === 1 ? 'wartet noch 1 Buchung' : `warten noch ${wartend} Buchungen`}.</Hinweis> : <p>Nach dem Abmelden braucht ihr Benutzername und Passwort, um das Tablet wieder anzumelden.</p>}
        <Knopf symbol="geraet" onClick={() => { location.hash = '#/geraeteprobe'; }}>Geräteprobe</Knopf><Knopf symbol="tuer" aus={!!wartend} onClick={abmelden}>Tablet abmelden</Knopf></div></Fenster>}
    </Seite>
  );
}
