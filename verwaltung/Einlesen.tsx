/* Übernahme aus der bisherigen App: Datei wählen, ansehen, was drin ist, ersetzen, Bericht. Gelesen und verschlüsselt wird nur auf diesem Gerät */
import { useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { auffrischen } from '../abgleich/bestand.ts';
import { auftragBauen, auftragSenden, hochladen, KeineVerbindung, ServerAbsage, type Auftrag } from '../abgleich/server.ts';
import { DateiFeld, Feld, Hinweis, Karte, Knopf, Rueckfrage, Steckbrief, VerwaltungsSeite, Zeile, type MenuePunkt } from '../bausteine/index.tsx';
import { DateiFehler, inhalt, sicherungLesen, type Alt, type Hinweise } from '../importieren/alt.ts';
import { vorbereiten } from '../importieren/uebernehmen.ts';
import { umwandeln } from '../importieren/umwandeln.ts';

type Liste = Hinweise['liste'];
interface Antwort { anzahl: Record<string, number>; geprueft: number }
const zahl = (n: number, eins: string, viele: string) => `${n.toLocaleString('de-DE')} ${n === 1 ? eins : viele}`;
const Bericht = ({ liste }: { liste: Liste }) => <div class="liste">{liste.map((x) => <Zeile key={x.text} symbol="info" titel={x.anzahl ? `${x.text} (${x.anzahl})` : x.text} text={x.beispiele.join(', ') + (x.anzahl > x.beispiele.length ? ' …' : '')} />)}{!liste.length && <p class="leise">Nichts aufgefallen.</p>}</div>;

export function Einlesen({ rahmen, sitzung, ansehen }: { rahmen: { punkte: MenuePunkt[]; aktiv: string; wahl: (id: string) => void }; sitzung: Sitzung; ansehen: () => void }) {
  const [datei, setDatei] = useState<File | null>(null);
  const [papier, setPapier] = useState('');
  const [mitPapier, setMitPapier] = useState(false);
  const [alt, setAlt] = useState<Alt | null>(null);
  const [bericht, setBericht] = useState<Liste>([]);
  const [frage, setFrage] = useState(false);
  const [laeuft, setLaeuft] = useState('');
  const [fehler, setFehler] = useState('');
  const [abweichungen, setAbweichungen] = useState<string[]>([]);
  const [offen, setOffen] = useState<{ auftrag: Auftrag; hinweise: Liste } | null>(null); // gesendet, aber ohne Antwort
  const [fertig, setFertig] = useState<Antwort | null>(null);
  const vonVorn = () => { setDatei(null); setPapier(''); setMitPapier(false); setAlt(null); setBericht([]); setFehler(''); setAbweichungen([]); setOffen(null); setFertig(null); };

  const oeffnen = async () => {
    setFehler(''); setLaeuft('Die Datei wird gelesen …');
    try {
      const a = await sicherungLesen(await datei!.text(), papier);
      setBericht(umwandeln(a, new Map(a.fotos.map((f) => [f.name, '-']))).hinweise.liste); setAlt(a); setPapier('');
    } catch (e) { if (e instanceof DateiFehler && e.brauchtSchluessel) setMitPapier(true); if (!(e instanceof DateiFehler)) console.warn(e); setFehler(e instanceof DateiFehler ? e.message : 'Diese Datei lässt sich nicht lesen. Nehmt bitte eine andere Sicherung.'); }
    setLaeuft('');
  };
  const uebernehmen = async () => {
    setFrage(false); setFehler(''); setAbweichungen([]); setLaeuft('Einen Moment …');
    let o = offen;
    try {
      if (!o) {
        const v = await vorbereiten(alt!, sitzung.schluessel!.schloss, {
          foto: async (b) => { try { return (await hochladen<{ foto: string }>('fotos', b)).foto; } catch (e) { if (e instanceof ServerAbsage && ['foto', 'zu_gross'].includes(e.art)) return null; throw e; } },
          teil: async (nr, b) => { await hochladen(`uebernahme/${nr}`, b); },
        }, setLaeuft);
        o = { auftrag: await auftragBauen('POST uebernahme', () => ({ teile: v.teile })), hinweise: v.hinweise.liste };
      }
      setLaeuft('Der Server speichert und prüft alles nach …');
      const r = await auftragSenden<Antwort>(o.auftrag, 120000);
      setBericht(o.hinweise); setOffen(null); setAlt(null); setFertig(r); void auffrischen();
    } catch (e) {
      if (e instanceof KeineVerbindung && o) { setOffen(o); setFehler('Keine Antwort vom Server. Es ist noch nicht sicher, ob die Daten übernommen sind. Tippt bitte auf „Noch einmal versuchen“, das schadet nicht.'); }
      else if (e instanceof KeineVerbindung) setFehler('Die Verbindung zum Server ist abgebrochen. Es wurde nichts geändert. Prüft das Internet und versucht es noch einmal.');
      else { setOffen(null); setFehler(e instanceof ServerAbsage ? e.message : 'Dabei ging etwas schief. Es wurde nichts geändert.'); if (e instanceof ServerAbsage) setAbweichungen(Array.isArray(e.mehr.abweichungen) ? e.mehr.abweichungen : []); else console.warn(e); }
    }
    setLaeuft('');
  };

  const seite = { ...rahmen, titel: 'Daten einlesen', text: 'Aus der bisherigen App: Boxen, Gegenstände, Etiketten, Regale, Ausleihen und Fotos.' };
  const meldung = <>{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}{laeuft && <Hinweis>{laeuft} Lasst diese Seite bitte offen.</Hinweis>}</>;
  if (!sitzung.schluessel) return <VerwaltungsSeite {...seite}><Hinweis art="gefahr">Diesem Zugang fehlt der Schlüssel für Namen. Meldet euch bitte mit dem Zugang der Leitung an.</Hinweis></VerwaltungsSeite>;

  if (fertig) return (
    <VerwaltungsSeite {...seite}>
      <Hinweis art="gut"><b>Alles ist übernommen.</b> {zahl(fertig.anzahl.boxen!, 'Box', 'Boxen')}, {zahl(fertig.anzahl.gegenstaende!, 'Gegenstand', 'Gegenstände')} und {zahl(fertig.anzahl.vorgaenge!, 'Vorgang', 'Vorgänge')} sind da. Jeder Barcode, jeder Platz und jeder Bestand wurde nachgeprüft und stimmt mit der Sicherung überein.</Hinweis>
      <Karte><h2>{bericht.length ? 'Schaut euch das bitte noch an' : 'Bericht'}</h2><Bericht liste={bericht} /></Karte>
      <div class="reihe"><Knopf onClick={vonVorn}>Andere Datei einlesen</Knopf><Knopf art="tat" onClick={ansehen}>Gegenstände ansehen</Knopf></div>
    </VerwaltungsSeite>
  );
  if (alt) {
    const i = inhalt(alt);
    return (
      <VerwaltungsSeite {...seite} fenster={frage && <Rueckfrage titel="Alle Daten ersetzen?" text="Alles, was jetzt in dieser App steht, wird durch die Sicherung ersetzt. Der Server legt vorher eine Kopie an. Die bisherige App und eure Datei bleiben, wie sie sind." ok="Daten ersetzen" gefahr zu={() => setFrage(false)} ja={uebernehmen} />}>
        {meldung}
        <div class="spalten">
          <Karte><h2>Das ist in der Sicherung</h2><Steckbrief zeilen={[
            ['Stand', i.stand ? `${new Date(i.stand).toLocaleString('de-DE', { dateStyle: 'long', timeStyle: 'short' })} Uhr` : 'unbekannt'],
            ['Boxen', i.boxen], ['Gegenstände', `${i.gegenstaende} (${zahl(i.stueck, 'Stück', 'Stück')})`], ['Packlisten', i.packlisten],
            ['Regale', `${i.regale.length} mit ${zahl(alt.lager.regale.reduce((n, r) => n + r.ebenen, 0), 'Ebene', 'Ebenen')}`], ['Sonstige Orte', i.orte.length], ['Räume im Plan', i.raeume],
            ['Ausleihen', `${i.ausleihen}, davon ${i.offen} noch offen`], ['Rückgaben', i.rueckgaben], ['Vormerkungen', i.vormerkungen],
            ['Fotos', `${i.fotos}, dazu ${zahl(i.unterschriften, 'Unterschrift', 'Unterschriften')}`], ['Außerdem', [zahl(i.anleitungen, 'Anleitung', 'Anleitungen'), zahl(i.mittelgeber, 'Mittelgeber', 'Mittelgeber'), zahl(i.inventuren, 'Inventur', 'Inventuren'), zahl(i.wuensche, 'Wunsch', 'Wünsche')].join(', ')],
          ]} /></Karte>
          <Karte><h2>{abweichungen.length ? 'Das passte nicht zusammen' : 'Das ist aufgefallen'}</h2>{abweichungen.length ? <div class="liste">{abweichungen.map((x) => <Zeile key={x} symbol="info" titel={x} />)}</div> : <Bericht liste={bericht} />}</Karte>
        </div>
        <div class="reihe"><Knopf aus={!!laeuft || !!offen} onClick={vonVorn}>Andere Datei wählen</Knopf>{offen ? <Knopf art="tat" aus={!!laeuft} onClick={uebernehmen}>Noch einmal versuchen</Knopf> : <Knopf art="gefahr" aus={!!laeuft} onClick={() => setFrage(true)}>Daten ersetzen</Knopf>}</div>
      </VerwaltungsSeite>
    );
  }
  return (
    <VerwaltungsSeite {...seite}>
      {meldung}
      <Karte>
        <DateiFeld name="Welche Sicherung?" endungen=".json,application/json" setzen={(f) => { setDatei(f); setMitPapier(false); setFehler(''); }} hilfe="Die Sicherungsdatei der bisherigen App oder eine Notfall-Kopie, beides endet auf „.json“." />
        {mitPapier && <Feld name="Wiederherstellungsschlüssel" wert={papier} setzen={(t) => { setPapier(t); setFehler(''); }} hilfe="Die 32 Zeichen vom ausgedruckten Blatt der bisherigen App. Der Schlüssel bleibt auf diesem Gerät." />}
        <div class="reihe"><Knopf art="tat" aus={!datei || !!laeuft || (mitPapier && !papier.trim())} onClick={oeffnen}>Datei ansehen</Knopf></div>
      </Karte>
      <Hinweis>Beim Ansehen wird noch nichts geändert. Namen, Unterschriften und Notizen verschlüsselt dieses Gerät, bevor etwas zum Server geht.</Hinweis>
    </VerwaltungsSeite>
  );
}
