/* Text einer Anleitung in Teile zerlegen. Dieselbe Schreibweise wie in der bisherigen App, damit alle Texte weiter stimmen */
export type Teil =
  | { art: 'titel' | 'achtung' | 'tipp' | 'absatz'; text: string }
  | { art: 'schritte'; ab: number; punkte: { text: string; bild?: string }[] }
  | { art: 'punkte' | 'haken' | 'kabel'; punkte: { text: string }[] }
  | { art: 'bild'; bild: string } | { art: 'linie' };

const KABEL_AN = /^(?:\[\s*verkabelung[^\]]*\]|```\s*(?:verkabelung|kabel|plan)\b.*)$/i; const KABEL_AUS = /^(?:\[\s*\/\s*verkabelung\s*\]|```)$/i;
export function zerlegen(text: string): Teil[] {
  const r: Teil[] = []; let kabel: { text: string }[] | null = null; let neuerAbsatz = true;
  const punkt = (art: 'punkte' | 'haken', t: string) => { const l = r.at(-1); if (l?.art === art && !neuerAbsatz) l.punkte.push({ text: t }); else r.push({ art, punkte: [{ text: t }] }); };
  for (const roh of text.split(/\r?\n/)) {
    const z = roh.trim().replace(/ - /g, ' – ').replace(/\.{3}/g, '…'); let m: RegExpExecArray | null;
    if (kabel) { if (KABEL_AUS.test(z)) kabel = null; else if (z) kabel.push({ text: z.replace(/\s*(?:-{1,2}>|=>|→)\s*/g, ' → ') }); continue; }
    if (KABEL_AN.test(z)) { kabel = []; r.push({ art: 'kabel', punkte: kabel }); continue; }
    if (!z) { neuerAbsatz = true; continue; }
    const letzte = r.at(-1);
    if ((m = /^\[Bild:([a-z0-9]{4,20})\]$/i.exec(z))) { if (letzte?.art === 'schritte') letzte.punkte.at(-1)!.bild = m[1]!; else r.push({ art: 'bild', bild: m[1]! }); }
    else if (/^-{3,}$/.test(z)) r.push({ art: 'linie' });
    else if ((m = /^#{1,3}\s*(.+)$/.exec(z))) r.push({ art: 'titel', text: m[1]! });
    else if ((m = /^!+\s*(.+)$/.exec(z) ?? /^(?:[-*•–]\s+)?(?:\*\*)?(?:achtung|vorsicht|warnung)\s*(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.+)$/i.exec(z))) r.push({ art: 'achtung', text: m[1]! });
    else if ((m = /^(?:[-*•–]\s+)?(?:\*\*)?(?:tipp|hinweis|info)\s*(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.+)$/i.exec(z))) r.push({ art: 'tipp', text: m[1]! });
    else if ((m = /^(\d+)[.)]\s+(.+)$/.exec(z))) { if (letzte?.art === 'schritte' && Number(m[1]) === letzte.ab + letzte.punkte.length) letzte.punkte.push({ text: m[2]! }); else r.push({ art: 'schritte', ab: Number(m[1]), punkte: [{ text: m[2]! }] }); }
    else if ((m = /^(?:[-*•–]\s+)?\[[ xX]?\]\s*(.+)$/.exec(z))) punkt('haken', m[1]!);
    else if ((m = /^[-*•–]\s+(.+)$/.exec(z))) punkt('punkte', m[1]!);
    else if (letzte?.art === 'absatz' && !neuerAbsatz) letzte.text += `\n${z}`;
    else r.push({ art: 'absatz', text: z });
    neuerAbsatz = false;
  }
  return r;
}
/** Für „Schritt für Schritt“: jeder Schritt eine Seite, Punkte zum Abhaken zusammen. Überschriften beginnen eine neue */
export function seiten(teile: Teil[]): Teil[][] {
  const r: Teil[][] = []; let s: Teil[] = []; let voll = false; const neu = () => { if (s.length) r.push(s); s = []; voll = false; };
  for (const t of teile) {
    if (t.art === 'linie') continue;
    if (t.art === 'titel' && s.some((x) => x.art !== 'titel')) neu();
    if (t.art === 'schritte') t.punkte.forEach((p, i) => { if (voll) neu(); s.push({ art: 'schritte', ab: t.ab + i, punkte: [p] }); voll = true; });
    else { if (t.art === 'haken') { if (voll && s.at(-1)!.art !== 'haken') neu(); voll = true; } s.push(t); }
  }
  neu(); return r;
}
/** „**fett**“: jedes zweite Stück ist fett */
export const fett = (t: string): string[] => t.split(/\*\*(.+?)\*\*/);
