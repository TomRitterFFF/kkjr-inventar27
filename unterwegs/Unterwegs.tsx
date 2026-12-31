/* Für alle mit dem Link: Katalog, reservieren, eigene Reservierung. Zuerst fürs Handy gedacht */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { eigene, useKatalog } from '../abgleich/unterwegs.ts';
import { codeMerken } from '../abgleich/unterwegs.ts';
import { BEREICH } from '../abgleich/server.ts';
import { Fenster, Hinweis, Knopf, Leer, Seite, Zeile } from '../bausteine/index.tsx';
import { THEMA } from '../bausteine/themen.ts';
import { kurz, uhr } from '../kiosk/gemeinsam.tsx';
import { Reservieren, type Wahl } from './Reservieren.tsx';
import { Reservierungsseite } from './Reservierung.tsx';
import { Stoebern } from './Stoebern.tsx';

export const vonAussen = (weg: string) => /^#\/(katalog|reservierung)(\/|$)/.test(weg);
export const zeitraum = (von: string, bis: string) => (von === bis ? kurz(von) : `${kurz(von)} bis ${kurz(bis)}`);

export function Unterwegs({ weg }: { weg: string }) {
  const [, art, teil = ''] = weg.split('/');
  // Der Link vom Team bringt den Gruppen-Code mit. Er wird gemerkt und verschwindet gleich aus der Adresse
  useEffect(() => { if (art === 'katalog' && teil) { codeMerken(decodeURIComponent(teil).slice(0, 40)); history.replaceState(null, '', '#/katalog'); } }, [weg]);
  return art === 'reservierung' ? <Reservierungsseite key={teil} zeichen={teil} /> : <Katalogseite />;
}

function Katalogseite() {
  const k = useKatalog(); const [wahl, setWahl] = useState<Wahl>({}); const [reservieren, setReservieren] = useState(false); const [fenster, setFenster] = useState<'schutz' | 'meine' | null>(null); const meine = eigene();
  if (!k.katalog) return <Seite hilfe={null} bereich="stoebern">{k.lage === 'laedt' ? <p class="leise">Einen Moment …</p>
    : k.lage === 'zu' ? <Leer symbol="buch" titel="Der Katalog ist gerade geschlossen"><p>Schau später noch einmal vorbei oder frag das Team.</p></Leer>
      : <Leer symbol="info" titel="Der Katalog ist nicht erreichbar"><p>Prüf bitte dein Internet und versuch es dann noch einmal.</p><Knopf art="tat" onClick={() => void k.nachladen()}>Noch einmal versuchen</Knopf></Leer>}</Seite>;
  const hinweis: ComponentChildren = k.lage === 'weg' ? <Hinweis art="achtung"><b>Gerade kein Internet.</b> Stand von {uhr(k.zuletzt!)}.</Hinweis> : BEREICH === 'probe' ? <Hinweis>Nur zum Üben: Was du hier reservierst, zählt noch nicht.</Hinweis> : null;
  const fertig = () => { setWahl({}); setReservieren(false); void k.nachladen(); };
  if (reservieren) return <Reservieren katalog={k.katalog} wahl={wahl} setWahl={setWahl} zurueck={() => setReservieren(false)} fertig={fertig} nachladen={k.nachladen} />;
  return <>
    <Stoebern katalog={k.katalog} zuletzt={k.zuletzt!} wahl={wahl} setWahl={setWahl} hinweis={hinweis} weiter={() => setReservieren(true)} datenschutz={() => setFenster('schutz')} meine={meine.length ? () => setFenster('meine') : undefined} />
    {fenster === 'schutz' && <div class="ueber"><Datenschutz kontakt={k.katalog.kontakt} zu={() => setFenster(null)} /></div>}
    {fenster === 'meine' && <div class="ueber"><Fenster titel="Deine Reservierungen" fuss={<Knopf onClick={() => setFenster(null)}>Schließen</Knopf>}><div class="felder"><p class="leise">Gemerkt auf diesem Gerät. Tippe auf eine, um sie anzusehen oder abzusagen.</p>{[...meine].sort((a, b) => a.von.localeCompare(b.von)).map((e) => <Zeile key={e.zeichen} symbol="kalender" titel={zeitraum(e.von, e.bis)} onClick={() => { location.hash = `#/reservierung/${e.zeichen}`; }} />)}</div></Fenster></div>}
  </>;
}

/** Sagt genau das, was die App tut. Ändert sich daran etwas, gehört es auch hierher */
export const Datenschutz = ({ kontakt, zu }: { kontakt: string; zu: () => void }) => <Fenster titel="Datenschutz" fuss={<Knopf onClick={zu}>Schließen</Knopf>}><div class="felder">
  <p><b>Nur ansehen:</b> Dafür brauchst du keinen Namen und keine Anmeldung. Es gibt keine Werbung und keine Zählung von Besuchen.</p>
  <p><b>Reservieren:</b> Wir speichern, was du für wann reservierst, mit welchem Gruppen-Code und den Namen, den du angibst. Dein Gerät verschlüsselt den Namen. Lesen kann ihn nur das Team.</p>
  <p><b>Wie lange?</b> 30 Tage nach dem letzten Tag wird deine Reservierung samt Namen gelöscht. In Sicherungskopien kann sie etwas länger stehen.</p>
  <p><b>Auf deinem Gerät:</b> Der Browser merkt sich den Gruppen-Code und die Links zu deinen Reservierungen, nicht deinen Namen.</p>
  <p><b>Technik:</b> Programm und Daten liegen bei zwei Anbietern, bei GitHub und auf unserem Webspace. Beide sehen beim Aufruf deine Internet-Adresse, so wie bei jeder Internetseite. Gegen Missbrauch zählt unser Server für kurze Zeit die Reservierungen je Anschluss.</p>
  <p><b>Verantwortlich:</b> {THEMA.organisation}.{kontakt && ` ${kontakt}`}</p>
</div></Fenster>;
