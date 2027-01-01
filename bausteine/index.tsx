/* Bausteine für alle Seiten. Aussehen: gestaltung.css. Fehlt etwas, kommt es hierher und in die Muster, nicht nur auf die eine Seite. */
import { Bewegt, type BewegtName } from './Bewegt.tsx';
export { Bewegt };
import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { HILFE, HILFE_VERWALTUNG, type HilfeId, type Hilfetext } from './hilfe.ts';
import { Symbol, type SymbolName } from './Symbol.tsx';
import { THEMA } from './themen.ts';

export { Symbol, type SymbolName };
type Kinder = { children?: ComponentChildren };
export type Bereich = 'zurueck' | 'verwaltung' | 'stoebern';

interface KnopfAngaben extends Kinder { art?: 'haupt' | 'tat' | 'gefahr' | 'still'; symbol?: SymbolName; symbolRechts?: SymbolName; dehnen?: boolean; aus?: boolean; onClick?: () => void; senden?: boolean; name?: string }
/** name: wenn der Text allein nicht sagt, worum es geht, z. B. in einer Liste. art „haupt“ genau einmal je Seite; „gefahr“ nur für Löschen, Verwerfen, Ausmustern und Ersetzen; „still“ für Nebenwege */
export const Knopf = ({ art, symbol, symbolRechts, dehnen, aus, onClick, senden, name, children }: KnopfAngaben) => (
  <button type={senden ? 'submit' : 'button'} class={['knopf', art, dehnen && 'dehnen'].filter(Boolean).join(' ')} aria-label={name} disabled={aus} onClick={onClick}>
    {symbol && <Symbol name={symbol} />}{children}{symbolRechts && <Symbol name={symbolRechts} />}
  </button>
);
export const Kachel = ({ bild, titel, text, bereich, onClick }: { bild: BewegtName; titel: string; text: string; bereich?: Bereich; onClick?: () => void }) => (
  <button type="button" class="kachel" data-bereich={bereich} onClick={onClick}><Bewegt name={bild} /><span class="worte"><b>{titel}</b><span>{text}</span></span><Symbol name="weiter" /></button>
);
/** Bewegtes Bild neben dem Satz, der sagt, was zu tun ist */
export const Handgriff = ({ bild, children }: Kinder & { bild: BewegtName }) => <div class="handgriff"><Bewegt klein name={bild} /><p>{children}</p></div>;
export const Marke = () => <span class="marke"><img src={`./logos/${THEMA.logoHell}`} alt={THEMA.kurz} /><span>{THEMA.zusatz}</span></span>;

/** Was in der Liste links gewählt ist. Am Laptop steht es daneben. Am Handy steht es allein auf der Seite, die Knöpfe bleiben unten, und zurück geht es an dieselbe Stelle der Liste */
export const Detail = ({ zu, children }: Kinder & { zu: () => void }) => {
  const [seite] = useState(() => document.querySelector('.inhalt')); const [stelle] = useState(() => seite?.scrollTop ?? 0); // vor dem Zeichnen gemerkt, da ist die Liste noch zu sehen
  useLayoutEffect(() => { seite?.scrollTo(0, 0); return () => { requestAnimationFrame(() => seite?.isConnected && seite.scrollTo(0, stelle)); }; }, []);
  return <section class="karte detail"><div class="zurliste"><Knopf symbol="zurueck" onClick={zu}>Zurück zur Liste</Knopf></div>{children}</section>;
};
/** Nur am Handy: bleibt unten stehen, solange die Liste zu sehen ist, und springt zu dem, was darunter kommt */
export const Weiterunten = ({ children }: Kinder) => { const ich = useRef<HTMLDivElement>(null); return <div class="weiterunten" ref={ich}><Knopf dehnen art="tat" onClick={() => ich.current?.closest('.karte')?.nextElementSibling?.scrollIntoView({ block: 'start' })}>{children}</Knopf></div>; };

/** Das „?“ auf jeder Seite. Der Text steht in hilfe.ts */
const Fragezeichen = ({ onClick }: { onClick: () => void }) => <button type="button" class="knopf frage" aria-label="Hilfe" onClick={onClick}><Symbol name="frage" /></button>;
export const HilfeFenster = ({ hilfe, zu }: { hilfe: Hilfetext; zu?: () => void }) => <Fenster titel={hilfe.titel} fuss={<Knopf art="tat" onClick={zu}>Schließen</Knopf>}><dl class="hilfetext">{hilfe.punkte.map(([t, x]) => <div key={t}><dt>{t}</dt><dd>{x}</dd></div>)}</dl></Fenster>;

