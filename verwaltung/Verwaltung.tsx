/* Menü und Wege der Verwaltung. Am Tablet liegt sie hinter der PIN und zeigt nur, was das Team darf */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { auffrischen, finden } from '../abgleich/bestand.ts';
import { useVerwaltung } from '../abgleich/verwaltung.ts';
import { Fenster, Knopf, type MenuePunkt } from '../bausteine/index.tsx';
import { Anleitungen } from './Anleitungen.tsx';
import { Packlisten } from './Listen.tsx';
import { Auswertung } from './Auswertung.tsx';
import { Boxen, Gegenstaende } from './Bestand.tsx';
import { Einlesen } from './Einlesen.tsx';
import { Einstellungen } from './Einstellungen.tsx';
import { EINGEFUEHRT } from '../abgleich/server.ts';
import { wartende } from '../abgleich/warteschlange.ts';
import { Generalprobe } from './Generalprobe.tsx';
import { Etiketten } from './Etiketten.tsx';
import { zielAus, type Rahmen, type Ziel } from './gemeinsam.tsx';
import { Inventur } from './Inventur.tsx';
import { LagerSeite } from './Lager.tsx';
import { Geraete, Zugaenge } from './Leitung.tsx';
import { Sicherungen } from './Sicherungen.tsx';
import { Uebersicht } from './Uebersicht.tsx';
import { VonUnterwegs } from './Unterwegs.tsx';
import { Meldungen, Verleih } from './Verleih.tsx';
import { Kamera, kameraDa } from '../bausteine/Kamera.tsx';
import { platzText } from '../kern/regeln.ts';
import { scannerHoeren } from '../geraet/scanner.ts';
import { gescannt, useScan } from '../kiosk/gemeinsam.tsx';

