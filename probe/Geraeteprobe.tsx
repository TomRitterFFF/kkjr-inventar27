/*
 * Stufe 2: Taugt das Tablet? Eine Person steht davor und probiert der Reihe nach alles aus, danach läuft die App dort eine Woche durch.
 * Ob es klappt, sagt immer der Mensch. Die Seite merkt sich nur die Antworten, sie stehen später auch unter „Geräte“ in der Verwaltung.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Handgriff, Feld, Fenster, Hinweis, Karte, Kennzeichen, Knopf, Marke, Rueckfrage, Seite, Steckbrief, Zeile, type SymbolName } from '../bausteine/index.tsx';
import { beantworten, beginnen, tage, urteil, vonSelbst, ZIEL_TAGE, type Ausfall, type Grund, type Lauf } from '../geraet/dauerlauf.ts';
import { drucken, etikett, laden, stand, verbinden } from '../geraet/etikettendrucker.ts';
import { lebenszeichen } from '../geraet/laufen.ts';
import { probeAendern, probeHoeren, probeLesen, setzen, TEIL_NAMEN, TEILE, type Teil } from '../geraet/merken.ts';
import { entzerren, scannerHoeren, type Scan } from '../geraet/scanner.ts';

/** Entsteht beim Veröffentlichen, siehe werkzeuge/starter-bauen.sh */
const starterLaden = () => { const a = document.createElement('a'); a.href = 'starter.apk'; a.download = 'verleih-starter.apk'; a.click(); };

const TESTCODE = 'TEST-YZ-0123'; // enthält genau die Zeichen, die ein falsch eingestellter Scanner vertauscht
const SYMBOLE: Record<Teil, SymbolName> = { geraet: 'geraet', scanner: 'code', tastatur: 'tasten', etiketten: 'teil', papier: 'druck', kamera: 'kamera', neustart: 'neu' };
const zeit = (t: number) => new Date(t).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const dauer = (ms: number) => { const m = Math.round(ms / 60000); return m < 1 ? 'unter einer Minute' : m === 1 ? 'eine Minute' : m < 120 ? `${m} Minuten` : `${Math.round(m / 60)} Stunden`; };
const useProbe = () => { const [p, setP] = useState(probeLesen); useEffect(() => probeHoeren(() => setP(probeLesen())), []); return p; };

export function Geraeteprobe({ angemeldet }: { angemeldet: boolean }) {
  const p = useProbe();
  const [wahl, setWahl] = useState<Teil | 'lauf'>(() => { const q = probeLesen(); return q.neustartSeit ? 'neustart' : q.lauf ? 'lauf' : TEILE.find((t) => !q.teile[t]) ?? 'lauf'; });
  const [frage, setFrage] = useState(false);
  const fertig = TEILE.filter((t) => p.teile[t]).length;
  const offen = p.neustartSeit ? undefined : p.lauf?.ausfaelle.find((a) => a.grund === 'offen');
  const antwort = (w: 'gut' | 'schlecht') => { setzen(wahl as Teil, w); if (w === 'gut') setWahl(TEILE.find((t) => t !== wahl && !probeLesen().teile[t]) ?? 'lauf'); };
  const starten = () => { probeAendern((q) => ({ ...q, lauf: beginnen(Date.now()) })); setWahl('lauf'); void lebenszeichen(); };
  const naechstes = TEILE.find((t) => !p.teile[t]);
  return (
    <Seite hilfe="geraeteprobe" links={<Knopf symbol="zurueck" onClick={() => { location.hash = ''; }}>Zurück</Knopf>} mitte={<b class="gross">Geräteprobe</b>} rechts={<Marke />}
      fuss={<><Knopf onClick={() => setFrage(true)}>Von vorn beginnen</Knopf><span class="leise">{fertig} von {TEILE.length} geprüft</span>
        {p.lauf ? <Knopf symbol="kalender" aus={wahl === 'lauf'} onClick={() => setWahl('lauf')}>Dauerlauf ansehen</Knopf> : naechstes ? <Knopf symbolRechts="weiter" aus={wahl === naechstes} onClick={() => setWahl(naechstes)}>Nächste Prüfung</Knopf> : <Knopf art="haupt" symbol="kalender" onClick={starten}>Dauerlauf starten</Knopf>}</>}>
      <div class="spalten"><div class="liste">
        {TEILE.map((t) => <Zeile key={t} symbol={SYMBOLE[t]} titel={TEIL_NAMEN[t]} aktiv={wahl === t} onClick={() => setWahl(t)} rechts={p.teile[t] === 'gut' ? <Kennzeichen art="gut">klappt</Kennzeichen> : p.teile[t] ? <Kennzeichen art="gefahr">klappt nicht</Kennzeichen> : <Kennzeichen>offen</Kennzeichen>} />)}
        <Zeile symbol="kalender" titel="Eine Woche Dauerlauf" aktiv={wahl === 'lauf'} onClick={() => setWahl('lauf')} rechts={p.lauf ? <Kennzeichen art={vonSelbst(p.lauf) ? 'gefahr' : urteil(p.lauf) === 'gut' ? 'gut' : undefined}>{tage(p.lauf)} von {ZIEL_TAGE} Tagen</Kennzeichen> : <Kennzeichen>offen</Kennzeichen>} />
      </div>
        {wahl === 'lauf' ? <Dauerlauf l={p.lauf} angemeldet={angemeldet} starten={starten} alles={!naechstes} /> : <Pruefung key={wahl} teil={wahl} antwort={antwort} />}
      </div>
      {offen && <WasWar a={offen} />}
      {frage && <Rueckfrage titel="Von vorn beginnen?" text="Alle Antworten der Geräteprobe und der Dauerlauf werden verworfen. Gegenstände und Ausleihen bleiben." ok="Probe verwerfen" gefahr zu={() => setFrage(false)} ja={() => { probeAendern(() => ({ teile: {} })); setFrage(false); setWahl('geraet'); }} />}
    </Seite>
  );
}

