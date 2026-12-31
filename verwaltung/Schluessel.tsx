/* Schlüssel für Namen wechseln, zum Beispiel nach einem Diebstahl. Nur für die Leitung */
import { useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { KeineVerbindung } from '../abgleich/server.ts';
import { Ungewiss, wechselAusfuehren, wechselVorbereiten, type Vorbereitet } from '../abgleich/schluesselwechsel.ts';
import { Feld, Geschafft, Hinweis, Karte, Knopf, Schritte, Seite } from '../bausteine/index.tsx';

const NAMEN = ['Passwort', 'Zettel', 'Prüfen', 'Fertig'];
export function SchluesselWechsel({ sitzung, zu }: { sitzung: Sitzung; zu: () => void }) {
  const [schritt, setSchritt] = useState(1); const [passwort, setPasswort] = useState(''); const [ende, setEnde] = useState(''); const [v, setV] = useState<Vorbereitet | null>(null);
  const [fehler, setFehler] = useState(''); const [laeuft, setLaeuft] = useState(''); const [unlesbar, setUnlesbar] = useState(0); const [ungewiss, setUngewiss] = useState(false);
  const weiter = async () => {
    setFehler('');
    if (schritt === 1) {
      if (!passwort) return setFehler('Gebt bitte euer Passwort ein.');
      setLaeuft('Einen Moment …');
      try { setV(await wechselVorbereiten(sitzung.konto, passwort)); setPasswort(''); setSchritt(2); } catch (e) { setFehler((e as Error).message); }
      return setLaeuft('');
    }
    if (schritt === 2) return ende.trim().toUpperCase() !== v!.papier.slice(-4) ? setFehler('Das sind nicht die letzten vier Zeichen. Schaut bitte auf eurem Zettel nach.') : setSchritt(3);
    setLaeuft('Einen Moment …');
    try { setUnlesbar(await wechselAusfuehren(v!, sitzung, setLaeuft)); setSchritt(4); } catch (e) {
      if (e instanceof Ungewiss) setUngewiss(true); else if (!(e instanceof KeineVerbindung)) console.warn(e);
      setFehler(e instanceof KeineVerbindung ? 'Die Verbindung zum Server ist abgebrochen. Es wurde nichts geändert. Prüft das Internet und versucht es noch einmal.' : (e as Error).message);
    }
    setLaeuft('');
  };
  const oben = <Schritte aktiv={schritt} namen={NAMEN} />;
  if (schritt === 4) return <Seite hilfe={null} bereich="verwaltung" mitte={oben}><Geschafft titel="Der Schlüssel ist gewechselt" text="Alle Namen sind neu verschlüsselt, alle anderen Geräte sind abgemeldet."><Karte schmal>
    <ol class="absatz"><li>Gebt unter „Zugänge“ allen, die Namen sehen dürfen, ein <b>neues Passwort</b>. Vorher können sie sich nicht anmelden.</li><li>Meldet die Tablets neu an. Was dort noch wartet, wird danach von selbst übertragen.</li><li>Schreibt auf den alten Zettel „alt, bis heute“ und hebt ihn auf: Ältere Sicherungsdateien brauchen ihn auf einem neuen Server.</li><li>Könnt ihr von unterwegs reservieren? Dann tragt unter „Von unterwegs“ den neuen Schlüssel ein, wie es dort steht.</li></ol>
    {!!unlesbar && <Hinweis art="achtung">{unlesbar === 1 ? 'Eine verschlüsselte Angabe ließ' : `${unlesbar} verschlüsselte Angaben ließen`} sich schon vorher nicht öffnen und {unlesbar === 1 ? 'blieb' : 'blieben'}, wie sie {unlesbar === 1 ? 'war' : 'waren'}.</Hinweis>}</Karte>
    <Knopf art="haupt" symbolRechts="weiter" onClick={() => location.reload()}>Zur Übersicht</Knopf></Geschafft></Seite>;
  return <Seite hilfe="schluessel" bereich="verwaltung" links={<Knopf symbol="x" aus={!!laeuft || ungewiss} onClick={zu}>Abbrechen</Knopf>} mitte={oben} fuss={<>
    {schritt > 1 ? <Knopf symbol="zurueck" aus={!!laeuft || ungewiss} onClick={() => { setFehler(''); setSchritt(schritt - 1); }}>Zurück</Knopf> : <span />}<span class="leise">{laeuft}</span>
    {ungewiss ? <Knopf art="haupt" onClick={() => location.reload()}>Neu anmelden</Knopf> : <Knopf art="haupt" aus={!!laeuft} symbolRechts="weiter" onClick={weiter}>{schritt === 3 ? 'Schlüssel wechseln' : 'Weiter'}</Knopf>}</>}>
    <Karte schmal>
      {schritt === 1 && <><h1>Wann ist das nötig?</h1><p>Wenn ein angemeldetes Gerät gestohlen wurde oder jemand Fremdes ein Passwort oder den Wiederherstellungsschlüssel kennt. Sperrt das Gerät zuerst unter „Geräte“.</p><p>Danach gilt für alle Namen ein neuer Schlüssel. Bestand und Ausleihen bleiben, wie sie sind.</p>
        {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}<Feld name="Euer eigenes Passwort" art="password" ausfuellen="current-password" wert={passwort} setzen={setPasswort} hilfe="Kennt es jemand Fremdes? Dann ändert es zuerst unter „Zugänge“." aus={!!laeuft} /></>}
      {schritt === 2 && <><h1>Neuer Wiederherstellungsschlüssel</h1><p>Schreibt ihn auf Papier, mit dem heutigen Datum, und in den Passwort-Manager. Nie in einen Chat. Er wird <b>nur jetzt</b> gezeigt und gilt, sobald der Wechsel fertig ist.</p>
        <div class="schluessel">{v!.papier}</div>{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}<Feld name="Zur Kontrolle: die letzten vier Zeichen" wert={ende} setzen={setEnde} /></>}
      {schritt === 3 && <><h1>Stimmt das so?</h1>{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
        <ul class="absatz"><li>Dieses Gerät verschlüsselt alle Namen und Notizen neu. Lasst die Seite dabei offen.</li><li>Alle anderen Geräte werden abgemeldet, auch die Tablets.</li><li>Andere Zugänge, die Namen sehen, brauchen danach ein neues Passwort.</li><li>Euer eigenes Passwort bleibt.</li></ul><p>Geht unterwegs etwas schief, bleibt alles beim Alten.</p></>}
    </Karte>
  </Seite>;
}
