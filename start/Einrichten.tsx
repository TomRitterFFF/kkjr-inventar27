import { useState } from 'preact/hooks';
import { einrichten } from '../abgleich/server.ts';
import { Feld, Geschafft, Hinweis, Karte, Knopf, Schritte, Seite } from '../bausteine/index.tsx';

export const MIN_PASSWORT = 12;
const NAMEN = ['Code', 'Zugang', 'Schlüssel', 'Fertig'];

/** Einmal je Server: Zugang der Leitung und Schlüssel für die Namen anlegen */
export function Einrichten({ fertig }: { fertig: () => void }) {
  const [schritt, setSchritt] = useState(1);
  const [code, setCode] = useState('');
  const [name, setName] = useState('leitung');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [papier, setPapier] = useState('');
  const [ende, setEnde] = useState('');
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const weiter = async () => {
    setFehler('');
    if (schritt === 1) return code.replace(/[^a-z0-9]/gi, '').length < 20 ? setFehler('Der Code ist noch nicht vollständig.') : setSchritt(2);
    if (schritt === 2) {
      if (p1.length < MIN_PASSWORT) return setFehler(`Das Passwort braucht mindestens ${MIN_PASSWORT} Zeichen.`);
      if (p1 !== p2) return setFehler('Die beiden Passwörter sind verschieden. Tippt sie bitte noch einmal ein.');
      setLaeuft(true);
      try { setPapier(await einrichten(code, name, p1)); setSchritt(3); } catch (e) { setFehler((e as Error).message); }
      return setLaeuft(false);
    }
    if (ende.trim().toUpperCase() !== papier.slice(-4)) return setFehler('Das sind nicht die letzten vier Zeichen. Schaut bitte auf eurem Zettel nach.');
    setSchritt(4);
  };
  if (schritt === 4) return <Seite hilfe={null} bereich="verwaltung" mitte={<Schritte aktiv={4} namen={NAMEN} />}><Geschafft titel="Der Server ist eingerichtet" text="Meldet euch jetzt mit dem neuen Zugang an."><Knopf art="haupt" symbolRechts="weiter" onClick={fertig}>Zur Anmeldung</Knopf></Geschafft></Seite>;
  return (
    <Seite hilfe="einrichten" bereich="verwaltung" mitte={<Schritte aktiv={schritt} namen={NAMEN} />} fuss={<>
      {schritt === 2 ? <Knopf symbol="zurueck" aus={laeuft} onClick={() => { setFehler(''); setSchritt(1); }}>Zurück</Knopf> : <span />}<span class="leise">{laeuft ? 'Einen Moment …' : ''}</span>
      <Knopf art="haupt" aus={laeuft} symbolRechts="weiter" onClick={weiter}>{schritt === 2 ? 'Server einrichten' : 'Weiter'}</Knopf></>}>
      <Karte schmal>
        {schritt === 1 && <><h1>Euer Einrichtungscode</h1><p>Er liegt auf eurem Webspace in der Datei <b>daten/EINRICHTUNGSCODE.txt</b>. Damit zeigt ihr, dass der Server euch gehört.</p>
          {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}<Feld name="Einrichtungscode" wert={code} setzen={setCode} platzhalter="XXXX-XXXX-XXXX-XXXX-XXXX (liegt in daten/EINRICHTUNGSCODE.txt, 20 Zeichen, a-z0-9)" /></>}
        {schritt === 2 && <><h1>Zugang für die Leitung</h1>
          {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
          <Feld name="Benutzername" wert={name} setzen={setName} ausfuellen="username" aus={laeuft} />
          <Feld name="Passwort" art="password" wert={p1} setzen={setP1} ausfuellen="new-password" hilfe={`Mindestens ${MIN_PASSWORT} Zeichen, am besten vom Passwort-Manager.`} aus={laeuft} />
          <Feld name="Passwort noch einmal" art="password" wert={p2} setzen={setP2} ausfuellen="new-password" aus={laeuft} /></>}
        {schritt === 3 && <><h1>Wiederherstellungsschlüssel aufschreiben</h1><p>Damit lassen sich die Namen wieder lesen, wenn alle Passwörter verloren sind. Er wird <b>nur jetzt</b> gezeigt. Auf Papier und in den Passwort-Manager, nie in einen Chat.</p>
          <div class="schluessel">{papier}</div>{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
          <Feld name="Zur Kontrolle: die letzten vier Zeichen" wert={ende} setzen={setEnde} /></>}
      </Karte>
    </Seite>
  );
}
