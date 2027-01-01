/* Licht am Regal: WLED-Geräte eintragen, Bänder den Regalen zuordnen, ausprobieren. Rechnung: kern/regallicht.ts, Ansteuerung: geraet/regallicht.ts */
import { useEffect, useState } from 'preact/hooks';
import { plaetzeVon } from '../abgleich/bestand.ts';
import { Auswahl, Chip, Detail, Farbwahl, Feld, Fenster, Hinweis, Knopf, Leer, Rueckfrage, Zeile } from '../bausteine/index.tsx';
import { Regalbild, type Inhalt } from '../bausteine/Raumbild.tsx';
import { erlaubnis, leuchten, pruefen, verloeschen, type Auskunft, type Erlaubnis } from '../geraet/regallicht.ts';
import { abschnitte, letzte, lichtLesen, type Lichtband, type Lichtgeraet, type Regallicht } from '../kern/regallicht.ts';
import { lichtadresse, platzText, type Regal } from '../kern/regeln.ts';
import { mehrzahl, useGemeinsam, useTun, VSeite, type Rahmen, type Tun } from './gemeinsam.tsx';

const FARBEN = [['#00c8b4', 'Türkis'], ['#00ff28', 'Grün'], ['#0046ff', 'Blau'], ['#ffb400', 'Gelb'], ['#ff3c28', 'Rot'], ['#ff28a0', 'Pink'], ['#ffffff', 'Weiß']].map(([hex, name]) => ({ id: hex!, hex: hex!, name: name! }));
const HELL: [number, string][] = [[60, 'Dunkel'], [160, 'Mittel'], [255, 'Hell']];
const freie = (l: { id: string }[], b: string) => `${b}${Math.max(0, ...l.map((x) => Number(x.id.slice(1)) || 0)) + 1}`;
const ganz = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t) : 0);
const ebenenText = (b: Lichtband) => (b.art === 'regal' ? 'ganzes Regal' : b.von === b.bis ? `Ebene ${b.von}` : `Ebenen ${Math.min(b.von, b.bis)} bis ${Math.max(b.von, b.bis)}`);
type Speichern = (neu: Regallicht, fassung: number) => Promise<unknown>;
/** Wer noch nicht gekoppelt ist, bekommt hier die Nachfrage von Chrome. Erst danach lässt sich etwas schalten */
const koppeln = async (licht: Regallicht) => { if (await erlaubnis() !== 'ja' && licht.geraete[0]) await pruefen(licht.geraete[0].adresse); };
async function zeigen(licht: Regallicht, r: Rahmen, platz: string, farbe?: string): Promise<string> {
  if (!abschnitte(licht, r.v.lage.lager, platz).length) throw new Error('Hier ist noch kein Lichtband eingetragen.');
  await koppeln(licht); const a = await leuchten(licht, r.v.lage.lager, [platz], farbe, true);
  if (a.stumm.length) throw new Error(`„${a.stumm.join('“ und „')}“ antwortet nicht. Hat es Strom, und ist es im selben WLAN?`);
  return leuchtetText(platz, r);
}
const leuchtetText = (platz: string, r: Rahmen) => `Jetzt leuchtet: ${platzText(platz, r.v.lage.lager) ?? r.v.lage.lager.regale.find((x) => `R:${x.id}` === platz)?.name}.`;

