/*
 * Neuer Schlüssel für die Namen, zum Beispiel nach einem Diebstahl. Alles Verschlüsselte beider Bereiche öffnet dieses Gerät, verschlüsselt es
 * neu und legt es beim Server ab. Erst der letzte Schritt tauscht alles auf einmal. Der bisherige Schlüssel bleibt, mit dem neuen
 * verschlossen, auf dem Server: So lassen sich ältere Tagesstände und noch wartende Buchungen weiter öffnen.
 */
import * as S from '../kern/schluessel.ts';
import { nacheinander } from '../importieren/uebernehmen.ts';
import type { Sitzung } from './ablage.ts';
import { anmeldenMit, BEREICH, dienst, KeineVerbindung, rufen, ServerAbsage, wechselSetzen } from './server.ts';

const TABELLEN = ['boxen', 'gegenstaende', 'vorgaenge', 'positionen', 'eintraege', 'einstellungen', 'bilder', 'gruppen'];
const STUECK = 1_000_000;
interface Teil { geheim: string; zu: string }
interface AlterSchluessel { kennung: string; geheim: string }
type Privat = { schloss: string; privat: string };
const gebunden = (kennung: string) => `schluessel:${kennung}`;
const kennungVon = (geheim: string) => geheim.split('.')[1] ?? '';

/** Alle früheren Schlüssel. Öffnen kann sie nur, wer den heutigen hat */
async function alteHolen(mein: S.Schluessel): Promise<Map<string, Privat>> {
  const { alte } = await rufen<{ alte: AlterSchluessel[] }>('GET schluessel');
  return new Map(await Promise.all(alte.map(async (a) => [a.kennung, await S.oeffnen<Privat>(a.geheim, mein, gebunden(a.kennung))] as const)));
}
const laden = (p: Privat) => S.schluesselLaden({ schloss: p.schloss, privat: S.vonB64(p.privat) });
export async function alteSchluessel(mein: S.Schluessel): Promise<Map<string, S.Schluessel>> {
  const r = new Map<string, S.Schluessel>(); for (const [k, p] of await alteHolen(mein)) r.set(k, await laden(p)); return r;
}

/** Verschlüsselt neu, was der Server hat, und legt es dort ab. da merkt sich Erledigtes, damit ein zweiter Durchgang nur Neues holt */
async function umschliessen(bereiche: string[], oeffner: Map<string, S.Schluessel>, schloss: string, nurFremd: boolean, da: Set<string>, ohne: Set<string>, sagen: (n: number) => void): Promise<void> {
  let paket: Record<string, string> = {}; let gross = 0;
  const senden = async () => { if (!gross) return; const t = JSON.stringify({ teile: paket }); paket = {}; gross = 0; await rufen('POST schluesselteile', t, 60000); };
  for (const b of bereiche) for (const t of TABELLEN) for (let ab: number | null = 0; ab !== null;) {
    const r: { teile: Teil[]; weiter: number | null } = await rufen(`GET schluesselteile?bereich=${b}&tabelle=${t}&ab=${ab}${nurFremd ? '&fremd=1' : ''}`, undefined, 60000);
    await nacheinander(r.teile, 16, async (x) => {
      const h = await S.pruefwert(x.geheim); if (da.has(h) || ohne.has(h)) return;
      const k = oeffner.get(kennungVon(x.geheim)); const klar = k ? await S.oeffnen<unknown>(x.geheim, k, x.zu).then((wert) => ({ wert }), () => null) : null;
      if (!klar) return void ohne.add(h); // ließ sich schon vorher nicht lesen: bleibt, wie es ist
      const neu = await S.verschliessen(klar.wert, schloss, x.zu); paket[h] = neu; gross += neu.length; da.add(h);
    }, () => {});
    if (gross > STUECK) await senden();
    sagen(da.size); ab = r.weiter;
  }
  await senden();
}

export interface Vorbereitet { name: string; a: S.Anmeldung; alt: { schloss: string; privat: Uint8Array }; papier: string }
/** Schritt 1: Stimmt das Passwort? Ändert noch nichts */
export async function wechselVorbereiten(name: string, passwort: string): Promise<Vorbereitet> {
  const a = await S.ausPasswort(name, passwort, (await dienst()).salz);
  const { tresor } = await rufen<{ tresor: string }>('POST tresor', JSON.stringify({ eigenerBeweis: a.beweis }));
  return { name, a, alt: await S.tresorOeffnen(tresor, a.tresorSchluessel), papier: S.wiederherstellungNeu() };
}
/** Nicht sicher, ob der letzte Schritt noch ankam */
export class Ungewiss extends Error { constructor() { super('Die Verbindung brach genau beim letzten Schritt ab. Hebt beide Zettel auf und meldet euch neu an. Könnt ihr danach Namen lesen, ist alles in Ordnung.'); } }

