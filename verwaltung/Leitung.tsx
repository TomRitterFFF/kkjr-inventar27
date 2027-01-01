/* Nur für die Leitung: Geräte und Zugänge */
import { useEffect, useState } from 'preact/hooks';
import type { Rolle, Sitzung } from '../abgleich/ablage.ts';
import { lesen, senden, zugangSpeichern } from '../abgleich/server.ts';
import { Detail, Chip, Feld, Fenster, Hinweis, Karte, Kennzeichen, Knopf, Rueckfrage, Steckbrief, VerwaltungsSeite, Zeile, type MenuePunkt } from '../bausteine/index.tsx';
import { QrCode } from '../bausteine/QrCode.tsx';
import { ZIEL_TAGE } from '../geraet/dauerlauf.ts';
import type { Bericht } from '../geraet/laufen.ts';
import { TEIL_NAMEN, TEILE, type Teil } from '../geraet/merken.ts';
import { MIN_PASSWORT } from '../start/Einrichten.tsx';
import { SchluesselWechsel } from './Schluessel.tsx';

const ROLLEN: Record<Rolle, string> = { leitung: 'Leitung', team: 'Team', tablet: 'Tablet' };
interface Seitenrahmen { punkte: MenuePunkt[]; aktiv: string; wahl: (id: string) => void }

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
export function Geraete({ rahmen }: { rahmen: Seitenrahmen }) {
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
      fenster={frage && g && <Rueckfrage titel={`„${g.name}“ sperren?`} text="Das Gerät kann danach nichts mehr lesen oder buchen. Gut, wenn es weg oder gestohlen ist. Mit Benutzername und Passwort lässt es sich neu anmelden. Wurde es gestohlen, wechselt danach unter „Zugänge“ auch den Schlüssel." ok="Gerät sperren" zu={() => setFrage(false)} ja={sperren} />}>
      {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
      {d && <Hinweis art={d.sicherung ? 'gut' : 'achtung'}>{d.sicherung ? `Letzter Tagesstand auf dem Server: ${new Date(d.sicherung.replace(' ', 'T')).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })} Uhr.` : 'Es gibt noch keinen Tagesstand. Er entsteht mit der ersten Buchung.'}</Hinweis>}
      <div class="spalten"><div class="liste">{d?.geraete.map((x) => <Zeile key={x.id} symbol="geraet" titel={x.ich ? `${x.name} (dieses Gerät)` : x.name} text={`${ROLLEN[x.rolle]} · ${vor(x.gesehen, d.zeit)}`} rechts={kennz(x)} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} />)}</div>
        {g && d ? <Detail zu={() => setWahl(null)}><h2>{g.name}</h2><Steckbrief zeilen={[['Zugang', g.konto], ['Zuletzt', vor(g.gesehen, d.zeit)], ['Version', g.version || 'unbekannt'], ['Freier Speicher', g.lage.speicherFrei ? `${(g.lage.speicherFrei / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} GB` : 'unbekannt'], ['Wartet noch', g.lage.wartend ? `${g.lage.wartend} Buchungen` : 'nichts'], ...probeZeilen(g.lage.probe)]} />
          {!g.ich && g.zustand === 'frei' && <div class="reihe unten"><Knopf dehnen onClick={() => setFrage(true)}>Gerät sperren</Knopf></div>}</Detail> : <section class="karte nur-breit"><p class="leise">Tippt in der Liste auf ein Gerät.</p></section>}</div>
    </VerwaltungsSeite>
  );
}

interface Konto { name: string; rolle: Rolle; liestNamen: boolean; wartet: boolean }
export function Zugaenge({ rahmen, sitzung }: { rahmen: Seitenrahmen; sitzung: Sitzung }) {
  const ich = sitzung.konto; const [wechsel, setWechsel] = useState(false);
  const adresse = `${location.host}${location.pathname}`.replace(/\/(index\.html)?$/, '');
  const [konten, setKonten] = useState<Konto[]>([]);
  const [offen, setOffen] = useState<Konto | 'neu' | null>(null);
  const [fehler, setFehler] = useState('');
  const laden = () => lesen<{ konten: Konto[] }>('konten').then((x) => setKonten(x.konten), (e: Error) => setFehler(e.message));
  useEffect(() => { void laden(); }, []);
  const warten = konten.filter((k) => k.wartet).map((k) => `„${k.name}“`);
  if (wechsel) return <SchluesselWechsel sitzung={sitzung} zu={() => setWechsel(false)} />;
  return (
    <VerwaltungsSeite {...rahmen} titel="Zugänge" text="Wer sich anmelden darf. Ein Zugang für alle Tablets reicht." oben={<><Knopf aus={!sitzung.schluessel} onClick={() => setWechsel(true)}>Schlüssel wechseln</Knopf><Knopf art="tat" onClick={() => setOffen('neu')}>Neuer Zugang</Knopf></>} fenster={offen && <ZugangFenster k={offen === 'neu' ? null : offen} ich={ich} zu={() => { setOffen(null); void laden(); }} />}>
      {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
      {!!warten.length && <Hinweis art="achtung">Der Schlüssel wurde gewechselt. {warten.join(' und ')} {warten.length === 1 ? 'braucht' : 'brauchen'} ein neues Passwort, vorher geht das Anmelden nicht.</Hinweis>}
      <div class="spalten"><div class="liste">{konten.map((k) => <Zeile key={k.name} symbol="person" titel={k.name} text={ROLLEN[k.rolle]} rechts={<><Kennzeichen art={k.wartet ? 'achtung' : undefined}>{k.wartet ? 'braucht neues Passwort' : k.liestNamen ? 'sieht Namen' : 'sieht keine Namen'}</Kennzeichen><Knopf onClick={() => setOffen(k)}>Passwort ändern</Knopf></>} />)}</div>
        <Karte><h2>So kommt ihr am Laptop oder Handy hinein</h2><div class="liste"><ol class="absatz"><li>Öffnet im Browser die Adresse <b>{adresse}</b> oder fotografiert den Code ab.</li><li>Meldet euch mit einem Team-Zugang an, nicht mit der PIN vom Tablet.</li><li>Am Handy: Wählt im Menü des Browsers „Zum Startbildschirm“. Dann öffnet es sich wie eine App.</li></ol><QrCode text={`https://${adresse}`} name="Adresse zum Abfotografieren" /><p class="leise">Ein Handy ist weg? Sperrt es sofort unter „Geräte“ und wechselt dann hier den Schlüssel.</p></div></Karte></div>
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
