/* Anleitungen am Tablet: lesen, Schritt für Schritt, drucken, melden */
import { useState } from 'preact/hooks';
import type { Sitzung } from '../abgleich/ablage.ts';
import type { Anleitung, Lage } from '../abgleich/bestand.ts';
import { Anleitungsblatt, Anleitungskopf, Anleitungstext } from '../bausteine/Anleitungstext.tsx';
import { drucken } from '../bausteine/drucken.ts';
import { Bild, Fenster, Knopf } from '../bausteine/index.tsx';
import { seiten, zerlegen } from '../kern/anleitung.ts';
import { foto } from './gemeinsam.tsx';
import { AnleitungMelden } from './Wunsch.tsx';

export const anleitungenZu = (lage: Lage, dinge: Set<number>, boxen: Set<number>): Anleitung[] => lage.anleitungen.filter((a) => a.zu?.some((z) => (z.typ === 'artikel' ? dinge : boxen).has(z.id)));
/** Was vor dem Wegräumen kurz geprüft werden soll: die Punkte zum Abhaken aus den Anleitungen */
export const pruefpunkte = (l: Anleitung[]): string[] => [...new Set(l.flatMap((a) => zerlegen(a.text ?? '').flatMap((t) => (t.art === 'haken' ? t.punkte.map((p) => p.text.replaceAll('**', '')) : []))))].slice(0, 6);

/** Liefert die Anzeige einer Anleitung und dazu das Fenster, das sie gerade braucht. Es gehört ans Ende der Seite */
export function useAnleitungen({ lage, sitzung }: { lage: Lage; sitzung: Sitzung }) {
  const [schritte, setSchritte] = useState<Anleitung | null>(null); const [melden, setMelden] = useState<Anleitung | null>(null);
  const bild = (k: string) => foto(lage.bilder[`anbild:${k}`]); const anhaenge = (a: Anleitung) => Object.entries(lage.bilder).filter(([n]) => n.startsWith(`anleitung:${a.id}:`)).map(([, f]) => foto(f)!);
  const zu = (a: Anleitung) => (a.zu ?? []).map((z) => (z.typ === 'box' ? lage.boxen.get(z.id)?.name : lage.gegenstaende.find((g) => g.id === z.id)?.name)).filter((x): x is string => !!x);
  const zeigen = (a: Anleitung) => <div class="felder" key={a.id}><h3>{a.titel}</h3><Anleitungskopf stil={a.stil} />{anhaenge(a).map((f) => <div class="grossbild" key={f}><Bild symbol="info" foto={f} /></div>)}<Anleitungstext text={a.text ?? ''} bild={bild} farbe={a.stil?.farbe} />
    <div class="umbruch">{seiten(zerlegen(a.text ?? '')).length > 1 && <Knopf symbol="buch" name={`${a.titel}: Schritt für Schritt`} onClick={() => setSchritte(a)}>Schritt für Schritt</Knopf>}<Knopf symbol="druck" name={`${a.titel}: Anleitung drucken`} onClick={() => void drucken(<Anleitungsblatt a={a} zu={zu(a)} bild={bild} anhaenge={anhaenge(a)} />)}>Anleitung drucken</Knopf><Knopf name={`${a.titel}: Hier stimmt was nicht`} aus={lage.verbindung !== 'da' || !sitzung.schluessel} onClick={() => setMelden(a)}>Hier stimmt was nicht</Knopf></div></div>;
  return { zeigen, fenster: schritte ? <Schrittweise a={schritte} bild={bild} zu={() => setSchritte(null)} /> : melden && <AnleitungMelden a={melden} schloss={sitzung.schluessel!.schloss} zu={() => setMelden(null)} /> };
}
/** Ein Schritt je Seite, groß genug, um beim Aufbauen daneben zu stehen */
function Schrittweise({ a, bild, zu }: { a: Anleitung; bild: (k: string) => string | null; zu: () => void }) {
  const [i, setI] = useState(0); const [haken, setHaken] = useState(new Set<string>()); const alle = seiten(zerlegen(a.text ?? '')); const letzte = i >= alle.length - 1;
  return <Fenster breit titel={a.titel} fuss={<><span class="leise dehnen">Seite {i + 1} von {alle.length}</span>{!letzte && <Knopf onClick={zu}>Schließen</Knopf>}{i > 0 && <Knopf symbol="zurueck" onClick={() => setI(i - 1)}>Zurück</Knopf>}{letzte ? <Knopf art="tat" symbol="ok" onClick={zu}>Fertig</Knopf> : <Knopf art="tat" symbolRechts="weiter" onClick={() => setI(i + 1)}>Weiter</Knopf>}</>}>
    <div class="felder" key={i}>{!i && <Anleitungskopf stil={a.stil} />}<Anleitungstext gross teile={alle[i] ?? []} bild={bild} farbe={a.stil?.farbe} haken={haken} abhaken={(t) => setHaken((s) => { const n = new Set(s); if (!n.delete(t)) n.add(t); return n; })} /></div></Fenster>;
}
/** Alle Anleitungen zu dem, was man gerade ausleiht */
export function AnleitungenFenster({ lage, sitzung, liste, zu }: { lage: Lage; sitzung: Sitzung; liste: Anleitung[]; zu: () => void }) {
  const an = useAnleitungen({ lage, sitzung });
  return <><Fenster breit titel={liste.length === 1 ? 'Die Anleitung dazu' : 'Anleitungen dazu'} fuss={<Knopf art="tat" onClick={zu}>Schließen</Knopf>}><div class="felder">{liste.map(an.zeigen)}</div></Fenster>{an.fenster}</>;
}
