/* Anleitung schreiben: Baukasten, als Text, mit einer Schreib-KI oder als Fotos vom Papier. Gespeichert wird immer derselbe einfache Text */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Stil, Verweis } from '../abgleich/bestand.ts';
import type { VAnleitung } from '../abgleich/verwaltung.ts';
import { Anleitungskopf, Anleitungstext, AUFTEILUNG, BLATTFARBEN, ZEICHEN } from '../bausteine/Anleitungstext.tsx';
import { Auswahl, Chip, Feld, Fenster, FotoKnopf, Hinweis, Knopf, Reiter, Rueckfrage } from '../bausteine/index.tsx';
import { Kabelplan } from '../bausteine/Kabelplan.tsx';
import { ausBausteinen, inBausteine, kiAuftrag, kiLesen, papierfotos, THEMEN, themaVorschlag, VORLAGEN, type Baustein, type BausteinArt } from '../kern/anleitung.ts';
import { kabelplan } from '../kern/kabelplan.ts';
import { foto } from '../kiosk/gemeinsam.tsx';
import { fotoHochladen, useGemeinsam, useTun, type Rahmen } from './gemeinsam.tsx';
import { strittigerVerweis, verweisName, Zusammenstellen } from './Listen.tsx';

export interface Form { titel: string; text: string; liste: Verweis[]; stil: Stil; fotos: string[] }
/** Die Verwaltung sperrt sich nach ein paar Minuten. Damit dann nichts weg ist, liegt der Entwurf auf dem Gerät. In Anleitungen steht nichts Persönliches */
export interface Entwurf { id: number | null; fassung: number; alt: Form; form: Form }
const ORT = 'anleitung-entwurf';
export const entwurfLesen = (): Entwurf | null => { try { const e = JSON.parse(localStorage.getItem(ORT) ?? 'null') as Entwurf | null; return e && typeof e.form?.text === 'string' && typeof e.form.titel === 'string' && Array.isArray(e.form.liste) && Array.isArray(e.form.fotos) ? e : null; } catch { return null; } };
export const entwurfWeg = () => localStorage.removeItem(ORT);

const ARTEN: Record<BausteinArt, [string, string]> = {
  schritt: ['Schritt', 'Was ist zu tun?'], achtung: ['Achtung', 'Worauf muss man aufpassen?'], tipp: ['Tipp', 'Was macht es leichter?'], titel: ['Überschrift', 'z. B. Aufbauen'], punkt: ['Liste', 'z. B. 4 Heringe'], haken: ['Abhaken', 'z. B. Alle Heringe wieder in der Tasche'],
  absatz: ['Absatz', 'Text'], linie: ['Linie', ''], kabel: ['Verkabelung', 'Eine Verbindung je Zeile, z. B.\nMikrofon 1 -> Mischpult (Kanal 1): XLR\nSteckdose -> Mischpult: Strom'], bild: ['Foto', ''],
};
type Stein = Baustein & { nr: number };
let zaehler = 0; const mitNr = (l: Baustein[]): Stein[] => l.map((x) => ({ ...x, nr: ++zaehler }));

