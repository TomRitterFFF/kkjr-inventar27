/* Leihvertrag auf Papier */
import type { Vertrag } from '../abgleich/vertrag.ts';
import type { Strich } from './index.tsx';
import { THEMA } from './themen.ts';

const am = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
/** nichtDabei: fehlte schon beim Ausleihen und muss nicht zurückkommen */
export interface Blattangaben { vertrag: Vertrag; nichtDabei?: { menge: number; name: string }[]; nummer?: number; name: string; datum: string; bis: string | null; packlisten?: string[]; boxen?: string[]; bemerkung?: string; zeilen: { menge: number; name: string; code?: string | null; box?: string | null }[]; unterschrift?: { striche?: Strich[]; bild?: string } | null }
export const Vertragsblatt = ({ vertrag, nichtDabei = [], nummer, name, datum, bis, zeilen, packlisten = [], boxen = [], bemerkung, unterschrift: u }: Blattangaben) => (
  <div class="blatt"><div class="kopf"><img src={`./logos/${THEMA.logoDunkel}`} alt="" /><div><b>{vertrag.organisation}</b>{vertrag.anschrift.split('\n').map((z) => <div key={z}>{z}</div>)}</div></div>
    <h1>Leihvertrag{nummer ? ` Nr. ${nummer}` : ''}</h1>
    <table><tbody><tr><th>Entleiher/in</th><td><b>{name}</b></td></tr><tr><th>Ausgeliehen am</th><td>{am(datum)}, {datum.slice(11, 16)} Uhr</td></tr><tr><th>Rückgabe bis</th><td>{bis ? am(bis) : 'nach Absprache'}</td></tr>{!!packlisten.length && <tr><th>{packlisten.length > 1 ? 'Packlisten' : 'Packliste'}</th><td>{packlisten.join(', ')}</td></tr>}{!!boxen.length && <tr><th>{boxen.length > 1 ? 'Ganze Boxen' : 'Ganze Box'}</th><td>{boxen.join(', ')}</td></tr>}{bemerkung && <tr><th>Bemerkung</th><td class="absatz">{bemerkung}</td></tr>}</tbody></table>
    <table><thead><tr><th>Anzahl</th><th>Gegenstand</th><th>Barcode</th><th>Box</th><th>zurück</th></tr></thead><tbody>{zeilen.map((z, i) => <tr key={i}><td>{z.menge}</td><td>{z.name}</td><td>{z.code}</td><td>{z.box}</td><td>☐</td></tr>)}</tbody></table>
    {!!nichtDabei.length && <div class="zusammen"><h2>Nicht mit ausgegeben</h2><p>{nichtDabei.map((x) => `${x.menge} × ${x.name}`).join(', ')}. Das muss nicht zurückgebracht werden.</p></div>}
    <div class="zusammen"><h2>Bedingungen</h2><p class="absatz">{vertrag.bedingungen}</p></div>
    <div class="zusammen"><p>Mit meiner Unterschrift bestätige ich den Empfang und erkenne die Bedingungen an.</p>
      <div class="unterschriften"><div>{u ? `${am(datum)} (am Tablet unterschrieben)` : ''}</div><div>{u?.bild ? <img src={u.bild} alt="Unterschrift" height={70} /> : u?.striche && <svg viewBox="0 0 600 200">{u.striche.map((s, i) => <polyline key={i} points={s.join(' ')} />)}</svg>}</div><small>Ort, Datum</small><small>Unterschrift</small>{vertrag.unterschriftKkjr && <><div /><div /><small>Ort, Datum</small><small>Unterschrift {THEMA.kurz}</small></>}</div></div>
    <div class="zusammen vermerk"><b>Rückgabe, füllt {THEMA.kurz} aus:</b> zurück am ______________ · vollständig ☐ ja ☐ nein · Kürzel ________</div>
    {!u && vertrag.fach && <p>Bitte unterschreiben und hierhin legen: <b>{vertrag.fach}</b></p>}
  </div>
);
