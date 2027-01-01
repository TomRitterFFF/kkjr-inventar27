/* Der Kiosk am Wand-Tablet: Startseite, Scannen und der Weg zu den Abläufen */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { vonSelbst } from '../abgleich/druckauftraege.ts';
import { auffrischen, dingeVon, nameVonFund, useBestand, type Fund } from '../abgleich/bestand.ts';
import { Fenster, Hinweis, Kachel, Kennzeichen, Knopf, Rueckfrage, Seite } from '../bausteine/index.tsx';
import { Kamera, kameraDa } from '../bausteine/Kamera.tsx';
import { EINGEFUEHRT, pinSperren } from '../abgleich/server.ts';
import { scannerHoeren } from '../geraet/scanner.ts';
import { wachHalten } from '../geraet/wach.ts';
import { neueFassung } from '../start/offline.ts';
import { Ausleihen, type Anfang } from './Ausleihen.tsx';
import { beimWeggehen, gescannt, Notbetrieb, unbekannt, useScan, ZEITEN, type KioskAngaben } from './gemeinsam.tsx';
import { Ruhe } from './Ruhe.tsx';
import { TeamFenster } from './Team.tsx';
import { Verwaltung } from '../verwaltung/Verwaltung.tsx';
import { Kalender, Katalog } from './Stoebern.tsx';
import { enthaelt, Zurueckgeben } from './Zurueckgeben.tsx';

type Ort = { art: 'start' | 'katalog' | 'kalender' | 'verwaltung' } | { art: 'ausleihen' | 'vormerken'; anfang?: Anfang } | { art: 'zurueckgeben'; anfang?: Fund };

/** zurVerwaltung: nur am Laptop oder Handy mit eigenem Zugang. Dort druckt nichts von selbst, und niemand wird nach einer Pause zur Startseite geschickt */
export function Kiosk({ sitzung, abmelden, zurVerwaltung }: { sitzung: Sitzung; abmelden: () => void; zurVerwaltung?: () => void }) {
  const wand = !zurVerwaltung; const [kamera, setKamera] = useState(false);
  const lage = useBestand();
  const [ort, setOrt] = useState<Ort>({ art: 'start' });
  const [frage, setFrage] = useState(0); // Sekunden, bis es von selbst zur Startseite geht
  const [ruhe, setRuhe] = useState(false);
  const jetzt = useRef(lage); jetzt.current = lage;
  const getan = useRef(Date.now());
  const zuFrueh = useRef<string[]>([]); const nochLeer = lage.verbindung === 'laedt' && !lage.zuletzt; // gleich nach der ersten Anmeldung kennt die App noch keinen Code: Solche Scans warten kurz
  const gelesen = (code: string) => { getan.current = Date.now(); setRuhe(false); if (jetzt.current.verbindung === 'laedt' && !jetzt.current.zuletzt) zuFrueh.current.push(code); else return gescannt(code, jetzt.current); };
  useLayoutEffect(() => scannerHoeren((s) => void gelesen(s.code)), []);
  useEffect(() => { if (!nochLeer) for (const c of zuFrueh.current.splice(0)) void gescannt(c, jetzt.current); }, [nochLeer]);
  useEffect(() => { const h = () => { getan.current = Date.now(); }; addEventListener('pointerdown', h, true); addEventListener('keydown', h, true); return () => { removeEventListener('pointerdown', h, true); removeEventListener('keydown', h, true); }; }, []);
  useEffect(() => (wand ? wachHalten() : undefined), []);
  const zuStart = () => { pinSperren(); setKamera(false); setOrt({ art: 'start' }); }; // Wer weggeht, lässt nie eine offene Verwaltung zurück
  const start = ort.art === 'start';
  useEffect(() => {
    setFrage(0); if (!wand) return;
    const u = setInterval(() => {
      const still = (Date.now() - getan.current) / 1000;
      if (start) { if (still > 30 && neueFassung() && jetzt.current.verbindung === 'da') location.reload(); const r = jetzt.current.wartezeiten.ruhe; if (r && still > r * 60) setRuhe(true); return; } // neue Fassung nur, wenn gerade niemand da ist
      const nochDa = jetzt.current.wartezeiten.nachfrage * 60;
      if (still > nochDa + ZEITEN.nochDaFrage) { const retten = beimWeggehen(); if (!retten) return zuStart(); getan.current = Date.now(); setFrage(0); retten(); } else setFrage(still > nochDa ? Math.ceil(nochDa + ZEITEN.nochDaFrage - still) : 0);
    }, 1000);
    return () => clearInterval(u);
  }, [start]);
  useEffect(() => { if (wand && start && lage.verbindung === 'da') void vonSelbst(lage.druckauftraege, lage.drucker, () => void auffrischen()); }, [start, lage]); // Etiketten vom Laptop
  const angaben: KioskAngaben = { sitzung, lage, zurStartseite: zuStart, kamera: wand || !kameraDa() ? undefined : setKamera };
  /** Die Kamera sagt selbst, ob der Code hier passt. Warum nicht, steht oben auf der Seite */
  const mitKamera = async (code: string) => {
    const e = await gelesen(code); document.querySelector('.inhalt')?.scrollTo(0, 0); if (!e) return 'Einen Moment, die App lädt noch.';
    const was = !e.fund ? `Diesen Code kennt die App nicht: ${code.slice(0, 30)}` : e.fund.art === 'platz' ? 'Gelesen: ein Platz' : `Gelesen: ${nameVonFund(e.fund)}`;
    return e.gut ? `${was}. Fürs nächste Mal kurz wegschwenken.` : !e.fund ? `${was}.` : e.gut === null ? `${was}. Hier ist gerade nichts zu scannen.` : `${was}. Das passt hier nicht, schau nach oben.`;
  };
  const seite = () => {
    switch (ort.art) {
      case 'start': return <Start {...angaben} gehe={setOrt} abmelden={abmelden} zurVerwaltung={zurVerwaltung} />;
      case 'ausleihen': return <Ausleihen key="a" {...angaben} anfang={ort.anfang} />;
      case 'vormerken': return <Ausleihen key="v" {...angaben} vormerken anfang={ort.anfang} />;
      case 'zurueckgeben': return <Zurueckgeben {...angaben} anfang={ort.anfang} />;
      case 'verwaltung': return <Verwaltung sitzung={sitzung} abmelden={abmelden} zurueck={zuStart} />;
      case 'katalog': return <Katalog {...angaben} ausleihen={(fund) => setOrt({ art: 'ausleihen', anfang: { fund } })} />;
      case 'kalender': return <Kalender {...angaben} vormerken={(a) => setOrt({ art: 'vormerken', anfang: a })} abholen={(id) => setOrt({ art: 'ausleihen', anfang: { vormerkung: id } })} />;
    }
  };
  return <>{seite()}{start && ruhe && <Ruhe zu={() => setRuhe(false)} />}{!start && frage > 0 && <Rueckfrage titel="Bist du noch da?" text={beimWeggehen() ? `Sonst speichert die App deine Rückgabe in ${frage} Sekunden von selbst.` : `Sonst geht es in ${frage} Sekunden zur Startseite. Noch nicht Gespeichertes ist dann weg.`} ok="Ja, weitermachen" nein={beimWeggehen() ? 'Rückgabe abschließen' : 'Zur Startseite'} zu={() => { const retten = beimWeggehen(); if (!retten) return zuStart(); getan.current = Date.now(); setFrage(0); retten(); }} ja={() => setFrage(0)} />}
    {kamera && ort.art !== 'kalender' && <Kamera du zu={() => setKamera(false)} gelesen={mitKamera} />}</>;
}