export function AnleitungFenster({ r, a, start, entwurf, zu }: { r: Rahmen; a: VAnleitung | null; start?: Partial<Form>; entwurf?: Entwurf; zu: (id?: number) => void }) {
  const tun = useTun(r.sitzung); const leer: Form = { titel: '', text: '', liste: [], stil: { farbe: 'tuerkis' }, fotos: [] }; const form = (x: VAnleitung): Form => ({ titel: x.titel, text: x.text ?? '', liste: x.zu ?? [], stil: x.stil ?? leer.stil, fotos: papierfotos(r.v.lage.bilder, x.id) });
  const jetzt = a && (r.v.anleitungen.find((x) => x.id === a.id) ?? a);
  const gem = useGemeinsam<Form>(entwurf ? { fassung: entwurf.fassung, form: entwurf.alt, f: entwurf.form } : a ? { fassung: a.fassung, form: form(a) } : { fassung: 0, form: leer, f: { ...leer, ...start } }, jetzt ? { fassung: jetzt.fassung, form: form(jetzt) } : undefined,
    (k) => (k[0] === 'titel' ? 'Die Überschrift' : k[0] === 'text' ? 'Den Text' : k[0] === 'liste' ? strittigerVerweis(r, k[1]) : k[0] === 'fotos' ? 'Die Fotos vom Papier' : 'Das Aussehen'), (k) => (k[0] === 'text' || k[0] === 'titel' ? undefined : ''));
  const { titel, text, liste, stil, fotos } = gem.f; const setStil = (s: Stil) => gem.setzen({ stil: s }); const [seite, setSeite] = useState('Inhalt'); const [verwerfen, setVerwerfen] = useState(false); const [neueBilder, setNeueBilder] = useState<Record<string, string>>({});
  // Die Bausteine gelten, solange der Text aus ihnen stammt. Kommt er von woanders (als Text, KI, jemand anderes), werden sie neu gelesen
  const gelesen = useMemo(() => mitNr(inBausteine(text)), [text]); const [bau, setBau] = useState({ aus: text, l: gelesen }); const steine = bau.aus === text ? bau.l : gelesen; const jetzige = useRef(steine); jetzige.current = steine;
  const bauen = (l: Stein[]) => { const t = ausBausteinen(l); jetzige.current = l; setBau({ aus: t, l }); gem.setzen({ text: t }); };
  const fertig = useRef(false); useEffect(() => { if (!gem.geaendert || fertig.current) return; const t = setTimeout(() => { if (!fertig.current) try { localStorage.setItem(ORT, JSON.stringify({ id: a?.id ?? null, fassung: gem.fassung, alt: gem.alt, form: gem.f } satisfies Entwurf)); } catch { /* voll: dann eben ohne Entwurf */ } }, 400); return () => clearTimeout(t); }, [gem.f, gem.fassung]);
  const schliessen = (id?: number) => { fertig.current = true; entwurfWeg(); zu(id); };
  const gleich = JSON.stringify(fotos) === JSON.stringify(gem.alt.fotos);
  const los = () => tun.los(async () => {
    if (!titel.trim()) { setSeite('Inhalt'); throw new Error('Die Überschrift fehlt. Schreibt zum Beispiel „Pavillon aufbauen“.'); }
    schliessen((await gem.sicher(() => tun.senden<{ id: number }>(a ? `PUT eintraege/${a.id}` : 'POST eintraege', { art: 'anleitung', inhalt: { titel, text: text || null, zu: liste.length ? liste.map(({ typ, id }) => ({ typ, id })) : null, stil }, ...(gleich ? {} : { fotos }), ...(a ? { fassung: gem.fassung } : {}) }))).id);
  });
  const neuesBild = async (d: File) => { const f = await fotoHochladen(d); const k = crypto.randomUUID().replace(/-/g, '').slice(0, 10); await tun.senden('POST bilder', { name: `anbild:${k}`, foto: f }); setNeueBilder((b) => ({ ...b, [k]: f })); return k; };
  const zeigen = (k: string) => foto(neueBilder[k] ?? r.v.lage.bilder[`anbild:${k}`]); const thema = (k: string | undefined, s = stil): Stil => { const t = k ? THEMEN[k] : undefined; return { ...s, thema: k, ...(t ? { farbe: t.farbe, zeichen: t.zeichen, ...(t.personen && !s.personen ? { personen: t.personen } : {}) } : {}) }; };
  return <><Fenster breit titel={a ? 'Anleitung bearbeiten' : 'Neue Anleitung'} fuss={<><Knopf aus={tun.laeuft} onClick={() => (gem.geaendert ? setVerwerfen(true) : schliessen())}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={los}>Speichern</Knopf></>}>{tun.anzeige}{gem.anzeige}<Reiter namen={['Inhalt', 'Als Text', 'Gehört zu', 'Angaben', 'Blatt', 'Papier-Fotos', 'Vorschau']} aktiv={seite} wahl={setSeite} /><div class={seite === 'Als Text' || seite === 'Angaben' || seite === 'Blatt' ? 'felder' : 'felder liste'}>
    {seite === 'Inhalt' && <><Feld name="Überschrift" platzhalter="z. B. Pavillon aufbauen" wert={titel} setzen={(t) => gem.setzen({ titel: t })} />
      {!steine.length && <div class="felder"><span>Womit wollt ihr anfangen? Die Vorlage könnt ihr danach frei ändern.</span><div class="umbruch">{VORLAGEN.map((x) => <Knopf key={x.name} onClick={() => { bauen(mitNr(x.bausteine)); if (x.thema) setStil(thema(x.thema)); }}>{x.name}</Knopf>)}</div></div>}
      <Bausteine steine={steine} setzen={bauen} zeigen={zeigen} aus={tun.laeuft} foto={(nr, d) => void tun.los(async () => { const k = await neuesBild(d); bauen(jetzige.current.map((x) => (x.nr === nr ? { ...x, bild: k } : x))); })} /></>}
    {seite === 'Als Text' && <AlsText text={text} setzen={(t) => gem.setzen({ text: t })} auftrag={() => kiAuftrag({ titel, thema: stil.thema, dinge: liste.map((x) => { const drin = x.typ === 'box' ? r.v.gegenstaende.filter((g) => g.box === x.id && g.status !== 'ausgemustert').map((g) => (g.gesamtzahl > 1 ? `${g.gesamtzahl} × ${g.name}` : g.name)) : []; return `${x.typ === 'box' ? 'Box ' : ''}„${verweisName(r, x)}“${drin.length ? ` (Inhalt: ${drin.join(', ')})` : ''}`; }) })} />}
    {seite === 'Gehört zu' && <Zusammenstellen r={r} liste={liste} setzen={(l) => gem.setzen({ liste: l })} />}
    {seite === 'Angaben' && <Angaben stil={stil} setzen={setStil} thema={(k) => setStil(thema(k))} vorschlag={stil.thema ? undefined : themaVorschlag(`${titel} ${liste.map((x) => verweisName(r, x)).join(' ')}`)} />}
    {seite === 'Blatt' && <Blatt stil={stil} setzen={setStil} />}
    {seite === 'Papier-Fotos' && <><p>Gibt es die Anleitung schon auf Papier? Fotografiert jede Seite gerade von oben. Beim Drucken bekommt jedes Foto eine eigene Seite.</p>
      {fotos.map((f, i) => { const tausch = (j: number) => { const l = [...fotos]; [l[i], l[j]] = [l[j]!, l[i]!]; gem.setzen({ fotos: l }); }; return <div class="baustein" key={f}><b>Seite {i + 1}</b><img src={foto(f)!} alt={`Seite ${i + 1}`} crossOrigin="anonymous" /><div class="reihe"><Knopf symbol="hoch" name={`Seite ${i + 1} nach oben`} aus={!i} onClick={() => tausch(i - 1)} /><Knopf symbol="runter" name={`Seite ${i + 1} nach unten`} aus={i === fotos.length - 1} onClick={() => tausch(i + 1)} /><Knopf symbol="x" name={`Seite ${i + 1} entfernen`} onClick={() => gem.setzen({ fotos: fotos.filter((x) => x !== f) })} /></div></div>; })}
      <div class="reihe"><FotoKnopf mehrere aus={tun.laeuft} setzen={(l) => void tun.los(async () => { for (const d of l) { const f = await fotoHochladen(d); gem.setF((x) => (x.fotos.includes(f) ? x : { ...x, fotos: [...x.fotos, f] })); } })}>{fotos.length ? 'Weitere Fotos dazu' : 'Fotos dazu'}</FotoKnopf></div></>}
    {seite === 'Vorschau' && <><h2>{titel || 'Ohne Überschrift'}</h2><Anleitungskopf stil={stil} /><Anleitungstext text={text} bild={zeigen} farbe={stil.farbe} />{!text && !fotos.length && <p class="leise">Noch steht nichts drin.</p>}{fotos.map((f) => <img key={f} src={foto(f)!} alt="" crossOrigin="anonymous" width="100%" />)}</>}
  </div></Fenster>{verwerfen && <Rueckfrage titel="Änderungen verwerfen?" text="Gespeichert ist davon noch nichts." ok="Änderungen verwerfen" nein="Weiter schreiben" gefahr zu={() => setVerwerfen(false)} ja={() => schliessen()} />}</>;
}

