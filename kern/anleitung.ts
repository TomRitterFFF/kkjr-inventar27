/* Text einer Anleitung in Teile zerlegen. Dieselbe Schreibweise wie in der bisherigen App, damit alle Texte weiter stimmen */
export type Teil =
  | { art: 'titel' | 'achtung' | 'tipp' | 'absatz'; text: string }
  | { art: 'schritte'; ab: number; punkte: { text: string; bild?: string }[] }
  | { art: 'punkte' | 'haken' | 'kabel'; punkte: { text: string }[] }
  | { art: 'bild'; bild: string } | { art: 'linie' };

const KABEL_AN = /^(?:\[\s*verkabelung[^\]]*\]|```\s*(?:verkabelung|kabel|plan)\b.*)$/i; const KABEL_AUS = /^(?:\[\s*\/\s*verkabelung\s*\]|```)$/i;
/** Ein Aufzählungspunkt kann auch ein Arbeitsschritt sein („- **Aufklappen**: Zieh die Beine auseinander“), so schreiben es Schreib-KIs gern. Gilt nur, wo im Abschnitt keine nummerierten Schritte stehen: Dann ist die Liste wirklich eine Liste */
const ABLAUF = /bau|schritt|anleitung|so geht|vorgehen|durchführ|reinig|pflege|benutz|bedien|einricht|anschließ|starten|vorbereit|aufräum|ablauf/i; const SAMMLUNG = /pack|material|inhalt|zubehör|brauch|liste|teile|lieferumfang|benötigt|dabei/i;
const istSchritt = (t: string, abschnitt: string) => !SAMMLUNG.test(abschnitt) && (ABLAUF.test(abschnitt) || /^\*\*[^*]{2,60}\*\*\s*:\s*\S+(\s+\S+){2,}/.test(t));
export function zerlegen(text: string): Teil[] {
  const r: Teil[] = []; let kabel: { text: string }[] | null = null; let neuerAbsatz = true; let abschnitt = ''; let nr = 0;
  const zeilen = text.split(/\r?\n/); const nummeriertAb = (i: number) => { for (const z of zeilen.slice(i)) { if (/^\s*#/.test(z)) return false; if (/^\s*\d+[.)]\s/.test(z)) return true; } return false; }; let nummeriert = nummeriertAb(0);
  const schritt = (n: number, t: string) => { const l = r.at(-1); nr = n; if (l?.art === 'schritte' && n === l.ab + l.punkte.length) l.punkte.push({ text: t }); else r.push({ art: 'schritte', ab: n, punkte: [{ text: t }] }); };
  const punkt = (art: 'punkte' | 'haken', t: string) => { const l = r.at(-1); if (l?.art === art && !neuerAbsatz) l.punkte.push({ text: t }); else r.push({ art, punkte: [{ text: t }] }); };
  for (const [i, roh] of zeilen.entries()) {
    const z = roh.trim().replace(/ - /g, ' – ').replace(/\.{3}/g, '…'); let m: RegExpExecArray | null;
    if (kabel) { if (KABEL_AUS.test(z)) kabel = null; else if (z) kabel.push({ text: z.replace(/\s*(?:-{1,2}>|=>|→)\s*/g, ' → ') }); continue; }
    if (KABEL_AN.test(z)) { kabel = []; r.push({ art: 'kabel', punkte: kabel }); continue; }
    if (!z) { neuerAbsatz = true; continue; }
    const letzte = r.at(-1);
    if ((m = /^\[Bild:([a-z0-9]{4,20})\]$/i.exec(z))) { if (letzte?.art === 'schritte') letzte.punkte.at(-1)!.bild = m[1]!; else r.push({ art: 'bild', bild: m[1]! }); }
    else if (/^-{3,}$/.test(z)) r.push({ art: 'linie' });
    else if ((m = /^#{1,3}\s*(.+)$/.exec(z))) { r.push({ art: 'titel', text: m[1]! }); abschnitt = m[1]!; nr = 0; nummeriert = nummeriertAb(i + 1); }
    else if ((m = /^!+\s*(.+)$/.exec(z) ?? /^(?:[-*•–]\s+)?(?:\*\*)?(?:achtung|vorsicht|warnung)\s*(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.+)$/i.exec(z))) r.push({ art: 'achtung', text: m[1]! });
    else if ((m = /^(?:[-*•–]\s+)?(?:\*\*)?(?:tipp|hinweis|info)\s*(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.+)$/i.exec(z))) r.push({ art: 'tipp', text: m[1]! });
    else if ((m = /^(\d+)[.)]\s+(.+)$/.exec(z))) schritt(Number(m[1]), m[2]!);
    else if ((m = /^(?:[-*•–]\s+)?\[[ xX]?\]\s*(.+)$/.exec(z))) punkt('haken', m[1]!);
    else if ((m = /^[-*•–]\s+(.+)$/.exec(z))) { if (!nummeriert && istSchritt(m[1]!, abschnitt)) schritt(nr + 1, m[1]!); else punkt('punkte', m[1]!); }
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
/** Fotos einer Papier-Anleitung in der richtigen Reihenfolge. Sie heißen „anleitung:<id>:<Seite>“ */
export const papierfotos = (bilder: Record<string, string>, id: number): string[] => Object.entries(bilder).filter(([n]) => n.startsWith(`anleitung:${id}:`)).sort(([a], [b]) => Number(a.split(':')[2]) - Number(b.split(':')[2])).map(([, f]) => f);

// ---------- Baukasten: Text in Bausteine und zurück. Gespeichert wird immer der Text ----------
export type BausteinArt = 'schritt' | 'achtung' | 'tipp' | 'titel' | 'punkt' | 'haken' | 'absatz' | 'linie' | 'kabel' | 'bild';
export interface Baustein { art: BausteinArt; text: string; bild?: string }
export function inBausteine(text: string): Baustein[] {
  return zerlegen(text).flatMap((t): Baustein[] => {
    switch (t.art) {
      case 'schritte': return t.punkte.map((p) => ({ art: 'schritt', text: p.text, ...(p.bild ? { bild: p.bild } : {}) }));
      case 'punkte': return t.punkte.map((p) => ({ art: 'punkt', text: p.text }));
      case 'haken': return t.punkte.map((p) => ({ art: 'haken', text: p.text }));
      case 'kabel': return [{ art: 'kabel', text: t.punkte.map((p) => p.text).join('\n') }];
      case 'bild': return [{ art: 'bild', text: '', bild: t.bild }];
      case 'linie': return [{ art: 'linie', text: '' }];
      default: return [{ art: t.art, text: t.text }];
    }
  });
}
/** Leere Bausteine fallen weg. Schritte zählen nach jeder Überschrift wieder ab 1 */
export function ausBausteinen(l: Baustein[]): string {
  let nr = 0; const z: string[] = [];
  for (const { art, text, bild } of l) {
    const t = text.trim(); const eine = t.replace(/\s*\n\s*/g, ' ');
    if (art === 'linie') z.push('---'); else if (art === 'bild') { if (bild) z.push('', `[Bild:${bild}]`, ''); }
    else if (art === 'schritt') { if (t || bild) z.push(`${++nr}. ${eine || 'So sieht es aus:'}`); if (bild) z.push(`[Bild:${bild}]`); }
    else if (!t) continue;
    else if (art === 'titel') { z.push(`# ${eine}`); nr = 0; }
    else if (art === 'kabel') z.push('', '[Verkabelung]', ...t.split(/\s*\n\s*/), '[/Verkabelung]', '');
    else if (art === 'absatz') z.push('', t, '');
    else z.push(`${{ achtung: '!', tipp: 'Tipp:', punkt: '-', haken: '[ ]' }[art]} ${eine}`);
  }
  return z.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------- Vorlagen und Themen ----------
const b = (art: BausteinArt, text = ''): Baustein => ({ art, text });
/** Leere Bausteine zeigen, was hineingehört */
export const VORLAGEN: { name: string; thema?: string; bausteine: Baustein[] }[] = [
  { name: 'Aufbauen und abbauen', thema: 'aufbau', bausteine: [b('titel', 'Das ist dabei'), b('punkt'), b('titel', 'Aufbauen'), b('schritt'), b('schritt'), b('achtung'), b('titel', 'Abbauen'), b('schritt'), b('schritt'), b('titel', 'Zum Schluss'), b('haken', 'Alles wieder eingepackt?'), b('haken', 'Etwas kaputt? Bitte bei der Rückgabe melden.')] },
  { name: 'Technik anschließen', thema: 'technik', bausteine: [b('titel', 'Das brauchst du'), b('punkt'), b('titel', 'Anschließen'), b('schritt'), b('kabel'), b('achtung', 'Erst alles verbinden, dann einschalten.'), b('titel', 'Ausschalten'), b('schritt'), b('titel', 'Zum Schluss'), b('haken', 'Alle Kabel wieder dabei?')] },
  { name: 'Sicherheit', thema: 'sicherheit', bausteine: [b('achtung'), b('titel', 'Vor der Benutzung'), b('schritt'), b('titel', 'Bei der Benutzung'), b('schritt'), b('titel', 'Im Notfall'), b('schritt')] },
  { name: 'Kochen und Feuer', thema: 'kueche', bausteine: [b('achtung', 'Nie unbeaufsichtigt lassen. Löschmittel bereitstellen.'), b('titel', 'Das brauchst du'), b('punkt'), b('titel', 'Aufbauen und anzünden'), b('schritt'), b('titel', 'Ausmachen und abkühlen lassen'), b('schritt'), b('titel', 'Zum Schluss'), b('haken', 'Alles sauber und abgekühlt?')] },
  { name: 'Spielregeln', thema: 'spiel', bausteine: [b('titel', 'Darum geht es'), b('absatz'), b('titel', 'Das ist dabei'), b('punkt'), b('titel', 'So wird gespielt'), b('schritt'), b('schritt'), b('titel', 'Zum Schluss'), b('haken', 'Alle Teile wieder da?')] },
  { name: 'Liste zum Abhaken', bausteine: [b('haken'), b('haken'), b('haken')] },
];
/** Ein Thema setzt Farbe und passende Warnzeichen. worte: woran die App es an Überschrift und Gegenständen erkennt */
export const THEMEN: Record<string, { name: string; farbe: string; zeichen: string[]; personen?: string; worte: RegExp }> = {
  aufbau: { name: 'Zelt & Aufbau', farbe: 'tuerkis', zeichen: ['zuzweit', 'wind'], personen: '2', worte: /pavillon|zelt|bierzelt|garnitur|bühne|plane|tisch|bank|faltwand/i },
  technik: { name: 'Ton, Licht & Technik', farbe: 'lila', zeichen: ['strom', 'trocken'], worte: /lautsprecher|mikro|beamer|mischpult|licht|scheinwerfer|verstärker|leinwand|technik|musik|funkger/i },
  kueche: { name: 'Küche & Feuer', farbe: 'rot', zeichen: ['feuer', 'heiss', 'aufsicht'], worte: /koch|grill|gas|topf|pfanne|feuer|küche|waffel|popcorn/i },
  spiel: { name: 'Spiel & Sport', farbe: 'tuerkis', zeichen: [], worte: /spiel|ball|frisbee|kubb|schach|seil|sport|leibchen/i },
  kreativ: { name: 'Basteln & Graffiti', farbe: 'lila', zeichen: ['maske', 'lueften', 'handschuhe'], worte: /graffiti|spray|dose|bastel|kleber|schere|tonpapier|siebdruck/i },
  werkzeug: { name: 'Werkzeug & Geräte', farbe: 'schwarz', zeichen: ['handschuhe', 'brille'], worte: /werkzeug|bohr|säge|akku|leiter|hammer|kabeltrommel|verlängerung/i },
  sicherheit: { name: 'Erste Hilfe & Sicherheit', farbe: 'rot', zeichen: [], worte: /erste.?hilfe|verband|notfall|feuerlöscher|sicherheit/i },
};
export const themaVorschlag = (text: string): string | undefined => Object.keys(THEMEN).find((k) => THEMEN[k]!.worte.test(text));

// ---------- Schreib-KI: Auftrag zum Kopieren, Antwort einlesen ----------
/** Der Auftrag nennt nur Gegenstände, nie Menschen. Die App selbst schickt nichts ab, das macht ein Mensch */
export const kiAuftrag = ({ titel, dinge, thema }: { titel: string; dinge: string[]; thema?: string }): string => [
  `Schreibe eine kurze, leicht verständliche Anleitung auf Deutsch${titel.trim() ? `: „${titel.trim()}“` : ''}.`,
  'Sie ist für Jugendliche und Ehrenamtliche, die das zum ersten Mal machen. Sprich sie mit „du“ an.',
  ...(dinge.length ? [`Es geht um: ${dinge.join('; ')}.`] : []), ...(thema && THEMEN[thema] ? [`Bereich: ${THEMEN[thema].name}. Nenne die wichtigsten Sicherheitshinweise dafür.`] : []),
  'Falls ich ein Foto einer Papier-Anleitung mitschicke: Schreib sie in diesem Format ab und lass Unnötiges weg.', '',
  'Halte dich genau an dieses Format, ohne Einleitung, ohne Schlusssatz, ohne Tabellen und ohne Emojis:',
  'Arbeitsschritte: je eine Zeile, nummeriert mit „1. “, „2. “, kurz und mit dem Verb am Anfang.', 'Sicherheitshinweise: eigene Zeile, beginnt mit „Achtung:“.', 'Tipps: eigene Zeile, beginnt mit „Tipp:“.',
  'Abschnitte: Zeile mit „# “ davor, zum Beispiel „# Aufbauen“.', 'Material: Zeilen, die mit „- “ beginnen.', 'Zum Schluss eine Kontrolle zum Abhaken: Zeilen, die mit „[ ] “ beginnen.',
  'Werden Geräte verbunden, zusätzlich ein Block mit einer Verbindung je Zeile. Strom kommt immer von „Steckdose“ oder „Mehrfachsteckdose“:', '[Verkabelung]', 'Mikrofon 1 -> Mischpult (Kanal 1): XLR', 'Steckdose -> Mischpult: Strom', '[/Verkabelung]', '',
  'Beispiel:', '# Das ist dabei', '- Gestell', '# Aufbauen', '1. Nimm das Gestell zu zweit aus der Tasche.', 'Achtung: Nicht bei starkem Wind aufbauen.', '2. Zieh die Beine aus, bis sie hörbar einrasten.', 'Tipp: Erst die Ecken, dann die Mitte.', '# Zum Schluss', '[ ] Alles wieder in der Tasche?',
].join('\n');
const PFEIL = /\s(?:-{1,2}>|=>|→|⟶|➜)\s/;
/** Antworten halten sich nie ganz an das Format. Das hier macht daraus die Schreibweise der App */
export function kiLesen(antwort: string): string {
  const r: string[] = []; let kabel = false; let lose = false;
  const ohneFett = (t: string) => t.replace(/\*\*/g, '').replace(/:\s*$/, '').trim(); const zu = () => { if (lose) r.push('[/Verkabelung]'); lose = false; };
  for (const roh of antwort.split(/\r?\n/)) {
    let z = roh.replace(/\t/g, ' ').trim().replace(/^>\s*/, '').replace(/^(\d)\uFE0F?\u20E3\s*/, '$1. ').replace(/__(.+?)__/g, '**$1**').replace(/(^|[^*])\*(?![\s*])([^*]+?)\*(?!\*)/g, '$1$2'); let m: RegExpExecArray | null;
    if (kabel) { if (KABEL_AUS.test(z)) { r.push('[/Verkabelung]'); kabel = false; } else if (z) r.push(z.replace(/^(?:[-*•–]|\d+[.)])\s+/, '')); continue; }
    if (KABEL_AN.test(z)) { zu(); r.push('[Verkabelung]'); kabel = true; continue; }
    if (PFEIL.test(z)) { if (!lose) r.push('[Verkabelung]'); lose = true; r.push(z.replace(/^(?:[-*•–]|\d+[.)])\s+/, '').replace(/\*\*/g, '')); continue; }
    zu();
    if (/^```/.test(z) || /^\|/.test(z) || /^([-*_]\s*){3,}$/.test(z)) continue;
    const innen = z.replace(/^[-*•–+]\s+/, '').replace(/^(?:[⚠❗💡]\uFE0F?\s*)+/u, '');
    if ((m = /^(?:\[[ xX]?\]|☐|□|☑|✅)\s*(.+)$/u.exec(innen))) z = `[ ] ${m[1]!}`;
    else if ((m = /^#{1,6}\s*(.+)$/.exec(z))) z = `# ${ohneFett(m[1]!)}`;
    else if ((m = /^\**(?:achtung|wichtig|warnung|vorsicht|sicherheitshinweis|gefahr)\**\s*[:!–-]\s*\**\s*(.+)$/i.exec(innen)) ?? (m = /^[⚠❗]\uFE0F?\s*(.+)$/u.exec(z))) z = `! ${m[1]!}`;
    else if ((m = /^\**(?:tipp|hinweis|info|gut zu wissen)\**\s*[:!–-]\s*\**\s*(.+)$/i.exec(innen)) ?? (m = /^💡\s*(.+)$/u.exec(z))) z = `Tipp: ${m[1]!}`;
    else if ((m = /^\**schritt\s*(\d+)\**\s*[:.)–-]\s*\**\s*(.+)$/i.exec(z))) z = `${m[1]!}. ${m[2]!}`;
    else if ((m = /^\*\*([^*]{1,60})\*\*:?$/.exec(z))) z = `# ${ohneFett(m[1]!)}`;
    r.push(z);
  }
  zu(); if (kabel) r.push('[/Verkabelung]');
  return ausBausteinen(inBausteine(r.join('\n')));
}
