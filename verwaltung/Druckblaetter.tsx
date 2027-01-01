/* Blätter für die Ablage und für Mittelgeber: Inventurbericht und Inventarliste, beide zum Unterschreiben */
import type { ComponentChildren } from 'preact';
import type { Sitzung } from '../abgleich/ablage.ts';
import { orteText, plaetzeVon } from '../abgleich/bestand.ts';
import { vertragLesen, type Vertrag } from '../abgleich/vertrag.ts';
import type { Mittelgeber, Verwaltungslage, VGegenstand } from '../abgleich/verwaltung.ts';
import { platzText } from '../kern/regeln.ts';
import { drucken } from '../bausteine/drucken.ts';
import { summen, type Posten } from '../kern/inventarliste.ts';
import type { Zelle } from '../kern/tabelle.ts';
import type { Berichtszeile } from '../kern/inventur.ts';
import { THEMA } from '../bausteine/themen.ts';
import { datum, euro, mehrzahl } from './gemeinsam.tsx';
import type { Packzeile } from './Packliste.ts';

export type Absender = Pick<Vertrag, 'organisation' | 'anschrift'>;
/** Name und Anschrift stehen beim Leihvertrag. Lassen sie sich nicht öffnen, reicht der Name aus dem Thema */
export const absender = (v: Verwaltungslage, sitzung: Sitzung): Promise<Absender> => vertragLesen(v.einstellungen.vertrag?.geheim, sitzung.schluessel).catch(() => ({ organisation: THEMA.organisation, anschrift: '' }));
export const Kopf = ({ a }: { a: Absender }) => <div class="kopf"><img src={`./logos/${THEMA.logoDunkel}`} alt="" /><div><b>{a.organisation}</b>{a.anschrift.split('\n').map((z) => <div key={z}>{z}</div>)}</div></div>;
const Unterschreiben = ({ children }: { children: ComponentChildren }) => <div class="zusammen"><p>{children}</p><div class="unterschriften"><div /><div /><small>Ort, Datum</small><small>Unterschrift</small></div></div>;
const Angaben = ({ zeilen }: { zeilen: [string, string | number | undefined][] }) => <table class="angaben"><tbody>{zeilen.filter(([, w]) => w !== undefined && w !== '').map(([k, w]) => <tr key={k}><th>{k}</th><td>{w}</td></tr>)}</tbody></table>;
const heute = () => datum(new Date().toISOString());

export interface Inventurangaben { a: Absender; was: string; start?: string; ende?: string; zahlen: [string, string | number | undefined][]; zeilen: Berichtszeile[]; hinweis?: string }
export const Inventurbericht = ({ a, was, start, ende, zahlen, zeilen, hinweis }: Inventurangaben) => {
  const mitZahl = zeilen.some((z) => z.soll || z.ist);
  const tabelle = (l: Berichtszeile[]) => <table><thead><tr><th>Nr.</th><th>Barcode</th><th>Gegenstand</th><th>Platz</th>{mitZahl && <><th>Erwartet</th><th>Gezählt</th></>}<th class="weit">Ergebnis</th></tr></thead><tbody>{l.map((z, i) => <tr key={i}><td>{i + 1}</td><td class="fest">{z.code}</td><td>{z.name}</td><td>{z.platz || '–'}</td>{mitZahl && <><td>{z.soll}</td><td>{z.ist}</td></>}<td>{z.ergebnis}{z.fund && `: ${z.fund}`}</td></tr>)}</tbody></table>;
  const offen = zeilen.filter((z) => !z.gut);
  return <div class="blatt"><Kopf a={a} /><h1>Inventurbericht</h1>
    <Angaben zeilen={[['Gezählt wurde', was], ['Begonnen', start && datum(start)], ['Abgeschlossen', ende ? datum(ende) : 'nicht abgeschlossen'], ...zahlen]} />
    {hinweis && <p>{hinweis}</p>}
    {!!offen.length && <><h2>Was nicht gestimmt hat{offen.some((z) => z.ergebnis.startsWith('nicht gezählt')) && ' oder nicht gezählt wurde'}</h2>{tabelle(offen)}</>}
    {!!zeilen.length && <><h2>{offen.length ? 'Was gestimmt hat' : 'Alles hat gestimmt'}</h2>{zeilen.length > offen.length ? tabelle(zeilen.filter((z) => z.gut)) : <p>Nichts.</p>}</>}
    <Unterschreiben>Diese Inventur wurde durchgeführt und die Angaben wurden geprüft.</Unterschreiben><p class="stand">Gedruckt am {heute()}</p></div>;
};

