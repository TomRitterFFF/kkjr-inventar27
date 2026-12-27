import { ZIEL_TAGE } from '../geraet/dauerlauf.ts';
import type { Bericht } from '../geraet/laufen.ts';
import { TEIL_NAMEN, TEILE, type Teil } from '../geraet/merken.ts';
import { useEffect, useState } from 'preact/hooks';
import type { Rolle, Sitzung } from '../abgleich/ablage.ts';
import { auffrischen, useBestand, woLiegt, type Gegenstand } from '../abgleich/bestand.ts';
import { auftragBauen, auftragSenden, lesen, senden, ServerAbsage, zugangSpeichern } from '../abgleich/server.ts';
import { Chip, Feld, Fenster, Hinweis, Kennzeichen, Knopf, Leer, Rueckfrage, Steckbrief, VerwaltungsSeite, Zeile, type MenuePunkt } from '../bausteine/index.tsx';
import { MIN_PASSWORT } from '../start/Einrichten.tsx';
import { Einlesen } from './Einlesen.tsx';
import { Klaeren } from './Klaeren.tsx';

const ROLLEN: Record<Rolle, string> = { leitung: 'Leitung', team: 'Team', tablet: 'Tablet' };
const PUNKTE: (MenuePunkt & { nurLeitung?: true })[] = [
  { id: 'gegenstaende', name: 'Gegenstände', symbol: 'teil', gruppe: 'Bestand' },
  { id: 'klaeren', name: 'Zu klären', symbol: 'info' },
  { id: 'geraete', name: 'Geräte', symbol: 'geraet', gruppe: 'Leitung', nurLeitung: true },
  { id: 'zugaenge', name: 'Zugänge', symbol: 'person', nurLeitung: true },
  { id: 'einlesen', name: 'Daten einlesen', symbol: 'einlesen', nurLeitung: true },
  { id: 'baukasten', name: 'Baukasten', symbol: 'farbe', gruppe: 'Entwicklung' },
  { id: 'abmelden', name: 'Abmelden', symbol: 'tuer', gruppe: 'Dieses Gerät' },
];

/** Vorschau für Stufe 1. Die vollständige Verwaltung kommt in Stufe 5 */
export function Verwaltung({ sitzung, abmelden }: { sitzung: Sitzung; abmelden: () => void }) {
  const leitung = sitzung.rolle === 'leitung';
  const [ort, setOrt] = useState('gegenstaende');
  const punkte = PUNKTE.filter((p) => leitung || !p.nurLeitung);
  const wahl = (id: string) => { if (id === 'baukasten') location.hash = '#/baukasten'; else if (id === 'abmelden') abmelden(); else setOrt(id); };
  const rahmen = { punkte, aktiv: ort, wahl };
  if (ort === 'klaeren') return <Klaeren rahmen={rahmen} />;
  if (ort === 'geraete') return <Geraete rahmen={rahmen} />;
  if (ort === 'zugaenge') return <Zugaenge rahmen={rahmen} ich={sitzung.konto} />;
  if (ort === 'einlesen') return <Einlesen rahmen={rahmen} sitzung={sitzung} ansehen={() => setOrt('gegenstaende')} />;
  return <Gegenstaende rahmen={rahmen} />;
}
interface Rahmen { punkte: MenuePunkt[]; aktiv: string; wahl: (id: string) => void }