type Antwort = (w: 'gut' | 'schlecht') => void;
const Pruefung = ({ teil, antwort }: { teil: Teil; antwort: Antwort }) => { const T = PRUEFUNGEN[teil]; return <T antwort={antwort} />; };
/** Rahmen jeder Prüfung: was tun, ausprobieren, dann ehrlich antworten */
const Rahmen = ({ teil, tun, frage, antwort, bereit = true, children }: { teil: Teil; tun: string; frage: string; antwort: Antwort; bereit?: boolean; children?: ComponentChildren }) => (
  <Karte><h2>{TEIL_NAMEN[teil]}</h2><p>{tun}</p>{children}<b class="unten">{frage}</b><div class="reihe"><Knopf dehnen onClick={() => antwort('schlecht')}>Nein</Knopf><Knopf dehnen art="tat" symbol="ok" aus={!bereit} onClick={() => antwort('gut')}>Ja, klappt</Knopf></div></Karte>
);

function Geraet({ antwort }: { antwort: Antwort }) {
  const [werte, setWerte] = useState<[string, string][]>([]);
  useEffect(() => { void (async () => {
    const n = navigator as any;
    const u = await n.userAgentData?.getHighEntropyValues?.(['model', 'platform', 'platformVersion', 'fullVersionList']).catch(() => undefined);
    const chrome = (u?.fullVersionList ?? []).find((b: { brand: string }) => /Chrom/.test(b.brand))?.version ?? /Chrome\/([\d.]+)/.exec(navigator.userAgent)?.[1];
    const e = await navigator.storage?.estimate?.().catch(() => undefined);
    const fest = await navigator.storage?.persist?.().catch(() => false);
    const app = ['fullscreen', 'standalone'].some((d) => matchMedia(`(display-mode: ${d})`).matches);
    const geraet = [u?.model, u?.platform && `${u.platform} ${u.platformVersion ?? ''}`].filter(Boolean).join(', ').trim();
    probeAendern((p) => ({ ...p, geraet }));
    setWerte([['Gerät', geraet || 'unbekannt'], ['Chrome', chrome?.split('.')[0] ?? 'ein anderer Browser'], ['Bildschirm', `${innerWidth} × ${innerHeight}`], ['Geöffnet als', app ? 'App' : 'Seite in Chrome'], ['Bluetooth', n.bluetooth ? 'möglich' : 'nicht möglich'], ['Freier Speicher', e?.quota ? `${((e.quota - (e.usage ?? 0)) / 1e9).toLocaleString('de-DE', { maximumFractionDigits: 1 })} GB` : 'unbekannt'], ['Daten geschützt', fest ? 'ja' : 'noch nicht']]);
  })(); }, []);
  return <Rahmen teil="geraet" antwort={antwort} tun="Leg die App zuerst auf den Startbildschirm: in Chrome oben rechts auf die drei Punkte, dann „App installieren“ oder „Zum Startbildschirm hinzufügen“. Öffne sie danach von dort." frage="Steht bei „Geöffnet als“ jetzt „App“?"><Steckbrief zeilen={werte} /></Rahmen>;
}

