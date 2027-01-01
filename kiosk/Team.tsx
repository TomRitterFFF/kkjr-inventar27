/* Fenster „Team“ am Tablet: mit PIN in die Verwaltung, dazu Geräteprobe, Kopie und Abmelden */
import { useState } from 'preact/hooks';
import { kopieDatei } from '../abgleich/kopie.ts';
import { pinEingeben, pinSperren } from '../abgleich/server.ts';
import { wartende } from '../abgleich/warteschlange.ts';
import { dateiname, speichern } from '../bausteine/drucken.ts';
import { Fenster, Hinweis, Knopf, PinFeld } from '../bausteine/index.tsx';
import { imStarter, kioskVerlassen } from '../geraet/starter.ts';
import { toeneAn, toeneSetzen } from '../geraet/signal.ts';
import { uhr, zuletztGescannt, type KioskAngaben } from './gemeinsam.tsx';

/** Fragt nach der PIN. offen: danach darf dieses Tablet kurz, was das Team darf. gesperrt: wenn der Server das vorzeitig beendet */
export function PinFenster({ zu, offen, gesperrt }: { zu: () => void; offen: () => void; gesperrt: () => void }) {
  const [pin, setPin] = useState(''); const [laeuft, setLaeuft] = useState(false); const [fehler, setFehler] = useState('');
  const eingeben = async (p: string) => {
    setPin(p); setFehler(''); if (p.length < 4) return;
    setLaeuft(true); try { await pinEingeben(p, gesperrt); offen(); return; } catch (e) { setFehler((e as Error).message); } setPin(''); setLaeuft(false);
  };
  return <Fenster titel="PIN fürs Team" fuss={<Knopf aus={laeuft} onClick={zu}>Abbrechen</Knopf>}><div class="felder">{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}<PinFeld wert={pin} setzen={(p) => void eingeben(p)} aus={laeuft} /></div></Fenster>;
}
export function TeamFenster({ sitzung, lage, zu, abmelden, verwalten, zurStartseite }: KioskAngaben & { zu: () => void; abmelden: () => void; verwalten: () => void }) {
  const [pinAn, setPinAn] = useState<'' | 'verwalten' | 'raus'>(''); const [raus, setRaus] = useState(false); const [laeuft, setLaeuft] = useState(false); const [fehler, setFehler] = useState(''); const [sagt, setSagt] = useState(''); const [toene, setToene] = useState(toeneAn); const scan = zuletztGescannt(); const wartend = wartende().length; // auch, was beim Üben wartet
  const kopie = async () => { setLaeuft(true); setFehler(''); try { speichern(dateiname('Verleih-Sicherung', 'json'), await kopieDatei(sitzung.schluessel!, true, setSagt)); setSagt('Die Datei liegt jetzt bei den Downloads.'); } catch (e) { console.warn(e); setSagt(''); setFehler('Auf diesem Tablet liegt noch keine Kopie. Sie entsteht von selbst, sobald Internet da ist.'); } setLaeuft(false); };
  if (raus) return <Fenster titel="Kiosk verlassen?" fuss={<><Knopf onClick={zu}>Im Kiosk bleiben</Knopf><Knopf art="tat" onClick={() => { zu(); kioskVerlassen(); }}>Kiosk verlassen</Knopf></>}><p>Danach kommt ihr an die Android-Einstellungen. Der Kiosk bleibt aus, bis ihr dort auf „Zurück in den Kiosk“ tippt oder das Tablet neu startet.</p></Fenster>;
  if (pinAn) return <PinFenster zu={zu} offen={pinAn === 'raus' ? () => { pinSperren(); setRaus(true); } : verwalten} gesperrt={zurStartseite} />;
  return <Fenster titel="Für das Team" fuss={<Knopf onClick={zu}>Schließen</Knopf>}><div class="felder">{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}{sagt && <Hinweis>{sagt}</Hinweis>}
    {lage.verbindung === 'weg' && <Hinweis art="achtung">Verwalten geht erst wieder mit Internet.</Hinweis>}
    <Knopf art="tat" symbol="team" aus={lage.verbindung !== 'da'} onClick={() => setPinAn('verwalten')}>Verwaltung öffnen</Knopf><Knopf symbol="geraet" onClick={() => { location.hash = '#/geraeteprobe'; }}>Geräteprobe</Knopf><Knopf symbol="runter" aus={laeuft || !sitzung.schluessel} onClick={kopie}>Kopie als Datei speichern</Knopf>
    <Knopf symbol="ton" onClick={() => { toeneSetzen(!toene); setToene(!toene); }}>{toene ? 'Töne ausschalten' : 'Töne einschalten'}</Knopf>
    {imStarter() && <Knopf symbol="tuer" aus={lage.verbindung !== 'da'} onClick={() => setPinAn('raus')}>Kiosk verlassen</Knopf>}
    <Knopf symbol="tuer" aus={!!wartend} onClick={abmelden}>Tablet abmelden</Knopf>{wartend ? <Hinweis art="achtung">Abmelden geht erst, wenn alles übertragen ist. Es {wartend === 1 ? 'wartet noch 1 Buchung' : `warten noch ${wartend} Buchungen`}.</Hinweis> : <p class="leise">Nach dem Abmelden braucht ihr Benutzername und Passwort.</p>}
    <p class="leise">{scan ? `Zuletzt gescannt: ${scan.code} (${scan.was || 'unbekannt'}), ${uhr(scan.zeit)}` : 'Zuletzt gescannt: noch nichts'}</p></div></Fenster>;
}
