/*
 * Lasttest: 3 Tablets, 3 Laptops und 30 Leute im Katalog, dazu Fotos. Läuft nur mit Übungsdaten, echte bleiben unberührt.
 * Aufruf: LASTTEST_NAME=… LASTTEST_PASSWORT=… node --experimental-strip-types werkzeuge/lasttest.js https://server.beispiel.de [Sekunden]
 * Der Zugang muss „Team“ oder „Leitung“ sein. Die Übungsdaten werden dabei ersetzt.
 */
import { randomUUID } from 'node:crypto';
import { deflateSync, crc32 } from 'node:zlib';
import { ausPasswort, kennung } from '../kern/schluessel.ts';

const [server, sek = '45'] = process.argv.slice(2);
const { LASTTEST_NAME: name, LASTTEST_PASSWORT: passwort } = process.env;
if (!server || !name || !passwort) { console.error('Es fehlen Adresse, LASTTEST_NAME oder LASTTEST_PASSWORT.'); process.exit(2); }
const GRENZEN = { buchen: 1500, bestand: 1000, katalog: 2000, foto: 2000 }; // so lange darf es für 95 von 100 Anfragen dauern, in ms
const zeiten = {}; const fehler = []; let abgelehnt = 0;
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const streu = (ms) => ms * (0.6 + Math.random() * 0.8);
let messen = false;

async function ruf(art, weg, { d, z, roh } = {}) {
  const [m, p] = weg.split(' ');
  const t = performance.now();
  try {
    const r = await fetch(`${server}/v1/${p}`, { method: m, headers: z ? { Authorization: `Bearer ${z}` } : {}, body: roh ?? (d && JSON.stringify(d)), signal: AbortSignal.timeout(20000) });
    const b = await r.arrayBuffer();
    if (messen && art) (zeiten[art] ??= []).push(performance.now() - t);
    const o = r.headers.get('content-type')?.includes('json') ? JSON.parse(Buffer.from(b).toString()) : b;
    if (r.status === 409) abgelehnt++; else if (!r.ok) fehler.push(`${weg.split('?')[0]}: ${r.status} ${o.fehler ?? ''}`);
    return { s: r.status, o };
  } catch (e) { fehler.push(`${weg.split('?')[0]}: ${e.name} ${e.cause?.code ?? ''}`); return { s: 0, o: {} }; }
}
/** Ein Bild von etwa 60 KB, so groß wie ein verkleinertes Foto. Jedes ist anders */
function bild() {
  const n = 142; const roh = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) for (let x = 1; x <= n * 3; x++) roh[y * (n * 3 + 1) + x] = Math.random() * 256;
  const teil = (typ, d) => { const k = Buffer.concat([Buffer.from(typ), d]); const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(k)); return Buffer.concat([l, k, c]); };
  const kopf = Buffer.alloc(13); kopf.writeUInt32BE(n, 0); kopf.writeUInt32BE(n, 4); kopf.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), teil('IHDR', kopf), teil('IDAT', deflateSync(roh)), teil('IEND', Buffer.alloc(0))]);
}
const P = 'bereich=probe';
const dienst = (await ruf(null, 'GET ')).o;
if (!dienst.bereit) { console.error('Der Server antwortet nicht oder ist noch nicht eingerichtet.', fehler); process.exit(2); }
const { beweis } = await ausPasswort(name, passwort, dienst.salz);
const geraete = [];
for (let i = 1; i <= 6; i++) geraete.push((await ruf(null, 'POST anmelden', { d: { name, beweis, geraet: `Lasttest ${i}`, version: 'last' } })).o);
if (!geraete.every((g) => g.zugang)) { console.error('Anmelden klappt nicht.', fehler); process.exit(2); }
const z = geraete[0].zugang;
await ruf(null, `POST probe?${P}`, { z, d: { umfang: 'gross' } });
const alle = (await ruf(null, `GET bestand?${P}`, { z })).o.gegenstaende;
for (let i = 0; i < 40; i++) {
  const { o } = await ruf(null, `POST fotos?${P}`, { z, roh: bild() });
  await ruf(null, `PUT gegenstaende/${alle[i].id}?${P}`, { z, d: { auftrag: randomUUID(), fassung: alle[i].fassung, foto: o.foto } });
}
if (fehler.length) { console.error('Vorbereiten klappt nicht.', fehler.slice(0, 5)); process.exit(2); }
// Was wie ein verschlüsselter Name aussieht. Im Übungsbereich, öffnen will ihn niemand
const geheim = `G1.${await kennung(geraete[0].schloss)}.${'A'.repeat(270)}`;
const gebucht = new Map(); let buchungen = 0;
const ende = Date.now() + Number(sek) * 1000; const laeuft = () => Date.now() < ende;
messen = true;