export function Bausteine({ steine, setzen, zeigen, foto: neuesFoto, aus }: { steine: Stein[]; setzen?: (l: Stein[]) => void; zeigen: (k: string) => string | null; foto?: (nr: number, d: File) => void; aus?: boolean }) {
  const aendern = (nr: number, neu: Partial<Baustein>) => setzen?.(steine.map((x) => (x.nr === nr ? { ...x, ...neu } : x))); const tausch = (i: number, j: number) => { const l = [...steine]; [l[i], l[j]] = [l[j]!, l[i]!]; setzen?.(l); };
  let n = 0;
  return <div class="bausteine">{steine.map((s, i) => { if (s.art === 'titel') n = 0; const name = s.art === 'schritt' ? `Schritt ${++n}` : ARTEN[s.art][0]; const was = s.art === 'schritt' ? name : `${name} (Baustein ${i + 1})`; const bild = s.bild && zeigen(s.bild); const plan = s.art === 'kabel' && kabelplan(s.text.split('\n'));
    return <div class={`baustein ${s.art}`} key={s.nr}>{s.art === 'bild' ? <b>Foto</b> : <Auswahl ohneTitel name={`Art: ${was}`} wert={s.art} setzen={(w) => aendern(s.nr, { art: w as BausteinArt })} wahl={Object.entries(ARTEN).filter(([k]) => k !== 'bild').map(([wert, [t]]) => ({ wert, name: wert === 'schritt' && s.art === 'schritt' ? name : t }))} />}
      {s.art === 'linie' ? <span class="leise">Trennt zwei Teile voneinander.</span> : s.art === 'bild' ? (bild ? <img src={bild} alt="" crossOrigin="anonymous" /> : <span class="leise">Das Foto fehlt.</span>) : s.art === 'titel' ? <Feld ohneTitel name={`Text: ${was}`} platzhalter={ARTEN[s.art][1]} wert={s.text} setzen={(t) => aendern(s.nr, { text: t })} /> : <Feld mehrzeilig reihen={s.art === 'kabel' || s.art === 'absatz' ? 3 : 2} ohneTitel name={`Text: ${was}`} platzhalter={ARTEN[s.art][1]} wert={s.text} setzen={(t) => aendern(s.nr, { text: t })} />}
      <div class="reihe">{s.art === 'schritt' && <FotoKnopf name={`${was}: Foto dazu`} aus={aus} setzen={(l) => l[0] && neuesFoto?.(s.nr, l[0])} />}<Knopf symbol="hoch" name={`${was} nach oben`} aus={!i} onClick={() => tausch(i, i - 1)} /><Knopf symbol="runter" name={`${was} nach unten`} aus={i === steine.length - 1} onClick={() => tausch(i, i + 1)} /><Knopf symbol="x" name={`${was} entfernen`} onClick={() => setzen?.(steine.filter((x) => x !== s))} /></div>
      {s.art !== 'bild' && bild && <div class="darunter reihe"><img src={bild} alt="" crossOrigin="anonymous" /><Knopf name={`${was}: Foto weg`} onClick={() => aendern(s.nr, { bild: undefined })}>Foto weg</Knopf></div>}
      {s.art === 'kabel' && !!s.text.trim() && <div class="darunter">{plan ? <Kabelplan zeilen={s.text.split('\n')} /> : <Hinweis art="achtung">Noch ist keine Verbindung zu erkennen. Schreibt zum Beispiel „Mikrofon -&gt; Mischpult: XLR“.</Hinweis>}</div>}</div>; })}
    <div class="umbruch">{(Object.keys(ARTEN) as BausteinArt[]).filter((k) => k !== 'bild').map((k) => <Knopf key={k} name={`${ARTEN[k][0]} dazu`} onClick={() => setzen?.([...steine, ...mitNr([{ art: k, text: '' }])])}>+ {ARTEN[k][0]}</Knopf>)}</div></div>;
}