export function LichtSeite({ r, oben }: { r: Rahmen; oben: preact.ComponentChildren }) {
  const { v } = r; const lager = v.lage.lager; const tun = useTun(r.sitzung); const stand = v.einstellungen.regallicht; const licht = lichtLesen(stand?.inhalt); const fassung = stand?.fassung ?? 0;
  const [wahl, setWahl] = useState(''); const [offen, setOffen] = useState<{ art: 'geraet' | 'band'; id: string | null } | null>(null); const [frage, setFrage] = useState<{ art: 'geraet' | 'band'; id: string; name: string } | null>(null);
  const [platz, setPlatz] = useState(''); const [darf, setDarf] = useState<Erlaubnis | null>(null); const [info, setInfo] = useState<Record<string, Auskunft>>({});
  const nachsehen = () => void erlaubnis().then(setDarf); useEffect(() => { nachsehen(); return verloeschen; }, []);
  const speichern: Speichern = (neu, f) => tun.senden('PUT einstellungen', { name: 'regallicht', fassung: f, inhalt: neu });
  const waehlen = (x: string) => { setWahl(x); setPlatz(''); tun.setFehler(''); tun.setGut(''); verloeschen(); };
  const an = (p: string) => void tun.los(async () => { if (p === platz) { setPlatz(''); await leuchten(licht, lager, []); return; } setPlatz(''); try { await zeigen(licht, r, p); setPlatz(p); } finally { nachsehen(); } });
  const fragen = (g: Lichtgeraet) => tun.los(async () => { try { const a = await pruefen(g.adresse); setInfo((x) => ({ ...x, [g.id]: a })); return `„${g.name}“ antwortet.`; } finally { nachsehen(); } });
  const loeschen = () => { const x = frage!; setFrage(null); void tun.los(async () => { await speichern(x.art === 'geraet' ? { ...licht, geraete: licht.geraete.filter((g) => g.id !== x.id), baender: licht.baender.filter((b) => b.geraet !== x.id) } : { ...licht, baender: licht.baender.filter((b) => b.id !== x.id) }, fassung); if (x.art === 'geraet') setWahl(''); return `${x.name} ist entfernt.`; }); };
  const regal = lager.regale.find((x) => wahl === `R:${x.id}`); const geraet = licht.geraete.find((g) => wahl === `L:${g.id}`); const baender = (id: string) => licht.baender.filter((b) => b.regal === id);
  const name = (id: string) => licht.geraete.find((g) => g.id === id)?.name ?? '?';
  const inhalt = (x: Regal): Inhalt[] => { const im = (p: string | null) => !!p?.startsWith(`R:${x.id}:`); return [...v.boxen.filter((b) => im(b.platz)).map((b) => ({ platz: b.platz, name: b.name })), ...v.gegenstaende.filter((g) => !g.box).flatMap((g) => plaetzeVon(g, v.lage).filter(im).map((p) => ({ platz: p, name: g.name, hex: g.hex })))]; };
  return <VSeite r={r} reiter={oben} tun={tun} titel="Lager und Plätze" text="Das Licht zeigt, wo etwas liegt." oben={<Knopf art="tat" onClick={() => setOffen({ art: 'geraet', id: null })}>Neues Lichtgerät</Knopf>} fenster={<>
    {offen?.art === 'geraet' && <GeraetFenster r={r} licht={licht} fassung={fassung} id={offen.id} speichern={speichern} fertig={(id, a) => { setOffen(null); setWahl(`L:${id}`); if (a) setInfo((x) => ({ ...x, [id]: a })); nachsehen(); tun.setGut('Gespeichert. Ordnet das Licht jetzt einem Regal zu.'); }} zu={() => { setOffen(null); nachsehen(); }} />}
    {offen?.art === 'band' && regal && <BandFenster r={r} licht={licht} fassung={fassung} id={offen.id} regal={regal} speichern={speichern} fertig={() => { setOffen(null); verloeschen(); tun.setGut('Gespeichert. Tippt auf das Regalbild und schaut, ob die richtige Stelle leuchtet.'); }} zu={() => { setOffen(null); verloeschen(); }} />}
    {frage && <Rueckfrage titel={`${frage.name} entfernen?`} text={frage.art === 'geraet' ? 'Seine Lichtbänder werden auch aus den Regalen genommen.' : 'Das Regal selbst und sein Inhalt bleiben.'} ok="Entfernen" gefahr zu={() => setFrage(null)} ja={loeschen} />}</>}>
    {!!licht.geraete.length && darf === 'fragen' && <Hinweis art="achtung" rechts={<Knopf aus={tun.laeuft} onClick={() => void tun.los(async () => { try { await koppeln(licht); return 'Dieses Gerät ist gekoppelt.'; } finally { nachsehen(); } })}>Jetzt koppeln</Knopf>}>Dieses Gerät darf die Lichter noch nicht schalten. Koppelt jedes Tablet einmal und erlaubt es, wenn Chrome fragt.</Hinweis>}
    {!!licht.geraete.length && (darf === 'nein' || darf === 'unmoeglich') && <Hinweis art="achtung">{darf === 'nein' ? 'Chrome sperrt hier die Lichter. Erlaubt in den Berechtigungen der Seite „Lokales Netzwerk“.' : 'Dieser Browser kann die Lichter nicht schalten. Nehmt bitte ein aktuelles Chrome.'}</Hinweis>}
    {licht.geraete.length ? <div class="spalten"><div class="liste"><h3>Regale</h3>{lager.regale.map((x) => { const l = baender(x.id); return <Zeile key={x.id} symbol="regal" titel={x.name} text={l.length ? l.map((b) => `${ebenenText(b)} · ${name(b.geraet)}`).join(', ') : 'noch ohne Licht'} aktiv={wahl === `R:${x.id}`} onClick={() => waehlen(`R:${x.id}`)} />; })}{!lager.regale.length && <p class="leise">Legt zuerst ein Regal an.</p>}
      <h3>Lichtgeräte</h3>{licht.geraete.map((g) => <Zeile key={g.id} symbol="licht" titel={g.name} text={g.adresse} aktiv={wahl === `L:${g.id}`} onClick={() => waehlen(`L:${g.id}`)} />)}<Zeile symbol="regler" titel="Farbe und Helligkeit" text="Für alle Regale" aktiv={wahl === 'F'} onClick={() => waehlen('F')} /></div>
      {regal ? <Detail zu={() => waehlen('')}><h2>{regal.name}</h2>{baender(regal.id).length ? <><p class="leise">{platz ? <b>{platz.split(':').length > 2 ? `Es leuchtet: ${platzText(platz, lager)?.split(' · ')[1]}` : 'Das ganze Regal leuchtet'}</b> : regal.faecher ? 'Tippt auf ein Fach zum Testen' : 'Tippt auf eine Ebene zum Testen'}</p><div class="liste"><Regalbild oben={lager.ebene1 === 'oben'} regal={regal} inhalt={inhalt(regal)} aktiv={platz} wahl={an} />
          {baender(regal.id).map((b) => <Zeile key={b.id} symbol="licht" titel={`Band an „${name(b.geraet)}“`} text={`${ebenenText(b)} · LED ${b.erste} bis ${letzte(b)}`} onClick={() => setOffen({ art: 'band', id: b.id })} rechts={<Knopf name={`Band an ${name(b.geraet)} entfernen`} aus={tun.laeuft} onClick={() => setFrage({ art: 'band', id: b.id, name: `Das Lichtband (${ebenenText(b)})` })}>Entfernen</Knopf>} />)}</div></> : <p class="leise">An diesem Regal ist noch kein Lichtband eingetragen.</p>}
        <div class="reihe unten">{!!baender(regal.id).length && <Knopf dehnen aus={tun.laeuft} onClick={() => an(`R:${regal.id}`)}>{platz === `R:${regal.id}` ? 'Licht aus' : 'Ganzes Regal'}</Knopf>}<Knopf dehnen art={baender(regal.id).length ? undefined : 'tat'} onClick={() => setOffen({ art: 'band', id: null })}>{baender(regal.id).length ? 'Noch ein Band' : 'Lichtband eintragen'}</Knopf></div></Detail>
      : geraet ? <Detail zu={() => waehlen('')}><h2>{geraet.name}</h2><p>Adresse im WLAN: <b>{geraet.adresse}</b></p>{info[geraet.id] ? <p>In WLED heißt es „{info[geraet.id]!.name}“, Fassung {info[geraet.id]!.fassung}, mit {mehrzahl(info[geraet.id]!.leds, 'LED', 'LEDs')}.{licht.baender.some((b) => b.geraet === geraet.id && letzte(b) > info[geraet.id]!.leds) && <b> Ein eingetragenes Band ist länger. Prüft bitte die Zahlen am Regal.</b>}</p> : <p class="leise">Mit „Verbindung testen“ seht ihr, ob es antwortet und wie viele LEDs es hat.</p>}
        <div class="reihe unten"><Knopf dehnen art="tat" aus={tun.laeuft} onClick={() => void fragen(geraet)}>Verbindung testen</Knopf><Knopf dehnen onClick={() => setOffen({ art: 'geraet', id: geraet.id })}>Bearbeiten</Knopf><Knopf dehnen aus={tun.laeuft} onClick={() => setFrage({ art: 'geraet', id: geraet.id, name: `„${geraet.name}“` })}>Entfernen</Knopf></div></Detail>
      : wahl === 'F' ? <Detail zu={() => waehlen('')}><Farben r={r} licht={licht} fassung={fassung} tun={tun} speichern={speichern} /></Detail> : <section class="karte nur-breit"><p class="leise">Tippt auf ein Regal und tragt ein, wo sein Lichtband liegt.</p></section>}</div>
      : <Leer symbol="licht" titel="Noch kein Licht am Regal"><p>Mit einem ESP32 und der freien Software WLED leuchtet beim Abholen und Wegbringen das richtige Fach auf. Steckt das Lichtgerät an, bringt es ins WLAN und tragt es hier ein.</p></Leer>}
  </VSeite>;
}

