/* PIN fürs Tablet, Benachrichtigungen und Leihvertrag */
import { useEffect, useState } from 'preact/hooks';
import { WARTEZEITEN, type Wartezeiten } from '../abgleich/bestand.ts';
import { lesen, pinSetzen, senden } from '../abgleich/server.ts';
import { VERTRAG, vertragLesen, type Vertrag } from '../abgleich/vertrag.ts';
import { allesNachladen } from '../abgleich/verwaltung.ts';
import { drucken } from '../bausteine/drucken.ts';
import { Auswahl, Chip, Feld, Fenster, Hinweis, Karte, Kennzeichen, Knopf, PinFeld, Reiter, Zeile } from '../bausteine/index.tsx';
import { Vertragsblatt } from '../bausteine/Vertragsblatt.tsx';
import { uhrzeit } from '../abgleich/warteschlange.ts';
import { signal, toeneAn, toeneSetzen } from '../geraet/signal.ts';
import { tag } from '../kiosk/gemeinsam.tsx';
import { useGemeinsam, useTun, VSeite, zeitpunkt, type Rahmen } from './gemeinsam.tsx';

type Teil = { r: Rahmen; oben: preact.ComponentChildren };
export function Einstellungen({ r }: { r: Rahmen }) {
  const [reiter, setReiter] = useState('PIN fürs Tablet'); const oben = <Reiter namen={['PIN fürs Tablet', 'Benachrichtigungen', 'Leihvertrag', 'Wartezeiten', 'Töne']} aktiv={reiter} wahl={setReiter} />;
  return reiter === 'Benachrichtigungen' ? <Mails r={r} oben={oben} /> : reiter === 'Leihvertrag' ? <Leihvertrag r={r} oben={oben} /> : reiter === 'Wartezeiten' ? <Zeiten r={r} oben={oben} /> : reiter === 'Töne' ? <Toene r={r} oben={oben} /> : <Pin r={r} oben={oben} />;
}
function Pin({ r, oben }: Teil) {
  const tun = useTun(r.sitzung); const [erste, setErste] = useState(''); const [pin, setPin] = useState('');
  const fertig = () => tun.los(async () => { if (!erste) { if (pin === '1234') { setPin(''); throw new Error('1234 errät jeder sofort. Nehmt bitte eine andere PIN.'); } setErste(pin); setPin(''); return; } setPin(''); if (pin !== erste) { setErste(''); throw new Error('Die beiden Eingaben waren verschieden. Fangt bitte noch einmal an.'); } setErste(''); await pinSetzen(pin); await allesNachladen(); return 'Die neue PIN gilt ab sofort. Sagt sie nur dem Team.'; });
  return <VSeite r={r} reiter={oben} tun={tun} titel="Einstellungen" text="Damit kommt das Team am Tablet hinein.">
    <div class="spalten"><Karte><h2>{erste ? 'Zur Sicherheit noch einmal' : r.v.sicherung.pin ? 'Neue PIN' : 'PIN festlegen'}</h2><PinFeld wert={pin} setzen={setPin} aus={tun.laeuft} /><Knopf art="tat" aus={pin.length < 4 || tun.laeuft} onClick={fertig}>{erste ? 'PIN speichern' : 'Weiter'}</Knopf></Karte>
      <Karte><h2>Gut zu wissen</h2><p>{r.v.sicherung.pin ? 'Es ist eine PIN festgelegt. Nachsehen kann man sie nicht, nur ändern.' : 'Es ist noch keine PIN festgelegt. Bis dahin geht die Verwaltung nur an anderen Geräten.'}</p><p>Nach fünf falschen Versuchen ist die Eingabe 15 Minuten gesperrt. Ist fünf Minuten niemand am Tablet, schließt sich die Verwaltung von selbst.</p><p>Zugänge, Sicherungen und diese Einstellungen gibt es am Tablet auch mit PIN nicht.</p></Karte></div></VSeite>;
}
const WAS: [string, string][] = [['meldung', 'Kaputt oder fehlt'], ['wunsch', 'Neue Wünsche'], ['reservierung', 'Reservierungen'], ['ausleihe', 'Jede Ausleihe'], ['rueckgabe', 'Jede Rückgabe'], ['taeglich', 'Tagesmail'], ['woche', 'Wochenbericht']];
const KURZ: Record<string, string> = { meldung: 'Kaputt oder fehlt', wunsch: 'Wunsch', reservierung: 'Reservierung', ausleihe: 'Ausleihe', rueckgabe: 'Rückgabe', taeglich: 'Tagesmail', woche: 'Wochenbericht', erinnerung: 'Erinnerung', katalog: 'Katalog', probe: 'Probe-Mail' };
const MITGLIEDER: [string, string][] = [['erinnerung', 'Erinnerung'], ['katalog', 'Katalog']];
interface Maileinstellung { mitglieder: string[]; an: string[]; was: string[]; zeit: number; protokoll: { zeit: string; art: string; betreff: string; ok: boolean }[] }
function Mails({ r, oben }: Teil) {
  const tun = useTun(r.sitzung); const [an, setAn] = useState(''); const [was, setWas] = useState<string[]>([]); const [zeit, setZeit] = useState('7'); const [mitglieder, setMitglieder] = useState<string[]>([]); const [protokoll, setProtokoll] = useState<Maileinstellung['protokoll']>([]); const [da, setDa] = useState(false); const [beispiel, setBeispiel] = useState<{ art: string; betreff: string | null; text: string } | null>(null);
  const protokollHolen = async () => { const x = await lesen<Maileinstellung>('benachrichtigung'); setProtokoll(x.protokoll); return x; };
  useEffect(() => { protokollHolen().then((x) => { setAn(x.an.join('\n')); setWas(x.an.length ? x.was : WAS.map(([w]) => w).filter((w) => w !== 'ausleihe' && w !== 'rueckgabe')); setZeit(String(x.zeit)); setMitglieder(x.mitglieder); setDa(true); }, (e: Error) => tun.setFehler(e.message)); }, []);
  const speichern = () => tun.los(async () => { const x = await senden<{ an: string[] }>('benachrichtigung', { an: an.split(/[\n,;]+/).map((z) => z.trim()).filter(Boolean), was, zeit: Number(zeit), mitglieder }); return x.an.length ? 'Gespeichert. Schickt am besten gleich eine Probe-Mail.' : mitglieder.length ? 'Gespeichert. Das Team bekommt keine Mails.' : 'Gespeichert. Es werden keine Mails verschickt.'; });
  const probe = () => tun.los(async () => { try { await senden('benachrichtigung-probe', {}); } finally { await protokollHolen().catch(() => undefined); } return 'Die Probe-Mail ist abgeschickt. Kommt sie nicht an, schaut im Spam-Ordner nach.'; });
  const zeigen = (art: string) => void tun.los(async () => { setBeispiel({ art, ...(await lesen<{ betreff: string | null; text: string }>(`benachrichtigung-vorschau?art=${art}`)) }); });
  const umUhr = was.includes('taeglich') || was.includes('woche');
  return <VSeite r={r} reiter={oben} tun={tun} titel="Einstellungen" text="Mails an Team und Mitglieder, ohne Namen." fenster={beispiel && <Fenster breit titel="So sehen die Mails aus" fuss={<Knopf art="tat" onClick={() => setBeispiel(null)}>Schließen</Knopf>}><div class="felder"><div class="umbruch">{[...WAS, ...MITGLIEDER].map(([w]) => <Chip key={w} an={beispiel.art === w} onClick={() => zeigen(w)}>{KURZ[w]}</Chip>)}</div></div><div class="felder liste">{beispiel.betreff && <p><b>{beispiel.betreff}</b></p>}<p class="mailtext">{beispiel.text}</p><p class="leise">Das ist nur eine Ansicht mit euren jetzigen Daten. Verschickt wird dabei nichts.</p></div></Fenster>}>
    {da && <div class="spalten"><Karte><div class="liste"><Feld mehrzeilig reihen={2} name="An welche Adressen?" platzhalter="Eine Adresse je Zeile" wert={an} setzen={setAn} hilfe="Höchstens fünf. Leer lassen, wenn keine Mails kommen sollen." /><b>Worüber?</b><div class="umbruch">{WAS.map(([w, t]) => <Chip key={w} an={was.includes(w)} onClick={() => setWas((l) => (l.includes(w) ? l.filter((x) => x !== w) : [...l, w]))}>{t}</Chip>)}</div>
      <p class="leise">Die Tagesmail nennt Überfälliges, Prüftermine und fehlende Kopien. Der Wochenbericht kommt montags.</p>
      {umUhr && <Auswahl name="Ab wann kommen Tagesmail und Wochenbericht?" wert={zeit} setzen={setZeit} wahl={Array.from({ length: 24 }, (_, i) => ({ wert: String(i), name: `${i} Uhr` }))} hilfe="Sie gehen raus, sobald danach das erste Gerät an ist." />}
      <b>Was können sich Mitglieder am Tablet zuschicken lassen?</b><div class="umbruch">{MITGLIEDER.map(([w, t]) => <Chip key={w} an={mitglieder.includes(w)} onClick={() => setMitglieder((m) => (m.includes(w) ? m.filter((x) => x !== w) : [...m, w]))}>{t}</Chip>)}</div>
      <p class="leise">Die Erinnerung kommt einen Tag vor der Rückgabe. Die Adresse wird danach gelöscht, für den Katalog gar nicht erst gespeichert. Ihr seht sie nirgends.</p></div>
      <div class="reihe unten"><Knopf aus={!da || tun.laeuft} onClick={() => zeigen(was[0] ?? 'meldung')}>Mails ansehen</Knopf><Knopf aus={!da || tun.laeuft} onClick={probe}>Probe-Mail schicken</Knopf><span class="dehnen" /><Knopf art="tat" aus={!da || tun.laeuft} onClick={speichern}>Speichern</Knopf></div></Karte>
      <Karte><h2>Zuletzt verschickt</h2><div class="liste">{protokoll.map((x, i) => <Zeile key={`${x.zeit}${i}`} symbol={x.ok ? 'ok' : 'info'} titel={x.betreff} text={zeitpunkt(x.zeit)} rechts={!x.ok && <Kennzeichen art="gefahr">nicht angenommen</Kennzeichen>} />)}{da && !protokoll.length && <p class="leise">Noch keine Mail. Hier stehen dann die letzten 40.</p>}{!!protokoll.length && <p class="leise">Ob eine Mail wirklich ankam, weiß der Server nicht. Er sieht nur, ob sie angenommen wurde.</p>}</div></Karte></div>}{/* erst zeigen, wenn es geladen ist: Was jemand vorher antippt, ginge sonst verloren */}</VSeite>;
}
const minuten = (n: number) => (n ? `${n} ${n === 1 ? 'Minute' : 'Minuten'}` : 'Aus');
function Zeiten({ r, oben }: Teil) {
  const tun = useTun(r.sitzung); const stand = r.v.einstellungen.wartezeiten; const jetzt = { fassung: stand?.fassung ?? 0, form: { ...WARTEZEITEN, ...(stand?.inhalt as Partial<Wartezeiten> | null) } };
  const gem = useGemeinsam<Wartezeiten>(jetzt, r.v.da ? jetzt : undefined, (k) => (k[0] === 'ruhe' ? 'Den Ruhebildschirm' : 'Die Nachfrage'), (_, x) => minuten(Number(x)));
  const speichern = () => tun.los(async () => { const a = await gem.sicher(() => tun.senden<{ fassung: number }>('PUT einstellungen', { name: 'wartezeiten', fassung: gem.fassung, inhalt: gem.f })); gem.fertig(a.fassung); return 'Gespeichert. Es gilt gleich an allen Tablets.'; });
  const wahl = (k: keyof Wartezeiten, werte: number[]) => <div class="umbruch">{[...new Set([...werte, gem.f[k]])].sort((a, b) => a - b).map((n) => <Chip key={n} an={gem.f[k] === n} onClick={() => gem.setzen({ [k]: n })}>{minuten(n)}</Chip>)}</div>;
  return <VSeite r={r} reiter={oben} tun={tun} titel="Einstellungen" text="Wie lange das Tablet auf jemanden wartet.">{gem.anzeige}<Karte><b>Mitten in einer Ausleihe oder Rückgabe: „Bist du noch da?“ nach</b>{wahl('nachfrage', [1, 2, 3, 5, 10, 15])}<p class="leise">Antwortet niemand, geht es zur Startseite. Eine fast fertige Rückgabe wird dabei gespeichert.</p>
    <b>Auf der Startseite: Ruhebildschirm nach</b>{wahl('ruhe', [0, 2, 5, 10, 30, 60])}<p class="leise">Er zeigt groß die Uhrzeit. Antippen oder Scannen weckt das Tablet.</p>
    <div class="reihe"><span class="dehnen" /><Knopf art="tat" aus={!r.v.da || tun.laeuft} onClick={speichern}>Speichern</Knopf></div></Karte></VSeite>;
}
function Toene({ r, oben }: Teil) {
  const [an, setAn] = useState(toeneAn); const setzen = (x: boolean) => { toeneSetzen(x); setAn(x); };
  return <VSeite r={r} reiter={oben} titel="Einstellungen" text="Was ihr beim Scannen hört."><Karte><b>Töne beim Scannen an diesem Gerät</b><div class="umbruch"><Chip an={an} onClick={() => setzen(true)}>An</Chip><Chip an={!an} onClick={() => setzen(false)}>Aus</Chip></div>
    <div class="reihe"><Knopf onClick={() => signal(true)}>Hat geklappt</Knopf><Knopf onClick={() => signal(false)}>Hat nicht geklappt</Knopf></div>
    <p class="leise">Tippt auf die Knöpfe, um beides auszuprobieren. Der Rand leuchtet auch ohne Ton auf. Am Tablet stellt ihr die Töne über „Team“ auf der Startseite um.</p></Karte></VSeite>;
}
type Voll = Vertrag & Record<string, unknown>;
function Leihvertrag({ r, oben }: Teil) {
  const alt = r.v.einstellungen.vertrag; const [offen, setOffen] = useState<{ fassung: number; form: Voll } | null>(null); const [fehler, setFehler] = useState(false);
  useEffect(() => { if (r.v.da) void vertragLesen(alt?.geheim, r.sitzung.schluessel).then((x) => setOffen({ fassung: alt?.fassung ?? 0, form: x }), () => setFehler(true)); }, [r.v.da, alt?.geheim, alt?.fassung]);
  return offen && r.sitzung.schluessel ? <VertragFormular r={r} oben={oben} offen={offen} /> : <VSeite r={r} reiter={oben} titel="Einstellungen" text="Was Ausleihende unterschreiben.">{!r.sitzung.schluessel ? <Hinweis>Dafür braucht ihr einen Zugang, der Namen sieht.</Hinweis> : fehler && <Hinweis art="gefahr">Der gespeicherte Leihvertrag lässt sich nicht öffnen.</Hinweis>}</VSeite>;
}
const ANGABEN: Record<string, string> = { organisation: 'Den Namen eurer Organisation', anschrift: 'Die Anschrift', bedingungen: 'Die Bedingungen', fach: '„Wohin mit dem Vertrag?“', ruecklaeufer: '„Wohin mit Einzelteilen?“', automatisch: '„Druckfenster gleich öffnen?“', unterschriftKkjr: '„Unterschreibt ihr auch?“', aktiv: '„Wie wird unterschrieben?“', unterschriftArt: '„Wie wird unterschrieben?“' };
function VertragFormular({ r, oben, offen }: Teil & { offen: { fassung: number; form: Voll } }) {
  const tun = useTun(r.sitzung); const gem = useGemeinsam<Voll>(offen, offen, (k) => ANGABEN[k[0]!], (k) => (k[0] === 'aktiv' || k[0] === 'unterschriftArt' ? '' : undefined)); const d = gem.f; const setzen = (n: Partial<Vertrag>) => gem.setzen(n);
  const speichern = () => tun.los(async () => { const a = await gem.sicher(() => tun.senden('PUT einstellungen', { name: 'vertrag', fassung: gem.fassung }, { inhalt: { wert: { ...d, organisation: d.organisation.trim() || VERTRAG.organisation } }, zu: 'einstellung:vertrag' })); gem.fertig(a.fassung); return 'Der Leihvertrag gilt ab der nächsten Ausleihe.'; });
  const probe = () => void drucken(<Vertragsblatt vertrag={d} name="Max Beispiel" datum={uhrzeit()} bis={tag(7)} zeilen={[{ menge: 2, name: 'Fußball', code: 'ART-0000', box: 'Spielekiste' }]} />);
  return <VSeite r={r} reiter={oben} tun={tun} titel="Einstellungen" text="Was Ausleihende unterschreiben.">{gem.anzeige}{<Karte><div class="liste">
    <div class="reihe"><span class="dehnen">Wie wird unterschrieben?</span><Chip an={!d.aktiv} onClick={() => setzen({ aktiv: false })}>Gar nicht</Chip><Chip an={d.aktiv && d.unterschriftArt !== 'papier'} onClick={() => setzen({ aktiv: true, unterschriftArt: 'tablet' })}>Mit dem Finger am Tablet</Chip><Chip an={d.aktiv && d.unterschriftArt === 'papier'} onClick={() => setzen({ aktiv: true, unterschriftArt: 'papier' })}>Auf Papier</Chip></div>
    {d.aktiv && <div class="reihe"><span class="dehnen" style={{ minWidth: '11em' }}>Unterschreibt ihr auf Papier auch?</span><Chip an={!d.unterschriftKkjr} onClick={() => setzen({ unterschriftKkjr: false })}>Nein</Chip><Chip an={d.unterschriftKkjr} onClick={() => setzen({ unterschriftKkjr: true })}>Ja, zweites Feld</Chip></div>}
    {d.aktiv && d.unterschriftArt === 'papier' && <div class="reihe"><span class="dehnen" style={{ minWidth: '11em' }}>Druckfenster am Tablet gleich öffnen?</span><Chip an={d.automatisch} onClick={() => setzen({ automatisch: true })}>Ja, von selbst</Chip><Chip an={!d.automatisch} onClick={() => setzen({ automatisch: false })}>Erst nach dem Antippen</Chip></div>}
    <div class="paar"><Feld name="Wohin mit dem Vertrag auf Papier?" wert={d.fach} setzen={(fach) => setzen({ fach })} hilfe="Steht auf dem Blatt und am Tablet." /><Feld name="Wohin mit Einzelteilen, wenn ihre Box unterwegs ist?" wert={d.ruecklaeufer} setzen={(ruecklaeufer) => setzen({ ruecklaeufer })} hilfe="Steht am Tablet bei der Rückgabe." /></div>
    <div class="paar"><Feld name="Name eurer Organisation" wert={d.organisation} setzen={(organisation) => setzen({ organisation })} /><Feld mehrzeilig name="Anschrift" wert={d.anschrift} setzen={(anschrift) => setzen({ anschrift })} /></div><Feld mehrzeilig reihen={7} name="Bedingungen" wert={d.bedingungen} setzen={(bedingungen) => setzen({ bedingungen })} /></div>
    <div class="reihe unten"><Knopf onClick={probe}>Muster drucken</Knopf><Knopf aus={d.bedingungen === VERTRAG.bedingungen} onClick={() => setzen({ bedingungen: VERTRAG.bedingungen })}>Standardtext einsetzen</Knopf><span class="dehnen" /><Knopf art="tat" aus={tun.laeuft} onClick={speichern}>Speichern</Knopf></div></Karte>}</VSeite>;
}