const ZUSTAND = { verfuegbar: 'in Ordnung', defekt: 'defekt', ausgemustert: 'ausgemustert' };
export interface Akte { projekt?: string; aktenzeichen?: string; ansprechpartner?: string; anmerkungen?: string }
/** Bezahlt hat, wer beim Gegenstand steht, sonst wer bei seiner Box steht */
export const bezahltVon = (g: VGegenstand, v: Verwaltungslage): number | undefined => g.mehr.foerderer_id ?? (g.box ? v.boxen.find((b) => b.id === g.box)?.mehr.foerderer_id : undefined);
interface Gruppe { m?: Mittelgeber; akte?: Akte; posten: Posten[] }
export function gruppe(v: Verwaltungslage, m: Mittelgeber | undefined, akte?: Akte): Gruppe {
  const wo = (g: VGegenstand) => [g.box && `Box „${v.lage.boxen.get(g.box)?.name ?? '?'}“`, plaetzeVon(g, v.lage).length && orteText(plaetzeVon(g, v.lage), v.lage, 'und', 60)].filter(Boolean).join(', ');
  return { m, akte, posten: [
    ...v.boxen.filter((b) => b.mehr.foerderer_id === m?.id).map((b): Posten => ({ box: true, code: b.code, name: b.name, platz: (b.platz && platzText(b.platz, v.lage.lager)) || '', anzahl: 1, zustand: '' })),
    ...v.gegenstaende.filter((g) => bezahltVon(g, v) === m?.id).map((g): Posten => ({ code: g.code ?? '', name: g.name, platz: wo(g), anzahl: g.gesamtzahl, gekauft: g.mehr.anschaffung, preis: g.mehr.preis, zustand: ZUSTAND[g.status], weg: g.status === 'ausgemustert' })),
  ] };
}
const titel = (m?: Mittelgeber) => (m ? [m.name, m.jahr].filter(Boolean).join(', ') : 'Ohne Mittelgeber');
const Postenliste = ({ posten }: { posten: Posten[] }) => { const s = summen(posten); return <table><thead><tr><th>Nr.</th><th>Barcode</th><th>Bezeichnung</th><th>Platz</th><th class="ziffer">Anzahl</th><th>Gekauft</th><th class="ziffer">Preis je Stück</th><th class="ziffer">Zusammen</th><th>Zustand</th></tr></thead>
  <tbody>{posten.map((p, i) => <tr key={i}><td>{i + 1}</td><td class="fest">{p.code}</td><td>{p.box ? `Box „${p.name}“` : p.name}</td><td>{p.platz || '–'}</td><td class="ziffer">{p.anzahl}</td><td>{p.gekauft && datum(p.gekauft)}</td><td class="ziffer fest">{p.preis !== undefined && euro(p.preis)}</td><td class="ziffer fest">{p.preis !== undefined && euro(p.preis * p.anzahl)}</td><td class="fest">{p.zustand}</td></tr>)}
    <tr class="summe"><td colSpan={4}>Summe{!!s.ohnePreis && ` (${mehrzahl(s.ohnePreis, 'Eintrag', 'Einträge')} ohne Preis)`}</td><td class="ziffer">{s.stueck}</td><td /><td /><td class="ziffer fest">{euro(s.wert)}</td><td /></tr></tbody></table>; };