function GeraetFenster({ r, licht, fassung, id, speichern, fertig, zu }: { r: Rahmen; licht: Regallicht; fassung: number; id: string | null; speichern: Speichern; fertig: (id: string, a?: Auskunft) => void; zu: () => void }) {
  const tun = useTun(r.sitzung); const alt = licht.geraete.find((g) => g.id === id); const form = { name: alt?.name ?? '', adresse: alt?.adresse ?? '' }; const [da, setDa] = useState<Auskunft>();
  const gem = useGemeinsam({ fassung, form }, id && alt ? { fassung, form } : undefined, (k) => (k[0] === 'name' ? 'Den Namen' : 'Die Adresse')); const { name, adresse } = gem.f;
  const testen = () => tun.los(async () => { setDa(undefined); const a = await pruefen(lichtadresse(adresse)); setDa(a); if (!name.trim()) gem.setzen({ name: a.name.slice(0, 60) }); return `Gefunden: „${a.name}“ mit ${mehrzahl(a.leds, 'LED', 'LEDs')}.`; });
  const los = () => tun.los(async () => {
    if (id && !alt) throw new Error('Das gibt es nicht mehr. Jemand anderes hat es gerade entfernt.');
    const neu = { id: id ?? freie(licht.geraete, 'l'), name: name.trim(), adresse: lichtadresse(adresse) }; if (!neu.name) throw new Error('Der Name fehlt.');
    const doppelt = licht.geraete.find((g) => g.id !== neu.id && g.adresse === neu.adresse); if (doppelt) throw new Error(`Diese Adresse hat schon „${doppelt.name}“.`);
    await gem.sicher(() => speichern({ ...licht, geraete: id ? licht.geraete.map((g) => (g.id === id ? neu : g)) : [...licht.geraete, neu] }, id ? gem.fassung : fassung)); fertig(neu.id, da);
  });
  return <Fenster titel={id ? 'Lichtgerät bearbeiten' : 'Neues Lichtgerät'} fuss={<><Knopf aus={tun.laeuft} onClick={zu}>Abbrechen</Knopf><Knopf aus={tun.laeuft || !adresse.trim()} onClick={testen}>Verbindung testen</Knopf><Knopf art="tat" aus={tun.laeuft} onClick={los}>Speichern</Knopf></>}><div class="felder">{tun.anzeige}{gem.anzeige}
    <Feld name="Adresse im WLAN" wert={adresse} setzen={(t) => { setDa(undefined); gem.setzen({ adresse: t }); }} platzhalter="192.168.1.50" hilfe="Steht in der WLED-App beim Gerät. Gebt ihm im Router eine feste Adresse, sonst findet die App es später nicht wieder." /><Feld name="Name" wert={name} setzen={(t) => gem.setzen({ name: t })} platzhalter="z. B. Licht Regal A" />
    <p class="leise">Beim ersten Test fragt Chrome, ob die Seite Geräte im WLAN ansprechen darf. Erlaubt das bitte.</p></div></Fenster>;
}

