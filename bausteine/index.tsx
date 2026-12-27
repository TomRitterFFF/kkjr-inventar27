/* Bausteine für alle Seiten. Aussehen: gestaltung.css. Fehlt etwas, kommt es hierher und in die Muster, nicht nur auf die eine Seite. */
import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import { Symbol, type SymbolName } from './Symbol.tsx';
import { THEMA } from './themen.ts';

export { Symbol, type SymbolName };
type Kinder = { children?: ComponentChildren };
export type Bereich = 'zurueck' | 'verwaltung' | 'stoebern';

interface KnopfAngaben extends Kinder { art?: 'haupt' | 'tat' | 'gefahr'; symbol?: SymbolName; symbolRechts?: SymbolName; dehnen?: boolean; aus?: boolean; onClick?: () => void; senden?: boolean }
/** art „haupt“ genau einmal je Seite; „gefahr“ nur für Löschen, Verwerfen, Ausmustern und Ersetzen */
export const Knopf = ({ art, symbol, symbolRechts, dehnen, aus, onClick, senden, children }: KnopfAngaben) => (
  <button type={senden ? 'submit' : 'button'} class={['knopf', art, dehnen && 'dehnen'].filter(Boolean).join(' ')} disabled={aus} onClick={onClick}>
    {symbol && <Symbol name={symbol} />}{children}{symbolRechts && <Symbol name={symbolRechts} />}
  </button>
);
export const Kachel = ({ symbol, titel, text, bereich, onClick }: { symbol: SymbolName; titel: string; text: string; bereich?: Bereich; onClick?: () => void }) => (
  <button type="button" class="kachel" data-bereich={bereich} onClick={onClick}><Symbol name={symbol} /><b>{titel}</b><span>{text}</span></button>
);
export const Marke = () => <span class="marke"><img src={`./logos/${THEMA.logoHell}`} alt={THEMA.kurz} />{THEMA.zusatz}</span>;

/** Gerüst: Leiste oben, Inhalt, Fuß mit „Zurück“ links und Haupt-Knopf rechts */
export const Seite = ({ bereich, start, links, mitte, rechts, fuss, children }: Kinder & { bereich?: Bereich; start?: boolean; links?: ComponentChildren; mitte?: ComponentChildren; rechts?: ComponentChildren; fuss?: ComponentChildren }) => (
  <div class="seite" data-bereich={bereich}>
    <header class={start ? 'leiste start' : 'leiste'}>{links ?? <Marke />}{mitte ?? <span />}{rechts ?? <span />}</header>
    <main class="inhalt">{children}</main>
    {fuss && <footer class="fuss">{fuss}</footer>}
  </div>
);
const SCHRITTE = ['Wählen', 'Angeben', 'Prüfen', 'Fertig'];
export const Schritte = ({ aktiv, namen = SCHRITTE }: { aktiv: number; namen?: string[] }) => (
  <ol class="schritte" aria-label="Schritte">{namen.map((n, i) => <li key={n} class={i + 1 === aktiv ? 'aktiv' : ''} aria-current={i + 1 === aktiv ? 'step' : undefined}><b>{i + 1 < aktiv ? <Symbol name="ok" /> : i + 1}</b>{n}</li>)}</ol>
);
export const Karte = ({ schmal, children }: Kinder & { schmal?: boolean }) => <section class={schmal ? 'karte schmal' : 'karte'}>{children}</section>;

export const Zeile = ({ symbol, titel, text, rechts, aktiv, onClick }: { symbol: SymbolName; titel: string; text?: string; rechts?: ComponentChildren; aktiv?: boolean; onClick?: () => void }) => {
  const innen = <><span class="bild"><Symbol name={symbol} /></span><span class="dehnen"><b>{titel}</b>{text && <small>{text}</small>}</span>{rechts}</>;
  return onClick ? <button type="button" class={aktiv ? 'zeile aktiv' : 'zeile'} onClick={onClick}>{innen}</button> : <div class={aktiv ? 'zeile aktiv' : 'zeile'}>{innen}</div>;
};
export const Kennzeichen = ({ art, children }: Kinder & { art?: 'gut' | 'achtung' | 'gefahr' }) => <span class={`marke-klein ${art ?? ''}`}>{children}</span>;
export const Chip = ({ an, onClick, children }: Kinder & { an: boolean; onClick?: () => void }) => <button type="button" class="chip" aria-pressed={an} onClick={onClick}>{children}</button>;
export const Reiter = ({ namen, aktiv, wahl }: { namen: string[]; aktiv: string; wahl?: (n: string) => void }) => (
  <div class="reiter" role="tablist">{namen.map((n) => <button key={n} type="button" role="tab" aria-selected={n === aktiv} onClick={() => wahl?.(n)}>{n}</button>)}</div>
);
export const Zaehler = ({ wert, bis, was, setzen }: { wert: number; bis: number; was: string; setzen?: (n: number) => void }) => (
  <span class="zaehler"><button type="button" aria-label={`${was}: weniger`} disabled={wert <= 0} onClick={() => setzen?.(wert - 1)}>−</button><b>{wert}</b>
    <button type="button" aria-label={`${was}: mehr`} disabled={wert >= bis} onClick={() => setzen?.(wert + 1)}>+</button></span>
);
export const Steckbrief = ({ zeilen }: { zeilen: [string, ComponentChildren][] }) => <dl class="steckbrief">{zeilen.map(([k, v]) => <><dt>{k}</dt><dd>{v}</dd></>)}</dl>;

