/* Muster für neue Seiten: ein passendes kopieren, Texte tauschen, nur vorhandene Bausteine benutzen. Ansehen unter #/baukasten */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Chip, DateiFeld, Feld, Geschafft, Hinweis, Kachel, Karte, Kennzeichen, Knopf, Leer, Reiter, Rueckfrage, Schritte, Seite, Steckbrief, VerwaltungsSeite, Zaehler, Zeile, type MenuePunkt } from '../bausteine/index.tsx';

const DINGE: [string, string, number, number][] = [['Fußball', 'noch 2 frei · Regal A, Ebene 1', 1, 2], ['Frisbee', 'noch 3 frei · Regal A, Ebene 1', 0, 3], ['Kabeltrommel 25 m', 'noch 1 frei · Regal B, Ebene 3', 1, 1], ['Pavillon 3×3 m mit Seitenwänden, Heringen und Sandsäcken', 'noch 1 frei · Garage', 0, 1], ['Bierzeltgarnitur', 'noch 4 frei · Garage', 0, 4], ['Funkmikrofon', 'noch 1 frei · Regal B, Ebene 3', 0, 1], ['Bastelscheren', 'noch 12 frei · Regal A, Ebene 2', 0, 12]];
const PUNKTE: MenuePunkt[] = [{ id: 'start', name: 'Start', symbol: 'haus' }, { id: 'boxen', name: 'Boxen', symbol: 'box', gruppe: 'Bestand' }, { id: 'teile', name: 'Gegenstände', symbol: 'teil' }, { id: 'lager', name: 'Lager & Plätze', symbol: 'regal' }, { id: 'aus', name: 'Ausgeliehen', symbol: 'hoch', gruppe: 'Verleih' }, { id: 'vor', name: 'Vormerkungen', symbol: 'kalender' }];
const abbrechen = <Knopf symbol="x">Abbrechen</Knopf>;
const zurueck = <Knopf symbol="zurueck">Zurück</Knopf>;