/** Gerüst: Leiste oben, Inhalt, Fuß mit „Zurück“ links und Haupt-Knopf rechts. hilfe: null nur, wo es nichts zu erklären gibt, z. B. am Ende eines Ablaufs */
export const Seite = ({ hilfe, bereich, start, links, mitte, rechts, fuss, children }: Kinder & { hilfe: HilfeId | null; bereich?: Bereich; start?: boolean; links?: ComponentChildren; mitte?: ComponentChildren; rechts?: ComponentChildren; fuss?: ComponentChildren }) => {
  const [auf, setAuf] = useState(false);
  return <div class="seite" data-bereich={bereich}>
    <header class={start ? 'leiste start' : 'leiste'}>{links ?? <Marke />}{mitte ?? <span />}{hilfe ? <span class="rechts">{rechts}<Fragezeichen onClick={() => setAuf(true)} /></span> : rechts ?? <span />}</header>
    <main class="inhalt">{children}</main>
    {fuss && <footer class="fuss">{fuss}</footer>}
    {hilfe && auf && <HilfeFenster hilfe={HILFE[hilfe]} zu={() => setAuf(false)} />}
  </div>;
};
/** Übungsmodus: über jeder Seite, damit niemand glaubt, etwas wirklich ausgeliehen zu haben */
export const UebungsStreifen = ({ beenden, children }: Kinder & { beenden?: () => void }) => <div class="uebung"><div class="uebung-streifen"><Symbol name="info" /><span class="dehnen"><b>Nur zum Üben.</b> Nichts davon zählt.</span><Knopf onClick={beenden}>Üben beenden</Knopf></div>{children}</div>;
const SCHRITTE = ['Wählen', 'Angeben', 'Prüfen', 'Fertig'];
export const Schritte = ({ aktiv, namen = SCHRITTE }: { aktiv: number; namen?: string[] }) => (
  <ol class="schritte" aria-label="Schritte">{namen.map((n, i) => <li key={n} class={i + 1 === aktiv ? 'aktiv' : ''} aria-current={i + 1 === aktiv ? 'step' : undefined}><b>{i + 1 < aktiv ? <Symbol name="ok" /> : i + 1}</b>{n}</li>)}</ol>
);
export const Karte = ({ schmal, children }: Kinder & { schmal?: boolean }) => <section class={schmal ? 'karte schmal' : 'karte'}>{children}</section>;