function AlsText({ text, setzen, auftrag }: { text: string; setzen: (t: string) => void; auftrag: () => string }) {
  const [ki, setKi] = useState(false); const [antwort, setAntwort] = useState(''); const [kopiert, setKopiert] = useState<boolean | null>(null); const [drin, setDrin] = useState(false);
  if (!ki) return <>{drin && <Hinweis art="gut">Die Antwort steht jetzt im Text. Lest sie bitte genau durch, eine KI macht Fehler, auch bei der Sicherheit.</Hinweis>}<Feld mehrzeilig reihen={11} name="Text" wert={text} setzen={setzen} hilfe="„1. …“ wird ein Schritt, „- …“ ein Punkt, „# …“ eine Überschrift, „! …“ eine Warnung, „Tipp: …“ ein Tipp, „[ ] …“ zum Abhaken." /><div class="reihe"><Knopf onClick={() => { setKi(true); setDrin(false); }}>Mit einer Schreib-KI schreiben</Knopf></div></>;
  const t = auftrag();
  return <><p>Kopiert den Auftrag in eine Schreib-KI eurer Wahl, gern mit einem Foto der Papier-Anleitung. Die App selbst schickt nichts ab. Schreibt dort keine Namen hinein.</p><div class="reihe"><Knopf onClick={() => void navigator.clipboard.writeText(t).then(() => setKopiert(true), () => setKopiert(false))}>Auftrag kopieren</Knopf>{kopiert && <span role="status">Kopiert. Jetzt in der KI einfügen.</span>}</div>
    {kopiert === false && <Feld mehrzeilig reihen={4} name="Kopieren ging nicht. Markiert den Auftrag hier selbst" wert={t} />}<Feld mehrzeilig reihen={6} name="Antwort der KI" platzhalter="Hier einfügen" wert={antwort} setzen={setAntwort} /><div class="reihe"><Knopf onClick={() => setKi(false)}>Zurück zum Text</Knopf><Knopf aus={!antwort.trim()} onClick={() => { const n = kiLesen(antwort); setzen(text.trim() ? `${text.trimEnd()}\n\n${n}` : n); setAntwort(''); setKi(false); setDrin(true); }}>{text.trim() ? 'Unten anfügen' : 'Antwort übernehmen'}</Knopf></div></>;
}

