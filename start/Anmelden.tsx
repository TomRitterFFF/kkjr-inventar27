import { useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { anmelden } from '../abgleich/server.ts';
import { Feld, Hinweis, Karte, Knopf, Seite } from '../bausteine/index.tsx';

export function Anmelden({ grund, fertig }: { grund?: string; fertig: (s: Sitzung) => void }) {
  const [name, setName] = useState('');
  const [passwort, setPasswort] = useState('');
  const [geraet, setGeraet] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState(grund ?? '');
  const los = async (e: Event) => {
    e.preventDefault();
    if (!name.trim() || !passwort || !geraet.trim()) return setFehler('Füllt bitte alle drei Felder aus.');
    setLaeuft(true); setFehler('');
    try { fertig(await anmelden(name, passwort, geraet.trim())); } catch (x) { setFehler((x as Error).message); setLaeuft(false); }
  };
  return (
    <form onSubmit={los} style={{ height: '100%' }}>
      <Seite hilfe="anmelden" bereich="verwaltung" rechts={<Knopf symbol="geraet" onClick={() => { location.hash = '#/geraeteprobe'; }}>Geräteprobe</Knopf>} fuss={<><Knopf symbol="buch" onClick={() => { location.hash = '#/katalog'; }}>Nur Katalog ansehen</Knopf><span class="leise">{laeuft ? 'Einen Moment, das dauert ein paar Sekunden …' : ''}</span><Knopf art="haupt" senden aus={laeuft} symbolRechts="weiter">Gerät anmelden</Knopf></>}>
        <Karte schmal>
          <h1>Dieses Gerät anmelden</h1>
          {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
          <Feld name="Benutzername" wert={name} setzen={setName} ausfuellen="username" aus={laeuft} />
          <Feld name="Passwort" art="password" wert={passwort} setzen={setPasswort} ausfuellen="current-password" aus={laeuft} />
          <Feld name="Wie heißt dieses Gerät?" wert={geraet} setzen={setGeraet} platzhalter="z. B. Tablet am Eingang" hilfe="So erkennt ihr es später in der Liste wieder." aus={laeuft} />
        </Karte>
      </Seite>
    </form>
  );
}