/** Schritt 2: alles neu verschlüsseln und tauschen. Bis zum Schluss gilt der alte Schlüssel. Liefert die Zahl der Teile, die schon vorher unlesbar waren */
export async function wechselAusfuehren(v: Vorbereitet, sitzung: Sitzung, sagen: (t: string) => void): Promise<number> {
  const mein = await S.schluesselLaden(v.alt); const neu = await S.paarNeu();
  const alte = await alteHolen(mein); alte.set(await S.kennung(v.alt.schloss), { schloss: v.alt.schloss, privat: S.zuB64(v.alt.privat) });
  const oeffner = new Map<string, S.Schluessel>(); for (const [k, p] of alte) oeffner.set(k, await laden(p));
  const da = new Set<string>(); const ohne = new Set<string>();
  const inhalt = {
    schloss: neu.schloss, tresor: await S.tresorPacken(neu.privat, neu.schloss, v.a.tresorSchluessel), notTresor: await S.tresorPacken(neu.privat, neu.schloss, await S.ausWiederherstellung(v.papier)),
    alte: await Promise.all([...alte].map(async ([kennung, p]) => ({ kennung, geheim: await S.verschliessen(p, neu.schloss, gebunden(kennung)) }))), eigenerBeweis: v.a.beweis,
  };
  for (let versuch = 1; ; versuch++) {
    await umschliessen(['echt', 'probe'], oeffner, neu.schloss, false, da, ohne, (n) => sagen(`${n.toLocaleString('de-DE')} Teile sind neu verschlüsselt …`));
    sagen('Der Server tauscht jetzt alles auf einmal …');
    wechselSetzen(true);
    try { await rufen('POST schluesselwechsel', JSON.stringify({ ...inhalt, ohne: [...ohne] }), 120000); } catch (e) {
      if (e instanceof ServerAbsage && e.art === 'zwischendurch' && versuch < 8) { wechselSetzen(false); continue; } // gerade wurde gebucht: nur das Neue nachholen
      if (!(e instanceof KeineVerbindung)) { wechselSetzen(false); throw e; }
    }
    break;
  }
  // Der Server hat alle abgemeldet, auch dieses Gerät. Das neue Anmelden zeigt zugleich, ob der Wechsel wirklich ankam
  let s: Sitzung;
  try { s = await anmeldenMit(v.name, v.a, sitzung.geraetName); } catch (e) { wechselSetzen(false); throw e instanceof KeineVerbindung ? new Ungewiss() : e; }
  wechselSetzen(false, s);
  if (s.schluessel?.schloss !== neu.schloss) throw new Error('Der Wechsel kam nicht beim Server an. Es gilt weiter der bisherige Schlüssel. Den neuen Zettel braucht ihr nicht, versucht es später noch einmal.');
  return ohne.size;
}

/** Nach dem Zurückholen eines älteren Tagesstands: Dessen Namen sind vielleicht noch mit einem früheren Schlüssel verschlossen */
export async function nachverschliessen(mein: S.Schluessel): Promise<number> {
  const oeffner = await alteSchluessel(mein); const ohne = new Set<string>();
  await umschliessen([BEREICH], oeffner, mein.schloss, true, new Set(), ohne, () => {});
  return (await rufen<{ neu: number }>(`POST nachverschliessen?bereich=${BEREICH}`, JSON.stringify({ ohne: [...ohne] }), 60000)).neu;
}

const GEHEIM = /^G1\.([a-f0-9]{16})\./;
/** Wartende Buchungen, die vor dem Wechsel entstanden: dieselben Angaben, mit dem heutigen Schlüssel verschlossen */
export async function buchungUmschliessen<T extends { nummer: string; inhalt: string; wirkung: object }>(w: T, mein: S.Schluessel): Promise<T | null> {
  const jetzt = await S.kennung(mein.schloss); const fremd = (x: string) => { const m = GEHEIM.exec(x); return !!m && m[1] !== jetzt; };
  if (![...`${w.inhalt}${JSON.stringify(w.wirkung)}`.matchAll(/"G1\.([a-f0-9]{16})\./g)].some((m) => m[1] !== jetzt)) return null;
  const alte = await alteSchluessel(mein);
  const neu = async (x: unknown, feld: string): Promise<unknown> => {
    if (typeof x === 'string') {
      if (!fremd(x)) return x;
      const zu = feld === 'unterschrift' ? `bild:unterschrift:${w.nummer}` : w.nummer; const k = alte.get(kennungVon(x)); if (!k) throw new Error('Der frühere Schlüssel fehlt.');
      return S.verschliessen(await S.oeffnen(x, k, zu), mein.schloss, zu);
    }
    if (Array.isArray(x)) return Promise.all(x.map((y) => neu(y, feld)));
    if (x && typeof x === 'object') return Object.fromEntries(await Promise.all(Object.entries(x).map(async ([k, y]) => [k, await neu(y, k)] as const)));
    return x;
  };
  return { ...w, inhalt: JSON.stringify(await neu(JSON.parse(w.inhalt), '')), wirkung: (await neu(w.wirkung, '')) as object };
}
