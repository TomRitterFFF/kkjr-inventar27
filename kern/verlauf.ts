/*
 * Verlauf eines Gegenstands oder einer Box: Schäden, Reparaturen und Änderungen aus vier Quellen in einer Liste. Einträge der früheren App,
 * neue Einträge des Teams, Meldungen bei Rückgaben und das, was der Server selbst vermerkt.
 */
export const WORTE = { schaden: 'Schaden', fehlt: 'Fehlte', repariert: 'Repariert', pruefung: 'Geprüft', notiz: 'Notiz', status: 'Zustand', aufgefuellt: 'Aufgefüllt', gezaehlt: 'Gezählt', mindest: 'Mindestbestand', aenderung: 'Geändert' } as const;
export type Art = keyof typeof WORTE;
/** Das alles hat mit dem Zustand zu tun, der Rest ist Buchführung */
export const ZUSTAND: Art[] = ['schaden', 'fehlt', 'repariert', 'pruefung', 'notiz'];
export interface Punkt { zeit: string; art: Art; text: string; offen?: boolean; /** eigener Eintrag, lässt sich löschen */ eigen?: { id: number; fassung: number } }
export interface Teil { art: 'gegenstand' | 'box'; id: number; name: string; box?: { id: number; name: string } | null; /** Gegenstände in der Box */ inhalt?: { id: number; name: string }[] }

interface AlteMeldung { typ?: string; id?: number; name?: string; kaputt?: string | null; fehlt?: { artikel_id?: number; menge?: number; name?: string }[] }
/** In der früheren App sind die Einzelheiten eine Liste, in der neuen ein Text */
export interface Meldetext { meldung_details?: string | AlteMeldung[]; zustand_rueckgabe?: string; wunsch?: string }
const fehlend = (d: AlteMeldung) => (d.fehlt ?? []).map((f) => `${f.menge ?? 1} × ${f.name ?? 'etwas'}`).join(', ');
export function meldetext(t: Meldetext | undefined): string {
  if (!t) return ''; const d = t.meldung_details; if (typeof d === 'string' && d) return d;
  const l = Array.isArray(d) ? d.flatMap((x) => [x.kaputt && `${x.name ?? 'Etwas'}: kaputt – ${x.kaputt}`, fehlend(x) && `${x.name ?? 'Etwas'}: fehlt – ${fehlend(x)}`]).filter((x): x is string => !!x) : [];
  return [l.length ? l.join('\n') : t.zustand_rueckgabe, t.wunsch].filter(Boolean).join('\n');
}
/** Welche Teile nennt eine Meldung der früheren App? */
export const alteZiele = (t: Meldetext | undefined): { art: 'gegenstand' | 'box'; id: number; kaputt: boolean; fehlt: boolean }[] => (Array.isArray(t?.meldung_details) ? t.meldung_details : [])
  .filter((x) => typeof x.id === 'number' && (x.kaputt || x.fehlt?.length)).map((x) => ({ art: x.typ === 'box' ? 'box' : 'gegenstand', id: x.id!, kaputt: !!x.kaputt, fehlt: !!x.fehlt?.length }));

export interface Meldung { datum: string; offen: boolean; gemeldet?: { gegenstand: number; kaputt?: boolean; fehlt?: boolean }[]; text?: Meldetext }
const UNLESBAR = 'Der Text ist nicht sichtbar';
export function ausMeldung(x: Teil, m: Meldung): Punkt[] {
  const p = (art: Art, text: string): Punkt => ({ zeit: m.datum, art, text, offen: m.offen }); const d = m.text?.meldung_details;
  if (m.gemeldet) { // neue App: Was gemeldet wurde, steht offen dabei, der Wortlaut nicht
    const zeilen = typeof d === 'string' ? d.split('\n') : [];
    return m.gemeldet.flatMap((g) => {
      const name = x.art === 'gegenstand' ? (g.gegenstand === x.id ? x.name : null) : x.inhalt?.find((y) => y.id === g.gegenstand)?.name; if (!name) return [];
      const satz = (wort: string) => { const z = zeilen.find((y) => y.startsWith(`${name}: ${wort}`)) ?? (m.gemeldet!.length === 1 ? zeilen.find((y) => y.includes(`: ${wort} – `)) : undefined); if (!z) return UNLESBAR; const kurz = z.slice(z.indexOf(`: ${wort}`) + wort.length + 2).replace(/^ – /, '') || 'ohne Beschreibung'; return x.art === 'box' ? `${name}: ${kurz}` : kurz; };
      return [...(g.kaputt ? [p('schaden', satz('kaputt'))] : []), ...(g.fehlt ? [p('fehlt', satz('fehlt'))] : [])];
    });
  }
  if (Array.isArray(d)) return d.flatMap((y) => {
    const selbst = y.typ === (x.art === 'box' ? 'box' : 'artikel') && y.id === x.id; const ausBox = x.art === 'gegenstand' && !!x.box && y.typ === 'box' && y.id === x.box.id;
    const fehlt = (y.fehlt ?? []).filter((f) => (x.art === 'gegenstand' ? f.artikel_id === x.id : selbst));
    return [...((selbst || ausBox) && y.kaputt ? [p('schaden', ausBox ? `Box „${x.box!.name}“: ${y.kaputt}` : y.kaputt)] : []), ...(fehlt.length ? [p('fehlt', fehlend({ fehlt }))] : [])];
  });
  return (m.text?.zustand_rueckgabe ?? '').split('\n').filter((z) => z.startsWith(`${x.name}:`) || (!!x.box && z.startsWith(`${x.box.name}:`))).map((z) => p('schaden', z));
}
/** Einträge der früheren App. Unbekannte Arten gelten als Notiz, damit nichts verschwindet */
export const ausFrueher = (l: unknown): Punkt[] => (Array.isArray(l) ? l : []).filter((h): h is Record<string, unknown> => !!h && typeof h === 'object').map((h) => ({ zeit: String(h.datum ?? ''), art: (String(h.typ) in WORTE ? h.typ : 'notiz') as Art, text: String(h.text ?? '') }));
export const ausServer = (l: { zeit: string; was: string }[]): Punkt[] => l.map((h) => { const [, wort, rest] = /^(Aufgefüllt|Gezählt|Zustand): (.*)$/.exec(h.was) ?? []; return { zeit: h.zeit, art: wort === 'Aufgefüllt' ? 'aufgefuellt' : wort === 'Gezählt' ? 'gezaehlt' : wort ? 'status' : 'aenderung', text: rest ?? h.was }; });
/** Das Neueste zuerst */
export const sortiert = (l: Punkt[]): Punkt[] => { const t = (p: Punkt) => p.zeit.replace(' ', 'T'); return [...l].sort((a, b) => t(b).localeCompare(t(a))); };
