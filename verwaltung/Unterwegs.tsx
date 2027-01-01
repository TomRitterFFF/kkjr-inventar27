/* Was andere von unterwegs dürfen: Katalog freigeben, Gruppen-Codes, was darin zu sehen ist */
import { useState } from 'preact/hooks';
import { BEREICH } from '../abgleich/server.ts';
import { codeKennwert, katalogLink } from '../abgleich/unterwegs.ts';
import { useOffen, type Gruppe } from '../abgleich/verwaltung.ts';
import { Detail, Chip, Feld, Fenster, FensterFertig, Filter, Hinweis, Karte, Kennzeichen, Knopf, Leer, Reiter, Rueckfrage, Steckbrief, Zeile } from '../bausteine/index.tsx';
import { QrCode } from '../bausteine/QrCode.tsx';
import { codeNeu } from '../kern/schluessel.ts';
import { foto, symbolVon } from '../kiosk/gemeinsam.tsx';
import { Linkknopf } from '../unterwegs/Reservierung.tsx';
import { datum, mehrzahl, passt, Tippt, useGemeinsam, useTun, VSeite, type Rahmen } from './gemeinsam.tsx';

type Teil = { r: Rahmen; oben: preact.ComponentChildren };
export function VonUnterwegs({ r }: { r: Rahmen }) {
  const [reiter, setReiter] = useState(r.ziel?.art === 'reiter' ? String(r.ziel.id) : 'Freigabe');
  const oben = <Reiter namen={['Freigabe', 'Gruppen-Codes', 'Was öffentlich ist']} aktiv={reiter} wahl={setReiter} />;
  return reiter === 'Gruppen-Codes' ? <Gruppen r={r} oben={oben} /> : reiter === 'Freigabe' ? <Freigabe r={r} oben={oben} /> : <Sichtbar r={r} oben={oben} />;
}