/** Foto oder, falls es keins gibt oder es nicht lädt, das Symbol */
export const Bild = ({ symbol, foto, farbe }: { symbol: SymbolName; foto?: string | null; farbe?: string | null }) => {
  const [weg, setWeg] = useState(false);
  return <span class="bild" style={farbe ? { background: farbe } : undefined}>{foto && !weg ? <img src={foto} alt="" loading="lazy" crossOrigin="anonymous" onError={() => setWeg(true)} /> : !farbe && <Symbol name={symbol} />}</span>;
};
/** haken: Zeile zum Abhaken. onBild: Das Foto lässt sich antippen, geht nur ohne onClick */
export const Zeile = ({ symbol, foto, farbe, titel, text, rechts, aktiv, haken, onBild, onClick }: { onBild?: () => void; symbol: SymbolName; foto?: string | null; farbe?: string | null; titel: string; text?: string; rechts?: ComponentChildren; aktiv?: boolean; haken?: boolean; onClick?: () => void }) => {
  const bild = <Bild symbol={symbol} foto={foto} farbe={farbe} />;
  const innen = <>{onBild && !onClick ? <button type="button" class="bildknopf" aria-label={`${titel}: Foto ansehen`} onClick={onBild}>{bild}</button> : bild}<span class="dehnen"><b>{titel}</b>{text && <small>{text}</small>}</span>{rechts}{haken !== undefined && <span class="kaestchen">{haken && <Symbol name="ok" />}</span>}</>;
  return onClick ? <button type="button" aria-pressed={haken} class={aktiv ? 'zeile aktiv' : 'zeile'} onClick={onClick}>{innen}</button> : <div class={aktiv ? 'zeile aktiv' : 'zeile'}>{innen}</div>;
};
export const Kennzeichen = ({ art, children }: Kinder & { art?: 'gut' | 'achtung' | 'gefahr' }) => <span class={`marke-klein ${art ?? ''}`}>{children}</span>;
export const Chip = ({ an, onClick, children }: Kinder & { an: boolean; onClick?: () => void }) => <button type="button" class="chip" aria-pressed={an} onClick={onClick}>{children}</button>;
/** Farbfamilien zum Antippen. Der Name steht erst am gewählten Punkt, sonst wäre die Reihe zu lang */
export const Farbwahl = ({ farben, aktiv, wahl }: { farben: { id: string; name: string; hex: string }[]; aktiv: string | null; wahl?: (id: string | null) => void }) => (
  <div class="farbwahl" role="group" aria-label="Farbe">{farben.map((f) => { const an = f.id === aktiv; return <button key={f.id} type="button" aria-label={f.name} aria-pressed={an} title={f.name} onClick={() => wahl?.(an ? null : f.id)}><i style={{ background: f.hex }} />{an && f.name}</button>; })}</div>
);
/** Chips zum Filtern. Am Handy stehen sie in einer Zeile, die sich zur Seite wischen lässt */
export const Filter = ({ children }: Kinder) => <div class="filter">{children}</div>;
export const Reiter = ({ namen, aktiv, wahl }: { namen: string[]; aktiv: string; wahl?: (n: string) => void }) => (
  <div class="reiter" role="tablist">{namen.map((n) => <button key={n} type="button" role="tab" aria-selected={n === aktiv} onClick={() => wahl?.(n)}>{n}</button>)}</div>
);
export const Zaehler = ({ wert, bis, was, setzen }: { wert: number; bis: number; was: string; setzen?: (n: number) => void }) => (
  <span class="zaehler"><button type="button" aria-label={`${was}: weniger`} disabled={wert <= 0} onClick={() => setzen?.(wert - 1)}>−</button><b>{wert}</b>
    <button type="button" aria-label={`${was}: mehr`} disabled={wert >= bis} onClick={() => setzen?.(wert + 1)}>+</button></span>
);
export const Steckbrief = ({ zeilen }: { zeilen: [string, ComponentChildren][] }) => <dl class="steckbrief">{zeilen.map(([k, v]) => <><dt>{k}</dt><dd>{v}</dd></>)}</dl>;

export interface Tagfeld { text: string; art?: 'wenig' | 'weg' }
/** Ein Monat als Kalenderblatt. feld liefert, was am Tag steht, null: Tag liegt außerhalb. Wochen ganz ohne Angaben fallen weg */
export const Monat = ({ monat, feld }: { monat: string; feld: (tag: string) => Tagfeld | null }) => {
  const [j, m] = monat.split('-').map(Number) as [number, number]; const leer = (new Date(j, m - 1, 1).getDay() + 6) % 7; const tage = new Date(j, m, 0).getDate();
  const felder = [...Array(leer).fill(0), ...Array.from({ length: tage }, (_, i) => i + 1)]; while (felder.length % 7) felder.push(0);
  return <table class="monat"><thead><tr>{['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((t) => <th key={t}>{t}</th>)}</tr></thead>
    <tbody>{Array.from({ length: felder.length / 7 }, (_, w) => felder.slice(w * 7, w * 7 + 7).map((t: number) => ({ t, f: t ? feld(`${monat}-${String(t).padStart(2, '0')}`) : null }))).filter((w) => w.some((x) => x.f)).map((woche, w) => <tr key={w}>{woche.map(({ t, f }, i) => { return <td key={i} class={f ? f.art ?? 'frei' : ''}>{!!t && <><small>{t}.</small>{f && <b>{f.text}</b>}</>}</td>; })}</tr>)}</tbody></table>;
};

/** Kachel im Katalog */
export const Stueck = ({ symbol, foto, farbe, titel, text, onClick }: { symbol: SymbolName; foto?: string | null; farbe?: string | null; titel: string; text: string; onClick?: () => void }) => (
  <button type="button" class="stueck" onClick={onClick}><Bild symbol={symbol} foto={foto} farbe={farbe} /><b>{titel}</b><small>{text}</small></button>
);
export type Strich = [number, number][];
/** Unterschreiben mit dem Finger. Liefert Striche statt eines Bildes: klein, und in jeder Größe scharf */
export const Unterschrift = ({ striche, setzen }: { striche: Strich[]; setzen?: (s: Strich[]) => void }) => {
  const punkt = (e: PointerEvent): [number, number] => { const r = (e.currentTarget as Element).getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * 600), Math.round(((e.clientY - r.top) / r.height) * 200)]; };
  return <div class="unterschrift"><svg viewBox="0 0 600 200" preserveAspectRatio="none" role="img" aria-label="Hier mit dem Finger unterschreiben"
    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setzen?.([...striche, [punkt(e)]]); }}
    onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId) && striche.length) setzen?.([...striche.slice(0, -1), [...striche.at(-1)!, punkt(e)]]); }}>
    {striche.map((s, i) => <polyline key={i} points={(s.length > 1 ? s : [s[0]!, [s[0]![0] + 2, s[0]![1]]]).join(' ')} />)}</svg>
    {!striche.length && <span class="leise">Hier mit dem Finger unterschreiben</span>}</div>;
};

