/* Nachricht ans Team ohne Namen: ein Wunsch oder ein Fehler in einer Anleitung. Den Text liest nur, wer Namen sehen darf */
import { useState } from 'preact/hooks';
import type { Anleitung, Lage } from '../abgleich/bestand.ts';
import { auftragBauen, auftragSenden, KeineVerbindung, type Auftrag } from '../abgleich/server.ts';
import { Chip, Farbwahl, Feld, Fenster, FensterFertig, Hinweis, Knopf } from '../bausteine/index.tsx';
import { FAMILIEN, farbworte, zusammen } from '../kern/farben.ts';
import { verschliessen } from '../kern/schluessel.ts';

type Art = 'farbe' | 'buch' | 'film' | 'sonst' | 'anleitung';
/** Kommt keine Antwort, wird genau derselbe Auftrag wiederholt. Er zählt deshalb nur einmal */
function useAbschicken(schloss: string) {
  const [fehler, setFehler] = useState(''); const [laeuft, setLaeuft] = useState(false); const [fertig, setFertig] = useState(false); const [offen, setOffen] = useState<Auftrag | null>(null);
  const senden = async (text: string, art: Art, hex?: string) => {
    setLaeuft(true); setFehler(''); let a = offen;
    try { a ??= await auftragBauen('POST wuensche', async (nr) => ({ art, ...(hex ? { hex } : {}), geheim: await verschliessen({ text }, schloss, nr) })); await auftragSenden(a, 8000, [500]); setFertig(true); }
    catch (e) { setOffen(e instanceof KeineVerbindung ? a : null); setFehler(e instanceof KeineVerbindung ? 'Keine Antwort vom Server. Versuch es bitte gleich noch einmal, es zählt nur einmal.' : (e as Error).message); setLaeuft(false); }
  };
  return { fehler, setFehler, laeuft, fertig, senden, geaendert: () => { setOffen(null); setFehler(''); } };
}

const ARTEN: [Art, string, string][] = [['sonst', 'Ausstattung', 'z. B. ein zweites Schwungtuch'], ['farbe', 'Spraydose', 'z. B. mattes Türkis'], ['buch', 'Buch', 'Titel, wenn du ihn weißt'], ['film', 'Film', 'Titel, wenn du ihn weißt']];
/** Was so ähnlich heißt wie das Gewünschte. Kurze Wörter wie „ein“ zählen nicht */
export function schonDa(text: string, lage: Pick<Lage, 'gegenstaende'>) {
  const worte = text.toLowerCase().split(/[^a-zäöüß0-9]+/).filter((w) => w.length > 3 || w === text.trim().toLowerCase() && w.length > 2); if (!worte.length) return [];
  const punkte = (t: string) => worte.filter((w) => t.split(/[^a-zäöüß0-9]+/).some((x) => x.startsWith(w) || x.length > 3 && w.startsWith(x))).length;
  return zusammen(lage.gegenstaende).map((l) => ({ g: l[0]!, n: punkte([l[0]!.name, farbworte(l[0]!)].join(' ').toLowerCase()) })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.g);
}
export function Wunsch({ schloss, lage, zu }: { schloss: string; lage: Lage; zu: () => void }) {
  const [art, setArt] = useState<Art>('sonst'); const [farbe, setFarbe] = useState<string | null>(null); const [text, setText] = useState(''); const s = useAbschicken(schloss);
  if (s.fertig) return <FensterFertig titel="Danke für deine Idee!" text="Dein Wunsch ist beim Team angekommen." zu={zu} />;
  const f = art === 'farbe' ? FAMILIEN.find((x) => x.id === farbe) : undefined; const da = schonDa(text, lage);
  const los = () => { const t = text.trim(); if (t.length < 3 && !f) return s.setFehler('Schreib bitte dazu, was du dir wünschst.'); void s.senden(t || f!.name, art, f?.hex); };
  return <Fenster titel="Was sollen wir anschaffen?" fuss={<><Knopf aus={s.laeuft} onClick={zu}>Abbrechen</Knopf><Knopf art="tat" aus={s.laeuft} onClick={los}>Wunsch abschicken</Knopf></>}><div class="felder">{s.fehler && <Hinweis art="gefahr">{s.fehler}</Hinweis>}
    <div class="umbruch">{ARTEN.map(([a, n]) => <Chip key={a} an={art === a} onClick={() => { s.geaendert(); setArt(a); }}>{n}</Chip>)}</div>{art === 'farbe' && <Farbwahl farben={FAMILIEN} aktiv={farbe} wahl={(x) => { s.geaendert(); setFarbe(x); }} />}
    <Feld gross mehrzeilig reihen={2} name="Dein Wunsch" platzhalter={ARTEN.find(([a]) => a === art)![2]} hilfe="Nur das Team kann ihn lesen." wert={text} setzen={(x) => { s.geaendert(); setText(x); }} />
    {!!da.length && <Hinweis>Das haben wir vielleicht schon: {da.map((g) => g.name).join(', ')}</Hinweis>}</div></Fenster>;
}

const GRUENDE = ['Ein Schritt ist unklar', 'Es fehlt etwas', 'Ein Foto passt nicht', 'Ein Teil fehlt in der Box'];
export function AnleitungMelden({ a, schloss, zu }: { a: Anleitung; schloss: string; zu: () => void }) {
  const [grund, setGrund] = useState(''); const [text, setText] = useState(''); const s = useAbschicken(schloss);
  if (s.fertig) return <FensterFertig titel="Danke fürs Melden!" text="Das Team schaut sich die Anleitung an." zu={zu} />;
  const los = () => { const t = text.trim(); if (!grund && t.length < 3) return s.setFehler('Tippe bitte an, was nicht stimmt, oder schreib es dazu.'); void s.senden(`„${a.titel}“: ${[grund, t].filter(Boolean).join(' – ')}`, 'anleitung'); };
  return <Fenster titel="Was stimmt an der Anleitung nicht?" fuss={<><Knopf aus={s.laeuft} onClick={zu}>Abbrechen</Knopf><Knopf art="tat" aus={s.laeuft} onClick={los}>Dem Team melden</Knopf></>}><div class="felder">{s.fehler && <Hinweis art="gefahr">{s.fehler}</Hinweis>}
    <div class="umbruch">{GRUENDE.map((g) => <Chip key={g} an={grund === g} onClick={() => { s.geaendert(); setGrund(grund === g ? '' : g); }}>{g}</Chip>)}</div>
    <Feld gross mehrzeilig reihen={2} name="Noch etwas dazu?" hilfe="Nur das Team kann es lesen, ohne deinen Namen." wert={text} setzen={(x) => { s.geaendert(); setText(x); }} /></div></Fenster>;
}