function Freigabe({ r, oben }: Teil) {
  const { v, sitzung } = r; const tun = useTun(sitzung); const u = v.unterwegs; const [frage, setFrage] = useState(false); const [einschalten, setEinschalten] = useState(false); const darf = sitzung.rolle === 'leitung'; const eigener = sitzung.schluessel?.schloss;
  const s = useGemeinsam({ fassung: u.fassung, form: { kontakt: u.kontakt } }, v.da ? { fassung: u.fassung, form: { kontakt: u.kontakt } } : undefined, () => 'Den Kontakt'); const zahl = v.gegenstaende.filter((g) => g.unterwegs && g.status === 'verfuegbar').length;
  const senden = (offen: boolean, gut: string) => tun.los(async () => { const { fassung } = await s.sicher(() => tun.senden('POST katalog', { fassung: s.fassung, offen, kontakt: s.f.kontakt.trim() })); s.fertig(fassung); return gut; });
  const schluessel = !__SCHLOSS__ ? 'fehlt' : eigener && eigener !== __SCHLOSS__ ? 'falsch' : 'gut';
  return <VSeite r={r} reiter={oben} tun={tun} titel="Von unterwegs" text="Katalog und Reservieren von zu Hause aus." fenster={einschalten && eigener ? <Fenster titel="Reservieren einschalten" fuss={<Knopf art="tat" onClick={() => setEinschalten(false)}>Schließen</Knopf>}><p>Damit nur ihr die Namen lesen könnt, muss euer öffentlicher Schlüssel in der App stecken. Tragt ihn bei GitHub unter Variables als <b>SCHLOSS</b> ein und veröffentlicht die App neu. Er ist nicht geheim.</p><p class="absatz">{eigener}</p><div class="reihe"><Kopieren text={eigener} /></div></Fenster> : frage && <Rueckfrage titel="Katalog freigeben?" text={`Jeder mit dem Link sieht dann ${mehrzahl(zahl, 'Gegenstand', 'Gegenstände')} mit Foto, Beschreibung und freien Tagen. Schaut unter „Was öffentlich ist“ nach, ob nichts dabei ist, was niemand wissen soll. Namen, Plätze und Preise sieht nie jemand.`} ok="Katalog freigeben" zu={() => setFrage(false)} ja={() => { setFrage(false); void senden(true, 'Der Katalog ist frei. Den Link könnt ihr jetzt weitergeben.'); }} />}>{s.anzeige}
    {BEREICH === 'probe' && schluessel === 'gut' && <Hinweis>Noch zum Üben: Hier landen Reservierungen bei den Übungsdaten.</Hinweis>}
    {schluessel === 'falsch' && <Hinweis art="gefahr"><b>Reservieren geht nicht.</b> In der App steckt ein anderer Schlüssel als eurer. Tragt den richtigen Wert ein und veröffentlicht die App noch einmal.</Hinweis>}
    {darf && eigener && schluessel !== 'gut' && <Hinweis rechts={<Knopf onClick={() => setEinschalten(true)}>So geht es</Knopf>}>{schluessel === 'fehlt' ? 'Der Katalog ist nur zum Ansehen. Zum Reservieren fehlt noch ein Schritt.' : 'Den richtigen Wert findet ihr hier.'}</Hinweis>}
    <div class="spalten"><Karte><div class="reihe"><h2 class="dehnen">Katalog</h2>{v.da && <Kennzeichen art={u.offen ? 'gut' : 'achtung'}>{u.offen ? 'frei für alle mit dem Link' : 'geschlossen'}</Kennzeichen>}</div>
      <Feld mehrzeilig name="Wer hilft bei Fragen?" platzhalter="z. B. Telefon und Öffnungszeiten" wert={s.f.kontakt} setzen={(kontakt) => s.setzen({ kontakt })} aus={!darf} hilfe="Steht im Katalog unter „Datenschutz“, für jeden sichtbar." />
      {darf ? <div class="reihe unten"><Knopf dehnen art={u.offen ? undefined : 'tat'} aus={tun.laeuft || !v.da} onClick={() => (u.offen ? void senden(false, 'Der Katalog ist geschlossen. Schon gemachte Reservierungen gelten weiter.') : setFrage(true))}>{u.offen ? 'Katalog schließen' : 'Katalog freigeben'}</Knopf>{s.geaendert && <Knopf dehnen art="tat" aus={tun.laeuft} onClick={() => void senden(u.offen, 'Gespeichert.')}>Speichern</Knopf>}</div> : <p class="leise">Freigeben und schließen kann nur die Leitung.</p>}</Karte>
      <Karte><h2>Link zum Weitergeben</h2><div class="qr-mitte"><QrCode text={katalogLink()} name="Code mit dem Link zum Katalog" /></div><p class="absatz">{katalogLink().replace(/^https?:\/\//, '')}</p><div class="reihe"><Linkknopf link={katalogLink()} /></div><p class="leise">Er ist nur zum Ansehen. Links zum Reservieren stehen unter „Gruppen-Codes“.</p></Karte></div>
  </VSeite>;
}
function Kopieren({ text }: { text: string }) {
  const [da, setDa] = useState('Schlüssel kopieren'); const tun = () => navigator.clipboard.writeText(text).then(() => setDa('Ist kopiert'), () => setDa('Das ging nicht'));
  return <Knopf onClick={() => void tun()}>{da}</Knopf>;
}

type Offen = { name?: string; code?: string };
function Gruppen({ r, oben }: Teil) {
  const { v, sitzung } = r; const tun = useTun(sitzung); const [wahl, setWahl] = useState<number | null>(null); const [fenster, setFenster] = useState<'neu' | 'name' | 'sperren' | null>(null); const [fertig, setFertig] = useState(''); const lesbar = !!sitzung.schluessel;
  const namen = useOffen<Offen>(v.unterwegs.gruppen, sitzung.schluessel); const wie = (g: Gruppe) => (lesbar ? namen.get(g.zu)?.name ?? '…' : `Gruppe ${g.id}`); const g = v.unterwegs.gruppen.find((x) => x.id === wahl); const code = g && namen.get(g.zu)?.code;
  const offen = (x: Gruppe) => v.vormerkungen.filter((y) => y.gruppe === x.id).length;
  const sperren = (x: Gruppe, gesperrt: boolean) => { setFenster(null); void tun.los(async () => { await tun.senden(`PUT gruppen/${x.id}`, { fassung: x.fassung, gesperrt }); return gesperrt ? 'Der Code ist gesperrt.' : 'Der Code gilt wieder.'; }); };
  return <VSeite r={r} reiter={oben} tun={tun} titel="Von unterwegs" text="Reservieren geht nur mit Gruppen-Code." oben={lesbar && <Knopf art="tat" onClick={() => setFenster('neu')}>Neue Gruppe</Knopf>} fenster={<>
    {fenster === 'neu' && <Gruppenname r={r} zu={(t, id) => { setFenster(null); if (t) { setFertig(t); setWahl(id!); } }} />}{fenster === 'name' && g && <Gruppenname r={r} g={g} da={namen.get(g.zu)} zu={(t) => { setFenster(null); if (t) tun.setGut(t); }} />}
    {fenster === 'sperren' && g && <Rueckfrage titel={`Code von „${wie(g)}“ sperren?`} text="Damit kann dann niemand mehr reservieren. Was schon reserviert ist, bleibt. Andere Gruppen merken nichts davon." ok="Code sperren" zu={() => setFenster(null)} ja={() => sperren(g, true)} />}
    {fertig && <FensterFertig titel="Gruppe angelegt" text={fertig} zu={() => setFertig('')} />}</>}>
    {!lesbar && <Hinweis>Euer Zugang darf keine Namen lesen. Neue Gruppen legt jemand mit Namen-Zugang an, sperren könnt ihr trotzdem.</Hinweis>}
    {v.unterwegs.gruppen.length ? <div class="spalten"><div class="liste">{v.unterwegs.gruppen.map((x) => <Zeile key={x.id} symbol="person" titel={wie(x)} text={offen(x) ? mehrzahl(offen(x), 'offene Reservierung', 'offene Reservierungen') : `seit ${datum(x.seit)}`} aktiv={x.id === wahl} onClick={() => setWahl(x.id)} rechts={<Kennzeichen art={x.gesperrt ? 'gefahr' : 'gut'}>{x.gesperrt ? 'gesperrt' : 'gilt'}</Kennzeichen>} />)}</div>
      {g ? <Detail zu={() => setWahl(null)}><h2>{wie(g)}</h2><Steckbrief zeilen={[['Code', lesbar ? code ?? '…' : 'nicht sichtbar'], ['Angelegt', datum(g.seit)], ['Offen', mehrzahl(offen(g), 'Reservierung', 'Reservierungen')]]} />
        {code && !g.gesperrt && <><div class="qr-mitte"><QrCode text={katalogLink(code)} name="Link zum Katalog mit diesem Code" /></div><p class="leise">Wer diesen Link öffnet, muss den Code nicht mehr eintippen.</p><div class="reihe"><Linkknopf key={g.id} link={katalogLink(code)} /></div></>}
        <div class="reihe unten">{lesbar && <Knopf dehnen onClick={() => setFenster('name')}>Umbenennen</Knopf>}{g.gesperrt ? <Knopf dehnen art="tat" aus={tun.laeuft} onClick={() => sperren(g, false)}>Wieder freigeben</Knopf> : <Knopf dehnen aus={tun.laeuft} onClick={() => setFenster('sperren')}>Code sperren</Knopf>}</div></Detail> : <Tippt was="eine Gruppe" />}</div>
      : <Leer symbol="person" titel={v.da ? 'Noch keine Gruppen' : 'Einen Moment …'}><p>Legt für jede Schule, Gruppe oder Einrichtung eine an. So lässt sich später jeder Code einzeln sperren.</p></Leer>}
  </VSeite>;
}
function Gruppenname({ r, g, da, zu }: { r: Rahmen; g?: Gruppe; da?: Offen; zu: (t?: string, id?: number) => void }) {
  const [name, setName] = useState(da?.name ?? ''); const [code] = useState(() => da?.code ?? codeNeu()); const tun = useTun(r.sitzung);
  const speichern = () => { const n = name.trim(); if (!n) return tun.setFehler('Wie heißt die Gruppe?'); void tun.los(async () => {
    const geheim = { inhalt: { name: n, code } }; const a = await (g ? tun.senden<{ id: number }>(`PUT gruppen/${g.id}`, { fassung: g.fassung }, geheim) : tun.senden<{ id: number }>('POST gruppen', { kennwert: await codeKennwert(code) }, geheim)); zu(g ? 'Gespeichert.' : `Der Code für „${n}“ ist ${code}. Ihr findet ihn hier jederzeit wieder.`, a.id); }); };
  return <Fenster titel={g ? 'Gruppe umbenennen' : 'Neue Gruppe'} fuss={<><Knopf onClick={() => zu()}>Abbrechen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={speichern}>{g ? 'Speichern' : 'Gruppe anlegen'}</Knopf></>}><div class="felder">{tun.anzeige}<Feld name="Name der Gruppe" platzhalter="z. B. Jugendclub Nord" wert={name} setzen={setName} hilfe={g ? 'Der Code bleibt gleich.' : 'Den Code denkt sich die App aus.'} /></div></Fenster>;
}

function Sichtbar({ r, oben }: Teil) {
  const { v, sitzung } = r; const tun = useTun(sitzung); const [suche, setSuche] = useState(''); const [nur, setNur] = useState<boolean | null>(null); const [frage, setFrage] = useState<boolean | null>(null);
  type Ding = (typeof v.gegenstaende)[number]; const alle = v.gegenstaende.filter((g) => g.status !== 'ausgemustert'); const box = (g: Ding) => (g.box ? v.lage.boxen.get(g.box)?.name : '') ?? '';
  const liste = alle.filter((g) => (nur === null || g.unterwegs === nur) && passt(suche, g.name, box(g))); const zahl = (x: boolean) => alle.filter((g) => g.unterwegs === x).length;
  const gruppen = new Map<number, Ding[]>(); for (const g of liste) { const k = box(g) ? g.box! : 0; gruppen.set(k, [...(gruppen.get(k) ?? []), g]); } // 0: ohne Box, steht zuletzt
  const sortiert = [...gruppen].sort(([a, x], [b, y]) => Number(!a) - Number(!b) || box(x[0]!).localeCompare(box(y[0]!), 'de'));
  const setzen = (l: Ding[], an: boolean, was: string) => { const ids = l.filter((g) => g.unterwegs !== an).map((g) => g.id); setFrage(null); void tun.los(async () => { for (let i = 0; i < ids.length; i += 500) await tun.senden('POST oeffentlich', { gegenstaende: ids.slice(i, i + 500), oeffentlich: an }); return an ? `${was} jetzt öffentlich.` : `${was} nicht mehr öffentlich.`; }); };
  const anders = (an: boolean) => liste.filter((g) => g.unterwegs !== an); const so = frage === null ? [] : anders(frage);
  return <VSeite r={r} reiter={oben} tun={tun} titel="Von unterwegs" text="Mit Haken steht es im öffentlichen Katalog." fenster={frage !== null && <Rueckfrage titel={`${mehrzahl(so.length, 'Gegenstand', 'Gegenstände')} ${frage ? 'öffentlich zeigen' : 'ausblenden'}?`} text={frage ? 'Jeder mit dem Link zum Katalog sieht dann Name, Foto, Beschreibung und freie Tage.' : 'Im öffentlichen Katalog steht das dann nicht mehr. Schon gemachte Reservierungen gelten weiter.'} ok={frage ? 'Öffentlich zeigen' : 'Ausblenden'} zu={() => setFrage(null)} ja={() => setzen(so, frage, mehrzahl(so.length, 'Gegenstand ist', 'Gegenstände sind'))} />}>
    {v.da && !tun.anzeige && <Hinweis art={v.unterwegs.offen ? 'gut' : undefined}>{v.unterwegs.offen ? 'Der Katalog ist freigegeben. Änderungen gelten sofort.' : 'Der Katalog ist geschlossen, von außen sieht gerade niemand etwas. Eure Auswahl gilt, sobald die Leitung ihn freigibt.'} Am Tablet ist immer der ganze Bestand zu sehen.</Hinweis>}
    <div class="reihe"><Feld name="Suchen" ohneTitel art="search" platzhalter="Gegenstand oder Box" wert={suche} setzen={setSuche} /><Filter><Chip an={nur === null} onClick={() => setNur(null)}>Alle {alle.length}</Chip><Chip an={nur === true} onClick={() => setNur(true)}>Öffentlich {zahl(true)}</Chip><Chip an={nur === false} onClick={() => setNur(false)}>Nicht öffentlich {zahl(false)}</Chip></Filter></div>
    {liste.length ? <div class="liste">{liste.length > 1 && <div class="reihe"><span class="dehnen leise">{mehrzahl(liste.length, 'Gegenstand', 'Gegenstände')} in der Liste</span><Knopf aus={tun.laeuft || !anders(true).length} onClick={() => setFrage(true)}>Alle anhaken</Knopf><Knopf aus={tun.laeuft || !anders(false).length} onClick={() => setFrage(false)}>Alle Haken entfernen</Knopf></div>}
      {sortiert.flatMap(([id, l]) => { const voll = l.every((g) => g.unterwegs); const n = id ? box(l[0]!) : 'Ohne Box'; return [<div class="reihe" key={`k${id}`}><h3 class="dehnen">{n}</h3>{!!id && l.length > 1 && <Knopf aus={tun.laeuft} name={`${n}: ${voll ? 'Haken entfernen' : 'alles anhaken'}`} onClick={() => setzen(l, !voll, `Der Inhalt von „${n}“ ist`)}>{voll ? 'Haken entfernen' : 'Box anhaken'}</Knopf>}</div>,
        ...l.map((g) => <Zeile key={g.id} symbol={symbolVon(g)} foto={foto(g.foto)} farbe={g.hex} titel={g.name} text={g.status === 'verfuegbar' ? undefined : 'Defekt: erscheint erst nach der Reparatur'} haken={g.unterwegs} onClick={() => { if (!tun.laeuft) setzen([g], !g.unterwegs, `„${g.name}“ ist`); }} rechts={<Kennzeichen art={g.unterwegs ? 'gut' : undefined}>{g.unterwegs ? 'öffentlich' : 'nicht öffentlich'}</Kennzeichen>} />)]; })}</div> : <p class="leise">Dazu passt nichts.</p>}</VSeite>;
}
