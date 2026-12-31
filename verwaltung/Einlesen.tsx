/* Übernahme aus der bisherigen App: Datei wählen, ansehen, was drin ist, ersetzen, Bericht. Gelesen und verschlüsselt wird nur auf diesem Gerät */
import { useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import { auffrischen } from '../abgleich/bestand.ts';
import { alteSchluessel } from '../abgleich/schluesselwechsel.ts';
import { auftragBauen, auftragSenden, hochladen, KeineVerbindung, ServerAbsage, type Auftrag } from '../abgleich/server.ts';
import { DateiFeld, Feld, Hinweis, Karte, Knopf, Rueckfrage, Steckbrief, VerwaltungsSeite, Zeile, type MenuePunkt } from '../bausteine/index.tsx';
import { DateiFehler, inhalt, sicherungLesen, type Alt, type Hinweise } from '../importieren/alt.ts';
import { anzahl, einlesenVorbereiten, KopieFehler, lesbar, zumOeffnen, type Kopie } from '../importieren/sicherung.ts';
import { vorbereiten } from '../importieren/uebernehmen.ts';
import { umwandeln } from '../importieren/umwandeln.ts';
import type { Schluessel } from '../kern/schluessel.ts';

type Liste = Hinweise['liste'];
interface Antwort { anzahl: Record<string, number>; geprueft: number }
const zahl = (n: number, eins: string, viele: string) => `${n.toLocaleString('de-DE')} ${n === 1 ? eins : viele}`;
const Bericht = ({ liste }: { liste: Liste }) => <div class="liste">{liste.map((x) => <Zeile key={x.text} symbol="info" titel={x.anzahl ? `${x.text} (${x.anzahl})` : x.text} text={x.beispiele.join(', ') + (x.anzahl > x.beispiele.length ? ' …' : '')} />)}{!liste.length && <p class="leise">Nichts aufgefallen.</p>}</div>;

export function Einlesen({ rahmen, sitzung, ansehen }: { rahmen: { punkte: MenuePunkt[]; aktiv: string; wahl: (id: string) => void }; sitzung: Sitzung; ansehen: () => void }) {
  const [datei, setDatei] = useState<File | null>(null);
  const [papier, setPapier] = useState('');
  const [mitPapier, setMitPapier] = useState(false);
  const [alt, setAlt] = useState<Alt | null>(null);
  const [kopie, setKopie] = useState<{ k: Kopie; schluessel: Schluessel | null } | null>(null); // Sicherung dieser App
  const [bericht, setBericht] = useState<Liste>([]);
  const [frage, setFrage] = useState(false);
  const [laeuft, setLaeuft] = useState('');
  const [fehler, setFehler] = useState('');
  const [abweichungen, setAbweichungen] = useState<string[]>([]);
  const [offen, setOffen] = useState<{ auftrag: Auftrag; hinweise: Liste } | null>(null); // gesendet, aber ohne Antwort
  const [fertig, setFertig] = useState<Antwort | null>(null);
  const vonVorn = () => { setDatei(null); setPapier(''); setMitPapier(false); setAlt(null); setKopie(null); setBericht([]); setFehler(''); setAbweichungen([]); setOffen(null); setFertig(null); };

  const oeffnen = async () => {
    setFehler(''); setLaeuft('Die Datei wird gelesen …');
    try {
      const text = await datei!.text();
      if (text.slice(0, 200).includes('"Verleih-Sicherung"')) { const k = lesbar(JSON.parse(text)); setKopie({ k, schluessel: await zumOeffnen(k, sitzung.schluessel!, papier, await alteSchluessel(sitzung.schluessel!).catch(() => undefined)) }); setPapier(''); setLaeuft(''); return; }
      const a = await sicherungLesen(text, papier);
      setBericht(umwandeln(a, new Map(a.fotos.map((f) => [f.name, '-']))).hinweise.liste); setAlt(a); setPapier('');
    } catch (e) { const eigener = e instanceof DateiFehler || e instanceof KopieFehler; if (eigener && e.brauchtSchluessel) setMitPapier(true); if (!eigener) console.warn(e); setFehler(eigener ? e.message : 'Diese Datei lässt sich nicht lesen. Nehmt bitte eine andere Sicherung.'); }
    setLaeuft('');
  };
  const uebernehmen = async () => {
    setFrage(false); setFehler(''); setAbweichungen([]); setLaeuft('Einen Moment …');
    let o = offen;
    try {
      if (!o) {
        const weg = {
          foto: async (b: Uint8Array) => { try { return (await hochladen<{ foto: string }>('fotos', b)).foto; } catch (e) { if (e instanceof ServerAbsage && ['foto', 'zu_gross'].includes(e.art)) return null; throw e; } },
          teil: async (nr: string, b: Uint8Array) => { await hochladen(`uebernahme/${nr}`, b); },
        };
        const v = kopie ? { teile: await einlesenVorbereiten(kopie.k, kopie.schluessel, sitzung.schluessel!.schloss, weg, setLaeuft), hinweise: { liste: [] as Liste } } : await vorbereiten(alt!, sitzung.schluessel!.schloss, weg, setLaeuft);
        o = { auftrag: await auftragBauen('POST uebernahme', () => ({ teile: v.teile })), hinweise: v.hinweise.liste };
      }
      setLaeuft('Der Server speichert und prüft alles nach …');
      const r = await auftragSenden<Antwort>(o.auftrag, 120000);
      setBericht(o.hinweise); setOffen(null); setAlt(null); setKopie(null); setFertig(r); void auffrischen();
    } catch (e) {
      if (e instanceof KeineVerbindung && o) { setOffen(o); setFehler('Keine Antwort vom Server. Es ist noch nicht sicher, ob die Daten übernommen sind. Tippt bitte auf „Noch einmal versuchen“, das schadet nicht.'); }
      else if (e instanceof KeineVerbindung) setFehler('Die Verbindung zum Server ist abgebrochen. Es wurde nichts geändert. Prüft das Internet und versucht es noch einmal.');
      else { setOffen(null); setFehler(e instanceof ServerAbsage || e instanceof KopieFehler ? e.message : 'Dabei ging etwas schief. Es wurde nichts geändert.'); if (e instanceof ServerAbsage) setAbweichungen(Array.isArray(e.mehr.abweichungen) ? e.mehr.abweichungen : []); else console.warn(e); }
    }
    setLaeuft('');
  };

  const seite = { ...rahmen, titel: 'Daten einlesen', text: 'Aus der bisherigen App oder aus einer Sicherung dieser App.' };
  const meldung = <>{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}{laeuft && <Hinweis>{laeuft} Lasst diese Seite bitte offen.</Hinweis>}</>;
  if (!sitzung.schluessel) return <VerwaltungsSeite {...seite}><Hinweis art="gefahr">Diesem Zugang fehlt der Schlüssel für Namen. Meldet euch bitte mit dem Zugang der Leitung an.</Hinweis></VerwaltungsSeite>;

  if (fertig) return (
    <VerwaltungsSeite {...seite}>
      <Hinweis art="gut"><b>Alles ist übernommen.</b> {zahl(fertig.anzahl.boxen!, 'Box', 'Boxen')}, {zahl(fertig.anzahl.gegenstaende!, 'Gegenstand', 'Gegenstände')} und {zahl(fertig.anzahl.vorgaenge!, 'Vorgang', 'Vorgänge')} sind da. Jeder Barcode, jeder Platz und jeder Bestand wurde nachgeprüft und stimmt mit der Sicherung überein.</Hinweis>
      <Karte><h2>{bericht.length ? 'Schaut euch das bitte noch an' : 'Bericht'}</h2><Bericht liste={bericht} /></Karte>
      <div class="reihe"><Knopf onClick={vonVorn}>Andere Datei einlesen</Knopf><Knopf art="tat" onClick={ansehen}>Gegenstände ansehen</Knopf></div>
    </VerwaltungsSeite>
  );
  const ersetzen = frage && <Rueckfrage titel="Alle Daten ersetzen?" text={`Alles, was jetzt in dieser App steht, wird durch die Sicherung ersetzt. Der Server legt vorher eine Kopie an. ${kopie ? 'Eure Datei bleibt, wie sie ist.' : 'Die bisherige App und eure Datei bleiben, wie sie sind.'}`} ok="Daten ersetzen" gefahr zu={() => setFrage(false)} ja={uebernehmen} />;
  const unten = <div class="reihe"><Knopf aus={!!laeuft || !!offen} onClick={vonVorn}>Andere Datei wählen</Knopf>{offen ? <Knopf art="tat" aus={!!laeuft} onClick={uebernehmen}>Noch einmal versuchen</Knopf> : <Knopf art="gefahr" aus={!!laeuft} onClick={() => setFrage(true)}>Daten ersetzen</Knopf>}</div>;
  if (kopie) {
    const n = anzahl(kopie.k);
    return <VerwaltungsSeite {...seite} fenster={ersetzen}>{meldung}<Karte><h2>Das ist in der Sicherung</h2><Steckbrief zeilen={[['Stand', `${new Date(kopie.k.zeit).toLocaleString('de-DE', { dateStyle: 'long', timeStyle: 'short' })} Uhr`], ['Bereich', kopie.k.bereich === 'probe' ? 'zum Üben' : 'echte Daten'], ['Boxen', n.boxen], ['Gegenstände', n.gegenstaende], ['Offene Ausleihen', n.ausgeliehen], ['Alle Vorgänge', n.vorgaenge], ['Fotos', n.fotos]]} />{abweichungen.map((x) => <Hinweis key={x} art="achtung">{x}</Hinweis>)}</Karte>{unten}</VerwaltungsSeite>;
  }
  if (alt) {
    const i = inhalt(alt);
    return (
      <VerwaltungsSeite {...seite} fenster={ersetzen}>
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
        {unten}
      </VerwaltungsSeite>
    );
  }
  return (
    <VerwaltungsSeite {...seite}>
      {meldung}
      <Karte>
        <DateiFeld name="Welche Sicherung?" endungen=".json,application/json" setzen={(f) => { setDatei(f); setMitPapier(false); setFehler(''); }} hilfe="Eine Sicherung dieser App, die der bisherigen App oder eine Notfall-Kopie. Alle enden auf „.json“." />
        {mitPapier && <Feld name="Wiederherstellungsschlüssel" wert={papier} setzen={(t) => { setPapier(t); setFehler(''); }} hilfe="Die 32 Zeichen vom ausgedruckten Blatt. Der Schlüssel bleibt auf diesem Gerät." />}
        <div class="reihe"><Knopf art="tat" aus={!datei || !!laeuft || (mitPapier && !papier.trim())} onClick={oeffnen}>Datei ansehen</Knopf></div>
      </Karte>
      <Hinweis>Beim Ansehen wird noch nichts geändert. Namen, Unterschriften und Notizen verschlüsselt dieses Gerät, bevor etwas zum Server geht.</Hinweis>
    </VerwaltungsSeite>
  );
}