const PUNKTE: (MenuePunkt & { nurLeitung?: true })[] = [
  { id: 'start', name: 'Übersicht', symbol: 'haus' },
  { id: 'boxen', name: 'Boxen', symbol: 'box', gruppe: 'Bestand' }, { id: 'gegenstaende', name: 'Gegenstände', symbol: 'teil' }, { id: 'packlisten', name: 'Packlisten', symbol: 'liste' }, { id: 'lager', name: 'Lager und Plätze', symbol: 'plan' }, { id: 'anleitungen', name: 'Anleitungen', symbol: 'buch' },
  { id: 'verleih', name: 'Ausgeliehen', symbol: 'hoch', gruppe: 'Verleih' }, { id: 'meldungen', name: 'Schäden und Wünsche', symbol: 'werkzeug' }, { id: 'unterwegs', name: 'Von unterwegs', symbol: 'welt' },
  { id: 'etiketten', name: 'Etiketten', symbol: 'etikett', gruppe: 'Werkzeuge' }, { id: 'inventur', name: 'Inventur', symbol: 'ok' }, { id: 'auswertung', name: 'Auswertung', symbol: 'zahlen' }, ...(EINGEFUEHRT ? [] : [{ id: 'generalprobe', name: 'Generalprobe', symbol: 'liste' as const }]),
  { id: 'sicherung', name: 'Sicherung', symbol: 'runter', gruppe: 'Leitung', nurLeitung: true }, { id: 'einstellungen', name: 'Einstellungen', symbol: 'regler', nurLeitung: true }, { id: 'geraete', name: 'Geräte', symbol: 'geraet', nurLeitung: true }, { id: 'zugaenge', name: 'Zugänge', symbol: 'person', nurLeitung: true }, { id: 'einlesen', name: 'Daten einlesen', symbol: 'einlesen', nurLeitung: true },
  { id: 'baukasten', name: 'Baukasten', symbol: 'farbe', nurLeitung: true },
];
/** zurueck: am Tablet geht es damit zur Startseite des Kiosks. ausleihe: am Laptop oder Handy geht es damit dorthin, wo sonst das Tablet steht */
export function Verwaltung({ sitzung, abmelden, zurueck, ausleihe }: { sitzung: Sitzung; abmelden: () => void; zurueck?: () => void; ausleihe?: () => void }) {
  const [wartet, setWartet] = useState(false);
  const v = useVerwaltung(); const [ort, setOrt] = useState<{ id: string; ziel?: Ziel; n: number }>({ id: 'start', n: 0 });
  const zahlen: Record<string, number> = { meldungen: v.meldungen.length + v.wuensche.filter((w) => !['erledigt', 'abgelehnt', 'geplant'].includes(w.status ?? '')).length + v.lage.klaerungen.length };
  const punkte: MenuePunkt[] = [...PUNKTE.filter((p) => sitzung.rolle === 'leitung' || !p.nurLeitung).flatMap(({ nurLeitung: _, ...p }) => [{ ...p, zahl: zahlen[p.id] }, ...(p.id === 'start' && ausleihe && sitzung.schluessel ? [{ id: 'ausleihe', name: 'Zur Ausleihe', symbol: 'person' as const }] : [])]), // ohne Schlüssel ließe sich kein Name eintragen
    zurueck ? { id: 'zurueck', name: 'Verwaltung schließen', symbol: 'zurueck', gruppe: 'Dieses Tablet' } : { id: 'abmelden', name: 'Abmelden', symbol: 'tuer', gruppe: 'Dieses Gerät' }];
  const wahl = (id: string, ziel?: Ziel) => { if (id === 'baukasten') location.hash = '#/baukasten'; else if (id === 'ausleihe') ausleihe!(); else if (id === 'abmelden') { if (wartende().length) setWartet(true); else abmelden(); } else if (id === 'zurueck') zurueck!(); else setOrt((o) => ({ id, ziel, n: o.n + 1 })); };
  const [kamera, setKamera] = useState(false);
  const r: Rahmen = { punkte, aktiv: ort.id, wahl, sitzung, amTablet: !!zurueck, v, ziel: ort.ziel, scannen: zurueck || !kameraDa() ? undefined : () => setKamera(true) };
  const letzte = useRef(r); letzte.current = r;
  const [unbekannt, setUnbekannt] = useState(''); const neu = (seite: string) => { const code = unbekannt; setUnbekannt(''); wahl(seite, { art: 'neu', id: code }); };
  useScan((f, code) => { const z = zielAus(f); if (z) { setUnbekannt(''); letzte.current.wahl(...z); } else if (!f && letzte.current.v.da && code.trim().length > 2 && !/^PLATZ/i.test(code.trim())) setUnbekannt(code.trim()); }, true); // Scannen geht überall: Es öffnet, was der Code meint. Seiten mit eigenem Scannen gehen vor
  useLayoutEffect(() => (zurueck ? undefined : scannerHoeren((s) => void gescannt(s.code, letzte.current.v.lage))), []); // am Tablet hört schon der Kiosk zu
  const gelesen = (code: string) => { const f = finden(code, v.lage); void gescannt(code, v.lage); return f ? `Gelesen: ${f.art === 'box' ? f.box.name : f.art === 'gegenstand' ? f.gegenstand.name : f.art === 'packliste' ? f.packliste.name : platzText(f.platz, v.lage.lager) ?? code}. Fürs nächste Mal kurz wegschwenken.` : `Gelesen: ${code.slice(0, 30)}. Diesen Code kennt die App noch nicht.`; };
  return <><Seite r={r} n={ort.n} ansehen={() => { void auffrischen(); wahl('gegenstaende'); }} />{unbekannt && <Fenster breit titel="Diesen Code gibt es noch nicht" fuss={<><Knopf onClick={() => setUnbekannt('')}>Abbrechen</Knopf><Knopf onClick={() => neu('boxen')}>Neue Box</Knopf><Knopf art="tat" onClick={() => neu('gegenstaende')}>Neuer Gegenstand</Knopf></>}><p>Gelesen: <b>{unbekannt.slice(0, 60)}</b></p><p>Wollt ihr damit etwas neu anlegen? Der Code steht dann schon drin.</p></Fenster>}{wartet && <Fenster titel="Noch nicht abmelden" fuss={<Knopf onClick={() => setWartet(false)}>Schließen</Knopf>}><p>Auf diesem Gerät warten noch Buchungen, die nicht beim Server sind. Sorgt für Internet und wartet kurz, dann geht das Abmelden.</p></Fenster>}{kamera && <Kamera gelesen={gelesen} zu={() => setKamera(false)} />}</>;
}
function Seite({ r, n: k, ansehen }: { r: Rahmen; n: number; ansehen: () => void }) {
  switch (r.aktiv) {
    case 'boxen': return <Boxen key={k} r={r} />;
    case 'gegenstaende': return <Gegenstaende key={k} r={r} />;
    case 'packlisten': return <Packlisten key={k} r={r} />;
    case 'lager': return <LagerSeite key={k} r={r} />;
    case 'anleitungen': return <Anleitungen key={k} r={r} />;
    case 'verleih': return <Verleih key={k} r={r} />;
    case 'meldungen': return <Meldungen key={k} r={r} />;
    case 'unterwegs': return <VonUnterwegs key={k} r={r} />;
    case 'etiketten': return <Etiketten key={k} r={r} />;
    case 'inventur': return <Inventur key={k} r={r} />;
    case 'auswertung': return <Auswertung key={k} r={r} />;
    case 'generalprobe': return <Generalprobe key={k} r={r} />;
    case 'sicherung': return <Sicherungen key={k} r={r} />;
    case 'einstellungen': return <Einstellungen key={k} r={r} />;
    case 'geraete': return <Geraete rahmen={r} />;
    case 'zugaenge': return <Zugaenge rahmen={r} sitzung={r.sitzung} />;
    case 'einlesen': return <Einlesen rahmen={r} sitzung={r.sitzung} ansehen={ansehen} />;
    default: return <Uebersicht key={k} r={r} />;
  }
}