const useScans = () => { const [s, setS] = useState<Scan[]>([]); useLayoutEffect(() => scannerHoeren((x) => setS((a) => [x, ...a].slice(0, 3))), []); return s; };
function Scanner({ antwort }: { antwort: Antwort }) {
  const s = useScans();
  return <Rahmen teil="scanner" antwort={antwort} bereit={s.length > 0} tun="Scanne nacheinander drei Etiketten, die schon auf Boxen kleben." frage="Steht hier dasselbe wie auf den Etiketten?">
    {s.length ? s.map((x, i) => <Hinweis key={`${i}${x.code}`} art={i ? undefined : 'gut'}><b>{x.code.replace(/ß/g, '-')}</b><br />in {x.ms} Millisekunden</Hinweis>) : <Handgriff bild="scannen">Warte auf den ersten Scan …</Handgriff>}
    {s.some((x) => x.code.includes('ß')) && <Hinweis art="achtung">Der Scanner ist auf Englisch eingestellt. Das macht nichts, die App gleicht es aus.</Hinweis>}
  </Rahmen>;
}
function Tastatur({ antwort }: { antwort: Antwort }) {
  const [t, setT] = useState('');
  return <Rahmen teil="tastatur" antwort={antwort} tun="Lass den Scanner an und verbunden. Tippe dann in das Feld und versuche, „Hallo“ zu schreiben." frage="Ging dabei die Tastatur auf dem Bildschirm auf?"><Feld name="Testfeld" wert={t} setzen={setT} /></Rahmen>;
}
function Etiketten({ antwort }: { antwort: Antwort }) {
  const s = useScans()[0];
  const [st, setSt] = useState(stand);
  const [laeuft, setLaeuft] = useState('');
  const [fehler, setFehler] = useState('');
  const [gedruckt, setGedruckt] = useState(false);
  useEffect(() => { void laden().catch(() => undefined); const u = setInterval(() => setSt(stand()), 2000); return () => clearInterval(u); }, []);
  const tun = async (was: string, f: () => Promise<unknown>) => { setLaeuft(was); setFehler(''); try { await f(); } catch (e) { setFehler((e as Error).message); } setSt(stand()); setLaeuft(''); };
  const lesbar = s && [s.code, entzerren(s.code)].includes(TESTCODE);
  return <Rahmen teil="etiketten" antwort={antwort} bereit={gedruckt} tun="Schalte den Etikettendrucker ein, verbinde ihn und drucke ein Etikett. Scanne es danach." frage="Ist das Etikett gerade, scharf und lesbar?">
    {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
    {!st.verbunden ? <Knopf aus={Boolean(laeuft)} onClick={() => tun('Verbinde …', verbinden)}>{laeuft || 'Drucker verbinden'}</Knopf>
      : <><Steckbrief zeilen={[['Drucker', st.modell], ['Akku', st.akku === null ? 'unbekannt' : `${st.akku} %`], ['Rolle', st.rolle || 'unbekannt']]} /><Knopf symbol="druck" aus={Boolean(laeuft)} onClick={() => tun('Druckt …', async () => { await drucken(etikett('Testetikett', TESTCODE)); setGedruckt(true); })}>{laeuft || 'Etikett drucken'}</Knopf></>}
    {s && <Hinweis art={lesbar ? 'gut' : 'achtung'}>{lesbar ? 'Der Scanner liest das Etikett richtig.' : <>Gescannt wurde „{s.code}“, erwartet war „{TESTCODE}“.</>}</Hinweis>}
  </Rahmen>;
}
function Papier({ antwort }: { antwort: Antwort }) {
  const [los, setLos] = useState(false);
  return <Rahmen teil="papier" antwort={antwort} bereit={los} tun="Drucke ein Testblatt auf dem Drucker, der sonst eure Listen druckt." frage="Kam das Blatt vollständig heraus?"><Knopf symbol="druck" onClick={() => { setLos(true); print(); }}>Testblatt drucken</Knopf>
    <div class="nur-druck"><h1>Testblatt</h1><p>Oben und unten muss je ein Strich zu sehen sein. Umlaute: ä ö ü ß Ä Ö Ü</p><p>Gedruckt am {new Date().toLocaleString('de-DE')}</p></div></Rahmen>;
}
function Kamera({ antwort }: { antwort: Antwort }) {
  const video = useRef<HTMLVideoElement>(null); const strom = useRef<MediaStream | undefined>(undefined);
  const [an, setAn] = useState(false); const [bild, setBild] = useState(''); const [fehler, setFehler] = useState('');
  const aus = () => { strom.current?.getTracks().forEach((t) => t.stop()); strom.current = undefined; setAn(false); };
  const weg = useRef(false);
  useEffect(() => () => { weg.current = true; aus(); }, []);
  const los = async () => {
    setFehler(''); setBild('');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (weg.current) return s.getTracks().forEach((t) => t.stop());
      strom.current = s; setAn(true); video.current!.srcObject = s; await video.current!.play();
    } catch (e) { aus(); setFehler((e as Error).name === 'NotAllowedError' ? 'Chrome darf die Kamera nicht benutzen. Tippe noch einmal und wähle „Zulassen“.' : 'Die Kamera lässt sich nicht öffnen.'); }
  };
  const foto = () => { const v = video.current!; const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')!.drawImage(v, 0, 0); setBild(c.toDataURL('image/jpeg', 0.8)); aus(); };
  return <Rahmen teil="kamera" antwort={antwort} bereit={Boolean(bild)} tun="Fotografiere einen Gegenstand, keine Menschen. Das Foto wird nicht gespeichert." frage="Ist das Foto hell und scharf?">
    {fehler && <Hinweis art="gefahr">{fehler}</Hinweis>}
    <video ref={video} class="sucher" hidden={!an} muted playsInline />{bild && <img class="sucher" src={bild} alt="Dein Testfoto" />}
    {an ? <Knopf onClick={foto}>Foto machen</Knopf> : <Knopf onClick={los}>{bild ? 'Noch ein Foto' : 'Kamera öffnen'}</Knopf>}
  </Rahmen>;
}
/** Begann der Neustart, bevor diese Seite geöffnet wurde, liegt er hinter uns */
function Neustart() {
  const p = useProbe();
  const antworten = (n: 'selbst' | 'getippt') => { probeAendern(({ neustartSeit: _, ...q }) => ({ ...q, neustart: n, teile: { ...q.teile, neustart: 'gut' }, ...(q.lauf ? { lauf: { ...q.lauf, ausfaelle: q.lauf.ausfaelle.map((a) => (a.grund === 'offen' ? { ...a, grund: 'wir' as const } : a)) } } : {}) })); };
  const nein = () => probeAendern(({ neustartSeit: _, ...q }) => ({ ...q, teile: { ...q.teile, neustart: 'schlecht' } }));
  if (p.neustartSeit && p.neustartSeit < performance.timeOrigin) return <Karte><h2>Willkommen zurück</h2><p>Der Neustart hat {dauer(Date.now() - p.neustartSeit)} gedauert. Alles Gespeicherte ist noch da.</p><b class="unten">Wie ging die App wieder auf?</b><Knopf onClick={() => antworten('selbst')}>Ganz von selbst</Knopf><Knopf onClick={() => antworten('getippt')}>Ich habe sie angetippt</Knopf><Knopf onClick={nein}>Es gab Probleme</Knopf></Karte>;
  if (p.neustartSeit) return <Karte><h2>Jetzt neu starten</h2><p>Halte die Ein-Taste gedrückt und wähle „Neu starten“. Warte, bis das Tablet wieder an ist.</p><p>Geht die App nicht von selbst auf, tippe auf ihr Symbol. Hier geht es dann weiter.</p><div class="unten reihe"><Knopf dehnen onClick={() => probeAendern(({ neustartSeit: _, ...q }) => q)}>Abbrechen</Knopf></div></Karte>;
  return <Karte><h2>Neustart</h2><p>Nach einem Stromausfall soll die App schnell wieder da sein. Das probieren wir jetzt aus.</p>{p.neustart && <Hinweis art="gut">{p.neustart === 'selbst' ? 'Die App ging von selbst wieder auf.' : 'Die App musste angetippt werden.'}</Hinweis>}{p.neustart === 'getippt' && <><p>Der <b>Verleih-Starter</b> öffnet sie nach dem Einschalten von selbst und hält das Tablet in ihr fest, wie ein Kiosk. Lade ihn hier am Tablet, installiere ihn und wähle ihn in den Android-Einstellungen unter „Apps“, „Standard-Apps“, „Startbildschirm“ aus. Hinaus kommt danach nur das Team, mit der PIN.</p><Knopf onClick={() => starterLaden()}>Starter herunterladen</Knopf></>}<div class="unten reihe"><Knopf dehnen art="tat" onClick={() => probeAendern((q) => ({ ...q, neustartSeit: Date.now() }))}>Neustart ausprobieren</Knopf></div></Karte>;
}
const PRUEFUNGEN = { geraet: Geraet, scanner: Scanner, tastatur: Tastatur, etiketten: Etiketten, papier: Papier, kamera: Kamera, neustart: Neustart };

function Dauerlauf({ l, angemeldet, starten, alles }: { l?: Lauf; angemeldet: boolean; starten: () => void; alles: boolean }) {
  if (!l) return <Karte><h2>Eine Woche Dauerlauf</h2><p>Das Tablet bleibt eine Woche an, am Strom, mit dieser App vorn. Sie merkt sich, ob es dabei von selbst ausgeht.</p><p>Ihr dürft es dabei ganz normal benutzen.</p>{!angemeldet && <Hinweis art="achtung">Melde das Tablet vorher an. Dann sieht die Leitung das Ergebnis auch am Laptop.</Hinweis>}{!alles && <div class="unten reihe"><Knopf dehnen onClick={starten}>Schon jetzt starten</Knopf></div>}</Karte>;
  const u = urteil(l); const n = vonSelbst(l);
  return <Karte><h2>Eine Woche Dauerlauf</h2>
    {u === 'gut' ? <Hinweis art="gut">Die Woche ist geschafft, das Tablet hat durchgehalten.</Hinweis> : u === 'schlecht' ? <Hinweis art="gefahr">Die Woche ist um, aber das Tablet lief nicht durch.</Hinweis> : n ? <Hinweis art="achtung">Schon {n}-mal von selbst ausgegangen. Lass es trotzdem weiterlaufen.</Hinweis> : <Hinweis>Alles läuft. Lass das Tablet einfach an und am Strom.</Hinweis>}
    <Steckbrief zeilen={[['Läuft seit', zeit(l.seit)], ['Geschafft', `${tage(l)} von ${ZIEL_TAGE} Tagen`], ['Von selbst aus', `${n}-mal`], ['Lange still', l.pausen ? `${l.pausen}-mal, höchstens ${dauer(l.laengstePause)}` : 'nie'], ['Prüfungen', `${l.proben}, davon ${l.fehler} mit Fehler`], ['Strom', l.akku === null ? 'unbekannt' : `${l.akku} %, ${l.laedt ? 'lädt' : 'lädt nicht'}`]]} />
    {!angemeldet && <Hinweis art="achtung">Das Tablet ist nicht angemeldet. Das Ergebnis steht nur hier.</Hinweis>}</Karte>;
}
function WasWar({ a }: { a: Ausfall }) {
  const antwort = (g: Grund) => probeAendern((p) => (p.lauf ? { ...p, lauf: beantworten(p.lauf, a.von, g) } : p));
  return <Fenster titel="Was ist passiert?" fuss={<Knopf onClick={() => antwort('unklar')}>Weiß ich nicht</Knopf>}><div class="felder"><p>Die App war ab {zeit(a.von)} Uhr aus, etwa {dauer(a.bis - a.von)}.{a.akku !== null && ` Der Akku stand bei ${a.akku} %.`}</p>
    <Zeile symbol="geraet" titel="Das Tablet ging von selbst aus" text="oder hat neu gestartet" onClick={() => antwort('geraet')} /><Zeile symbol="x" titel="Nur die App war zu" text="Das Tablet war noch an" onClick={() => antwort('app')} /><Zeile symbol="person" titel="Das waren wir" text="Jemand hat es ausgeschaltet oder die App geschlossen" onClick={() => antwort('wir')} /></div></Fenster>;
}
