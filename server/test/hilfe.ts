import { readFileSync } from 'node:fs';
import path from 'node:path';
import { phpStarten } from '../../werkzeuge/php-starten.js';
import * as S from '../../kern/schluessel.ts';

export const APP = 'http://localhost:5173';
export type Server = Awaited<ReturnType<typeof phpStarten>>;
export interface Antwort { s: number; o: any; h: Headers }
export interface Geraet { zugang: string; geraet: number; ruf: (weg: string, d?: unknown) => Promise<Antwort>; schluessel?: S.Schluessel; name: string }
export const auftrag = () => crypto.randomUUID();

/** weg: „POST v1/ausleihen“ */
export async function ruf(server: string, weg: string, d?: unknown, kopf: Record<string, string> = {}): Promise<Antwort> {
  const [m, p] = weg.split(' ');
  const r = await fetch(`${server}/${p}`, { method: m!, headers: { Origin: APP, ...kopf }, body: d === undefined ? undefined : d instanceof Uint8Array ? (d as Uint8Array<ArrayBuffer>) : JSON.stringify(d) });
  const t = await r.text();
  let o: any = t;
  try { o = JSON.parse(t); } catch { /* kein JSON */ }
  return { s: r.status, o, h: r.headers };
}
export const LEITUNG = { name: 'leitung', passwort: 'leitung passwort 1' };
export const TABLET = { name: 'tablet', passwort: 'tablet passwort 22' };
export const TEAM = { name: 'team', passwort: 'team passwort 333' };

export async function anmelden(server: string, wer: { name: string; passwort: string }, geraet: string): Promise<Geraet> {
  const { salz } = (await ruf(server, 'GET v1')).o;
  const a = await S.ausPasswort(wer.name, wer.passwort, salz);
  const r = await ruf(server, 'POST v1/anmelden', { name: wer.name, beweis: a.beweis, geraet, version: 'test' });
  if (r.s !== 200) throw new Error(JSON.stringify(r.o));
  return {
    zugang: r.o.zugang, geraet: r.o.geraet, name: geraet, ruf: (weg, d) => ruf(server, weg, d, { Authorization: `Bearer ${r.o.zugang}` }),
    ...(r.o.tresor ? { schluessel: await S.schluesselLaden(await S.tresorOeffnen(r.o.tresor, a.tresorSchluessel)) } : {}),
  };
}
/** Server einrichten wie die Leitung am Laptop, dazu je ein Zugang für Tablets und Team (Team ohne Schlüssel für Namen) */
export async function einrichten(php: Server): Promise<{ leitung: Geraet; schloss: string; papier: string }> {
  const { salz } = (await ruf(php.adresse, 'GET v1')).o;
  const code = readFileSync(path.join(php.daten, 'EINRICHTUNGSCODE.txt'), 'utf8');
  const [a, t, m, paar] = await Promise.all([S.ausPasswort(LEITUNG.name, LEITUNG.passwort, salz), S.ausPasswort(TABLET.name, TABLET.passwort, salz), S.ausPasswort(TEAM.name, TEAM.passwort, salz), S.paarNeu()]);
  const papier = S.wiederherstellungNeu();
  const r = await ruf(php.adresse, 'POST v1/einrichten', { code, name: LEITUNG.name, beweis: a.beweis, schloss: paar.schloss, tresor: await S.tresorPacken(paar.privat, paar.schloss, a.tresorSchluessel), notTresor: await S.tresorPacken(paar.privat, paar.schloss, await S.ausWiederherstellung(papier)) });
  if (r.s !== 201) throw new Error(JSON.stringify(r.o));
  const leitung = await anmelden(php.adresse, LEITUNG, 'Laptop der Leitung');
  for (const [wer, x, rolle, mit] of [[TABLET, t, 'tablet', true], [TEAM, m, 'team', false]] as const) {
    const k = await leitung.ruf('POST v1/konten', { name: wer.name, rolle, beweis: x.beweis, tresor: mit ? await S.tresorPacken(paar.privat, paar.schloss, x.tresorSchluessel) : null, eigenerBeweis: a.beweis });
    if (k.s !== 201) throw new Error(JSON.stringify(k.o));
  }
  return { leitung, schloss: paar.schloss, papier };
}