interface FeldAngaben { reihen?: number; gross?: boolean; mehrzeilig?: boolean; name: string; wert: string; setzen?: (t: string) => void; art?: 'text' | 'password' | 'date' | 'number' | 'search' | 'email'; hilfe?: string; falsch?: string; platzhalter?: string; ab?: string; ausfuellen?: string; aus?: boolean; ohneTitel?: boolean }
/** Bekommt nie von selbst den Fokus: Am Tablet ginge sonst ungefragt die Tastatur auf */
export const Feld = ({ name, wert, setzen, art = 'text', hilfe, falsch, platzhalter, ab, ausfuellen = 'off', aus, ohneTitel, gross, mehrzeilig, reihen = 3 }: FeldAngaben) => {
  const id = useId();
  return (
    <label class={falsch ? 'feld falsch' : 'feld'}>{!ohneTitel && name}
      {mehrzeilig ? <textarea rows={reihen} value={wert} placeholder={platzhalter} maxLength={reihen > 3 ? 20000 : 2000} data-gross={gross} aria-label={ohneTitel ? name : undefined} onInput={(e) => setzen?.(e.currentTarget.value)} /> : <input data-gross={gross} type={art as "text"} value={wert} placeholder={platzhalter} min={ab} autocomplete={ausfuellen as 'off'} disabled={aus} aria-label={ohneTitel ? name : undefined} aria-invalid={falsch ? true : undefined} aria-describedby={falsch || hilfe ? id : undefined} onInput={(e) => setzen?.(e.currentTarget.value)} />}
      {(falsch || hilfe) && <span class="hilfe" id={id}>{falsch || hilfe}</span>}
    </label>
  );
};
export interface Wahl { wert: string; name: string; gruppe?: string }
/** Auswahl aus vielen. Bei wenigen lieber Chips nehmen, die sieht man alle auf einmal */
export const Auswahl = ({ name, wert, wahl, setzen, hilfe, leer, ohneTitel }: { name: string; wert: string; wahl: Wahl[]; setzen?: (w: string) => void; hilfe?: string; leer?: string; ohneTitel?: boolean }) => {
  const gruppen = [...new Set(wahl.map((w) => w.gruppe ?? ''))]; const eine = (w: Wahl) => <option key={w.wert} value={w.wert}>{w.name}</option>;
  return <label class="feld">{!ohneTitel && name}<select aria-label={ohneTitel ? name : undefined} value={wert} onChange={(e) => setzen?.(e.currentTarget.value)}>{leer !== undefined && <option value="">{leer}</option>}{gruppen.map((g) => (g ? <optgroup key={g} label={g}>{wahl.filter((w) => w.gruppe === g).map(eine)}</optgroup> : wahl.filter((w) => !w.gruppe).map(eine)))}</select>{hilfe && <span class="hilfe">{hilfe}</span>}</label>;
};
/** Zahl mit Beschriftung für die Übersicht. Antippen führt dorthin */
export const Zahl = ({ zahl, text, art, onClick }: { zahl: ComponentChildren; text: string; art?: 'achtung' | 'gefahr'; onClick?: () => void }) => <button type="button" class={`zahl ${art ?? ''}`} onClick={onClick}><b>{zahl}</b><span>{text}</span></button>;
/** Vier Ziffern. Mit eigenen Tasten, damit am Tablet keine Tastatur aufgehen muss */
export const PinFeld = ({ wert, setzen, aus }: { wert: string; setzen?: (p: string) => void; aus?: boolean }) => (
  <div class="pin"><div role="status" aria-label={`${wert.length} von 4 Ziffern`}>{[0, 1, 2, 3].map((i) => <i key={i} class={i < wert.length ? 'voll' : ''} />)}</div>
    <div class="ziffern">{['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((z) => <button key={z} type="button" disabled={aus} onClick={() => wert.length < 4 && setzen?.(wert + z)}>{z}</button>)}<span /><button type="button" disabled={aus} onClick={() => wert.length < 4 && setzen?.(`${wert}0`)}>0</button><button type="button" aria-label="Letzte Ziffer löschen" disabled={aus} onClick={() => setzen?.(wert.slice(0, -1))}>⌫</button></div></div>
);
/** Balken mit Wert dahinter. Für Vergleiche in der Statistik */
export const Balken = ({ zeilen, einheit = '' }: { zeilen: [string, number][]; einheit?: string }) => { const max = Math.max(1, ...zeilen.map(([, n]) => n)); return <div class="balken">{zeilen.map(([k, n]) => <div key={k}><span>{k}</span><div>{n > 0 && <i style={{ width: `${(n / max) * 100}%` }} />}</div><b>{n.toLocaleString('de-DE')}{einheit}</b></div>)}</div>; };
/** Farben mal Monate: jede Zahl steht da, je kräftiger das Feld, desto mehr. null = nicht bekannt */
export const Farbtafel = ({ spalten, zeilen, summe }: { spalten: string[]; zeilen: { name: string; hex: string; werte: (number | null)[] }[]; summe?: boolean }) => {
  const max = Math.max(1, ...zeilen.flatMap((z) => z.werte.map((w) => w ?? 0)));
  return <div class="farbtafel" tabIndex={0} role="region" aria-label="Spraydosen nach Farbe und Monat"><table><thead><tr><th scope="col">Farbe</th>{spalten.map((s, i) => <th key={i} scope="col">{s}</th>)}{summe && <th scope="col">Zusammen</th>}</tr></thead>
    <tbody>{zeilen.map((z) => <tr key={z.name}><th scope="row"><i style={{ background: z.hex }} />{z.name}</th>{z.werte.map((w, i) => <td key={i} style={w ? { background: `color-mix(in srgb, var(--ausleihen) ${Math.round(10 + (w / max) * 35)}%, var(--flaeche))` } : undefined}>{w === null ? '–' : w || ''}</td>)}{summe && <td><b>{z.werte.reduce<number>((n, w) => n + (w ?? 0), 0)}</b></td>}</tr>)}</tbody></table></div>;
};
export const DateiFeld = ({ name, endungen, hilfe, setzen }: { name: string; endungen: string; hilfe?: string; setzen?: (f: File | null) => void }) => {
  const id = useId();
  return <label class="feld">{name}<input type="file" accept={endungen} aria-describedby={hilfe ? id : undefined} onChange={(e) => setzen?.(e.currentTarget.files?.[0] ?? null)} />{hilfe && <span class="hilfe" id={id}>{hilfe}</span>}</label>;
};
/** Knopf, der Fotos auswählt oder am Handy die Kamera öffnet. Ohne Text nur das Symbol, dann mit name */
export const FotoKnopf = ({ name, mehrere, aus, setzen, children }: Kinder & { name?: string; mehrere?: boolean; aus?: boolean; setzen?: (l: File[]) => void }) => (
  <label class="knopf fotoknopf"><Symbol name="kamera" />{children}<input type="file" accept="image/*" multiple={mehrere} disabled={aus} aria-label={name} onChange={(e) => { const l = [...(e.currentTarget.files ?? [])]; e.currentTarget.value = ''; if (l.length) setzen?.(l); }} /></label>
);
export const Hinweis = ({ art, rechts, children }: Kinder & { art?: 'gut' | 'achtung' | 'gefahr'; rechts?: ComponentChildren }) => (
  <div class={`hinweis ${art ?? ''}`} role={art === 'gefahr' ? 'alert' : 'status'}><Symbol name={art === 'gut' ? 'ok' : 'info'} /><span class="dehnen">{children}</span>{rechts}</div>
);
export const Leer = ({ symbol, titel, children }: Kinder & { symbol: SymbolName; titel: string }) => <div class="leer"><Symbol name={symbol} /><h2>{titel}</h2>{children}</div>;
/** Abschluss eines Ablaufs: Haken, ein klarer Satz, Weg weiter. Nie ein Name, der dort stehen bleibt */
export const Geschafft = ({ titel, text, children }: Kinder & { titel: string; text: string }) => <div class="mitte"><span class="haken"><Symbol name="ok" /></span><h1>{titel}</h1><p class="gross">{text}</p>{children}</div>;

/** Abschluss einer kurzen Aufgabe im selben Fenster */
export const FensterFertig = ({ titel, text, zu }: { titel: string; text: string; zu?: () => void }) => <Fenster titel={titel} fuss={<Knopf art="tat" onClick={zu}>Schließen</Knopf>}><div class="mitte"><span class="haken klein"><Symbol name="ok" /></span><p class="gross">{text}</p></div></Fenster>;
/** breit: für Formulare mit vielen Angaben */
export const Fenster = ({ titel, fuss, breit, children }: Kinder & { titel: string; fuss: ComponentChildren; breit?: boolean }) => {
  const id = useId();
  return <div class="schleier"><section class={breit ? 'fenster breit' : 'fenster'} role="dialog" aria-modal="true" aria-labelledby={id}><h2 id={id}>{titel}</h2><div>{children}</div><footer>{fuss}</footer></section></div>;
};
/** ok nennt die Tat. Zwei Knöpfe heißen nie gleich, darauf achtet der Baustein selbst */
export const Rueckfrage = ({ titel, text, ok, nein = 'Abbrechen', gefahr, ja, zu }: { titel: string; text: string; ok: string; nein?: string; gefahr?: boolean; ja?: () => void; zu?: () => void }) => {
  if (ok.trim().toLowerCase() === nein.trim().toLowerCase()) throw new Error(`Beide Knöpfe heißen „${ok}“`);
  return <Fenster titel={titel} fuss={<><Knopf onClick={zu}>{nein}</Knopf><Knopf art={gefahr ? 'gefahr' : 'tat'} onClick={ja}>{ok}</Knopf></>}><p>{text}</p></Fenster>;
};

export interface MenuePunkt { id: string; name: string; symbol: SymbolName; gruppe?: string; zahl?: number }
/** reiter stehen immer auf derselben Höhe, egal wie lang der Text ist, welche Knöpfe es gibt oder ob eine Meldung kommt. Am Handy deshalb gleich unter der Überschrift.
    Am Handy steckt das Menü hinter einem Knopf. scannen: öffnet dort die Kamera */
export const VerwaltungsSeite = ({ punkte, aktiv, wahl, titel, text, oben, reiter, children, fenster, scannen }: Kinder & { punkte: MenuePunkt[]; aktiv: string; wahl?: (id: string) => void; titel: string; text: string; oben?: ComponentChildren; reiter?: ComponentChildren; fenster?: ComponentChildren; scannen?: () => void }) => {
  const [offen, setOffen] = useState(false); const [auf, setAuf] = useState(false); const hilfe = HILFE_VERWALTUNG[aktiv]; const zahl = punkte.reduce((n, p) => n + (p.zahl ?? 0), 0);
  const menue = useRef<HTMLElement>(null); useLayoutEffect(() => { menue.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }); }, [aktiv, offen]); // passt das Menü nicht ganz, ist der gewählte Punkt trotzdem zu sehen
  return <div class="verwaltung" data-bereich="verwaltung">
    <nav ref={menue} class={offen ? 'menue offen' : 'menue'} aria-label="Verwaltung"><div class="kopfleiste"><button type="button" aria-expanded={offen} onClick={() => setOffen(!offen)}><Symbol name={offen ? 'x' : 'menue'} /> Menü{!offen && !!zahl && <i aria-hidden="true">{zahl}</i>}</button>{scannen && <button type="button" onClick={() => { setOffen(false); scannen(); }}><Symbol name="kamera" /> Scannen</button>}</div>
      <div class="punkte">{punkte.map((p) => <>{p.gruppe && <small>{p.gruppe}</small>}<button key={p.id} type="button" aria-current={p.id === aktiv ? 'page' : undefined} onClick={() => { setOffen(false); wahl?.(p.id); }}><Symbol name={p.symbol} /> {p.name}{!!p.zahl && <i aria-hidden="true">{p.zahl}</i>}</button></>)}</div></nav>
    <main class={reiter ? 'inhalt mit-reitern' : 'inhalt'}><div class="reihe"><div class="dehnen"><h1>{titel}</h1><p class="leise">{text}</p></div>{reiter ? oben && <div class="reihe oben">{oben}</div> : oben}{hilfe && <Fragezeichen onClick={() => setAuf(true)} />}</div>{reiter}{children}</main>
    {fenster}{hilfe && auf && <HilfeFenster hilfe={hilfe} zu={() => setAuf(false)} />}
  </div>;
};
