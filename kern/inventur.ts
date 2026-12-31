/* Inventur: vergleicht, was gezählt wurde, mit dem, was laut Liste da sein müsste */
export interface Zaehlding { id: number; name: string; gesamtzahl: number; ausgeliehen: number; platz: string | null }
export interface Abweichung { id: number; name: string; soll: number; ist: number }
export interface Auswertung { gezaehlt: number; richtig: number; verliehen: number; offen: Zaehlding[]; abweichungen: Abweichung[] }

/** Was müsste im Regal liegen? Ausgeliehenes zählt nicht mit */
export const sollDa = (g: Pick<Zaehlding, 'gesamtzahl' | 'ausgeliehen'>): number => Math.max(0, g.gesamtzahl - g.ausgeliehen);
/** Gehört der Platz zum gezählten Bereich? „alle“, „R:A“ (ganzes Regal), „R:A:3“, „O:o1“, „box:5“ */
export const imBereich = (bereich: string, platz: string | null, box: number | null): boolean =>
  bereich === 'alle' || bereich === `box:${box}` || bereich === `B:${box}` || (platz !== null && (platz === bereich || platz.startsWith(`${bereich}:`)));

export function auswerten(dinge: Zaehlding[], gezaehlt: ReadonlyMap<number, number>): Auswertung {
  const r: Auswertung = { gezaehlt: 0, richtig: 0, verliehen: 0, offen: [], abweichungen: [] };
  for (const g of dinge) {
    const ist = gezaehlt.get(g.id); const soll = sollDa(g); r.verliehen += g.ausgeliehen;
    if (ist === undefined) { if (soll) r.offen.push(g); continue; } // Was ganz ausgeliehen ist, muss niemand suchen
    r.gezaehlt++;
    if (ist === soll) r.richtig++; else r.abweichungen.push({ id: g.id, name: g.name, soll, ist });
  }
  return r;
}

/** Liegt es da, wo es hingehört? Ein Etikett kann auch die ganze Ebene meinen, auf der das Fach ist */
export const amPlatz = (soll: string[], fund: string): boolean => soll.some((p) => p === fund || p.startsWith(`${fund}:`) || fund.startsWith(`${p}:`));
export interface Fundding { id: number; box: number | null; soll: string[] }
/** Was lag woanders? fund: wo es gezählt wurde, kisten: wo eine Box stand. Der Inhalt einer Box zählt nicht extra, wenn die ganze Box woanders stand */
export const lagWoanders = <T extends Fundding>(dinge: T[], fund: ReadonlyMap<number, string>, kisten: ReadonlyMap<number, string>): T[] =>
  dinge.filter((g) => { const f = fund.get(g.id); return f !== undefined && !amPlatz(g.soll, f) && (g.box === null || kisten.get(g.box) !== f); });

// ---------- Bericht ----------
/** So stand es beim Abschließen da. platz und fund als Text: Regale können sich später ändern. weg: ausgeliehen */
export interface Berichtsteil { art?: 'box'; id: number; name: string; code?: string; platz?: string; fund?: string; soll?: number; ist?: number; weg?: number }
export interface Berichtszeile { name: string; code: string; platz: string; fund: string; soll: string; ist: string; ergebnis: string; gut: boolean }
/** Mehr nimmt der Server nicht an. Dann fehlt zuerst, was ohnehin gestimmt hat */
export const BERICHT_HOECHSTENS = 2000;
export const urteil = (t: Berichtsteil): string => [
  t.art === 'box' ? '' : t.ist === undefined ? (t.soll === 0 && t.weg ? 'ausgeliehen' : 'nicht gezählt') : t.soll === undefined ? 'gezählt' : t.ist === t.soll ? 'stimmt' : t.ist < t.soll ? (t.soll - t.ist === 1 ? 'es fehlt 1' : `es fehlen ${t.soll - t.ist}`) : `${t.ist - t.soll} mehr als erwartet`,
  t.fund ? (t.platz ? (t.art === 'box' ? 'stand woanders' : 'lag woanders') : 'hatte keinen Platz') : '',
].filter(Boolean).join(', ');
export const berichtszeile = (t: Berichtsteil): Berichtszeile => { const ergebnis = urteil(t); return { name: t.name, code: t.code ?? '', platz: t.platz ?? '', fund: t.fund ?? '', soll: String(t.soll ?? ''), ist: String(t.ist ?? ''), ergebnis, gut: /^(stimmt|ausgeliehen|gezählt)$/.test(ergebnis) }; };
export const kuerzen = (l: Berichtsteil[]): Berichtsteil[] => (l.length <= BERICHT_HOECHSTENS ? l : [...l.filter((t) => !berichtszeile(t).gut), ...l.filter((t) => berichtszeile(t).gut)].slice(0, BERICHT_HOECHSTENS));

/** Inventuren aus der bisherigen App. Ihr Ergebnis liegt verschlüsselt bei und wird nur auf dem Gerät gelesen */
export interface AlterFund { typ?: string; id?: number; menge?: number | null }
export interface AltesErgebnis { funde?: AlterFund[] | null; ergebnis?: { zeilen?: { typ?: string; id?: number; name?: string; barcode?: string | null; soll_text?: string; ist_text?: string; status?: string; info?: string }[]; bereich_text?: string } | null }
const ALT: Record<string, string> = { ok: 'gefunden', unvollstaendig: 'Inhalt unvollständig', falsch: 'lag woanders', ohne_platz: 'hatte keinen Platz', verliehen: 'ausgeliehen', fehlt: 'nicht gefunden', offen: 'nicht gezählt' };
export function altBericht(a: AltesErgebnis | undefined): Berichtszeile[] | null {
  if (!Array.isArray(a?.ergebnis?.zeilen)) return null;
  const funde = new Map((a.funde ?? []).map((f) => [`${f.typ}:${f.id}`, f.menge]));
  return a.ergebnis.zeilen.map((z) => { const s = String(z.status ?? ''); return { name: z.name ?? '', code: z.barcode ?? '', platz: z.soll_text ?? '', fund: ['falsch', 'ohne_platz'].includes(s) ? z.ist_text ?? '' : '', soll: '', ist: String(funde.get(`${z.typ}:${z.id}`) ?? ''), ergebnis: [ALT[s] ?? s, z.info].filter(Boolean).join(' · '), gut: s === 'ok' || s === 'verliehen' }; });
}
