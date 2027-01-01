/* Text einer Anleitung, am Kiosk, in der Verwaltung und auf Papier gleich */
import { fett, THEMEN, zerlegen, type Teil } from '../kern/anleitung.ts';
import { Kabelplan } from './Kabelplan.tsx';
import { Strichcode } from './Strichcode.tsx';
import { Hinweis, Kennzeichen, Zeile } from './index.tsx';
import { THEMA } from './themen.ts';

export const BLATTFARBEN: Record<string, [string, string]> = { tuerkis: ['Türkis', '#137f8c'], rot: ['Rot', '#9a2416'], lila: ['Lila', '#651894'], schwarz: ['Schwarz', '#1b2433'] };
const Zeichen = ({ t }: { t: string }) => <>{t.split('\n').map((z, i) => <>{i > 0 && <br />}{fett(z).map((x, j) => (j % 2 ? <b key={j}>{x}</b> : x))}</>)}</>;
export const ZEICHEN: Record<string, string> = { zuzweit: 'Zu zweit', schwer: 'Schwer', wind: 'Nicht bei Wind', strom: 'Strom', trocken: 'Trocken halten', laut: 'Laut', feuer: 'Feuer', heiss: 'Heiß', aufsicht: 'Nur mit Aufsicht', maske: 'Maske tragen', lueften: 'Lüften', handschuhe: 'Handschuhe', brille: 'Schutzbrille' };
type Angaben = { personen?: string; dauer?: string; alter?: string; zeichen?: string[] } | undefined;
/** „2 Personen“, „10 Minuten“, „ab 12“ und die Warnzeichen, jeweils nur, was eingetragen ist */
export const anleitungsangaben = (s: Angaben): { info: string[]; achtung: string[] } => ({ info: [s?.personen && `${s.personen}${/^[\d\s–-]+$/.test(s.personen) ? (s.personen.trim() === '1' ? ' Person' : ' Personen') : ''}`, s?.dauer, s?.alter].filter((x): x is string => !!x), achtung: (s?.zeichen ?? []).flatMap((z) => ZEICHEN[z] ?? []) });
export function Anleitungskopf({ stil }: { stil: Angaben }) {
  const { info, achtung } = anleitungsangaben(stil);
  return info.length || achtung.length ? <div class="umbruch">{achtung.map((t) => <Kennzeichen key={t} art="achtung">{t}</Kennzeichen>)}{info.map((t) => <Kennzeichen key={t}>{t}</Kennzeichen>)}</div> : null;
}
/** text oder schon zerlegte teile. abhaken: Die Punkte mit Kästchen lassen sich antippen */
export function Anleitungstext({ text = '', teile, bild, gross, farbe, haken, abhaken }: { text?: string; teile?: Teil[]; bild: (kennung: string) => string | null; gross?: boolean; farbe?: string; haken?: Set<string>; abhaken?: (punkt: string) => void }) {
  const foto = (k: string | undefined) => { const f = k && bild(k); return f ? <img src={f} alt="" crossOrigin="anonymous" /> : null; };
  return <div class={gross ? 'anleitung riesig' : 'anleitung'} style={{ '--blatt': BLATTFARBEN[farbe ?? '']?.[1] ?? BLATTFARBEN.tuerkis![1] } as never}>{(teile ?? zerlegen(text)).map((t, i) => {
    if (t.art === 'haken' && abhaken) return t.punkte.map((p) => <Zeile key={p.text} symbol="info" titel={p.text.replaceAll('**', '')} haken={!!haken?.has(p.text)} onClick={() => abhaken(p.text)} />);
    switch (t.art) {
      case 'titel': return <h3 key={i}>{t.text}</h3>;
      case 'achtung': return <Hinweis key={i} art="achtung"><Zeichen t={t.text} /></Hinweis>;
      case 'tipp': return <Hinweis key={i}><Zeichen t={t.text} /></Hinweis>;
      case 'absatz': return <p key={i}><Zeichen t={t.text} /></p>;
      case 'kabel': return <Kabelplan key={i} zeilen={t.punkte.map((p) => p.text)} />;
      case 'linie': return <hr key={i} />;
      case 'bild': return foto(t.bild);
      case 'schritte': return <ol key={i} start={t.ab}>{t.punkte.map((p, j) => <li key={j}><Zeichen t={p.text} />{foto(p.bild)}</li>)}</ol>;
      default: return <ul key={i} class={t.art === 'haken' ? 'haken-liste' : undefined}>{t.punkte.map((p, j) => <li key={j}><Zeichen t={p.text} /></li>)}</ul>;
    }
  })}</div>;
}
/** Aufteilung auf dem Papier. Kompakt passt als Karte in den Deckel einer Box */
export const AUFTEILUNG: Record<string, string> = { liste: 'Liste', bilder: 'Bildkarten', kompakt: 'Kompakt' };
/** So kommt sie aufs Papier. anhaenge: Fotos der Papier-Anleitung, jedes bekommt eine eigene Seite. code: zum Scannen am Tablet. kopffoto: So erkennt man gleich, worum es geht */
export function Anleitungsblatt({ a, zu, bild, anhaenge, code, kopffoto, stand }: { a: { titel: string; text?: string; stil?: { farbe?: string; gross?: boolean; layout?: string; thema?: string; strichcode?: boolean; foto?: boolean } & NonNullable<Angaben> }; zu: string[]; bild: (kennung: string) => string | null; anhaenge: string[]; code?: string | null; kopffoto?: string | null; stand?: string }) {
  const s = a.stil ?? {}; const { info, achtung } = anleitungsangaben(s); const thema = s.thema && THEMEN[s.thema]?.name;
  return <div class={`blatt anl ${AUFTEILUNG[s.layout ?? ''] ? s.layout : 'liste'}`} style={{ '--blatt': (BLATTFARBEN[s.farbe ?? ''] ?? BLATTFARBEN.tuerkis!)[1] } as never}>
    <div class="kopf"><div class="dehnen"><img class="logo" src={`./logos/${THEMA.logoDunkel}`} alt="" />{thema && <p>{thema}</p>}<h1>{a.titel}</h1>{!!zu.length && <p>Gehört zu: {zu.join(', ')}</p>}</div>{s.foto && kopffoto && <img class="worum" src={kopffoto} alt="" crossOrigin="anonymous" />}{s.strichcode !== false && code && <Strichcode code={code} />}</div>
    {!!(info.length + achtung.length) && <p><b>{[...info, ...achtung].join(' · ')}</b></p>}
    {a.text && <Anleitungstext text={a.text} bild={bild} gross={s.gross} farbe={s.farbe} />}
    {anhaenge.map((f, i) => <figure class={a.text || i ? 'papier neu' : 'papier'} key={f}><img src={f} alt="" crossOrigin="anonymous" />{anhaenge.length > 1 && <figcaption>{a.titel} · Seite {i + 1} von {anhaenge.length}</figcaption>}</figure>)}
    <p class="stand">{THEMA.organisation}{stand && ` · Stand ${stand}`} · Bitte nach Gebrauch wieder in die Box legen.</p></div>;
}