async function tablet(g) {
  let stand = ''; let naechste = Date.now() + streu(3000);
  while (laeuft()) {
    const r = await ruf('bestand', `GET bestand?${P}&seit=${stand}`, { z: g.zugang }); stand = r.o.stand ?? stand;
    if (Date.now() > naechste) { // alle buchen aus denselben 20 Gegenständen, damit sie sich in die Quere kommen
      const id = alle[Math.floor(Math.random() * 20)].id;
      const a = await ruf('buchen', `POST ausleihen?${P}`, { z: g.zugang, d: { auftrag: randomUUID(), positionen: [{ gegenstand: id, menge: 1 }], geheim } });
      if (a.s === 201) { buchungen++; gebucht.set(id, (gebucht.get(id) ?? 0) + 1); }
      naechste = Date.now() + streu(3000);
    }
    await warte(streu(4000));
  }
}
async function laptop(g, i) {
  let stand = ''; let n = 0;
  while (laeuft()) {
    const r = await ruf('bestand', `GET bestand?${P}&seit=${stand}`, { z: g.zugang }); stand = r.o.stand ?? stand;
    if (++n % 3 === 0) {
      const id = alle[100 + i].id; const x = (await ruf('bestand', `GET bestand?${P}`, { z: g.zugang })).o.gegenstaende?.find((y) => y.id === id);
      if (x) await ruf('buchen', `PUT gegenstaende/${id}?${P}`, { z: g.zugang, d: { auftrag: randomUUID(), fassung: x.fassung, beschreibung: `Runde ${n}` } });
    }
    await warte(streu(4000));
  }
}
async function besucher() {
  await warte(Math.random() * 5000); // 30 Leute öffnen den Link innerhalb von 5 Sekunden
  while (laeuft()) {
    const { o } = await ruf('katalog', `GET katalog?${P}`);
    const fotos = (o.gegenstaende ?? []).filter((g) => g.foto).map((g) => g.foto).sort(() => Math.random() - 0.5).slice(0, 12);
    for (let i = 0; i < fotos.length; i += 6) await Promise.all(fotos.slice(i, i + 6).map((f) => ruf('foto', `GET fotos/${f}?${P}`))); // ein Browser lädt sechs auf einmal
    for (let i = 0; i < 2 && laeuft(); i++) { await warte(streu(8000)); await ruf('katalog', `GET katalog?${P}&seit=${o.stand}`); }
  }
}
await Promise.all([...geraete.slice(0, 3).map(tablet), ...geraete.slice(3).map(laptop), ...Array.from({ length: 30 }, besucher)]);
messen = false;

// Der letzte Ansturm: alle sechs wollen gleichzeitig dasselbe einzelne Stück
const letztes = alle.find((g, i) => i >= 200 && g.gesamtzahl === 1);
const sturm = await Promise.all(geraete.map((g) => ruf(null, `POST ausleihen?${P}`, { z: g.zugang, d: { auftrag: randomUUID(), positionen: [{ gegenstand: letztes.id, menge: 1 }], geheim } })));
const bekommen = sturm.filter((r) => r.s === 201).length;
const danach = new Map((await ruf(null, `GET bestand?${P}`, { z })).o.gegenstaende?.map((g) => [g.id, g]));
const falsch = [...gebucht].filter(([id, n]) => danach.get(id)?.ausgeliehen !== n || n > danach.get(id).gesamtzahl);
for (const g of geraete) await ruf(null, 'POST abmelden', { z: g.zugang, d: {} });

const bei = (l, p) => Math.round(l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))]);
const zeilen = Object.entries(GRENZEN).map(([art, grenze]) => { const l = zeiten[art] ?? []; const p95 = l.length ? bei(l, 0.95) : Infinity; return { art, n: l.length, mitte: l.length ? bei(l, 0.5) : 0, p95, max: l.length ? bei(l, 1) : 0, grenze, gut: p95 <= grenze }; });
const gut = zeilen.every((x) => x.gut) && !fehler.length && bekommen === 1 && !falsch.length;
const bericht = `## Lasttest: ${gut ? 'bestanden' : 'NICHT bestanden'}

3 Tablets, 3 Laptops, 30 Leute im Katalog, ${sek} Sekunden, ${alle.length} Gegenstände, 40 Fotos. Server-Fassung ${dienst.fassung}.

| Anfrage | Anzahl | Hälfte schneller als | 95 % schneller als | längste | erlaubt (95 %) | |
|---|---|---|---|---|---|---|
${zeilen.map((x) => `| ${x.art} | ${x.n} | ${x.mitte} ms | ${x.p95} ms | ${x.max} ms | ${x.grenze} ms | ${x.gut ? 'gut' : 'ZU LANGSAM'} |`).join('\n')}

* Fehler: ${fehler.length}${fehler.length ? ` (${[...new Set(fehler)].slice(0, 5).join('; ')})` : ''}
* Gelungene Buchungen: ${buchungen}, abgelehnt, weil nichts mehr da war: ${abgelehnt - (6 - bekommen)}
* Bestand stimmt danach: ${falsch.length ? 'NEIN' : 'ja'}
* Sechs Geräte wollen gleichzeitig das letzte Stück: ${bekommen} ${bekommen === 1 ? 'bekommt' : 'bekommen'} es
`;
console.log(bericht);
if (process.env.GITHUB_STEP_SUMMARY) (await import('node:fs')).appendFileSync(process.env.GITHUB_STEP_SUMMARY, bericht);
process.exit(gut ? 0 : 1);
