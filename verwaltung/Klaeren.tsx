/* Was nach einem Ausfall nicht zusammenpasst. Das Tablet hat trotzdem gebucht, denn was jemand mitgenommen hat, geht vor */
import { useState } from 'preact/hooks';
import { auffrischen, useBestand, type Klaerung } from '../abgleich/bestand.ts';
import { auftragBauen, auftragSenden } from '../abgleich/server.ts';
import { Hinweis, Knopf, Leer, VerwaltungsSeite, Zeile, type MenuePunkt } from '../bausteine/index.tsx';

const SAETZE: Record<string, (n: string, m: number) => string> = {
  nicht_frei: (n, m) => `${n}: ${m} Stück mehr ausgeliehen, als laut Liste da waren. Zählt bitte nach.`,
  nicht_ausleihbar: (n) => `${n}: ausgeliehen, obwohl defekt gemeldet oder die Prüfung überfällig ist.`,
  gibt_es_nicht: (n, m) => `${n}: ${m} Stück gebucht, aber das steht nicht mehr in der Liste.`,
  schon_zurueck: (n, m) => `${n}: ${m} Stück waren schon zurückgegeben.`,
};
export function Klaeren({ rahmen }: { rahmen: { punkte: MenuePunkt[]; aktiv: string; wahl: (id: string) => void } }) {
  const { klaerungen } = useBestand(); const [fehler, setFehler] = useState(''); const [laeuft, setLaeuft] = useState(false);
  const erledigt = async (k: Klaerung) => { setLaeuft(true); setFehler(''); try { await auftragSenden(await auftragBauen(`POST geklaert/${k.id}`, () => ({}))); await auffrischen(); } catch (e) { setFehler((e as Error).message); } setLaeuft(false); };
  return <VerwaltungsSeite {...rahmen} titel="Zu klären" text="Beim Nachtragen nach einem Internet-Ausfall passte hier etwas nicht zusammen.">
    {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
    {klaerungen.length ? <div class="liste">{klaerungen.map((k) => <Zeile key={k.id} symbol={k.was === 'ausleihe' ? 'hoch' : 'runter'} titel={k.punkte.map((p) => (SAETZE[p.art] ?? ((n) => n))(p.name ?? 'Unbekannter Gegenstand', p.menge)).join(' ')} text={`${k.was === 'ausleihe' ? 'Ausleihe' : 'Rückgabe'} vom ${new Date(k.zeit.replace(' ', 'T')).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} Uhr`} rechts={<Knopf aus={laeuft} onClick={() => erledigt(k)}>Erledigt</Knopf>} />)}</div>
      : <Leer symbol="ok" titel="Alles geklärt"><p>Nach einem Ausfall steht hier, was ihr nachsehen solltet.</p></Leer>}
  </VerwaltungsSeite>;
}
