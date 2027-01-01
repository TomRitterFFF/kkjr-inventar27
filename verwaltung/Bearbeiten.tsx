/* Eine Box oder einen Gegenstand anlegen und ändern */
import { useEffect, useState } from 'preact/hooks';
import { orteText, type Fund } from '../abgleich/bestand.ts';
import { useOffen, type Mehr, type Prueftermin, type VBox, type VGegenstand } from '../abgleich/verwaltung.ts';
import { Auswahl, Bild, Chip, DateiFeld, Feld, Fenster, Hinweis, Knopf, Reiter, Zeile } from '../bausteine/index.tsx';
import { buchSuchen, doseName, doseZuCode, dosenLaden, dosenSuchen, filmBeschreibung, filmSuchen, FSK, holen, isbn, MARKEN, MEDIEN, type Buch, type Dose, type Farbe, type Film, type FilmFund } from '../kern/medien.ts';
import { platzText } from '../kern/regeln.ts';
import { foto, tag, useScan } from '../kiosk/gemeinsam.tsx';
import { boxWahl, ding, fotoAusNetz, fotoHochladen, Kameraknopf, platzWahl, useGemeinsam, useTun, type Rahmen } from './gemeinsam.tsx';

/** Alles als Text, wie es im Feld steht. Umgewandelt wird erst beim Speichern */
const alsZahl = (t: string, was: string): number | null => { if (!t.trim()) return null; const n = Number(t.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); if (!Number.isFinite(n) || n < 0) throw new Error(`${was}: Tragt bitte eine Zahl ein.`); return n; };
const ganz = (t: string, was: string) => { const n = alsZahl(t, was); if (n !== null && !Number.isInteger(n)) throw new Error(`${was}: Tragt bitte eine ganze Zahl ein.`); return n; };
const ZUSTAND = [['verfuegbar', 'in Ordnung'], ['defekt', 'defekt'], ['ausgemustert', 'ausgemustert']] as const;
const voll = <T extends object>(o: T): T | null => { const x = Object.fromEntries(Object.entries(o).filter(([, w]) => w !== undefined && w !== null && w !== '')); return Object.keys(x).length ? (x as T) : null; };
const jaNein = (name: string, an: boolean, setzen: (b: boolean) => void) => <div class="reihe"><span class="dehnen">{name}</span><Chip an={an} onClick={() => setzen(true)}>Ja</Chip><Chip an={!an} onClick={() => setzen(false)}>Nein</Chip></div>;

function anfang(x: VBox | VGegenstand | null, notiz: string) {
  const g = x && 'gesamtzahl' in x ? x : null; const m: Mehr = x?.mehr ?? {};
  return {
    name: x?.name ?? '', zahl: String(g?.gesamtzahl ?? 1), liegt: g?.box ? `B:${g.box}` : x?.platz ?? '', status: g?.status ?? 'verfuegbar', code: x?.code ?? '', eigenerCode: !x || !!x.code, beschreibung: g?.beschreibung ?? '', foto: x?.foto ?? null, unterwegs: g?.unterwegs ?? true,
    art: (m.art ?? '') as '' | 'buch' | 'film' | 'spray', buch: { ...m.buch } as Buch, seiten: String(m.buch?.seiten ?? ''), film: { ...m.film } as Film, dauer: String(m.film?.dauer ?? ''), farbe: { ...m.farbe } as Farbe,
    pruefungen: m.pruefungen ?? ([] as Prueftermin[]), anschaffung: m.anschaffung ?? '', preis: m.preis === undefined ? '' : String(m.preis).replace('.', ','), mg: m.foerderer_id ? String(m.foerderer_id) : '', verbrauch: !!m.verbrauch, mindest: String(m.mindestbestand ?? ''), notiz, zusatz: m.platz_zusatz ?? '',
  };
}
type Form = ReturnType<typeof anfang>;
const NAMEN: Partial<Record<keyof Form, string>> = { name: 'Den Namen', zahl: 'Die Anzahl', liegt: 'Den Platz', status: 'Den Zustand', code: 'Den Barcode', beschreibung: 'Die Beschreibung', foto: 'Das Foto', unterwegs: '„Im öffentlichen Katalog zeigen?“', art: 'Die Art', buch: 'Angaben zum Buch', film: 'Angaben zum Film', farbe: 'Angaben zur Farbe', pruefungen: 'Einen Prüftermin', anschaffung: '„Gekauft am“', preis: 'Den Preis', mg: '„Bezahlt von“', verbrauch: '„Wird es aufgebraucht?“', mindest: '„Mindestens da sein sollten“', notiz: 'Die Notiz', zusatz: '„Wo genau?“' };