function Start({ gehe, abmelden, zurVerwaltung, ...angaben }: KioskAngaben & { gehe: (o: Ort) => void; abmelden: () => void; zurVerwaltung?: () => void }) {
  const { lage, kamera } = angaben; const [team, setTeam] = useState(false);
  const [fehler, zeigeFehler] = useState(''); const setFehler = (t: string) => { zeigeFehler(t); return false as const; };
  const [beides, setBeides] = useState<Fund>(null);
  useScan((f, code) => {
    setFehler('');
    if (!f) return setFehler(unbekannt(code));
    if (f.art === 'platz') return setFehler('Das ist der Code eines Platzes. Scanne bitte den Code auf der Box oder dem Gegenstand.');
    const dinge = dingeVon(f, lage); const ids = new Set(dinge.map((g) => g.id));
    const weg = lage.ausleihen.some((a) => enthaelt(a, ids)); const frei = dinge.some((g) => g.frei);
    if (weg && frei) setBeides(f); else gehe(weg ? { art: 'zurueckgeben', anfang: f } : { art: 'ausleihen', anfang: { fund: f } });
  }, true);
  return (
    <Seite hilfe="start" start rechts={zurVerwaltung ? <Knopf symbol="team" onClick={zurVerwaltung}>Verwaltung</Knopf> : <Knopf symbol="team" onClick={() => setTeam(true)}>Team</Knopf>}>
      {fehler ? <Hinweis art="gefahr">{fehler}</Hinweis> : <Notbetrieb lage={lage} />}
      <div class="reihe"><h1 class="dehnen">Was möchtest du tun?</h1>{!EINGEFUEHRT && <Kennzeichen art="achtung">Übung – hier zählt nichts</Kennzeichen>}<span class="leise">Oder einfach einen Code scannen</span></div>
      <div class="kacheln"><Kachel bild="scannen" titel="Etwas ausleihen" text="Box oder Gegenstand mitnehmen" onClick={() => gehe({ art: 'ausleihen' })} /><Kachel bild="einraeumen" bereich="zurueck" titel="Etwas zurückgeben" text="Ausgeliehenes zurückgeben" onClick={() => gehe({ art: 'zurueckgeben' })} /></div>
      <div class="reihe" data-bereich="stoebern">{kamera && <Knopf dehnen symbol="kamera" onClick={() => kamera(true)}>Mit Kamera scannen</Knopf>}<Knopf dehnen symbol="kalender" onClick={() => gehe({ art: 'kalender' })}>Was ist gerade frei?</Knopf><Knopf dehnen symbol="buch" onClick={() => gehe({ art: 'katalog' })}>Katalog</Knopf></div>
      {beides && <Fenster titel={`Was möchtest du mit „${nameVonFund(beides)}“ tun?`} fuss={<><Knopf onClick={() => setBeides(null)}>Abbrechen</Knopf><Knopf onClick={() => gehe({ art: 'zurueckgeben', anfang: beides })}>Zurückgeben</Knopf><Knopf onClick={() => gehe({ art: 'ausleihen', anfang: { fund: beides } })}>Ausleihen</Knopf></>}><p>Einiges davon ist da, einiges ist ausgeliehen.</p></Fenster>}
      {team && <TeamFenster {...angaben} zu={() => setTeam(false)} abmelden={abmelden} verwalten={() => gehe({ art: 'verwaltung' })} />}
    </Seite>
  );
}
