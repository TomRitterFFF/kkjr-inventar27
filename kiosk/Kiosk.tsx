/*
 * Vorschau für Stufe 1: Ausleihen in vier Schritten, damit sich das Zusammenspiel mehrerer Tablets ansehen lässt.
 * Scanner, eigene Tastatur, Zurückgeben, Kalender, Katalog und Notbetrieb kommen in Stufe 4.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { auffrischen, useBestand } from '../abgleich/bestand.ts';
import { auftragBauen, auftragSenden, KeineVerbindung, ServerAbsage, type Auftrag } from '../abgleich/server.ts';
import { Feld, Geschafft, Hinweis, Kachel, Karte, Knopf, Leer, Rueckfrage, Schritte, Seite, Steckbrief, Zaehler, Zeile } from '../bausteine/index.tsx';
import { verschliessen } from '../kern/schluessel.ts';

const FERTIG_SEKUNDEN = 10;
const tag = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const schoen = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

export function Kiosk({ sitzung, abmelden }: { sitzung: Sitzung; abmelden: () => void }) {
  const [ort, setOrt] = useState<'start' | 'ausleihen'>('start');
  const [frage, setFrage] = useState(false);
  useBestand(); // auch auf der Startseite verbunden bleiben: Die Liste ist sofort da, und ein gesperrtes Gerät merkt es gleich
  if (ort === 'ausleihen') return <Ausleihen sitzung={sitzung} zurStartseite={() => setOrt('start')} />;
  return (
    <Seite start rechts={<Knopf symbol="team" onClick={() => setFrage(true)}>Team</Knopf>}>
      <div class="reihe"><h1 class="dehnen">Was möchtest du tun?</h1><span class="leise">Zum Üben</span><Knopf symbol="geraet" onClick={() => { location.hash = '#/geraeteprobe'; }}>Geräteprobe</Knopf></div>
      <div class="kacheln"><Kachel symbol="hoch" titel="Etwas ausleihen" text="Gegenstand mitnehmen" onClick={() => setOrt('ausleihen')} />
        <Leer symbol="runter" titel="Etwas zurückgeben"><p>Kommt mit Stufe 4.</p></Leer></div>
      {frage && <Rueckfrage titel="Dieses Tablet abmelden?" text="Danach braucht ihr Benutzername und Passwort, um es wieder anzumelden." ok="Tablet abmelden" zu={() => setFrage(false)} ja={abmelden} />}
    </Seite>
  );
}

function Ausleihen({ sitzung, zurStartseite }: { sitzung: Sitzung; zurStartseite: () => void }) {
  const { gegenstaende, boxen, verbindung } = useBestand();
  const [wahl, setWahl] = useState<Record<number, number>>({});
  const [schritt, setSchritt] = useState(1);
  const [name, setName] = useState('');
  const [bis, setBis] = useState('');
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [offen, setOffen] = useState<Auftrag | null>(null); // gesendet, aber ohne Antwort: nur noch denselben Auftrag wiederholen
  const [verwerfen, setVerwerfen] = useState(false);
  const [fertig, setFertig] = useState<{ stueck: number } | null>(null);
  const [rest, setRest] = useState(FERTIG_SEKUNDEN);
  const liste = useMemo(() => gegenstaende.filter((g) => wahl[g.id]), [gegenstaende, wahl]);
  const stueck = liste.reduce((n, g) => n + wahl[g.id]!, 0);
  const waehlen = (id: number, n: number) => { setFehler(''); setWahl((w) => ({ ...w, [id]: n })); };

  useEffect(() => {
    if (!fertig) return;
    if (rest <= 0) return zurStartseite();
    const u = setTimeout(() => setRest(rest - 1), 1000);
    return () => clearTimeout(u);
  }, [fertig, rest]);

  const abschliessen = async () => {
    setLaeuft(true); setFehler('');
    let a = offen;
    try {
      a ??= await auftragBauen('POST ausleihen', async (nr) => ({ positionen: liste.map((g) => ({ gegenstand: g.id, menge: wahl[g.id] })), rueckgabeGeplant: bis || null, geheim: await verschliessen({ name: name.trim() }, sitzung.schluessel!.schloss, nr) }));
      const r = await auftragSenden<{ stueck: number }>(a);
      setOffen(null); setName(''); setFertig(r); void auffrischen();
    } catch (e) {
      if (e instanceof KeineVerbindung) { setOffen(a); setFehler('Keine Antwort vom Server. Deine Ausleihe ist noch nicht bestätigt. Tippe bitte auf „Noch einmal versuchen“, sie zählt nur einmal.'); }
      else {
        setOffen(null); setFehler((e as Error).message);
        if (e instanceof ServerAbsage && e.mehr.gegenstand) { // zurück zur Auswahl, dort steht der neue Stand
          setWahl((w) => ({ ...w, [e.mehr.gegenstand]: Math.min(w[e.mehr.gegenstand] ?? 0, e.mehr.frei ?? 0) }));
          setSchritt(1); void auffrischen();
        }
      }
    }
    setLaeuft(false);
  };
  const weiter = () => {
    setFehler('');
    if (schritt === 2 && !name.trim()) return setFehler('Schreib bitte deinen Namen oder deine Gruppe dazu.');
    if (schritt === 2 && !bis) return setFehler('Wähle bitte aus, wann du es zurückbringst.');
    if (schritt === 2 && bis < tag(0)) return setFehler('Dieser Tag ist schon vorbei. Nimm bitte einen späteren.');
    setSchritt(schritt + 1);
  };

  if (fertig) return (
    <Seite mitte={<Schritte aktiv={4} />}><Geschafft titel="Viel Spaß damit!" text={`${fertig.stueck === 1 ? '1 Gegenstand ist' : `${fertig.stueck} Gegenstände sind`} ausgeliehen. Bring ${fertig.stueck === 1 ? 'ihn' : 'sie'} bitte bis ${schoen(bis)} zurück.`}>
      <Knopf art="haupt" symbol="ok" onClick={zurStartseite}>Fertig – zur Startseite</Knopf><p class="leise">Geht in {rest} Sekunden von selbst zur Startseite.</p></Geschafft></Seite>
  );
  const ohneSchluessel = !sitzung.schluessel;
  return (
    <Seite links={<Knopf symbol="x" aus={laeuft || !!offen} onClick={() => (stueck ? setVerwerfen(true) : zurStartseite())}>Abbrechen</Knopf>} mitte={<Schritte aktiv={schritt} />} fuss={<>
      {schritt > 1 ? <Knopf symbol="zurueck" aus={laeuft || !!offen} onClick={() => { setFehler(''); setSchritt(schritt - 1); }}>Zurück</Knopf> : <span />}
      <span class="leise">{laeuft ? 'Wird gespeichert …' : schritt === 1 && stueck ? `${stueck} Stück ausgewählt` : ''}</span>
      {schritt < 3 ? <Knopf art="haupt" symbolRechts="weiter" aus={!stueck || ohneSchluessel} onClick={weiter}>Weiter</Knopf> : <Knopf art="haupt" symbol="ok" aus={laeuft} onClick={abschliessen}>{offen ? 'Noch einmal versuchen' : 'Ausleihe abschließen'}</Knopf>}</>}>
      {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
      {ohneSchluessel && <Hinweis art="gefahr">Diesem Zugang fehlt der Schlüssel für Namen. Bitte meldet das Tablet mit einem anderen Zugang an.</Hinweis>}
      {verbindung === 'weg' && !fehler && <Hinweis art="achtung">Der Server antwortet gerade nicht. Die Liste kann veraltet sein.</Hinweis>}
      {schritt === 1 && <div class="spalten"><Karte><h1>Was nimmst du mit?</h1><div class="liste">{gegenstaende.filter((g) => g.status === 'verfuegbar').map((g) => (
        <Zeile key={g.id} symbol="teil" titel={g.name} text={[g.gesperrt ? 'muss erst geprüft werden' : g.frei ? `noch ${g.frei} frei` : 'gerade nichts frei', g.box && boxen.get(g.box)?.name].filter(Boolean).join(' · ')} rechts={<Zaehler was={g.name} wert={wahl[g.id] ?? 0} bis={g.frei} setzen={(n) => waehlen(g.id, n)} />} />))}
        {!gegenstaende.length && <p class="leise">{verbindung === 'laedt' ? 'Einen Moment …' : 'Hier ist noch nichts. Das Team legt gerade alles an.'}</p>}</div></Karte>
        <Karte><h2>Deine Auswahl</h2><div class="liste">{liste.map((g) => <Zeile key={g.id} symbol="teil" titel={g.name} text={`${wahl[g.id]} Stück`} />)}{!liste.length && <p class="leise">Tippe links auf „+“.</p>}</div></Karte></div>}
      {schritt === 2 && <Karte schmal><h1>Wer leiht aus?</h1><Feld name="Dein Name oder deine Gruppe" wert={name} setzen={(t) => { setFehler(''); setName(t); }} platzhalter="z. B. Jugendclub Nord" />
        <Feld name="Wann bringst du es zurück?" art="date" ab={tag(0)} wert={bis} setzen={(t) => { setFehler(''); setBis(t); }} />
        <div class="reihe">{([['Morgen', 1], ['In einer Woche', 7], ['In zwei Wochen', 14]] as const).map(([t, n]) => <button key={t} type="button" class="chip" aria-pressed={bis === tag(n)} onClick={() => { setFehler(''); setBis(tag(n)); }}>{t}</button>)}</div></Karte>}
      {schritt === 3 && <><h1>Stimmt das so?</h1><div class="spalten"><Karte><h2>Das nimmst du mit</h2><div class="liste">{liste.map((g) => <Zeile key={g.id} symbol="teil" titel={g.name} text={g.box ? boxen.get(g.box)?.name : undefined} rechts={<b>{wahl[g.id]} Stück</b>} />)}</div></Karte>
        <Karte><h2>Angaben</h2><Steckbrief zeilen={[['Wer', name], ['Zurück am', schoen(bis)]]} /><Hinweis>Schau kurz nach, ob alles heil ist.</Hinweis></Karte></div></>}
      {verwerfen && <Rueckfrage titel="Ausleihe verwerfen?" text="Es wurde noch nichts gespeichert. Deine Auswahl geht verloren." ok="Verwerfen" nein="Weiter ausleihen" gefahr zu={() => setVerwerfen(false)} ja={zurStartseite} />}
    </Seite>
  );
}
