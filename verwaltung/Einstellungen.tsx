/* PIN fürs Tablet, Benachrichtigungen und Leihvertrag */
import { useEffect, useState } from 'preact/hooks';
import { WARTEZEITEN, type Wartezeiten } from '../abgleich/bestand.ts';
import { lesen, pinSetzen, senden } from '../abgleich/server.ts';
import { VERTRAG, vertragLesen, type Vertrag } from '../abgleich/vertrag.ts';
import { allesNachladen } from '../abgleich/verwaltung.ts';
import { drucken } from '../bausteine/drucken.ts';
import { Chip, Feld, Hinweis, Karte, Knopf, PinFeld, Reiter } from '../bausteine/index.tsx';
import { Vertragsblatt } from '../bausteine/Vertragsblatt.tsx';
import { uhrzeit } from '../abgleich/warteschlange.ts';
import { signal, toeneAn, toeneSetzen } from '../geraet/signal.ts';
import { tag } from '../kiosk/gemeinsam.tsx';
import { useGemeinsam, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

type Teil = { r: Rahmen; oben: preact.ComponentChildren };
export function Einstellungen({ r }: { r: Rahmen }) {
  const [reiter, setReiter] = useState('PIN fürs Tablet'); const oben = <Reiter namen={['PIN fürs Tablet', 'Benachrichtigungen', 'Leihvertrag', 'Wartezeiten', 'Töne']} aktiv={reiter} wahl={setReiter} />;
  return reiter === 'Benachrichtigungen' ? <Mails r={r} oben={oben} /> : reiter === 'Leihvertrag' ? <Leihvertrag r={r} oben={oben} /> : reiter === 'Wartezeiten' ? <Zeiten r={r} oben={oben} /> : reiter === 'Töne' ? <Toene r={r} oben={oben} /> : <Pin r={r} oben={oben} />;
}
function Pin({ r, oben }: Teil) {
  const tun = useTun(r.sitzung); const [erste, setErste] = useState(''); const [pin, setPin] = useState('');
  const fertig = () => tun.los(async () => { if (!erste) { if (pin === '1234') { setPin(''); throw new Error('1234 errät jeder sofort. Nehmt bitte eine andere PIN.'); } setErste(pin); setPin(''); return; } setPin(''); if (pin !== erste) { setErste(''); throw new Error('Die beiden Eingaben waren verschieden. Fangt bitte noch einmal an.'); } setErste(''); await pinSetzen(pin); await allesNachladen(); return 'Die neue PIN gilt ab sofort. Sagt sie nur dem Team.'; });
  return <VSeite r={r} tun={tun} titel="Einstellungen" text="Mit der PIN kommt das Team am Tablet in die Verwaltung.">{oben}
    <div class="spalten"><Karte><h2>{erste ? 'Zur Sicherheit noch einmal' : r.v.sicherung.pin ? 'Neue PIN' : 'PIN festlegen'}</h2><PinFeld wert={pin} setzen={setPin} aus={tun.laeuft} /><Knopf art="tat" aus={pin.length < 4 || tun.laeuft} onClick={fertig}>{erste ? 'PIN speichern' : 'Weiter'}</Knopf></Karte>
      <Karte><h2>Gut zu wissen</h2><p>{r.v.sicherung.pin ? 'Es ist eine PIN festgelegt. Nachsehen kann man sie nicht, nur ändern.' : 'Es ist noch keine PIN festgelegt. Bis dahin geht die Verwaltung nur an anderen Geräten.'}</p><p>Nach fünf falschen Versuchen ist die Eingabe 15 Minuten gesperrt. Ist fünf Minuten niemand am Tablet, schließt sich die Verwaltung von selbst.</p><p>Zugänge, Sicherungen und diese Einstellungen gibt es am Tablet auch mit PIN nicht.</p></Karte></div></VSeite>;
}
const WAS: [string, string][] = [['meldung', 'Etwas ist kaputt oder fehlt'], ['wunsch', 'Neue Wünsche'], ['reservierung', 'Reservierungen von unterwegs'], ['taeglich', 'Einmal am Tag: Überfälliges, Prüftermine und fehlende Kopien']];
function Mails({ r, oben }: Teil) {
  const tun = useTun(r.sitzung); const [an, setAn] = useState(''); const [was, setWas] = useState<string[]>([]); const [da, setDa] = useState(false);
  useEffect(() => { lesen<{ an: string[]; was: string[] }>('benachrichtigung').then((x) => { setAn(x.an.join('\n')); setWas(x.an.length ? x.was : WAS.map(([w]) => w)); setDa(true); }, (e: Error) => tun.setFehler(e.message)); }, []);
  const speichern = () => tun.los(async () => { const x = await senden<{ an: string[] }>('benachrichtigung', { an: an.split(/[\n,;]+/).map((z) => z.trim()).filter(Boolean), was }); return x.an.length ? 'Gespeichert. Schickt am besten gleich eine Probe-Mail.' : 'Gespeichert. Es werden keine Mails verschickt.'; });
  const probe = () => tun.los(async () => { await senden('benachrichtigung-probe', {}); return 'Die Probe-Mail ist abgeschickt. Kommt sie nicht an, schaut im Spam-Ordner nach.'; });
  return <VSeite r={r} tun={tun} titel="Einstellungen" text="Mails ans Team. Sie enthalten nie Namen.">{oben}<Karte><Feld mehrzeilig name="An welche Adressen?" platzhalter="Eine Adresse je Zeile" wert={an} setzen={setAn} hilfe="Höchstens fünf. Leer lassen, wenn keine Mails kommen sollen." /><b>Worüber?</b><div class="umbruch">{WAS.map(([w, t]) => <Chip key={w} an={was.includes(w)} onClick={() => setWas(was.includes(w) ? was.filter((x) => x !== w) : [...was, w])}>{t}</Chip>)}</div>
    <div class="reihe"><Knopf aus={!da || tun.laeuft} onClick={probe}>Probe-Mail schicken</Knopf><span class="dehnen" /><Knopf art="tat" aus={!da || tun.laeuft} onClick={speichern}>Speichern</Knopf></div></Karte></VSeite>;
}
const minuten = (n: number) => (n ? `${n} ${n === 1 ? 'Minute' : 'Minuten'}` : 'Aus');
function Zeiten({ r, oben }: Teil) {
  const tun = useTun(r.sitzung); const stand = r.v.einstellungen.wartezeiten; const jetzt = { fassung: stand?.fassung ?? 0, form: { ...WARTEZEITEN, ...(stand?.inhalt as Partial<Wartezeiten> | null) } };
  const gem = useGemeinsam<Wartezeiten>(jetzt, r.v.da ? jetzt : undefined, (k) => (k[0] === 'ruhe' ? 'Den Ruhebildschirm' : 'Die Nachfrage'), (_, x) => minuten(Number(x)));
  const speichern = () => tun.los(async () => { const a = await gem.sicher(() => tun.senden<{ fassung: number }>('PUT einstellungen', { name: 'wartezeiten', fassung: gem.fassung, inhalt: gem.f })); gem.fertig(a.fassung); return 'Gespeichert. Es gilt gleich an allen Tablets.'; });
  const wahl = (k: keyof Wartezeiten, werte: number[]) => <div class="umbruch">{[...new Set([...werte, gem.f[k]])].sort((a, b) => a - b).map((n) => <Chip key={n} an={gem.f[k] === n} onClick={() => gem.setzen({ [k]: n })}>{minuten(n)}</Chip>)}</div>;
  return <VSeite r={r} tun={tun} titel="Einstellungen" text="Wie lange das Tablet wartet, wenn niemand etwas tut.">{oben}{gem.anzeige}<Karte><b>Mitten in einer Ausleihe oder Rückgabe: „Bist du noch da?“ nach</b>{wahl('nachfrage', [1, 2, 3, 5, 10, 15])}<p class="leise">Antwortet niemand, geht es zur Startseite. Eine fast fertige Rückgabe wird dabei gespeichert.</p>
    <b>Auf der Startseite: Ruhebildschirm nach</b>{wahl('ruhe', [0, 2, 5, 10, 30, 60])}<p class="leise">Er zeigt groß die Uhrzeit. Antippen oder Scannen weckt das Tablet.</p>
    <div class="reihe"><span class="dehnen" /><Knopf art="tat" aus={!r.v.da || tun.laeuft} onClick={speichern}>Speichern</Knopf></div></Karte></VSeite>;
}
function Toene({ r, oben }: Teil) {
  const [an, setAn] = useState(toeneAn); const setzen = (x: boolean) => { toeneSetzen(x); setAn(x); };
  return <VSeite r={r} titel="Einstellungen" text="Was ihr beim Scannen hört.">{oben}<Karte><b>Töne beim Scannen an diesem Gerät</b><div class="umbruch"><Chip an={an} onClick={() => setzen(true)}>An</Chip><Chip an={!an} onClick={() => setzen(false)}>Aus</Chip></div>
    <div class="reihe"><Knopf onClick={() => signal(true)}>Hat geklappt</Knopf><Knopf onClick={() => signal(false)}>Hat nicht geklappt</Knopf></div>
    <p class="leise">Tippt auf die Knöpfe, um beides auszuprobieren. Der Rand leuchtet auch ohne Ton auf. Am Tablet stellt ihr die Töne über „Team“ auf der Startseite um.</p></Karte></VSeite>;
}
type Voll = Vertrag & Record<string, unknown>;
function Leihvertrag({ r, oben }: Teil) {
  const alt = r.v.einstellungen.vertrag; const [offen, setOffen] = useState<{ fassung: number; form: Voll } | null>(null); const [fehler, setFehler] = useState(false);
  useEffect(() => { if (r.v.da) void vertragLesen(alt?.geheim, r.sitzung.schluessel).then((x) => setOffen({ fassung: alt?.fassung ?? 0, form: x }), () => setFehler(true)); }, [r.v.da, alt?.geheim, alt?.fassung]);
  return offen && r.sitzung.schluessel ? <VertragFormular r={r} oben={oben} offen={offen} /> : <VSeite r={r} titel="Einstellungen" text="Was Ausleihende unterschreiben.">{oben}{!r.sitzung.schluessel ? <Hinweis>Dafür braucht ihr einen Zugang, der Namen sieht.</Hinweis> : fehler && <Hinweis art="gefahr">Der gespeicherte Leihvertrag lässt sich nicht öffnen.</Hinweis>}</VSeite>;
}
const ANGABEN: Record<string, string> = { organisation: 'Den Namen eurer Organisation', anschrift: 'Die Anschrift', bedingungen: 'Die Bedingungen', aktiv: '„Wie wird unterschrieben?“', unterschriftArt: '„Wie wird unterschrieben?“' };
function VertragFormular({ r, oben, offen }: Teil & { offen: { fassung: number; form: Voll } }) {
  const tun = useTun(r.sitzung); const gem = useGemeinsam<Voll>(offen, offen, (k) => ANGABEN[k[0]!], (k) => (k[0] === 'aktiv' || k[0] === 'unterschriftArt' ? '' : undefined)); const d = gem.f; const setzen = (n: Partial<Vertrag>) => gem.setzen(n);
  const speichern = () => tun.los(async () => { const a = await gem.sicher(() => tun.senden('PUT einstellungen', { name: 'vertrag', fassung: gem.fassung }, { inhalt: { wert: { ...d, organisation: d.organisation.trim() || VERTRAG.organisation } }, zu: 'einstellung:vertrag' })); gem.fertig(a.fassung); return 'Der Leihvertrag gilt ab der nächsten Ausleihe.'; });
  const probe = () => void drucken(<Vertragsblatt vertrag={d} name="Max Beispiel" datum={uhrzeit()} bis={tag(7)} zeilen={[{ menge: 2, name: 'Fußball', code: 'ART-0000', box: 'Spielekiste' }]} />);
  return <VSeite r={r} tun={tun} titel="Einstellungen" text="Was Ausleihende unterschreiben.">{oben}{gem.anzeige}{<Karte><div class="liste">
    <div class="reihe"><span class="dehnen">Wie wird unterschrieben?</span><Chip an={!d.aktiv} onClick={() => setzen({ aktiv: false })}>Gar nicht</Chip><Chip an={d.aktiv && d.unterschriftArt !== 'papier'} onClick={() => setzen({ aktiv: true, unterschriftArt: 'tablet' })}>Mit dem Finger am Tablet</Chip><Chip an={d.aktiv && d.unterschriftArt === 'papier'} onClick={() => setzen({ aktiv: true, unterschriftArt: 'papier' })}>Auf Papier</Chip></div>
    <div class="paar"><Feld name="Name eurer Organisation" wert={d.organisation} setzen={(organisation) => setzen({ organisation })} /><Feld mehrzeilig name="Anschrift" wert={d.anschrift} setzen={(anschrift) => setzen({ anschrift })} /></div><Feld mehrzeilig reihen={7} name="Bedingungen" wert={d.bedingungen} setzen={(bedingungen) => setzen({ bedingungen })} /></div>
    <div class="reihe unten"><Knopf onClick={probe}>Muster drucken</Knopf><span class="dehnen" /><Knopf art="tat" aus={tun.laeuft} onClick={speichern}>Speichern</Knopf></div></Karte>}</VSeite>;
}
