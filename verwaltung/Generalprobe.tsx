/* Vor der Einführung: echte Fälle durchspielen und abhaken. Alle sehen dieselbe Liste. Verschwindet, sobald die App eingeführt ist */
import { useEffect, useState } from 'preact/hooks';
import { lesen, senden } from '../abgleich/server.ts';
import { Chip, Hinweis, Reiter, Zeile } from '../bausteine/index.tsx';
import { useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

type Fall = [id: string, titel: string, text: string];
export const FAELLE: Record<string, Fall[]> = {
  Jugendliche: [
    ['j-ausleihen', 'Etwas ausleihen', 'Jemand, der die App nicht kennt, leiht ohne Hilfe etwas aus. Schaut nur zu.'],
    ['j-box', 'Eine ganze Box mitnehmen', 'Den Code auf der Box scannen und ausleihen.'],
    ['j-zurueck', 'Zurückgeben', 'Den Code scannen. Einmal alles zurück, einmal nur einen Teil.'],
    ['j-kaputt', 'Etwas ist kaputt', 'Beim Zurückgeben melden. Danach steht es unter „Schäden und Wünsche“.'],
    ['j-vormerken', 'Vormerken und abholen', 'Am Tablet für später vormerken und dann abholen.'],
    ['j-unterwegs', 'Mit dem eigenen Handy reservieren', 'Den Link einer Gruppe öffnen, reservieren und vor Ort abholen.'],
  ],
  Team: [
    ['t-geraete', 'Am Laptop und am Handy arbeiten', 'Mit dem Team-Zugang anmelden, etwas suchen und öffnen.'],
    ['t-anlegen', 'Etwas Neues aufnehmen', 'Gegenstand mit Foto anlegen, Etikett drucken, aufkleben, scannen.'],
    ['t-zaehlen', 'Zu zweit ein Regal zählen', 'Eine Inventur auf zwei Geräten gleichzeitig.'],
    ['t-schaden', 'Schaden und Frist', 'Einen Schaden abhaken und eine Ausleihe verlängern.'],
    ['t-pin', 'Verwaltung am Tablet', 'Mit der PIN öffnen, etwas ändern und wieder schließen.'],
    ['t-mail', 'Benachrichtigung', 'Probe-Mail schicken. Kommt sie an, auch nicht im Spam?'],
  ],
  Notfälle: [
    ['n-internet', 'Internet ist weg', 'WLAN am Tablet aus, ausleihen und zurückgeben, WLAN wieder an. Alles wird genau einmal nachgetragen.'],
    ['n-strom', 'Tablet geht aus', 'Mitten in einer Ausleihe ausschalten und wieder einschalten.'],
    ['n-ersatz', 'Ersatzgerät', 'Ein anderes Gerät mit dem Tablet-Zugang anmelden und damit ausleihen.'],
    ['n-stand', 'Tagesstand zurückholen', 'Unter „Sicherung“ einen älteren Stand zurückholen. Das ersetzt die Übungsdaten.'],
    ['n-server', 'Server ist verloren', 'Unter „Sicherung“ eine Datei speichern und wieder einlesen. Stimmt danach alles?'],
    ['n-schluessel', 'Gerät ist gestohlen', 'Unter „Geräte“ sperren, unter „Zugänge“ den Schlüssel wechseln, Tablet neu anmelden.'],
    ['n-papier', 'Der Zettel ist da', 'Zwei Menschen wissen, wo der Wiederherstellungsschlüssel liegt.'],
  ],
  'Rundgang im Lager': [
    ['l-regal', 'Jedes Regal', 'An jedem Regal einen Code scannen. Zeigt die App den richtigen Platz?'],
    ['l-box', 'Boxen', 'Mindestens fünf Boxen scannen. Stimmen Name, Platz und Inhalt?'],
    ['l-gegenstand', 'Gegenstände', 'Mindestens zehn Etiketten scannen. Stimmen Name und Anzahl?'],
    ['l-packliste', 'Packlisten', 'Jeden Code auf einer Packliste scannen.'],
    ['l-alt', 'Die ältesten Etiketten', 'Auch verblasste und zerkratzte. Was nicht geht, neu drucken.'],
  ],
};
const ALLE = Object.values(FAELLE).flat();
export const ZIEL = 14;
interface Stand { seit: string | null; fehler: string | null; heute: string; faelle: Record<string, { e: 'gut' | 'schlecht'; am: string }> }
export const tageOhneFehler = (s: Pick<Stand, 'seit' | 'fehler' | 'heute'>): number => (s.seit ? Math.round((Date.parse(s.heute) - Date.parse(s.fehler && s.fehler > s.seit ? s.fehler : s.seit)) / 86400000) : 0);

export function Generalprobe({ r }: { r: Rahmen }) {
  const tun = useTun(r.sitzung); const [s, setS] = useState<Stand | null>(null); const [reiter, setReiter] = useState('Jugendliche');
  useEffect(() => { const laden = () => lesen<Stand>('generalprobe').then(setS, (e: Error) => tun.setFehler(e.message)); void laden(); const u = setInterval(laden, 30000); return () => clearInterval(u); }, []);
  const setzen = (fall: string, e: 'gut' | 'schlecht') => void tun.los(async () => { setS(await senden<Stand>('generalprobe', { fall, ergebnis: s!.faelle[fall]?.e === e ? null : e })); });
  const gut = ALLE.filter(([id]) => s?.faelle[id]?.e === 'gut').length; const schlecht = ALLE.filter(([id]) => s?.faelle[id]?.e === 'schlecht'); const tage = s ? tageOhneFehler(s) : 0; const bereit = gut === ALLE.length && tage >= ZIEL;
  return <VSeite r={r} tun={tun} titel="Generalprobe" text="Spielt diese Fälle durch, bevor die App eingeführt wird. Es zählt noch nichts.">
    <Reiter namen={Object.keys(FAELLE)} aktiv={reiter} wahl={setReiter} />
    {s && <Hinweis art={bereit ? 'gut' : schlecht.length ? 'achtung' : undefined}>{bereit ? <><b>Alles geprüft, {tage} Tage ohne Fehler.</b> Die App ist bereit für die Einführung.</> : <><b>{gut} von {ALLE.length} klappen.</b> {s.seit ? `Tag ${tage} von ${ZIEL} ohne Fehler.` : `Danach soll die App ${ZIEL} Tage ohne Fehler laufen.`}{schlecht.length ? ` Klappt nicht: ${schlecht.map(([, t]) => t).join(', ')}.` : ''}</>}</Hinweis>}
    <div class="liste">{FAELLE[reiter]!.map(([id, titel, text]) => { const e = s?.faelle[id]?.e; return <Zeile key={id} symbol={e === 'gut' ? 'ok' : e ? 'werkzeug' : 'liste'} titel={titel} text={text} rechts={s && <><Chip an={e === 'gut'} onClick={() => setzen(id, 'gut')}>Klappt</Chip><Chip an={e === 'schlecht'} onClick={() => setzen(id, 'schlecht')}>Klappt nicht</Chip></>} />; })}</div>
  </VSeite>;
}