/** Was oben auf der Anleitung steht, am Tablet und auf Papier */
function Angaben({ stil, setzen, thema, vorschlag }: { stil: Stil; setzen: (s: Stil) => void; thema: (k: string | undefined) => void; vorschlag?: string }) {
  const feld = (name: string, k: 'personen' | 'dauer' | 'alter', platzhalter: string) => <Feld name={name} wert={stil[k] ?? ''} platzhalter={platzhalter} setzen={(t) => setzen({ ...stil, [k]: t })} />;
  return <><Auswahl name="Thema" leer="Keins" wert={stil.thema ?? ''} setzen={(k) => thema(k || undefined)} wahl={Object.entries(THEMEN).map(([wert, t]) => ({ wert, name: t.name }))} hilfe="Setzt Farbe und passende Warnzeichen. Beides könnt ihr ändern." />{vorschlag && <div class="reihe"><span>Passt das?</span><Knopf onClick={() => thema(vorschlag)}>{THEMEN[vorschlag]!.name}</Knopf></div>}
    <div class="paar drei">{feld('Wie viele Leute?', 'personen', 'z. B. 2')}{feld('Wie lange dauert es?', 'dauer', 'z. B. 10 Minuten')}{feld('Ab welchem Alter?', 'alter', 'z. B. ab 12 Jahren')}</div>
    <div class="umbruch">{Object.entries(ZEICHEN).map(([k, n]) => { const l = stil.zeichen ?? []; return <Chip key={k} an={l.includes(k)} onClick={() => setzen({ ...stil, zeichen: l.includes(k) ? l.filter((x) => x !== k) : [...l, k] })}>{n}</Chip>; })}</div></>;
}
/** Wie das gedruckte Blatt aussieht */
function Blatt({ stil, setzen }: { stil: Stil; setzen: (s: Stil) => void }) {
  const wahl = (frage: string, namen: [string, boolean, Stil][]) => <div class="reihe"><span class="dehnen">{frage}</span>{namen.map(([n, an, s]) => <Chip key={n} an={an} onClick={() => setzen({ ...stil, ...s })}>{n}</Chip>)}</div>;
  return <><p>So wird die Anleitung gedruckt.</p>{wahl('Farbe', Object.entries(BLATTFARBEN).map(([k, [n]]) => [n, (stil.farbe ?? 'tuerkis') === k, { farbe: k }]))}{wahl('Aufteilung', Object.entries(AUFTEILUNG).map(([k, n]) => [n, (stil.layout || 'liste') === k, { layout: k }]))}
    <p class="leise">Bildkarten: Schritte mit Fotos nebeneinander. Kompakt: zwei Spalten, passt in den Deckel einer Box.</p>{wahl('Schrift', [['Normal', !stil.gross, { gross: false }], ['Groß', !!stil.gross, { gross: true }]])}
    {wahl('Foto der Box oder des Gegenstands zeigen?', [['Ja', !!stil.foto, { foto: true }], ['Nein', !stil.foto, { foto: false }]])}{wahl('Strichcode zum Scannen am Tablet?', [['Ja', stil.strichcode !== false, { strichcode: true }], ['Nein', stil.strichcode === false, { strichcode: false }]])}</>;
}