function BandFenster({ r, licht, fassung, id, regal, speichern, fertig, zu }: { r: Rahmen; licht: Regallicht; fassung: number; id: string | null; regal: Regal; speichern: Speichern; fertig: () => void; zu: () => void }) {
  const tun = useTun(r.sitzung); const alt = licht.baender.find((b) => b.id === id); const hier = licht.baender.filter((b) => b.regal === regal.id); const einzig = licht.geraete.length === 1 ? licht.geraete[0]!.id : '';
  const form = { geraet: alt?.geraet ?? einzig, art: alt?.art ?? 'ebenen' as Lichtband['art'], erste: String(alt?.erste ?? 1), leds: String(alt?.leds ?? ''), luecke: String(alt?.luecke ?? 0), von: String(alt?.von ?? 1), bis: String(alt?.bis ?? regal.ebenen), rechts: alt?.rechts ?? false, wechsel: alt?.wechsel ?? true };
  const NAMEN: Record<string, string> = { geraet: 'Das Lichtgerät', art: 'Was leuchtet', erste: 'Die erste LED', leds: 'Die Zahl der LEDs', luecke: 'Die LEDs dazwischen', von: 'Die erste Ebene', bis: 'Die letzte Ebene', rechts: 'Wo das Band anfängt', wechsel: 'Hin und her' };
  const gem = useGemeinsam({ fassung, form }, id && alt ? { fassung, form } : undefined, (k) => NAMEN[k[0]!]); const f = gem.f;
  const bauen = (): Lichtband => {
    const b: Lichtband = { id: id ?? freie(licht.baender, 'b'), regal: regal.id, geraet: f.geraet, art: f.art, erste: ganz(f.erste), leds: ganz(f.leds), luecke: ganz(f.luecke), von: ganz(f.von), bis: ganz(f.bis), rechts: f.rechts, wechsel: f.wechsel };
    if (!licht.geraete.some((g) => g.id === b.geraet)) throw new Error('Wählt bitte ein Lichtgerät.');
    if (!b.erste) throw new Error('Die erste LED hat die Nummer 1.'); if (!b.leds) throw new Error('Tragt bitte ein, wie viele LEDs es sind.');
    if (b.art === 'ebenen' && [b.von, b.bis].some((e) => e < 1 || e > regal.ebenen)) throw new Error(`${regal.name} hat die Ebenen 1 bis ${regal.ebenen}.`);
    return b.art === 'regal' ? { ...b, von: 1, bis: 1, luecke: 0 } : b;
  };
  const [sagt, setSagt] = useState('');
  const probe = (ende: boolean) => tun.los(async () => { setSagt(''); const b = bauen(); setSagt(await zeigen({ ...licht, baender: [b] }, r, b.art === 'regal' ? `R:${regal.id}` : `R:${regal.id}:${ende ? b.bis : b.von}${regal.faecher ? ':1' : ''}`)); });
  const los = () => tun.los(async () => {
    if (id && !alt) throw new Error('Das gibt es nicht mehr. Jemand anderes hat es gerade entfernt.');
    const b = bauen(); await gem.sicher(() => speichern({ ...licht, baender: id ? licht.baender.map((x) => (x.id === id ? b : x)) : [...licht.baender, b] }, id ? gem.fassung : fassung)); fertig();
  });
  const zwei = (titel: string, k: 'rechts' | 'wechsel', nein: string, ja: string) => <div class="reihe"><span class="dehnen">{titel}</span><Chip an={!f[k]} onClick={() => gem.setzen({ [k]: false })}>{nein}</Chip><Chip an={f[k]} onClick={() => gem.setzen({ [k]: true })}>{ja}</Chip></div>;
  return <Fenster breit titel={`Lichtband an „${regal.name}“`} fuss={<><Knopf aus={tun.laeuft} onClick={zu}>Abbrechen</Knopf><Knopf aus={tun.laeuft} onClick={() => void probe(false)}>{f.art === 'regal' ? 'Ausprobieren' : 'Anfang zeigen'}</Knopf>{f.art === 'ebenen' && f.von !== f.bis && <Knopf aus={tun.laeuft} onClick={() => void probe(true)}>Ende zeigen</Knopf>}<Knopf art="tat" aus={tun.laeuft} onClick={los}>Speichern</Knopf></>}><div class="felder">{tun.anzeige}{gem.anzeige}
    {licht.geraete.length > 1 && <Auswahl name="Lichtgerät" leer="Bitte wählen" wert={f.geraet} setzen={(x) => gem.setzen({ geraet: x })} wahl={licht.geraete.map((g) => ({ wert: g.id, name: g.name }))} />}
    <div class="reihe"><span class="dehnen">Was soll leuchten?</span><Chip an={f.art === 'ebenen'} onClick={() => gem.setzen({ art: 'ebenen' })}>{regal.faecher ? 'Jedes Fach einzeln' : 'Jede Ebene einzeln'}</Chip><Chip an={f.art === 'regal'} onClick={() => gem.setzen({ art: 'regal' })}>Nur das ganze Regal</Chip></div>
    <div class="reihe"><Feld name="Erste LED" art="number" wert={f.erste} setzen={(x) => gem.setzen({ erste: x })} /><Feld name={f.art === 'regal' ? 'Wie viele LEDs?' : 'LEDs je Ebene'} art="number" wert={f.leds} setzen={(x) => gem.setzen({ leds: x })} />{f.art === 'ebenen' && <Feld name="LEDs zwischen den Ebenen" art="number" wert={f.luecke} setzen={(x) => gem.setzen({ luecke: x })} />}</div>
    {f.art === 'ebenen' && <><div class="reihe"><Feld name="Fängt an bei Ebene" art="number" wert={f.von} setzen={(x) => gem.setzen({ von: x })} /><Feld name="Hört auf bei Ebene" art="number" wert={f.bis} setzen={(x) => gem.setzen({ bis: x })} /></div>
      {zwei('Wo fängt das Band an?', 'rechts', 'Links', 'Rechts')}{zwei('Wie läuft es weiter?', 'wechsel', 'Jede Ebene gleich herum', 'Hin und her')}</>}
    <p class="leise">{sagt && <b>{sagt} </b>}Gezählt wird ab der LED, die am Lichtgerät steckt, sie ist Nummer 1.{f.art === 'ebenen' && regal.faecher ? ` Die ${regal.faecher} Fächer teilen sich die LEDs ihrer Ebene gleichmäßig.` : ''}{hier.length && !id ? ' Ein weiteres Band braucht ihr nur, wenn ein zweites Lichtgerät am selben Regal hängt.' : ''}</p></div></Fenster>;
}

