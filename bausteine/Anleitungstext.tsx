/* Text einer Anleitung, am Kiosk, in der Verwaltung und auf Papier gleich */
import { fett, zerlegen } from '../kern/anleitung.ts';
import { Hinweis, Kennzeichen } from './index.tsx';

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
export function Anleitungstext({ text, bild, gross, farbe }: { text: string; bild: (kennung: string) => string | null; gross?: boolean; farbe?: string }) {
  const foto = (k: string | undefined) => { const f = k && bild(k); return f ? <img src={f} alt="" crossOrigin="anonymous" /> : null; };
  return <div class={gross ? 'anleitung riesig' : 'anleitung'} style={{ '--blatt': BLATTFARBEN[farbe ?? '']?.[1] ?? BLATTFARBEN.tuerkis![1] } as never}>{zerlegen(text).map((t, i) => {
    switch (t.art) {
      case 'titel': return <h3 key={i}>{t.text}</h3>;
      case 'achtung': return <Hinweis key={i} art="achtung"><Zeichen t={t.text} /></Hinweis>;
      case 'tipp': return <Hinweis key={i}><Zeichen t={t.text} /></Hinweis>;
      case 'absatz': return <p key={i}><Zeichen t={t.text} /></p>;
      case 'linie': return <hr key={i} />;
      case 'bild': return foto(t.bild);
      case 'schritte': return <ol key={i} start={t.ab}>{t.punkte.map((p, j) => <li key={j}><Zeichen t={p.text} />{foto(p.bild)}</li>)}</ol>;
      default: return <ul key={i} class={t.art === 'haken' ? 'haken-liste' : undefined}>{t.punkte.map((p, j) => <li key={j}><Zeichen t={p.text} /></li>)}</ul>;
    }
  })}</div>;
}
