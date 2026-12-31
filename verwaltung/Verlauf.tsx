/* Verlauf eines Gegenstands oder einer Box: ansehen, was war, und selbst etwas eintragen */
import { useEffect, useState } from 'preact/hooks';
import { lesen } from '../abgleich/server.ts';
import { useOffen, type VBox, type VGegenstand, type Vorgang } from '../abgleich/verwaltung.ts';
import { Chip, Feld, Fenster, Hinweis, Kennzeichen, Knopf, Rueckfrage, Zeile } from '../bausteine/index.tsx';
import { ausFrueher, ausMeldung, ausServer, sortiert, WORTE, ZUSTAND, type Art, type Meldetext, type Punkt, type Teil } from '../kern/verlauf.ts';
import { useScan } from '../kiosk/gemeinsam.tsx';
import { datum, useTun, zeitpunkt, type Rahmen } from './gemeinsam.tsx';

interface Antwort { historie: { zeit: string; was: string }[]; eintraege: { id: number; fassung: number; typ: Art; zeit: string; geheim: string | null; zu: string }[]; meldungen: Vorgang[] }
const ARTEN = [['repariert', 'Repariert'], ['schaden', 'Schaden'], ['pruefung', 'Geprüft'], ['notiz', 'Notiz']] as const;
const FARBE: Partial<Record<Art, 'gut' | 'achtung' | 'gefahr'>> = { schaden: 'gefahr', fehlt: 'achtung', repariert: 'gut', pruefung: 'gut' };
const gemeldet = (x: Vorgang) => { try { return (JSON.parse(x.mehr) ?? {}).gemeldet; } catch { return undefined; } };

