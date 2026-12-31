/* Tagesstände, Kopie auf dem Tablet, eigene Datei */
import { useEffect, useState } from 'preact/hooks';
import { kopieDatei } from '../abgleich/kopie.ts';
import { lesen } from '../abgleich/server.ts';
import { nachverschliessen } from '../abgleich/schluesselwechsel.ts';
import { allesNachladen } from '../abgleich/verwaltung.ts';
import { dateiname, speichern } from '../bausteine/drucken.ts';
import { Hinweis, Karte, Knopf, Rueckfrage, Steckbrief, Zeile } from '../bausteine/index.tsx';
import { datum, mehrzahl, useTun, VSeite, zeitpunkt, type Rahmen } from './gemeinsam.tsx';
import { kopieAlt } from './Uebersicht.tsx';

interface Stand { zeit: string; boxen: number; gegenstaende: number; ausgeliehen: number }
export function Sicherungen({ r }: { r: Rahmen }) {
  const { v } = r; const tun = useTun(r.sitzung); const [staende, setStaende] = useState<Stand[] | null>(null); const [frage, setFrage] = useState<Stand | null>(null); const [sagt, setSagt] = useState(''); const [fremd, setFremd] = useState(0);
  const laden = () => lesen<{ staende: Stand[]; fremd: number }>('staende').then((x) => { setStaende(x.staende); setFremd(x.fremd); return x.fremd; }, (e: Error) => tun.setFehler(e.message)); useEffect(() => { void laden(); }, []);
  const datei = () => tun.los(async () => { try { speichern(dateiname('Verleih-Sicherung', 'json'), await kopieDatei(r.sitzung.schluessel!, false, setSagt)); return 'Die Datei liegt jetzt bei den Downloads. Legt sie an einen sicheren Ort außerhalb dieses Geräts.'; } finally { setSagt(''); } });
  /** Der Tagesstand ist älter als der letzte Schlüsselwechsel: Seine Namen sind noch mit dem früheren Schlüssel verschlossen */
  const lesbarMachen = async () => { if (r.sitzung.schluessel) await nachverschliessen(r.sitzung.schluessel); await laden(); await allesNachladen(); };
  const zurueck = () => { const s = frage!; setFrage(null); void tun.los(async () => { await tun.senden('POST zurueckholen', { stand: s.zeit }); if (await laden()) await lesbarMachen(); return `Es gilt wieder der Stand vom ${zeitpunkt(s.zeit)}`; }); };
  return <VSeite r={r} tun={tun} titel="Sicherung" text="Eure Daten liegen mehrfach: auf dem Server, als Tagesstand und als Kopie auf dem Tablet." fenster={frage && <Rueckfrage titel="Diesen Tagesstand zurückholen?" text={`Alles, was seit dem ${zeitpunkt(frage.zeit)} eingetragen oder ausgeliehen wurde, wird ersetzt. Der Server legt vorher eine Kopie vom jetzigen Stand an.`} ok="Daten ersetzen" gefahr zu={() => setFrage(null)} ja={zurueck} />}>
    {sagt && <Hinweis>{sagt}</Hinweis>}{!!fremd && !tun.laeuft && <Hinweis art="achtung" rechts={<Knopf onClick={() => void tun.los(async () => { await lesbarMachen(); return 'Die Namen sind neu verschlüsselt.'; })}>Lesbar machen</Knopf>}>{mehrzahl(fremd, 'Angabe ist', 'Angaben sind')} noch mit einem früheren Schlüssel verschlossen.</Hinweis>}
    <div class="spalten"><Karte><h2>Tagesstände auf dem Server</h2><div class="liste">{staende?.map((s) => <Zeile key={s.zeit} symbol="runter" titel={zeitpunkt(s.zeit)} text={`${mehrzahl(s.boxen, 'Box', 'Boxen')}, ${mehrzahl(s.gegenstaende, 'Gegenstand', 'Gegenstände')}, ${mehrzahl(s.ausgeliehen, 'offene Ausleihe', 'offene Ausleihen')}`} rechts={<Knopf aus={tun.laeuft} onClick={() => setFrage(s)}>Zurückholen</Knopf>} />)}{staende && !staende.length && <p class="leise">Der erste entsteht mit der nächsten Änderung.</p>}</div></Karte>
      <Karte><h2>Kopie außerhalb des Servers</h2><Steckbrief zeilen={[['Auf dem Tablet', v.sicherung.kopie ? `vom ${datum(v.sicherung.kopie)}` : 'noch keine']]} />{v.da && <Hinweis art={!kopieAlt(v.sicherung.kopie) ? 'gut' : v.sicherung.kopie ? 'gefahr' : 'achtung'}>{!kopieAlt(v.sicherung.kopie) ? 'Das Tablet macht jeden Tag eine Kopie und prüft, ob sie lesbar ist.' : v.sicherung.kopie ? 'Das Tablet macht gerade keine Kopien. Ist es an, und hat es Internet?' : 'Sobald ein Tablet angemeldet ist, macht es jeden Tag eine Kopie.'}</Hinweis>}
        <p>Eine Datei mit allen Daten und Fotos könnt ihr auch selbst speichern, zum Beispiel auf einen USB-Stick. Namen sind darin verschlüsselt. Auf einem neuen Server braucht ihr dafür den Wiederherstellungsschlüssel vom Papier.</p>
        <div class="reihe unten"><Knopf dehnen aus={!r.sitzung.schluessel || tun.laeuft} onClick={datei}>Datei speichern</Knopf><Knopf dehnen onClick={() => r.wahl('einlesen')}>Datei einlesen</Knopf></div></Karte></div>
  </VSeite>;
}