function Waehlen({ children }: { children?: ComponentChildren }) {
  const [wahl, setWahl] = useState(DINGE.map((d) => d[2]));
  const an = DINGE.filter((_, i) => wahl[i]);
  return (
    <Seite links={abbrechen} mitte={<Schritte aktiv={1} />} fuss={<><span /><span class="leise">{an.length} Gegenstände ausgewählt</span><Knopf art="haupt" symbolRechts="weiter">Weiter</Knopf></>}>
      <div class="spalten"><Karte><h1>Was nimmst du mit?</h1><div class="reihe"><Chip an>Ausstattung 7</Chip><Chip an={false}>Bücher 12</Chip><Chip an={false}>Filme 4</Chip></div>
        <div class="liste">{DINGE.map(([n, t, , bis], i) => <Zeile key={n} symbol="teil" titel={n} text={t} rechts={<Zaehler was={n} wert={wahl[i]!} bis={bis} setzen={(x) => setWahl(wahl.map((y, j) => (j === i ? x : y)))} />} />)}</div></Karte>
        <Karte><h2>Deine Auswahl</h2><div class="liste">{an.map(([n]) => <Zeile key={n} symbol="teil" titel={n} text="1 Stück" />)}</div></Karte></div>{children}
    </Seite>
  );
}
export const MUSTER: Record<string, { name: string; verwaltung?: true; bild: () => ComponentChildren }> = {
  start: { name: 'Startseite', bild: () => <Seite start rechts={<Knopf symbol="team">Team</Knopf>}><div class="reihe"><h1 class="dehnen">Was möchtest du tun?</h1><span class="leise">Oder einfach einen Code scannen</span></div>
    <div class="kacheln"><Kachel symbol="hoch" titel="Etwas ausleihen" text="Box oder Gegenstand mitnehmen" /><Kachel symbol="runter" bereich="zurueck" titel="Etwas zurückgeben" text="Ausgeliehenes zurückgeben" /></div>
    <div class="reihe" data-bereich="stoebern"><Knopf dehnen symbol="kalender">Was ist gerade frei?</Knopf><Knopf dehnen symbol="buch">Katalog</Knopf></div></Seite> },
  waehlen: { name: '1 Wählen', bild: () => <Waehlen /> },
  angeben: { name: '2 Angeben', bild: () => <Seite links={abbrechen} mitte={<Schritte aktiv={2} />} fuss={<>{zurueck}<span /><Knopf art="haupt" symbolRechts="weiter">Weiter</Knopf></>}><Karte schmal><h1>Wer leiht aus?</h1><Feld name="Dein Name oder deine Gruppe" wert="" platzhalter="z. B. Jugendclub Nord" /><Feld name="Wann bringst du es zurück?" wert="12.03.2020" falsch="Dieser Tag ist schon vorbei. Nimm bitte einen späteren." /><div class="reihe"><Chip an={false}>Morgen</Chip><Chip an={false}>In einer Woche</Chip><Chip an={false}>In zwei Wochen</Chip></div></Karte></Seite> },
  pruefen: { name: '3 Prüfen', bild: () => <Seite links={abbrechen} mitte={<Schritte aktiv={3} />} fuss={<>{zurueck}<span /><Knopf art="haupt" symbol="ok">Ausleihe abschließen</Knopf></>}><h1>Stimmt das so?</h1><div class="spalten"><Karte><h2>Das nimmst du mit</h2><div class="liste"><Zeile symbol="teil" titel="Fußball" text="Regal A, Ebene 1" rechts={<b>1 Stück</b>} /><Zeile symbol="teil" titel="Kabeltrommel 25 m" text="Regal B, Ebene 3" rechts={<b>1 Stück</b>} /></div></Karte><Karte><h2>Angaben</h2><Steckbrief zeilen={[['Wer', 'Jugendclub Nord'], ['Zurück am', '14. Mai']]} /><Hinweis>Schau kurz nach, ob alles heil ist.</Hinweis></Karte></div></Seite> },
  fertig: { name: '4 Fertig', bild: () => <Seite mitte={<Schritte aktiv={4} />}><Geschafft titel="Viel Spaß damit!" text="2 Gegenstände sind ausgeliehen. Bring sie bitte bis zum 14. Mai zurück."><Knopf art="haupt" symbol="ok">Fertig – zur Startseite</Knopf><p class="leise">Geht in 10 Sekunden von selbst zur Startseite.</p></Geschafft></Seite> },
  verwaltung: { name: 'Verwaltung', verwaltung: true, bild: () => <VerwaltungsSeite punkte={PUNKTE} aktiv="boxen" titel="Boxen" text="Alle Boxen mit Inhalt, Platz und Zustand." oben={<Knopf art="tat">Neue Box</Knopf>}><div class="reihe"><Feld name="Box suchen" ohneTitel art="search" platzhalter="Box suchen" wert="" /><Chip an>Alle 5</Chip><Chip an={false}>Unterwegs 1</Chip><Chip an={false}>Ohne Platz 0</Chip></div>
    <div class="spalten"><div class="liste"><Zeile symbol="box" titel="Spielekiste Outdoor" text="BOX-0001 · Regal A, Ebene 1" rechts={<Kennzeichen art="gut">alles da</Kennzeichen>} onClick={() => {}} /><Zeile symbol="box" aktiv titel="Technik & Musik" text="BOX-0003 · Regal B, Ebene 3" rechts={<Kennzeichen art="achtung">2 unterwegs</Kennzeichen>} onClick={() => {}} /><Zeile symbol="box" titel="Erste Hilfe & Lager" text="BOX-0004 · Regal B, Ebene 1" rechts={<Kennzeichen art="gefahr">Prüfung fällig</Kennzeichen>} onClick={() => {}} /><Zeile symbol="box" titel="Kellerkiste" text="BOX-0117 · Kellerregal, Ebene 3" rechts={<Kennzeichen>leer</Kennzeichen>} onClick={() => {}} /></div>
      <Karte><h2>Technik & Musik</h2><Reiter namen={['Überblick', 'Inhalt', 'Verlauf']} aktiv="Überblick" /><Steckbrief zeilen={[['Barcode', 'BOX-0003'], ['Platz', 'Regal B, Ebene 3'], ['Inhalt', '5 Gegenstände']]} /><div class="reihe unten"><Knopf dehnen>Bearbeiten</Knopf><Knopf dehnen symbol="druck">Drucken</Knopf></div></Karte></div></VerwaltungsSeite> },
  datei: { name: 'Datei einlesen', verwaltung: true, bild: () => <VerwaltungsSeite punkte={PUNKTE} aktiv="start" titel="Datei einlesen" text="Erst ansehen, dann ersetzen."><Karte><DateiFeld name="Welche Datei?" endungen=".json" hilfe="Endet auf „.json“." /><div class="reihe"><Knopf art="tat" aus>Datei ansehen</Knopf></div></Karte><Hinweis>Beim Ansehen wird noch nichts geändert.</Hinweis></VerwaltungsSeite> },
  rueckfrage: { name: 'Rückfrage', bild: () => <Waehlen><Rueckfrage titel="Ausleihe verwerfen?" text="Es wurde noch nichts gespeichert. Deine Auswahl geht verloren." ok="Verwerfen" nein="Weiter ausleihen" gefahr /></Waehlen> },
  leer: { name: 'Leer & Fehler', verwaltung: true, bild: () => <VerwaltungsSeite punkte={PUNKTE} aktiv="boxen" titel="Boxen" text="Alle Boxen mit Inhalt, Platz und Zustand."><Hinweis art="gefahr" rechts={<Knopf>Ansehen</Knopf>}><b>Die Sicherung klappt seit gestern nicht.</b> Prüft bitte das Internet.</Hinweis><Hinweis art="achtung">Bei 2 Boxen läuft diese Woche eine Prüfung ab.</Hinweis><Leer symbol="box" titel="Noch keine Boxen"><p>Legt die erste Box an oder holt eure Daten aus einer Sicherung.</p><div class="reihe"><Knopf>Sicherung einlesen</Knopf><Knopf art="tat">Neue Box</Knopf></div></Leer></VerwaltungsSeite> },
};
export function Baukasten({ muster }: { muster: string }) {
  const [neutral, setNeutral] = useState(document.documentElement.dataset.thema === 'neutral');
  if (MUSTER[muster]) return <>{MUSTER[muster].bild()}</>;
  const thema = () => { document.documentElement.dataset.thema = neutral ? 'kkjr' : 'neutral'; setNeutral(!neutral); };
  return <Seite bereich="verwaltung" links={<Knopf symbol="zurueck" onClick={() => { location.hash = ''; }}>Zurück</Knopf>}><div class="reihe"><div class="dehnen"><h1>Baukasten</h1><p class="leise">Muster für neue Seiten. Mit „Zurück“ im Browser kommt ihr wieder hierher.</p></div><Chip an={!neutral} onClick={thema}>Farben: {neutral ? 'Neutral' : 'KKJR'}</Chip></div>
    <div class="liste">{Object.entries(MUSTER).map(([k, m]) => <Zeile key={k} symbol="farbe" titel={m.name} onClick={() => { location.hash = `#/baukasten/${k}`; }} />)}</div></Seite>;
}
