/* Was zu einer Packliste gehört und ob es gerade da ist */
import { woLiegt, type Verweis } from '../abgleich/bestand.ts';
import type { Verwaltungslage, VGegenstand } from '../abgleich/verwaltung.ts';

/** fehlt: was gerade nicht mitkann, als Satz. Leer heißt: alles da */
export interface Packzeile { key: string; typ: Verweis['typ']; id: number; name: string; menge: number; platz: string; inhalt: VGegenstand[]; fehlt: string }
export const packzeilen = (v: Verwaltungslage, l: Verweis[] = []): Packzeile[] => l.map((x) => {
  const key = `${x.typ}${x.id}`; const menge = x.typ === 'box' ? 1 : x.menge ?? 1; const box = x.typ === 'box' ? v.lage.boxen.get(x.id) : undefined; const g = x.typ === 'artikel' ? v.gegenstaende.find((y) => y.id === x.id) : undefined;
  if (!box && !g) return { key, typ: x.typ, id: x.id, name: 'gibt es nicht mehr', menge, platz: '', inhalt: [], fehlt: 'gibt es nicht mehr' };
  const inhalt = box ? v.gegenstaende.filter((y) => y.box === x.id && y.status !== 'ausgemustert') : []; const weg = inhalt.filter((y) => y.frei < y.gesamtzahl || !y.gesamtzahl);
  const grund = (y: VGegenstand) => (y.status === 'defekt' ? 'defekt' : y.status === 'ausgemustert' ? 'ausgemustert' : y.gesperrt ? 'Prüfung überfällig' : `${y.frei} von ${y.gesamtzahl} da`);
  return { key, typ: x.typ, id: x.id, name: box?.name ?? g!.name, menge, platz: box ? woLiegt({ box: x.id, platz: null }, v.lage) : woLiegt(g!, v.lage, 'und'), inhalt,
    fehlt: box ? weg.map((y) => `${y.name} (${grund(y)})`).join(', ') : g!.frei >= menge ? '' : grund(g!) };
});
