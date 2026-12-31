/* Angeben, Prüfen, Fertig. Ob noch etwas frei ist, entscheidet am Ende allein der Server */
import { useState } from 'preact/hooks';
import { KeineVerbindung, ServerAbsage } from '../abgleich/server.ts';
import { antragBauen, codeGemerkt, codeMerken, eigeneMerken, eigeneVergessen, freiVon, reservieren, reservierungLesen, reservierungLink, type Antrag, type Katalog } from '../abgleich/unterwegs.ts';
import { Feld, Geschafft, Hinweis, Karte, Kennzeichen, Knopf, Schritte, Seite, Steckbrief, Zaehler, Zeile } from '../bausteine/index.tsx';
import { reservierung } from '../kern/regeln.ts';
import { foto, stueck, symbolVon, tag } from '../kiosk/gemeinsam.tsx';
import { Linkknopf } from './Reservierung.tsx';
import { zeitraum } from './Unterwegs.tsx';

/** Gegenstand → Anzahl */
export type Wahl = Record<number, number>;
export const anzahl = (w: Wahl) => Object.values(w).reduce((a, b) => a + b, 0);

export function Reservieren({ katalog, wahl, setWahl, zurueck, fertig, nachladen }: { katalog: Katalog; wahl: Wahl; setWahl: (w: Wahl) => void; zurueck: () => void; fertig: () => void; nachladen: () => Promise<void> }) {
  const [schritt, setSchritt] = useState(2); const [von, setVon] = useState(''); const [bis, setBis] = useState(''); const [name, setName] = useState(''); const [code, setCode] = useState(codeGemerkt);
  const [fehler, setFehler] = useState(''); const [laeuft, setLaeuft] = useState(false); const [antrag, setAntrag] = useState<Antrag | null>(null); const [link, setLink] = useState('');
  const dinge = katalog.gegenstaende.filter((g) => wahl[g.id]); const heute = tag(0); const ende = bis || von; const n = anzahl(wahl);
  const frei = (g: (typeof dinge)[number]) => (von && ende >= von && von >= heute ? freiVon(g, von, ende, heute) : null);
  const pruefen = () => {
    if (!dinge.length) return 'Du hast noch nichts ausgewählt.';
    if (!von) return 'Sag bitte, ab wann du es brauchst.';
    try { reservierung(von, ende, dinge.map((g) => wahl[g.id]!), heute); } catch (e) { return (e as Error).message; }
    if (dinge.some((g) => wahl[g.id]! > frei(g)!)) return 'In dieser Zeit ist nicht genug frei. Nimm weniger oder einen anderen Tag.';
    if (name.trim().length < 2) return 'Schreib bitte deinen Namen dazu.';
    return code.trim() ? '' : 'Ohne Gruppen-Code geht es nicht. Du bekommst ihn vom Team.';
  };
  const weiter = () => { const f = pruefen(); setFehler(f); if (!f) setSchritt(3); };
  const geschafft = (zeichen: string) => { codeMerken(code.trim().toUpperCase()); setLink(reservierungLink(zeichen)); setName(''); setAntrag(null); setFehler(''); setSchritt(4); void nachladen(); };
  const los = async () => {
    setLaeuft(true); setFehler(''); let a = antrag;
    try {
      a ??= await antragBauen({ code, von, bis: ende, name: name.trim(), positionen: dinge.map((g) => ({ gegenstand: g.id, menge: wahl[g.id]! })) });
      eigeneMerken({ zeichen: a.zeichen, von, bis: ende }); // vor dem Senden: Bleibt die Antwort aus, ist der Link trotzdem nicht verloren
      await reservieren(a); geschafft(a.zeichen);
    } catch (e) {
      if (e instanceof KeineVerbindung) { setAntrag(a); setFehler('Es kam keine Antwort. Tippe bitte noch einmal auf „Jetzt reservieren“, es zählt nur einmal.'); }
      else {
        if (a) eigeneVergessen(a.zeichen);
        setAntrag(null); setSchritt(2); const s = e as ServerAbsage;
        setFehler(s.art === 'nicht_frei' ? `Leider nicht mehr frei, jemand war schneller. ${s.message} Reserviert ist noch nichts. Nimm andere Tage oder weniger.` : s.art === 'schloss_alt' ? 'Reservieren geht gerade nicht, das Team stellt etwas um. Reserviert ist noch nichts. Versuch es bitte morgen wieder.' : s.message); await nachladen(); // die Auswahl bleibt, daneben steht jetzt, was noch frei ist
      }
    } finally { setLaeuft(false); }
  };
  /** Nach einer ausgebliebenen Antwort: erst klären, ob es schon reserviert ist. Sonst gäbe es am Ende zwei */
  const aendern = async () => {
    if (!antrag) { setFehler(''); return setSchritt(2); }
    setLaeuft(true);
    try { await reservierungLesen(antrag.zeichen); geschafft(antrag.zeichen); } catch (e) { if (e instanceof ServerAbsage && e.status === 404) { eigeneVergessen(antrag.zeichen); setAntrag(null); setFehler(''); setSchritt(2); } else setFehler('Noch immer keine Antwort. Prüf bitte dein Internet.'); } finally { setLaeuft(false); }
  };
  if (schritt === 4) return <Seite bereich="stoebern" mitte={<Schritte aktiv={4} />} fuss={<><span /><Knopf art="haupt" onClick={fertig}>Zum Katalog</Knopf></>}>
    <Geschafft titel="Ist reserviert!" text={`Für dich zurückgelegt: ${zeitraum(von, ende)}. Hol es dann vor Ort am Tablet ab.`}><p>Mit deinem Link kannst du die Reservierung ansehen und absagen. Heb ihn gut auf.</p><div class="umbruch"><Linkknopf link={link} /><Knopf onClick={() => { location.hash = link.slice(link.indexOf('#')); }}>Reservierung ansehen</Knopf></div></Geschafft></Seite>;
  if (schritt === 3) return <Seite bereich="stoebern" mitte={<Schritte aktiv={3} />} fuss={<><Knopf symbol="zurueck" aus={laeuft} onClick={aendern}>Zurück</Knopf><Knopf art="haupt" symbol="ok" aus={laeuft} onClick={los}>Jetzt reservieren</Knopf></>}>
    <h1>Stimmt das so?</h1>{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
    <div class="spalten"><Karte><h2>Das reservierst du</h2><div class="liste">{dinge.map((g) => <Zeile key={g.id} symbol={symbolVon(g as never)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} rechts={<b>{stueck(wahl[g.id]!)}</b>} />)}</div></Karte>
      <Karte><h2>Wann und für wen</h2><Steckbrief zeilen={[['Wann', zeitraum(von, ende)], ['Name', name.trim()], ['Code', code.trim().toUpperCase()]]} /><p class="leise">Die Reservierung gilt sofort. Den Namen kann nur das Team lesen.</p></Karte></div></Seite>;
  return <Seite bereich="stoebern" mitte={<Schritte aktiv={2} />} fuss={<><Knopf symbol="zurueck" onClick={zurueck}>Zurück</Knopf><Knopf art="haupt" symbolRechts="weiter" onClick={weiter}>Weiter</Knopf></>}>
    <h1>Wann brauchst du es?</h1>{fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
    <div class="spalten"><Karte><div class="paar"><Feld name="Erster Tag" art="date" ab={heute} wert={von} setzen={setVon} /><Feld name="Letzter Tag" art="date" ab={von || heute} wert={bis} setzen={setBis} hilfe="Leer lassen, wenn ein Tag reicht." /></div>
      <Feld name="Dein Name" wert={name} setzen={setName} ausfuellen="name" platzhalter="Vorname und Nachname" hilfe="Nur das Team kann ihn lesen." /><Feld name="Gruppen-Code" wert={code} setzen={setCode} platzhalter="z. B. ABCD-EFGH" hilfe="Den bekommst du vom Team." /></Karte>
      <Karte><h2>Deine Auswahl, {stueck(n)}</h2><div class="liste">{dinge.map((g) => { const f = frei(g); return <Zeile key={g.id} symbol={symbolVon(g as never)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} rechts={<>{f !== null && <Kennzeichen art={f < wahl[g.id]! ? 'gefahr' : 'gut'}>{f ? `${f} frei` : 'nicht frei'}</Kennzeichen>}<Zaehler was={g.name} wert={wahl[g.id]!} bis={g.gesamtzahl} setzen={(m) => setWahl({ ...wahl, [g.id]: m })} /></>} />; })}</div></Karte></div></Seite>;
}
