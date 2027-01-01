/* Mail an dich selbst: Erinnerung an die Rückgabe oder der Katalog. Die Adresse steht nur in diesem Fenster und geht einmal an den Server */
import { useState } from 'preact/hooks';
import { auftragBauen, auftragSenden, KeineVerbindung, type Auftrag } from '../abgleich/server.ts';
import { Feld, Fenster, FensterFertig, Hinweis, Knopf } from '../bausteine/index.tsx';

/** ausleihe: Auftragsnummer der Ausleihe, an die erinnert wird. Ohne sie kommt der Katalog */
export function MailFenster({ ausleihe, zu }: { ausleihe?: string; zu: (bestellt: boolean) => void }) {
  const [an, setAn] = useState(''); const [fehler, setFehler] = useState(''); const [laeuft, setLaeuft] = useState(false); const [fertig, setFertig] = useState(false); const [offen, setOffen] = useState<Auftrag | null>(null);
  if (fertig) return <FensterFertig titel={ausleihe ? 'Alles klar!' : 'Der Katalog ist unterwegs!'} text={ausleihe ? 'Einen Tag vor der Rückgabe bekommst du eine Mail.' : 'Schau gleich in dein Postfach, auch im Spam-Ordner.'} zu={() => zu(true)} />;
  const los = async () => {
    const adresse = an.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(adresse)) return setFehler('Diese Adresse stimmt noch nicht ganz. Schau bitte noch einmal nach.');
    setLaeuft(true); setFehler(''); let a = offen;
    try { a ??= await auftragBauen(ausleihe ? 'POST erinnerung' : 'POST katalogmail', () => ({ an: adresse, ...(ausleihe ? { ausleihe } : {}) })); await auftragSenden(a, 15000, [500]); setOffen(null); setAn(''); setFertig(true); }
    catch (e) { const weg = e instanceof KeineVerbindung; setOffen(weg ? a : null); setFehler(weg ? 'Keine Antwort vom Server. Versuch es bitte gleich noch einmal, es zählt nur einmal.' : (e as Error).message); }
    setLaeuft(false);
  };
  return <Fenster titel={ausleihe ? 'Sollen wir dich erinnern?' : 'Katalog per Mail'} fuss={<><Knopf aus={laeuft} onClick={() => zu(false)}>Abbrechen</Knopf><Knopf art="tat" aus={laeuft || !an.trim()} onClick={() => void los()}>{ausleihe ? 'Erinnere mich' : 'Katalog schicken'}</Knopf></>}><div class="felder">{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
    <p>{ausleihe ? 'Einen Tag vor der Rückgabe schicken wir dir eine Mail. Danach löschen wir deine Adresse. Bringst du alles früher zurück, löschen wir sie gleich dann.' : 'Wir schicken dir eine Liste mit allem, was du ausleihen kannst. Deine Adresse speichern wir nicht.'}</p>
    <Feld gross art="email" name="Deine E-Mail-Adresse" platzhalter="name@beispiel.de" wert={an} setzen={(x) => { setOffen(null); setFehler(''); setAn(x); }} hilfe="Das Team sieht sie nicht." /></div></Fenster>;
}