function Gegenstaende({ rahmen }: { rahmen: Rahmen }) {
  const lage = useBestand(); const { gegenstaende, boxen, verbindung } = lage;
  const [suche, setSuche] = useState('');
  const [filter, setFilter] = useState<'alle' | 'unterwegs'>('alle');
  const [offen, setOffen] = useState<Gegenstand | 'neu' | null>(null);
  const [gewaehlt, setGewaehlt] = useState<number | null>(null);
  const [leeren, setLeeren] = useState(false);
  const [fehler, setFehler] = useState('');
  const weg = gegenstaende.filter((g) => g.ausgeliehen);
  const t = suche.trim().toLowerCase();
  const liste = (filter === 'alle' ? gegenstaende : weg).filter((g) => !t || `${g.name} ${g.code ?? ''}`.toLowerCase().includes(t));
  const g = gegenstaende.find((x) => x.id === gewaehlt);
  const uebungNeu = async () => { setLeeren(false); try { await senden('probe', { umfang: 'klein' }); setGewaehlt(null); await auffrischen(); } catch (e) { setFehler((e as Error).message); } };
  return (
    <VerwaltungsSeite {...rahmen} titel="Gegenstände" text="Zum Üben." oben={<><Knopf onClick={() => setLeeren(true)}>Übungsdaten neu anlegen</Knopf><Knopf art="tat" onClick={() => setOffen('neu')}>Neuer Gegenstand</Knopf></>}
      fenster={<>{offen && <Bearbeiten g={offen} zu={(id) => { setOffen(null); if (id) setGewaehlt(id); }} />}
        {leeren && <Rueckfrage titel="Übungsdaten neu anlegen?" text="Alles, was beim Üben eingetragen oder eingelesen wurde, wird durch die Beispiele ersetzt. Echte Daten sind davon nicht betroffen." ok="Übungsdaten ersetzen" gefahr zu={() => setLeeren(false)} ja={uebungNeu} />}</>}>
      {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
      {verbindung === 'weg' && <Hinweis art="achtung">Der Server antwortet gerade nicht. Die Liste kann veraltet sein.</Hinweis>}
      {gegenstaende.length ? <>
        <div class="reihe"><Feld name="Gegenstand suchen" ohneTitel art="search" platzhalter="Gegenstand suchen" wert={suche} setzen={setSuche} /><Chip an={filter === 'alle'} onClick={() => setFilter('alle')}>Alle {gegenstaende.length}</Chip><Chip an={filter === 'unterwegs'} onClick={() => setFilter('unterwegs')}>Ausgeliehen {weg.length}</Chip></div>
        <div class="spalten"><div class="liste">{liste.map((x) => <Zeile key={x.id} symbol="teil" titel={x.name} text={[x.code, x.box && boxen.get(x.box)?.name].filter(Boolean).join(' · ')} aktiv={x.id === gewaehlt} onClick={() => setGewaehlt(x.id)}
          rechts={x.status !== 'verfuegbar' ? <Kennzeichen art="gefahr">{x.status}</Kennzeichen> : x.gesperrt ? <Kennzeichen art="achtung">Prüfung überfällig</Kennzeichen> : x.ausgeliehen ? <Kennzeichen art="achtung">{x.ausgeliehen} ausgeliehen</Kennzeichen> : <Kennzeichen art="gut">alles da</Kennzeichen>} />)}
          {!liste.length && <p class="leise">Dazu passt nichts.</p>}</div>
          <section class="karte">{g ? <><h2>{g.name}</h2><Steckbrief zeilen={[['Barcode', g.code ?? 'keiner'], ['Box', g.box ? boxen.get(g.box)?.name : 'ohne Box'], ['Platz', woLiegt(g, lage)], ['Gesamt', g.gesamtzahl], ['Ausgeliehen', g.ausgeliehen], ['Frei', g.frei]]} />
            <div class="reihe unten"><Knopf dehnen onClick={() => setOffen(g)}>Bearbeiten</Knopf></div></> : <p class="leise">Tippt links auf einen Gegenstand.</p>}</section></div>
      </> : <Leer symbol="teil" titel={verbindung === 'laedt' ? 'Einen Moment …' : 'Noch keine Gegenstände'}><p>Legt den ersten Gegenstand an oder startet mit den Übungsdaten.</p></Leer>}
    </VerwaltungsSeite>
  );
}

function Bearbeiten({ g, zu }: { g: Gegenstand | 'neu'; zu: (id?: number) => void }) {
  const [stand, setStand] = useState(g === 'neu' ? null : g); // die Fassung, die gerade geändert wird
  const [name, setName] = useState(stand?.name ?? '');
  const [zahl, setZahl] = useState(String(stand?.gesamtzahl ?? 1));
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const speichern = async () => {
    setLaeuft(true); setFehler('');
    try {
      const d = { name, gesamtzahl: /^\d+$/.test(zahl) ? Number(zahl) : -1 };
      const r = await auftragSenden<{ gegenstand: Gegenstand }>(await auftragBauen(stand ? `PUT gegenstaende/${stand.id}` : 'POST gegenstaende', () => (stand ? { ...d, fassung: stand.fassung } : { ...d, code: 'neu' })));
      await auffrischen(); zu(r.gegenstand.id);
    } catch (e) {
      if (e instanceof ServerAbsage && e.art === 'veraltet') { const neu = e.mehr.gegenstand as Gegenstand; setStand(neu); setName(neu.name); setZahl(String(neu.gesamtzahl)); }
      setFehler((e as Error).message); setLaeuft(false);
    }
  };
  return <Fenster titel={stand ? 'Gegenstand bearbeiten' : 'Neuer Gegenstand'} fuss={<><Knopf onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={laeuft} onClick={speichern}>Speichern</Knopf></>}>
    <div class="felder">{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}<Feld name="Name" wert={name} setzen={setName} /><Feld name="Wie viele habt ihr?" art="number" wert={zahl} setzen={setZahl} hilfe={stand?.ausgeliehen ? `Davon sind gerade ${stand.ausgeliehen} ausgeliehen.` : undefined} /></div>
  </Fenster>;
}

interface GeraetZeile { id: number; name: string; konto: string; rolle: Rolle; zustand: 'frei' | 'gesperrt'; gesehen: string; version: string | null; ich: boolean; lage: { speicherFrei?: number | null; wartend?: number; probe?: Bericht } }
interface StatusAntwort { geraete: GeraetZeile[]; sicherung: string | null; fassung: string; zeit: string }
const vor = (d: string, jetzt: string) => {
  const m = Math.round((Date.parse(jetzt) - Date.parse(d)) / 60000);
  return m < 2 ? 'gerade eben' : m < 60 ? `vor ${m} Minuten` : m < 2880 ? `vor ${Math.round(m / 60)} Stunden` : `vor ${Math.round(m / 1440)} Tagen`;
};

/** Kurzfassung der Geräteprobe für die Leitung */
const probeZeilen = (b?: Bericht): [string, string][] => {
  if (!b) return [];
  const w = Object.entries(b.teile); const schlecht = w.filter(([, x]) => x === 'schlecht').map(([t]) => TEIL_NAMEN[t as Teil]);
  return [['Geräteprobe', `${w.length} von ${TEILE.length} geprüft${schlecht.length ? `, klappt nicht: ${schlecht.join(', ')}` : ''}`],
    ...(b.lauf ? [['Dauerlauf', `${b.lauf.tage} von ${ZIEL_TAGE} Tagen`], ['Ausgefallen', `${b.lauf.geraet + b.lauf.app}-mal von selbst, ${b.lauf.offen}-mal ungeklärt`]] as [string, string][] : [])];
};

/** Statusseite: Läuft alles? */
function Geraete({ rahmen }: { rahmen: Rahmen }) {
  const [d, setD] = useState<StatusAntwort | null>(null);
  const [fehler, setFehler] = useState('');
  const [wahl, setWahl] = useState<number | null>(null);
  const [frage, setFrage] = useState(false);
  const laden = () => lesen<StatusAntwort>('status').then((x) => { setD(x); setFehler(''); }, (e: Error) => setFehler(e.message));
  useEffect(() => { void laden(); const u = setInterval(laden, 15000); return () => clearInterval(u); }, []);
  const g = d?.geraete.find((x) => x.id === wahl);
  const still = (x: GeraetZeile) => x.rolle === 'tablet' && x.zustand === 'frei' && Date.parse(d!.zeit) - Date.parse(x.gesehen) > 86400000;
  const sperren = async () => { setFrage(false); try { await senden('sperren', { geraet: wahl }); await laden(); } catch (e) { setFehler((e as Error).message); } };
  const kennz = (x: GeraetZeile) => (x.zustand === 'gesperrt' ? <Kennzeichen art="gefahr">gesperrt</Kennzeichen> : still(x) ? <Kennzeichen art="achtung">meldet sich nicht</Kennzeichen> : x.lage.wartend ? <Kennzeichen art="achtung">{x.lage.wartend} nicht übertragen</Kennzeichen> : <Kennzeichen art="gut">in Ordnung</Kennzeichen>);
  return (
    <VerwaltungsSeite {...rahmen} titel="Geräte" text="Alle angemeldeten Geräte und wann sie sich zuletzt gemeldet haben."
      fenster={frage && g && <Rueckfrage titel={`„${g.name}“ sperren?`} text="Das Gerät kann danach nichts mehr lesen oder buchen. Gut, wenn es weg oder gestohlen ist. Mit Benutzername und Passwort lässt es sich neu anmelden. Ändert deshalb danach unter „Zugänge“ auch das Passwort." ok="Gerät sperren" zu={() => setFrage(false)} ja={sperren} />}>
      {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
      {d && <Hinweis art={d.sicherung ? 'gut' : 'achtung'}>{d.sicherung ? `Letzter Tagesstand auf dem Server: ${new Date(d.sicherung.replace(' ', 'T')).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })} Uhr.` : 'Es gibt noch keinen Tagesstand. Er entsteht mit der ersten Buchung.'}</Hinweis>}
      <div class="spalten"><div class="liste">{d?.geraete.map((x) => <Zeile key={x.id} symbol="geraet" titel={x.ich ? `${x.name} (dieses Gerät)` : x.name} text={`${ROLLEN[x.rolle]} · ${vor(x.gesehen, d.zeit)}`} rechts={kennz(x)} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} />)}</div>
        <section class="karte">{g && d ? <><h2>{g.name}</h2><Steckbrief zeilen={[['Zugang', g.konto], ['Zuletzt', vor(g.gesehen, d.zeit)], ['Version', g.version || 'unbekannt'], ['Freier Speicher', g.lage.speicherFrei ? `${(g.lage.speicherFrei / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} GB` : 'unbekannt'], ['Wartet noch', g.lage.wartend ? `${g.lage.wartend} Buchungen` : 'nichts'], ...probeZeilen(g.lage.probe)]} />
          {!g.ich && g.zustand === 'frei' && <div class="reihe unten"><Knopf dehnen onClick={() => setFrage(true)}>Gerät sperren</Knopf></div>}</> : <p class="leise">Tippt links auf ein Gerät.</p>}</section></div>
    </VerwaltungsSeite>
  );
}

interface Konto { name: string; rolle: Rolle; liestNamen: boolean }
function Zugaenge({ rahmen, ich }: { rahmen: Rahmen; ich: string }) {
  const [konten, setKonten] = useState<Konto[]>([]);
  const [offen, setOffen] = useState<Konto | 'neu' | null>(null);
  const [fehler, setFehler] = useState('');
  const laden = () => lesen<{ konten: Konto[] }>('konten').then((x) => setKonten(x.konten), (e: Error) => setFehler(e.message));
  useEffect(() => { void laden(); }, []);
  return (
    <VerwaltungsSeite {...rahmen} titel="Zugänge" text="Wer sich anmelden darf. Ein Zugang für alle Tablets reicht." oben={<Knopf art="tat" onClick={() => setOffen('neu')}>Neuer Zugang</Knopf>} fenster={offen && <ZugangFenster k={offen === 'neu' ? null : offen} ich={ich} zu={() => { setOffen(null); void laden(); }} />}>
      {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
      <div class="liste">{konten.map((k) => <Zeile key={k.name} symbol="person" titel={k.name} text={ROLLEN[k.rolle]} rechts={<><Kennzeichen>{k.liestNamen ? 'sieht Namen' : 'sieht keine Namen'}</Kennzeichen><Knopf onClick={() => setOffen(k)}>Passwort ändern</Knopf></>} />)}</div>
    </VerwaltungsSeite>
  );
}
function ZugangFenster({ k, ich, zu }: { k: Konto | null; ich: string; zu: () => void }) {
  const [rolle, setRolle] = useState<Rolle>('tablet');
  const [name, setName] = useState(k?.name ?? 'tablet');
  const [passwort, setPasswort] = useState('');
  const [eigenes, setEigenes] = useState('');
  const [liest, setLiest] = useState(true);
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const speichern = async () => {
    if (passwort.length < MIN_PASSWORT) return setFehler(`Das neue Passwort braucht mindestens ${MIN_PASSWORT} Zeichen.`);
    if (passwort === eigenes) return setFehler('Nehmt für den neuen Zugang bitte ein anderes Passwort als euer eigenes.');
    setLaeuft(true); setFehler('');
    try { await zugangSpeichern({ name: ich, passwort: eigenes }, { name, passwort, liestNamen: k ? k.liestNamen : rolle !== 'team' || liest, ...(k ? {} : { rolle }) }); zu(); } catch (e) { setFehler((e as Error).message); setLaeuft(false); }
  };
  return <Fenster titel={k ? `Passwort für „${k.name}“ ändern` : 'Neuer Zugang'} fuss={<><Knopf onClick={zu}>Abbrechen</Knopf><Knopf art="tat" aus={laeuft} onClick={speichern}>{k ? 'Passwort ändern' : 'Zugang anlegen'}</Knopf></>}>
    <div class="felder">{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
      {!k && <div class="reihe">{(['tablet', 'team', 'leitung'] as const).map((r) => <Chip key={r} an={rolle === r} onClick={() => { setRolle(r); setName(r); setLiest(r !== 'team'); }}>{ROLLEN[r]}</Chip>)}</div>}
      {!k && <Feld name="Benutzername" wert={name} setzen={setName} />}<Feld name="Neues Passwort" art="password" ausfuellen="new-password" wert={passwort} setzen={setPasswort} hilfe={`Mindestens ${MIN_PASSWORT} Zeichen.`} />
      {!k && rolle === 'team' && <div class="reihe"><span class="dehnen">Darf die Namen von Ausleihenden sehen?</span><Chip an={liest} onClick={() => setLiest(true)}>Ja</Chip><Chip an={!liest} onClick={() => setLiest(false)}>Nein</Chip></div>}
      <Feld name="Euer eigenes Passwort" art="password" ausfuellen="current-password" wert={eigenes} setzen={setEigenes} hilfe="Zur Bestätigung, dass ihr das seid." /></div>
  </Fenster>;
}