/** Eine Gruppe: Liste für einen Mittelgeber. Mehrere: alles, mit einer Übersicht vorweg */
export const Inventarblatt = ({ a, gruppen }: { a: Absender; gruppen: Gruppe[] }) => {
  const eine = gruppen.length === 1; const alles = summen(gruppen.flatMap((g) => g.posten));
  const kopf = (g: Gruppe): [string, string | undefined][] => [['Projekt', g.akte?.projekt], ['Aktenzeichen', g.akte?.aktenzeichen], ['Zweckbindung bis', g.m?.zweckbindung_bis && datum(g.m.zweckbindung_bis)], ['Ansprechpartner/in', g.akte?.ansprechpartner]];
  return <div class="blatt"><Kopf a={a} /><h1>Inventarliste{eine && `: ${titel(gruppen[0]!.m)}`}</h1><p>Stand {heute()}</p>
    {!eine && <><h2>Übersicht</h2><table><thead><tr><th>Mittelgeber</th><th class="ziffer">Stück</th><th class="ziffer">Wert</th><th class="ziffer">Einträge ohne Preis</th></tr></thead><tbody>{gruppen.map((g) => { const s = summen(g.posten); return <tr key={g.m?.id ?? 0}><td>{titel(g.m)}</td><td class="ziffer">{s.stueck}</td><td class="ziffer">{euro(s.wert)}</td><td class="ziffer">{s.ohnePreis || ''}</td></tr>; })}<tr class="summe"><td>Alles zusammen</td><td class="ziffer">{alles.stueck}</td><td class="ziffer">{euro(alles.wert)}</td><td class="ziffer">{alles.ohnePreis || ''}</td></tr></tbody></table></>}
    {gruppen.map((g) => <>{!eine && <h2>{titel(g.m)}</h2>}{kopf(g).some(([, w]) => w) && <Angaben zeilen={kopf(g)} />}<Postenliste posten={g.posten} /></>)}
    {!!alles.weg && <p>Ausgemustertes steht zum Nachweis in der Liste und zählt in den Summen mit: {alles.weg} Stück.</p>}
    <Unterschreiben>Die aufgeführten Gegenstände sind vorhanden oder wie angegeben vermerkt.</Unterschreiben></div>;
};
/** Eine einfache Liste auf Papier */
export const listeDrucken = (titel: string, kopf: string[], zeilen: Zelle[][]) => void drucken(<div class="blatt"><h1>{titel}</h1><p>Stand {heute()}</p><table><thead><tr>{kopf.map((k) => <th key={k}>{k}</th>)}</tr></thead><tbody>{zeilen.map((z, i) => <tr key={i}>{z.map((x, j) => <td key={j}>{typeof x === 'number' ? x.toLocaleString('de-DE') : x}</td>)}</tr>)}</tbody></table></div>, `A4 ${kopf.length > 6 ? 'landscape' : 'portrait'}; margin: 12mm`);

/** Packliste zum Abhaken, mit dem Inhalt der Boxen */
export const Packblatt = ({ a, name, beschreibung, code, zeilen }: { a: Absender; name: string; beschreibung?: string; code?: string | null; zeilen: Packzeile[] }) => <div class="blatt"><Kopf a={a} /><h1>Packliste: {name}</h1>{beschreibung && <p>{beschreibung}</p>}<p>Stand {heute()}{code && `. Zum Ausleihen den Code ${code} scannen oder eintippen`}.</p>
  <table><thead><tr><th>Dabei</th><th class="weit">Was</th><th class="ziffer">Anzahl</th><th>Platz</th></tr></thead><tbody>{zeilen.flatMap((z) => [<tr key={z.key}><td>☐</td><td><b>{z.name}</b></td><td class="ziffer">{z.menge}</td><td>{z.platz}</td></tr>, ...z.inhalt.map((x) => <tr key={`${z.key}-${x.id}`}><td>☐</td><td>· {x.name}</td><td class="ziffer">{x.gesamtzahl}</td><td>in der Box</td></tr>)])}</tbody></table></div>;