interface FeldAngaben { name: string; wert: string; setzen?: (t: string) => void; art?: 'text' | 'password' | 'date' | 'number' | 'search'; hilfe?: string; falsch?: string; platzhalter?: string; ab?: string; ausfuellen?: string; aus?: boolean; ohneTitel?: boolean }
/** Bekommt nie von selbst den Fokus: Am Tablet ginge sonst ungefragt die Tastatur auf */
export const Feld = ({ name, wert, setzen, art = 'text', hilfe, falsch, platzhalter, ab, ausfuellen = 'off', aus, ohneTitel }: FeldAngaben) => {
  const id = useId();
  return (
    <label class={falsch ? 'feld falsch' : 'feld'}>{!ohneTitel && name}
      <input type={art as "text"} value={wert} placeholder={platzhalter} min={ab} autocomplete={ausfuellen as 'off'} disabled={aus} aria-label={ohneTitel ? name : undefined} aria-invalid={falsch ? true : undefined} aria-describedby={falsch || hilfe ? id : undefined} onInput={(e) => setzen?.(e.currentTarget.value)} />
      {(falsch || hilfe) && <span class="hilfe" id={id}>{falsch || hilfe}</span>}
    </label>
  );
};
export const DateiFeld = ({ name, endungen, hilfe, setzen }: { name: string; endungen: string; hilfe?: string; setzen?: (f: File | null) => void }) => {
  const id = useId();
  return <label class="feld">{name}<input type="file" accept={endungen} aria-describedby={hilfe ? id : undefined} onChange={(e) => setzen?.(e.currentTarget.files?.[0] ?? null)} />{hilfe && <span class="hilfe" id={id}>{hilfe}</span>}</label>;
};
export const Hinweis = ({ art, rechts, children }: Kinder & { art?: 'gut' | 'achtung' | 'gefahr'; rechts?: ComponentChildren }) => (
  <div class={`hinweis ${art ?? ''}`} role={art === 'gefahr' ? 'alert' : 'status'}><Symbol name={art === 'gut' ? 'ok' : 'info'} /><span class="dehnen">{children}</span>{rechts}</div>
);
export const Leer = ({ symbol, titel, children }: Kinder & { symbol: SymbolName; titel: string }) => <div class="leer"><Symbol name={symbol} /><h2>{titel}</h2>{children}</div>;
/** Abschluss eines Ablaufs: Haken, ein klarer Satz, Weg weiter. Nie ein Name, der dort stehen bleibt */
export const Geschafft = ({ titel, text, children }: Kinder & { titel: string; text: string }) => <div class="mitte"><span class="haken"><Symbol name="ok" /></span><h1>{titel}</h1><p class="gross">{text}</p>{children}</div>;

export const Fenster = ({ titel, fuss, children }: Kinder & { titel: string; fuss: ComponentChildren }) => {
  const id = useId();
  return <div class="schleier"><section class="fenster" role="dialog" aria-modal="true" aria-labelledby={id}><h2 id={id}>{titel}</h2><div>{children}</div><footer>{fuss}</footer></section></div>;
};
/** ok nennt die Tat. Zwei Knöpfe heißen nie gleich, darauf achtet der Baustein selbst */
export const Rueckfrage = ({ titel, text, ok, nein = 'Abbrechen', gefahr, ja, zu }: { titel: string; text: string; ok: string; nein?: string; gefahr?: boolean; ja?: () => void; zu?: () => void }) => {
  if (ok.trim().toLowerCase() === nein.trim().toLowerCase()) throw new Error(`Beide Knöpfe heißen „${ok}“`);
  return <Fenster titel={titel} fuss={<><Knopf onClick={zu}>{nein}</Knopf><Knopf art={gefahr ? 'gefahr' : 'tat'} onClick={ja}>{ok}</Knopf></>}><p>{text}</p></Fenster>;
};

export interface MenuePunkt { id: string; name: string; symbol: SymbolName; gruppe?: string }
export const VerwaltungsSeite = ({ punkte, aktiv, wahl, titel, text, oben, children, fenster }: Kinder & { punkte: MenuePunkt[]; aktiv: string; wahl?: (id: string) => void; titel: string; text: string; oben?: ComponentChildren; fenster?: ComponentChildren }) => (
  <div class="verwaltung" data-bereich="verwaltung">
    <nav class="menue" aria-label="Verwaltung">{punkte.map((p) => <>{p.gruppe && <small>{p.gruppe}</small>}<button key={p.id} type="button" aria-current={p.id === aktiv ? 'page' : undefined} onClick={() => wahl?.(p.id)}><Symbol name={p.symbol} /> {p.name}</button></>)}</nav>
    <main class="inhalt"><div class="reihe"><div class="dehnen"><h1>{titel}</h1><p class="leise">{text}</p></div>{oben}</div>{children}</main>
    {fenster}
  </div>
);
