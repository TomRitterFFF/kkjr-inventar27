/* Startseite der Verwaltung: Was ist zu tun? */
import { useState } from 'preact/hooks';
import { BEREICH, senden, ueben } from '../abgleich/server.ts';
import { allesNachladen } from '../abgleich/verwaltung.ts';
import { Hinweis, Karte, Knopf, Leer, Rueckfrage, Zahl, Zeile } from '../bausteine/index.tsx';
import { anzahlVon } from '../abgleich/druckauftraege.ts';
import { kurz, tag } from '../kiosk/gemeinsam.tsx';
import { dosenKurz, istDose, zusammen } from '../kern/farben.ts';
import { bereichName } from './Inventur.tsx';
import { bindungEndet, datum, faelligBis, mehrzahl, nachkaufen, ohnePlatz, pruefungen, terminText, unvollstaendig, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

export const KOPIE_TAGE = 3;
/** Älter als drei Tage: Das Tablet macht gerade keine Kopien */
export const kopieAlt = (kopie: string | null) => !kopie || kopie.slice(0, 10) < tag(-KOPIE_TAGE);
export function Uebersicht({ r }: { r: Rahmen }) {
  const { v } = r; const tun = useTun(r.sitzung); const [leeren, setLeeren] = useState(false); const heute = tag(0);
  const ueberfaellig = v.ausleihen.filter((a) => a.rueckgabe_geplant && a.rueckgabe_geplant < heute); const termine = pruefungen(v).filter(({ p }) => p.faellig! <= faelligBis);
  const wuensche = v.wuensche.filter((w) => !['erledigt', 'abgelehnt', 'geplant'].includes(w.status ?? '')); const defekt = v.gegenstaende.filter((g) => g.status === 'defekt'); const luecken = v.boxen.filter((b) => unvollstaendig(b, v.gegenstaende.filter((g) => g.box === b.id))); const zaehlung = v.inventuren.find((x) => x.status === 'laeuft'); const bindung = v.mittelgeber.filter((m) => bindungEndet(m, 60));
  const wenig = nachkaufen(v); const leereDosen = zusammen(wenig.filter(istDose));
  const bald = v.vormerkungen.filter((x) => x.bis >= heute && x.von <= tag(3)); const lose = ohnePlatz(v); const ohneOrt = lose.boxen.length + lose.dinge.length;
  const neu = async () => { setLeeren(false); await tun.los(async () => { await senden('probe', { umfang: 'klein' }); await allesNachladen(); return 'Die Übungsdaten sind neu angelegt.'; }); };
  const zeile = (key: string, symbol: 'uhr' | 'werkzeug' | 'info' | 'teil' | 'kalender' | 'herz' | 'etikett', titel: string, text: string, zu: () => void) => <Zeile key={key} symbol={symbol === 'uhr' ? 'kalender' : symbol === 'herz' ? 'info' : symbol} titel={titel} text={text} onClick={zu} />;
  const punkte = [
    ...ueberfaellig.slice(0, 5).map((a) => zeile(`a${a.id}`, 'uhr', `Seit ${kurz(a.rueckgabe_geplant!)} überfällig`, a.positionen.filter((p) => p.menge > p.menge_zurueck).map((p) => p.name).join(', '), () => r.wahl('verleih', { art: 'reiter', id: 'Ausgeliehen' }))),
    ...(v.meldungen.length ? [zeile('m', 'werkzeug', mehrzahl(v.meldungen.length, 'Meldung bei einer Rückgabe', 'Meldungen bei Rückgaben'), 'Ansehen, reparieren und abhaken', () => r.wahl('meldungen', { art: 'reiter', id: 'Schäden' }))] : []),
    ...(zaehlung ? [zeile('i', 'info', 'Eine Inventur läuft noch', `${bereichName(r, zaehlung.bereich)}, begonnen am ${datum(zaehlung.start)}. Weiterzählen oder abschließen`, () => r.wahl('inventur'))] : []),
    ...(v.lage.klaerungen.length ? [zeile('k', 'info', mehrzahl(v.lage.klaerungen.length, 'Buchung ist zu klären', 'Buchungen sind zu klären'), 'Nach einem Internet-Ausfall passte etwas nicht zusammen', () => r.wahl('meldungen', { art: 'reiter', id: 'Zu klären' }))] : []),
    ...termine.slice(0, 5).map(({ art, id, name, p }) => zeile(`p${p.id}${id}`, 'kalender', `${name}: ${p.bezeichnung}`, `${terminText(p)}${p.sperren && p.faellig! < heute ? ' · bis dahin nicht ausleihbar' : ''}`, () => r.wahl(art === 'box' ? 'boxen' : 'gegenstaende', { art, id }))),
    ...(defekt.length ? [zeile('def', 'werkzeug', `${mehrzahl(defekt.length, 'Gegenstand ist', 'Gegenstände sind')} defekt`, `${defekt.slice(0, 3).map((g) => g.name).join(', ')}${defekt.length > 3 ? ' und mehr' : ''}`, () => r.wahl('gegenstaende', { art: 'reiter', id: 'defekt' }))] : []),
    ...(luecken.length ? [zeile('box', 'info', `${mehrzahl(luecken.length, 'Box ist', 'Boxen sind')} nicht vollständig`, `${luecken.slice(0, 3).map((b) => b.name).join(', ')}${luecken.length > 3 ? ' und mehr' : ''}. Etwas darin ist defekt oder aufgebraucht`, () => r.wahl('boxen', { art: 'reiter', id: 'unvollstaendig' }))] : []),
    ...(leereDosen.length > 1 ? [zeile('d', 'teil', `${leereDosen.length} Farben Spraydosen gehen zur Neige`, `${leereDosen.slice(0, 3).map((l) => dosenKurz(l[0]!)).join(', ')}${leereDosen.length > 3 ? ' und mehr' : ''}. Zur Nachkaufliste`, () => r.wahl('auswertung', { art: 'reiter', id: 'Nachkaufen' }))] : []),
    ...wenig.filter((g) => leereDosen.length < 2 || !istDose(g)).slice(0, 5).map((g) => zeile(`w${g.id}`, 'teil', `${g.name} geht zur Neige`, `Noch ${g.gesamtzahl}, mindestens ${g.mehr.mindestbestand} sollten es sein`, () => r.wahl('gegenstaende', { art: 'gegenstand', id: g.id }))),
    ...bald.slice(0, 3).map((x) => zeile(`v${x.id}`, 'kalender', `Vorgemerkt ab ${kurz(x.von)}`, x.positionen.map((p) => `${p.menge} × ${p.artikel_name}`).join(', '), () => r.wahl('verleih', { art: 'reiter', id: 'Vormerkungen' }))),
    ...bindung.map((m) => zeile(`z${m.id}`, 'kalender', `Zweckbindung endet am ${datum(m.zweckbindung_bis)}`, `${[m.name, m.jahr].filter(Boolean).join(', ')}. Bis dahin darf davon nichts weggegeben werden`, () => r.wahl('auswertung', { art: 'reiter', id: 'Mittelgeber' }))),
    ...(wuensche.length ? [zeile('wu', 'herz', mehrzahl(wuensche.length, 'offener Wunsch', 'offene Wünsche'), 'Was sich Jugendliche wünschen', () => r.wahl('meldungen', { art: 'reiter', id: 'Wünsche' }))] : []),
    ...(r.amTablet && v.lage.druckauftraege.length ? [zeile('dr', 'etikett', `Vom Laptop: ${mehrzahl(anzahlVon(v.lage.druckauftraege), 'Etikett wartet', 'Etiketten warten')}`, 'Drucker einschalten und drucken', () => r.wahl('etiketten'))] : []),
    ...(ohneOrt ? [zeile('o', 'info', `${mehrzahl(ohneOrt, 'Teil hat', 'Teile haben')} noch keinen Platz`, 'So findet sie niemand. Scannt sie einfach an ihren Platz', () => r.wahl('lager', { art: 'reiter', id: 'Umräumen' }))] : []),
  ];
  const leer = !v.gegenstaende.length && !v.boxen.length;
  return <VSeite r={r} tun={tun} titel="Übersicht" text={BEREICH === 'probe' ? 'Zum Üben: Hier könnt ihr alles ausprobieren.' : 'Was gerade ansteht.'} oben={BEREICH === 'probe' ? !r.amTablet && <Knopf onClick={() => setLeeren(true)}>Übungsdaten neu anlegen</Knopf> : <Knopf onClick={() => ueben(true)}>Üben</Knopf>}
    fenster={leeren && <Rueckfrage titel="Übungsdaten neu anlegen?" text="Alles, was beim Üben eingetragen oder eingelesen wurde, wird durch die Beispiele ersetzt. Echte Daten sind davon nicht betroffen." ok="Übungsdaten ersetzen" gefahr zu={() => setLeeren(false)} ja={neu} />}>
    {v.da && !leer && (kopieAlt(v.sicherung.kopie) ? <Hinweis art={v.sicherung.kopie ? 'gefahr' : 'achtung'}>{v.sicherung.kopie ? `Die letzte Kopie auf dem Tablet ist vom ${datum(v.sicherung.kopie)}. Schaut bitte nach, ob es an ist und Internet hat.` : 'Auf dem Tablet liegt noch keine Kopie der Daten. Sie entsteht von selbst, sobald ein Tablet angemeldet ist.'}</Hinweis> : null)}
    {leer ? <Leer symbol="teil" titel={v.lage.verbindung === 'laedt' ? 'Einen Moment …' : 'Noch keine Gegenstände'}><p>Legt unter „Gegenstände“ den ersten an oder startet mit den Übungsdaten.</p></Leer> : <>
      <div class="zahlen"><Zahl zahl={v.ausleihen.length} text="offene Ausleihen" onClick={() => r.wahl('verleih')} /><Zahl zahl={ueberfaellig.length} text="davon überfällig" art={ueberfaellig.length ? 'gefahr' : undefined} onClick={() => r.wahl('verleih', { art: 'reiter', id: 'überfällig' })} /><Zahl zahl={v.meldungen.length} text="offene Schäden" art={v.meldungen.length ? 'achtung' : undefined} onClick={() => r.wahl('meldungen')} /><Zahl zahl={v.gegenstaende.length} text={`Gegenstände in ${mehrzahl(v.boxen.length, 'Box', 'Boxen')} und Regalen`} onClick={() => r.wahl('gegenstaende')} /></div>
      <Karte><h2>Was ist zu tun?</h2><div class="liste">{punkte.length ? punkte : <p class="leise">Gerade nichts. Alles in Ordnung.</p>}</div></Karte></>}
  </VSeite>;
}