export function Verlaufsfenster({ r, art, x, zu }: { r: Rahmen; art: 'gegenstand' | 'box'; x: VBox | VGegenstand; zu: () => void }) {
  const { v, sitzung } = r; const k = sitzung.schluessel; const tun = useTun(sitzung); const g = 'gesamtzahl' in x ? x : null;
  const [d, setD] = useState<Antwort | null>(null); const [alles, setAlles] = useState(true); const [neu, setNeu] = useState(false); const [weg, setWeg] = useState<Punkt | null>(null);
  const [typ, setTyp] = useState<(typeof ARTEN)[number][0]>('repariert'); const [text, setText] = useState(''); const [auch, setAuch] = useState(true);
  const laden = async () => setD(await lesen<Antwort>(`historie?art=${art}&id=${x.id}`)); useEffect(() => { void tun.los(laden); }, []);
  useScan(() => null); // Ein versehentlicher Scan soll keinen halben Eintrag wegwischen
  const frueher = useOffen<{ historie?: unknown }>([x], k).get(x.zu)?.historie; const eigene = useOffen<{ text?: string }>(d?.eintraege ?? [], k); const texte = useOffen<Meldetext>((d?.meldungen ?? []).map((m) => ({ zu: m.auftrag, geheim: m.geheim })), k);
  const box = g?.box ? v.lage.boxen.get(g.box) : null; const teil: Teil = { art, id: x.id, name: x.name, box: box ? { id: box.id, name: box.name } : null, inhalt: g ? undefined : v.gegenstaende.filter((y) => y.box === x.id) };
  const liste = d ? sortiert([...ausServer(d.historie), ...ausFrueher(frueher), ...d.eintraege.map((e): Punkt => ({ zeit: e.zeit, art: e.typ, text: eigene.get(e.zu)?.text ?? (k ? '' : 'Der Text ist nicht sichtbar'), eigen: { id: e.id, fassung: e.fassung } })), ...d.meldungen.flatMap((m) => ausMeldung(teil, { datum: m.datum, offen: m.status === 'meldung_offen', gemeldet: gemeldet(m), text: texte.get(m.auftrag) }))]) : [];
  const zustand = liste.filter((p) => ZUSTAND.includes(p.art)); const zeigen = alles ? liste : zustand;
  const wechsel = !g ? null : typ === 'repariert' && g.status === 'defekt' ? (['verfuegbar', 'Wieder ausleihbar machen'] as const) : typ === 'schaden' && g.status === 'verfuegbar' ? (['defekt', 'Nicht mehr ausleihen'] as const) : null;
  const eintragen = () => tun.los(async () => {
    if (!text.trim()) throw new Error('Schreibt bitte kurz auf, was war oder was gemacht wurde.');
    if (wechsel && auch) await tun.senden(`PUT gegenstaende/${g!.id}`, { status: wechsel[0], fassung: g!.fassung });
    await tun.senden('POST notieren', { typ, ziele: [{ art, id: x.id }] }, { inhalt: { text: text.trim() } }); setNeu(false); setText(''); await laden(); return 'Eingetragen.';
  });
  const loeschen = () => { const p = weg!; setWeg(null); void tun.los(async () => { await tun.senden('POST loeschen', { art: 'verlauf', ...p.eigen! }); await laden(); return 'Der Eintrag ist gelöscht.'; }); };
  if (weg) return <Rueckfrage titel="Eintrag löschen?" text={`„${weg.text.slice(0, 120)}“ ist dann für alle weg.`} ok="Eintrag löschen" gefahr zu={() => setWeg(null)} ja={loeschen} />;
  if (neu) return <Fenster titel={`Eintrag für „${x.name}“`} fuss={<><Knopf aus={tun.laeuft} onClick={() => setNeu(false)}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={() => void eintragen()}>Eintragen</Knopf></>}><div class="felder">{tun.fehler && tun.anzeige}
    <div class="umbruch">{ARTEN.map(([a, n]) => <Chip key={a} an={typ === a} onClick={() => { setTyp(a); setAuch(a === 'repariert'); }}>{n}</Chip>)}</div>
    <Feld mehrzeilig name={{ repariert: 'Was wurde gemacht?', schaden: 'Was ist kaputt?', pruefung: 'Was wurde geprüft?', notiz: 'Was wollt ihr festhalten?' }[typ]} platzhalter={typ === 'repariert' ? 'z. B. neues Kabel, 12 Euro' : undefined} wert={text} setzen={setText} hilfe="Wird verschlüsselt gespeichert. Beim Ausleihen sieht es niemand." />
    {wechsel && <div class="reihe"><Chip an={auch} onClick={() => setAuch(!auch)}>{wechsel[1]}</Chip></div>}</div></Fenster>;
  return <Fenster breit titel={`Verlauf von „${x.name}“`} fuss={<><Knopf onClick={zu}>Schließen</Knopf>{k && <Knopf art="tat" aus={!d || tun.laeuft} onClick={() => { tun.setGut(''); setTyp(g && g.status !== 'defekt' ? 'notiz' : 'repariert'); setAuch(true); setNeu(true); }}>Eintrag dazu</Knopf>}</>}><div class="liste">{tun.anzeige}
    {!k && <Hinweis>Was bei Schäden und Reparaturen aufgeschrieben wurde, sieht nur, wer einen Zugang mit Namen hat.</Hinweis>}
    {!!zustand.length && zustand.length < liste.length && <div class="reihe"><Chip an={alles} onClick={() => setAlles(true)}>Alles {liste.length}</Chip><Chip an={!alles} onClick={() => setAlles(false)}>Schäden und Reparaturen {zustand.length}</Chip></div>}
    {zeigen.map((p, i) => <Zeile key={`${p.zeit}${i}`} symbol={ZUSTAND.includes(p.art) ? 'werkzeug' : 'info'} titel={p.text || 'Ohne Beschreibung'} text={p.zeit.length > 10 ? zeitpunkt(p.zeit) : datum(p.zeit)} rechts={<><Kennzeichen art={FARBE[p.art]}>{p.offen ? `${WORTE[p.art]}, noch offen` : WORTE[p.art]}</Kennzeichen>{p.eigen && k && <Knopf aus={tun.laeuft} onClick={() => setWeg(p)}>Löschen</Knopf>}</>} />)}
    {d && !liste.length && <p class="leise">Hier war noch nichts. Schäden, Reparaturen und Änderungen stehen dann hier.</p>}</div></Fenster>;
}