function Farben({ r, licht, fassung, tun, speichern }: { r: Rahmen; licht: Regallicht; fassung: number; tun: Tun; speichern: Speichern }) {
  const form = { holen: licht.holen, weg: licht.weg, hell: licht.hell }; const gem = useGemeinsam({ fassung, form }, r.v.da ? { fassung, form } : undefined, (k) => (k[0] === 'hell' ? 'Die Helligkeit' : 'Die Farbe'), () => '');
  const los = () => tun.los(async () => { const a = await gem.sicher(() => speichern({ ...licht, ...gem.f }, gem.fassung)) as { fassung: number }; gem.fertig(a.fassung); return 'Gespeichert. Es gilt gleich an allen Tablets.'; });
  const farbe = (k: 'holen' | 'weg') => <Farbwahl farben={FARBEN.some((x) => x.id === gem.f[k]) ? FARBEN : [...FARBEN, { id: gem.f[k], hex: gem.f[k], name: 'Eigene' }]} aktiv={gem.f[k]} wahl={(x) => x && gem.setzen({ [k]: x })} />;
  return <>{gem.anzeige}<h2>Farbe und Helligkeit</h2><div class="liste"><b>Beim Abholen</b>{farbe('holen')}<b>Beim Wegbringen</b>{farbe('weg')}<b>Helligkeit</b><div class="umbruch">{HELL.map(([n, t]) => <Chip key={n} an={gem.f.hell === n} onClick={() => gem.setzen({ hell: n })}>{t}</Chip>)}</div><p class="leise">Flackert das Band, nehmt eine Stufe weniger.</p></div>
    <div class="reihe unten"><span class="dehnen" /><Knopf art="tat" aus={!r.v.da || tun.laeuft} onClick={los}>Speichern</Knopf></div></>;
}