/** Was bei etwas Neuem schon drinsteht: der gescannte Code, oder was der Gegenstand davor auch hatte */
export interface Vorgabe { nr?: number; code?: string; davor?: string; form?: Partial<Form> }
export function Bearbeiten({ r, art, x, vorgabe, zu }: { r: Rahmen; art: 'box' | 'gegenstand'; x: VBox | VGegenstand | null; vorgabe?: Vorgabe; zu: (id?: number, noch?: Vorgabe) => void }) {
  const { v, sitzung } = r; const istBox = art === 'box'; const tun = useTun(sitzung);
  const [seite, setSeite] = useState('Allgemein'); const [suche, setSuche] = useState('');
  const stand = x && ((istBox ? v.boxen : v.gegenstaende).find((y) => y.id === x.id) ?? x); const g = stand && 'gesamtzahl' in stand ? stand : null;
  const geheim = useOffen<{ anmerkungen?: string; lagerort?: string }>(stand ? [stand] : [], sitzung.schluessel).get(stand?.zu ?? ''); const frueher = stand && stand.mehr.platz_zusatz === undefined ? geheim?.lagerort : undefined; const zu1 = !!stand?.geheim && !!sitzung.schluessel && !geheim; // die Notiz ist noch nicht geöffnet
  const wo = (l: string) => (l.startsWith('B:') ? v.lage.boxen.get(Number(l.slice(2)))?.name : platzText(l, v.lage.lager)) ?? 'kein Platz';
  const gem = useGemeinsam<Form>({ fassung: x?.fassung ?? 0, form: { ...anfang(x, ''), ...vorgabe?.form } }, stand && !zu1 ? { fassung: stand.fassung, form: anfang(stand, geheim?.anmerkungen ?? '') } : undefined, (p) => NAMEN[p[0] as keyof Form], (p, m) => (p[0] === 'liegt' ? wo(String(m)) : p[0] === 'status' ? ZUSTAND.find(([k]) => k === m)?.[1] : p[0] === 'mg' ? v.mittelgeber.find((y) => String(y.id) === m)?.name ?? 'Eigene Mittel' : p[0] === 'foto' || p[0] === 'pruefungen' ? '' : undefined));
  const { f, setF, setzen } = gem;
  // ---------- Nachschlagen ----------
  const [filme, setFilme] = useState<FilmFund[] | null>(null); const [dosen, setDosen] = useState<Dose[]>([]);
  const buchHolen = (code: string) => tun.los(async () => {
    const d = await buchSuchen(code); if (!d) return setSuche(isbn(code)!), Promise.reject(new Error('Dieses Buch kennt keine der Büchereien. Tragt es bitte von Hand ein.'));
    const bild = f.foto ?? (await fotoAusNetz(d.bild)) ?? null;
    setF((a) => ({ ...a, art: 'buch', name: a.name || d.name, buch: { ...a.buch, ...d.buch }, seiten: String(d.buch.seiten ?? a.seiten), foto: bild })); return 'Gefunden und eingetragen. Schaut bitte, ob alles stimmt.';
  });
  const filmHolen = () => tun.los(async () => { const l = await filmSuchen(f.name, holen); setFilme(l); if (!l.length) throw new Error('Diesen Film kennt Wikidata nicht. Prüft den Titel oder tragt ihn von Hand ein.'); });
  const filmNehmen = (d: FilmFund) => tun.los(async () => { const beschreibung = await filmBeschreibung(d); setFilme(null); setF((a) => ({ ...a, name: d.titel, film: { medium: a.film.medium, ...d.film, ...(beschreibung ? { beschreibung } : {}) }, dauer: String(d.film.dauer ?? '') })); return 'Eingetragen. Vergleicht bitte die Altersfreigabe mit der Hülle.'; });
  const doseNehmen = (d: Dose) => { setDosen([]); setSuche(''); setF((a) => ({ ...a, art: 'spray', name: a.name || doseName(d), verbrauch: true, farbe: { marke: d.marke, linie: d.linie, code: d.code, name: d.name, hex: d.hex, deckkraft: d.deckkraft, effekt: d.effekt } })); };
  const dosenFinden = (t: string) => { setSuche(t); void dosenLaden().then((alle) => { const d = doseZuCode(alle, t); if (d) doseNehmen(d); else setDosen(t.trim().length > 1 ? dosenSuchen(alle, t) : []); }, (e: Error) => tun.setFehler(e.message)); };
  /** Neu anlegen, aber den Code gibt es schon: Dann ist oft nur ein weiteres Stück dazugekommen */
  const [schonDa, setSchonDa] = useState<number | null>(null); const da = ding(v, schonDa);
  const einsDazu = () => tun.los(async () => { const a = await tun.senden<{ gegenstaende: { gesamtzahl: number }[] }>('POST auffuellen', { gegenstaende: [{ id: da!.id, dazu: 1 }] }); return `Von „${da!.name}“ habt ihr jetzt ${a.gegenstaende[0]!.gesamtzahl}.`; });
  const gelesen = (fund: Fund, code: string) => { // Der Strichcode vom Hersteller darf gleichzeitig der Barcode sein
    setSchonDa(null); if (!stand && !istBox && fund?.art === 'gegenstand' && fund.gegenstand.status !== 'ausgemustert') { tun.setFehler(''); return setSchonDa(fund.gegenstand.id); }
    if (fund && !(fund.art === art && (fund.art === 'gegenstand' ? fund.gegenstand.id : fund.art === 'box' ? fund.box.id : 0) === stand?.id)) return tun.setFehler(`Den Barcode „${code}“ gibt es schon.`);
    tun.setFehler(''); if (istBox) return setzen({ code });
    if (isbn(code)) { setzen({ art: 'buch', code: stand?.code || code, eigenerCode: true, buch: { ...f.buch, isbn: isbn(code)! } }); setSeite('Details'); if (!f.name) void buchHolen(code); return; }
    void dosenLaden().then((alle) => { const d = doseZuCode(alle, code); setzen({ code: stand?.code || code, eigenerCode: true }); if (d) { doseNehmen(d); setSeite('Details'); } }, () => setzen({ code, eigenerCode: true }));
  };
  useScan((x, code) => gelesen(x, code) ?? true); /* ein neuer Code ist hier genau richtig */ useEffect(() => { if (vorgabe?.code) gelesen(null, vorgabe.code); }, []);

  // ---------- Speichern ----------
  const [gemacht, setGemacht] = useState<Record<string, string>>({}); // Heute geprüft, mit Bemerkung. Kommt beim Speichern in den Verlauf
  const speichern = (noch = false) => tun.los(async () => {
    const p = f.pruefungen.filter((q) => q.bezeichnung.trim());
    if (p.length < f.pruefungen.length) throw new Error('Bei einem Prüftermin fehlt, was geprüft wird.');
    if (stand && sitzung.schluessel) for (const q of p.filter((y) => y.id in gemacht)) {
      const text = gemacht[q.id]!.trim(); await tun.senden('POST notieren', { typ: 'pruefung', ziele: [{ art, id: stand.id }] }, { inhalt: { text: `${q.bezeichnung.trim()}${q.art === 'ablauf' ? ' erneuert' : ' erledigt'}${text ? `: ${text}` : ''}` } }); setGemacht(({ [q.id]: _, ...rest }) => rest);
    }
    const zusatz = f.liegt.startsWith('B:') ? '' : f.zusatz.trim(); const mehr = { ...(zusatz !== gem.alt.zusatz.trim() ? { platz_zusatz: zusatz } : {}), foerderer_id: f.mg ? Number(f.mg) : null, pruefungen: p.length ? p : null, ...(istBox ? {} : {
      anschaffung: f.anschaffung || null, preis: alsZahl(f.preis, 'Preis'), verbrauch: f.verbrauch || null, mindestbestand: ganz(f.mindest, 'Mindestbestand') || null, art: f.art || null,
      buch: f.art === 'buch' ? voll({ ...f.buch, seiten: ganz(f.seiten, 'Seiten') ?? undefined }) : null, film: f.art === 'film' ? voll({ ...f.film, dauer: ganz(f.dauer, 'Dauer') ?? undefined }) : null, farbe: f.art === 'spray' ? voll(f.farbe) : null,
    }) };
    const code = f.code.trim() || (stand && !f.eigenerCode ? null : 'neu'); const inBox = f.liegt.startsWith('B:');
    const d = { name: f.name, foto: f.foto, code, mehr, ...(istBox ? { platz: f.liegt || null } : { gesamtzahl: /^\d+$/.test(f.zahl.trim()) ? Number(f.zahl) : -1, status: f.status, box: inBox ? Number(f.liegt.slice(2)) : null, platz: inBox ? null : f.liegt || null, beschreibung: f.beschreibung || null, unterwegs: f.unterwegs }), ...(stand ? { fassung: gem.fassung } : {}) };
    const mitNotiz = f.notiz.trim() !== gem.alt.notiz.trim() ? { inhalt: voll({ ...geheim, anmerkungen: f.notiz.trim() }) } : undefined;
    const weg = istBox ? 'boxen' : 'gegenstaende';
    const a = await gem.sicher(() => tun.senden<{ box?: { id: number }; gegenstand?: { id: number } }>(stand ? `PUT ${weg}/${stand.id}` : `POST ${weg}`, d, mitNotiz));
    zu((a.box ?? a.gegenstand)!.id, noch ? { nr: (vorgabe?.nr ?? 0) + 1, davor: f.name, form: { liegt: f.liegt, mg: f.mg, art: f.art, anschaffung: f.anschaffung, verbrauch: f.verbrauch, unterwegs: f.unterwegs, ...(f.art === 'spray' ? { farbe: { marke: f.farbe.marke, linie: f.farbe.linie } as Farbe, mindest: f.mindest } : {}) } } : undefined);
  });

  const termin = (i: number, neu: Partial<Prueftermin> | null) => setzen({ pruefungen: neu ? f.pruefungen.map((p, j) => (j === i ? { ...p, ...neu } : p)) : f.pruefungen.filter((_, j) => j !== i) });
  const geprueft = (i: number) => { const p = f.pruefungen[i]!; const d = new Date(`${tag(0)}T12:00:00`); const t = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + (p.intervall_monate || 12)); d.setDate(Math.min(t, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); termin(i, { faellig: tag(0, d) }); setGemacht((x) => ({ [p.id]: '', ...x })); };
  const reiter = istBox ? ['Allgemein', 'Prüftermine'] : ['Allgemein', 'Details', 'Prüftermine', 'Mehr'];
  return <Fenster breit titel={stand ? `${istBox ? 'Box' : 'Gegenstand'} bearbeiten` : istBox ? 'Neue Box' : 'Neuer Gegenstand'} fuss={<><Knopf aus={tun.laeuft} onClick={() => zu()}>{vorgabe?.davor && !gem.geaendert ? 'Schließen' : 'Abbrechen'}</Knopf>{!stand && !istBox && <Knopf aus={tun.laeuft} onClick={() => void speichern(true)}>Speichern und noch einen</Knopf>}<Knopf art="tat" aus={tun.laeuft} onClick={() => void speichern()}>Speichern</Knopf></>}>
    <div class="felder">{tun.anzeige ?? (vorgabe?.davor && <Hinweis art="gut">„{vorgabe.davor}“ ist gespeichert. Tragt jetzt den nächsten Gegenstand ein. Platz, Art und Mittelgeber sind übernommen.</Hinweis>)}{da && <Hinweis art="achtung" rechts={<Knopf aus={tun.laeuft} onClick={() => void einsDazu()}>1 Stück dazu</Knopf>}>„{da.name}“ gibt es schon, eingetragen {da.gesamtzahl === 1 ? 'ist 1 Stück' : `sind ${da.gesamtzahl} Stück`}. Ist noch eins dazugekommen?</Hinweis>}{gem.anzeige}<Reiter namen={reiter} aktiv={seite} wahl={setSeite} />
      {seite === 'Allgemein' && <div class="paar"><div class="felder"><Feld name="Name" wert={f.name} setzen={(name) => setzen({ name })} />
        <Auswahl name="Wo liegt es?" leer="Noch kein Platz" wert={f.liegt} setzen={(liegt) => setzen({ liegt, zusatz: '' })} wahl={istBox ? platzWahl(v) : [...boxWahl(v), ...platzWahl(v)]} />{!!g?.auch?.length && <Hinweis>Steht auch hier: {orteText(g.auch, v.lage, 'und', 6)}. Wählt ihr einen anderen Platz, gilt danach nur noch der.</Hinweis>}
        {!f.liegt.startsWith('B:') && (!g?.auch?.length || f.liegt !== gem.alt.liegt) && <Feld name="Wo genau?" wert={f.zusatz} setzen={(zusatz) => setzen({ zusatz })} platzhalter="z. B. links hinten, hinter der Tür" hilfe="Sehen alle am Tablet. Also nichts Persönliches." />}{!!frueher && !f.liegt.startsWith('B:') && !f.zusatz && f.liegt === gem.alt.liegt && <Hinweis rechts={<Knopf onClick={() => setzen({ zusatz: frueher })}>Übernehmen</Knopf>}>In der früheren App stand: „{frueher}“. Das sieht bisher nur das Team.</Hinweis>}
        {!istBox && <div class="reihe"><span class="dehnen">Zustand</span>{ZUSTAND.map(([s, n]) => <Chip key={s} an={f.status === s} onClick={() => setzen({ status: s })}>{n}</Chip>)}</div>}</div>
        <div class="felder">{!istBox && <Feld name="Wie viele habt ihr?" art="number" wert={f.zahl} setzen={(zahl) => setzen({ zahl })} hilfe={g?.ausgeliehen ? `Davon sind gerade ${g.ausgeliehen} ausgeliehen.` : undefined} />}
          <Feld name="Barcode" wert={f.code} platzhalter={stand ? 'keiner' : 'wird von selbst vergeben'} setzen={(code) => setzen({ code, eigenerCode: false })} hilfe={stand?.code ? 'Ändert ihr ihn, gilt das alte Etikett nicht mehr.' : 'Leer lassen oder den Code vom Hersteller scannen.'} /><Kameraknopf r={r} />
          {stand && !istBox && !f.code && <Knopf onClick={() => setzen({ eigenerCode: !f.eigenerCode })}>{f.eigenerCode ? 'Bekommt beim Speichern einen Barcode' : 'Neuen Barcode vergeben'}</Knopf>}
          <DateiFeld name="Foto" endungen="image/*" setzen={(d) => d && void tun.los(async () => { setzen({ foto: await fotoHochladen(d) }); return 'Das Foto ist da. Zum Übernehmen noch speichern.'; })} />
          {f.foto && <div class="reihe"><Bild symbol="teil" foto={foto(f.foto)} /><Knopf onClick={() => setzen({ foto: null })}>Foto entfernen</Knopf></div>}</div></div>}
      {seite === 'Details' && <><div class="reihe">{([['', 'Ausstattung'], ['buch', 'Buch'], ['film', 'Film'], ['spray', 'Sprühfarbe']] as const).map(([a, n]) => <Chip key={a} an={f.art === a} onClick={() => setzen({ art: a })}>{n}</Chip>)}</div>
        {f.art === 'buch' && <><div class="reihe"><Feld name="ISBN" wert={f.buch.isbn ?? ''} setzen={(t) => setzen({ buch: { ...f.buch, isbn: t } })} /><Knopf aus={tun.laeuft || !f.buch.isbn} onClick={() => void buchHolen(f.buch.isbn!)}>Nachschlagen</Knopf></div>
          <div class="paar">{([['Von wem?', 'autoren'], ['Verlag', 'verlag'], ['Erschienen im Jahr', 'jahr'], ['Sprache', 'sprache']] as const).map(([n, k]) => <Feld key={k} name={n} wert={f.buch[k] ?? ''} setzen={(t) => setzen({ buch: { ...f.buch, [k]: t } })} />)}<Feld name="Seiten" art="number" wert={f.seiten} setzen={(seiten) => setzen({ seiten })} /></div>
          <Feld mehrzeilig name="Worum geht es?" wert={f.buch.beschreibung ?? ''} setzen={(t) => setzen({ buch: { ...f.buch, beschreibung: t } })} /></>}
        {f.art === 'film' && <><div class="reihe"><span class="dehnen leise">Sucht nach dem Namen unter „Allgemein“.</span><Knopf aus={tun.laeuft || !f.name} onClick={() => void filmHolen()}>Nachschlagen</Knopf></div>
          {filme?.map((d) => <Zeile key={d.film.wikidata} symbol="film" titel={d.titel} text={[d.film.jahr, d.film.regie, d.film.serie && 'Serie'].filter(Boolean).join(' · ')} onClick={() => void filmNehmen(d)} />)}
          <div class="reihe"><span class="dehnen">Ab welchem Alter?</span>{FSK.map((n) => <Chip key={n} an={f.film.fsk === n} onClick={() => setzen({ film: { ...f.film, fsk: n } })}>{n}</Chip>)}</div><div class="reihe"><span class="dehnen">Worauf ist er?</span>{MEDIEN.map((n) => <Chip key={n} an={f.film.medium === n} onClick={() => setzen({ film: { ...f.film, medium: n } })}>{n}</Chip>)}</div>
          <div class="paar"><Feld name="Jahr" wert={f.film.jahr ?? ''} setzen={(t) => setzen({ film: { ...f.film, jahr: t } })} /><Feld name="Dauer in Minuten" art="number" wert={f.dauer} setzen={(dauer) => setzen({ dauer })} /><Feld name="Regie" wert={f.film.regie ?? ''} setzen={(t) => setzen({ film: { ...f.film, regie: t } })} /><Feld name="Genre" wert={f.film.genres ?? ''} setzen={(t) => setzen({ film: { ...f.film, genres: t } })} /></div>
          <Feld mehrzeilig name="Worum geht es?" wert={f.film.beschreibung ?? ''} setzen={(t) => setzen({ film: { ...f.film, beschreibung: t } })} /></>}
        {f.art === 'spray' && <><Feld name="Dose suchen" art="search" platzhalter="Nummer oder Farbname, oder Code scannen" wert={suche} setzen={dosenFinden} />
          {!!dosen.length && <div class="liste">{dosen.map((d, i) => <Zeile key={i} symbol="farbe" farbe={d.hex} titel={doseName(d)} text={`${MARKEN[d.marke!]} · ${d.linie}`} onClick={() => doseNehmen(d)} />)}</div>}
          <div class="reihe"><span class="dehnen">Marke</span>{Object.entries(MARKEN).map(([k, n]) => <Chip key={k} an={f.farbe.marke === k} onClick={() => setzen({ farbe: { ...f.farbe, marke: k } })}>{n}</Chip>)}</div>
          <div class="paar">{([['Linie', 'linie'], ['Farbnummer', 'code'], ['Farbname', 'name']] as const).map(([n, k]) => <Feld key={k} name={n} wert={f.farbe[k] ?? ''} setzen={(t) => setzen({ farbe: { ...f.farbe, [k]: t } })} />)}<label class="feld">Farbton<input type="color" value={f.farbe.hex ?? '#888888'} onInput={(e) => setzen({ farbe: { ...f.farbe, hex: e.currentTarget.value } })} /></label></div></>}
        <Feld mehrzeilig name="Beschreibung im Katalog" wert={f.beschreibung} setzen={(beschreibung) => setzen({ beschreibung })} hilfe={f.unterwegs ? 'Steht am Tablet und im öffentlichen Katalog. Keine Namen eintragen.' : 'Steht nur am Tablet, der Gegenstand ist nicht öffentlich. Keine Namen eintragen.'} /></>}
      {seite === 'Prüftermine' && <>{f.pruefungen.map((p, i) => <div class="felder karte" key={p.id}><div class="paar"><Feld name={p.art === 'ablauf' ? 'Was läuft ab?' : 'Was wird geprüft?'} platzhalter={p.art === 'ablauf' ? 'z. B. Verbandmaterial' : 'z. B. Elektro-Prüfung'} wert={p.bezeichnung} setzen={(t) => termin(i, { bezeichnung: t })} /><Feld name={p.art === 'ablauf' ? 'Läuft ab am' : 'Nächster Termin'} art="date" wert={p.faellig ?? ''} setzen={(t) => termin(i, { faellig: t || undefined })} /></div>
        <div class="paar"><div class="felder"><span>Was ist es?</span><div class="reihe"><Chip an={p.art !== 'ablauf'} onClick={() => termin(i, { art: 'pruefung' })}>Prüfung</Chip><Chip an={p.art === 'ablauf'} onClick={() => termin(i, { art: 'ablauf' })}>Ablaufdatum</Chip></div></div><Feld name="Alle wie viele Monate?" art="number" platzhalter="12 heißt jährlich" wert={String(p.intervall_monate ?? '')} setzen={(t) => /^\d{0,3}$/.test(t.trim()) && termin(i, { intervall_monate: Number(t) || undefined })} /></div>
        {jaNein('Nach dem Termin nicht mehr ausleihen?', !!p.sperren, (b) => termin(i, { sperren: b }))}
        {p.id in gemacht && stand ? (sitzung.schluessel ? <Feld name="Bemerkung dazu" platzhalter="z. B. bestanden, Kabel getauscht" wert={gemacht[p.id]!} setzen={(t) => setGemacht({ ...gemacht, [p.id]: t })} hilfe="Steht nach dem Speichern verschlüsselt im Verlauf." /> : <p class="leise">Der neue Termin ist eingetragen. Zum Übernehmen noch speichern.</p>)
          : <div class="reihe"><Knopf dehnen onClick={() => geprueft(i)}>{p.art === 'ablauf' ? 'Heute erneuert' : 'Heute geprüft'}</Knopf><Knopf dehnen onClick={() => termin(i, null)}>Termin entfernen</Knopf></div>}</div>)}
        {!f.pruefungen.length && <p class="leise">Noch kein Prüftermin. Nützlich für Elektrogeräte, Leitern oder Verbandkästen.</p>}
        <Knopf onClick={() => setzen({ pruefungen: [...f.pruefungen, { id: crypto.randomUUID().slice(0, 8), bezeichnung: '', faellig: tag(365), intervall_monate: 12, sperren: false }] })}>Prüftermin dazu</Knopf>
        {istBox && <Mittelgeberwahl r={r} f={f} setzen={setzen} />}{istBox && <Notizfeld r={r} text={f.notiz} setzen={(notiz) => setzen({ notiz })} />}</>}
      {seite === 'Mehr' && <div class="paar"><div class="felder"><Feld name="Gekauft am" art="date" wert={f.anschaffung} setzen={(anschaffung) => setzen({ anschaffung })} /><Feld name="Preis je Stück in Euro" wert={f.preis} setzen={(preis) => setzen({ preis })} /><Mittelgeberwahl r={r} f={f} setzen={setzen} /></div>
        <div class="felder">{jaNein('Wird es aufgebraucht?', f.verbrauch, (verbrauch) => setzen({ verbrauch }))}<Feld name="Mindestens da sein sollten" art="number" wert={f.mindest} setzen={(mindest) => setzen({ mindest })} hilfe="Sind es weniger, erinnert euch die Übersicht." />{jaNein('Im öffentlichen Katalog zeigen?', f.unterwegs, (unterwegs) => setzen({ unterwegs }))}<Notizfeld r={r} text={f.notiz} setzen={(notiz) => setzen({ notiz })} /></div></div>}
    </div></Fenster>;
}
const Mittelgeberwahl = ({ r, f, setzen }: { r: Rahmen; f: Form; setzen: (n: Partial<Form>) => void }) => <Auswahl name="Bezahlt von" leer="Eigene Mittel" wert={f.mg} setzen={(mg) => setzen({ mg })} wahl={r.v.mittelgeber.map((m) => ({ wert: String(m.id), name: [m.name, m.jahr].filter(Boolean).join(', ') }))} hilfe="Mittelgeber legt ihr unter „Auswertung“ an." />;
const Notizfeld = ({ r, text, setzen }: { r: Rahmen; text: string; setzen: (t: string) => void }) => (r.sitzung.schluessel ? <Feld mehrzeilig name="Notiz fürs Team" wert={text} setzen={setzen} hilfe="Wird verschlüsselt gespeichert, beim Ausleihen sieht sie niemand." /> : <Hinweis>Notizen sieht nur, wer einen Zugang mit Namen hat.</Hinweis>);
