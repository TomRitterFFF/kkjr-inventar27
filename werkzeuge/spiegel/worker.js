/*
 * Online-Spiegel für KKJR Inventar (Cloudflare Worker „inventar-spiegel“, eigene Adresse, getrennt von der App).
 *
 * Speichert NUR verschlüsselte Sicherungen. Verschlüsselt wird auf dem Tablet, geöffnet im Browser des Inhabers.
 * Den Wiederherstellungsschlüssel kennt dieser Dienst nie; er bewahrt nur dessen verschlüsselten „Tresor“ auf.
 *
 * Für Geräte (Zugang: zufällige Geräte-Kennung, gespeichert wird nur ihre Prüfsumme):
 *   PUT  /v1/melden             „Hier bin ich“ mit Anzahlen → { zustand: neu | frei | ersetzt, schloss }
 *   PUT  /v1/stand              Stand ablegen            GET /v1/stand/<schlüssel>  eigenen Stand zurückholen (Gegenprobe)
 *   PUT  /v1/foto/<id>          Foto ablegen (nie überschreiben)
 * Für den Inhaber (Zugang: Zugangscode SPIEGEL_CODE, ein Geheimnis im Cloudflare-Dashboard):
 *   GET  /                      die Seite „Online-Sicherung“ (seite.js)
 *   GET  /v1/uebersicht         Geräte, Stände, Tresor
 *   PUT  /v1/freigeben/<gerät>  „Alle Daten schicken“; legt beim ersten Mal Schloss + Tresor fest (danach unveränderlich)
 *   GET  /v1/lesen/<gerät>/stand/<schlüssel>  und  /v1/lesen/<gerät>/foto/<id>
 *
 * Nur freigegebene Geräte dürfen Daten ablegen, und immer nur eines: Wird ein neues freigegeben, ist das alte „ersetzt“.
 * Welche App ihn benutzen darf, steht als APP_ADRESSE in wrangler.jsonc.
 * Löschen von außen gibt es nicht. Aufgeräumt wird nur hier: je Gerät die neuesten 20 Stände, dazu je Tag der letzte für 90 Tage.
 */
import { seite } from './seite.js';

const MAX_STAND = 20 * 1024 * 1024;
const MAX_FOTO = 8 * 1024 * 1024;
const NEUESTE = 20;
const TAGE = 90;
const MIN_ABSTAND_MS = 30 * 1000; // Schutz vor Dauerfeuer
const MAX_WARTENDE = 20; // so viele Geräte dürfen höchstens auf eine Freigabe warten
const GESEHEN_MS = 60 * 60 * 1000; // „zuletzt gemeldet“ höchstens stündlich schreiben (Kontingent)

const erlaubteHerkunft = (env) => [env.APP_ADRESSE, ...String(env.ZUSATZ_HERKUNFT || '').split(',').map((s) => s.trim()).filter(Boolean)];
function kopf(req, env, extra = {}) {
  const o = req.headers.get('Origin') || '';
  const h = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin', ...extra };
  if (erlaubteHerkunft(env).includes(o)) {
    Object.assign(h, {
      'Access-Control-Allow-Origin': o,
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Version',
      'Access-Control-Max-Age': '600',
    });
  }
  return h;
}
const sha = async (t) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const kurz = (v, n) => String(v || '').replace(/[^\wäöüÄÖÜß .:()+-]/g, '').slice(0, n);
const zahl = (v) => Math.max(0, Math.min(1e6, Math.floor(Number(v) || 0)));
const zugang = (req) => (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');

/** Zugangscode in konstanter Zeit vergleichen */
async function inhaberOk(req, env) {
  const soll = String(env.SPIEGEL_CODE || '');
  if (soll.length < 16 || !zugang(req)) return false;
  const [a, b] = await Promise.all([sha(soll), sha(zugang(req))]);
  return crypto.subtle.timingSafeEqual(a, b);
}
async function liste(env, prefix) {
  const keys = [];
  let cursor;
  do {
    const r = await env.SPIEGEL.list({ prefix, cursor });
    keys.push(...r.keys);
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return keys;
}
const geraete = async (env) => (await liste(env, 'geraet2:')).map((k) => ({ id: k.name.slice(8), ...(k.metadata || {}) }));
const geraetLesen = async (env, id) => (await env.SPIEGEL.getWithMetadata(`geraet2:${id}`)).metadata;
const geraetSchreiben = (env, id, m) => env.SPIEGEL.put(`geraet2:${id}`, '1', { metadata: m });
/** Stände eines Geräts, neueste zuerst (der Schlüssel beginnt mit der Zeit) */
const staende = async (env, id) => (await liste(env, `stand2:${id}:`)).map((k) => ({ schluessel: k.name.slice(8 + id.length), ...(k.metadata || {}) }))
  .sort((a, b) => (a.schluessel < b.schluessel ? 1 : -1));

/** Aufräumen: neueste 20 + je Tag der letzte Stand der letzten 90 Tage bleiben */
async function aufraeumen(env, id, alle) {
  const grenze = new Date(Date.now() - TAGE * 86400000).toISOString().slice(0, 10);
  const bleibt = new Set(alle.slice(0, NEUESTE).map((s) => s.schluessel));
  const tage = new Set();
  for (const s of alle) {
    const tag = s.schluessel.slice(0, 10);
    if (tag >= grenze && !tage.has(tag)) { tage.add(tag); bleibt.add(s.schluessel); }
  }
  // je Aufruf höchstens 20 löschen (Kontingent)
  await Promise.all(alle.filter((s) => !bleibt.has(s.schluessel)).slice(0, 20).map((s) => env.SPIEGEL.delete(`stand2:${id}:${s.schluessel}`)));
}

const STAND = /^[\dT:.Z-]{24}_[a-f0-9]{8}$/;
const FOTO = /^[a-f0-9]{64}$/;

async function bearbeiten(req, env) {
  const url = new URL(req.url);
  const json = (status, daten) => new Response(JSON.stringify(daten), { status, headers: kopf(req, env, { 'Content-Type': 'application/json; charset=utf-8' }) });
  const nein = (status, fehler) => json(status, { fehler });
  const datei = async (schluessel) => {
    const b = await env.SPIEGEL.get(schluessel, 'arrayBuffer');
    return b ? new Response(b, { headers: kopf(req, env, { 'Content-Type': 'application/octet-stream' }) }) : nein(404, 'Nicht gefunden.');
  };
  const GET = req.method === 'GET';
  const PUT = req.method === 'PUT';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: kopf(req, env) });
  if (GET && url.pathname === '/') return seite();
  const [v, was, a, b, c] = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (v !== 'v1') return nein(404, 'Unbekannt.');
  if (!was) return json(200, { dienst: 'KKJR Inventar – Online-Spiegel', bereit: String(env.SPIEGEL_CODE || '').length >= 16 });

  // ---------- Inhaber ----------
  if (['uebersicht', 'freigeben', 'lesen'].includes(was)) {
    if (String(env.SPIEGEL_CODE || '').length < 16) return nein(503, 'Der Zugangscode ist bei Cloudflare noch nicht festgelegt.');
    if (!(await inhaberOk(req, env))) return nein(401, 'Der Zugangscode stimmt nicht.');
    if (GET && was === 'uebersicht') {
      const [g, schloss] = await Promise.all([geraete(env), env.SPIEGEL.get('schloss2', 'json')]);
      const mit = await Promise.all(g.map(async (x) => ({ ...x, staende: x.zustand === 'neu' ? [] : (await staende(env, x.id)).slice(0, 100) })));
      return json(200, { geraete: mit, tresor: schloss ? schloss.tresor : null });
    }
    if (PUT && was === 'freigeben') {
      const m = /^[a-f0-9]{32}$/.test(a || '') && await geraetLesen(env, a);
      if (!m) return nein(404, 'Dieses Gerät ist unbekannt.');
      if (!(await env.SPIEGEL.get('schloss2'))) {
        const d = await req.json().catch(() => ({}));
        if (!/^[A-Za-z0-9+/=]{80,100}$/.test(d.schloss || '') || !/^[A-Za-z0-9+/=]{100,1000}$/.test(d.tresor || '')) return nein(400, 'Es fehlt der Schlüssel.');
        await env.SPIEGEL.put('schloss2', JSON.stringify({ schloss: d.schloss, tresor: d.tresor, seit: new Date().toISOString() }));
      }
      for (const x of await geraete(env)) {
        if (x.id === a || x.zustand !== 'frei') continue;
        const { id, ...rest } = x;
        await geraetSchreiben(env, id, { ...rest, zustand: 'ersetzt' });
      }
      await geraetSchreiben(env, a, { ...m, zustand: 'frei' });
      return json(200, { ok: true });
    }
    if (GET && was === 'lesen' && /^[a-f0-9]{32}$/.test(a || '')) {
      if (b === 'stand' && STAND.test(c || '')) return datei(`stand2:${a}:${c}`);
      if (b === 'foto' && FOTO.test(c || '')) return datei(`foto2:${a}:${c}`);
    }
    return nein(404, 'Unbekannt.');
  }

  // ---------- Geräte ----------
  if (!/^[a-f0-9]{64}$/.test(zugang(req))) return nein(401, 'Unbekanntes Gerät.');
  const id = hex(await sha(zugang(req))).slice(0, 32);
  const ich = await geraetLesen(env, id);
  if (PUT && was === 'melden') {
    const text = await req.text();
    if (text.length > 2000) return nein(413, 'Meldung zu lang.');
    let d;
    try { d = JSON.parse(text) || {}; } catch (e) { return nein(400, 'Meldung nicht lesbar.'); }
    const jetzt = new Date().toISOString();
    if (!ich && (await geraete(env)).filter((x) => x.zustand === 'neu').length >= MAX_WARTENDE) return nein(429, 'Es warten schon zu viele Geräte auf eine Freigabe.');
    if (!ich || Date.now() - Date.parse(ich.gesehen) > GESEHEN_MS) {
      await geraetSchreiben(env, id, {
        zustand: 'neu', seit: jetzt, ...ich, gesehen: jetzt, name: kurz(d.geraet, 40), version: kurz(d.version, 20),
        boxen: zahl(d.boxen), gegenstaende: zahl(d.gegenstaende), vorgaenge: zahl(d.vorgaenge),
      });
    }
    const zustand = ich ? ich.zustand : 'neu';
    const schloss = zustand === 'frei' ? await env.SPIEGEL.get('schloss2', 'json') : null;
    // Freigabe schon da, Schloss noch nicht überall angekommen (KV braucht bis zu 1 Minute): später noch einmal fragen
    return json(200, schloss ? { zustand, schloss: schloss.schloss } : { zustand: zustand === 'frei' ? 'neu' : zustand });
  }
  if (!ich || ich.zustand !== 'frei') return nein(ich && ich.zustand === 'ersetzt' ? 409 : 403, 'Dieses Gerät ist nicht freigegeben.');
  if (GET && was === 'stand' && STAND.test(a || '')) return datei(`stand2:${id}:${a}`);
  const istStand = was === 'stand' && !a;
  if (!PUT || !(istStand || (was === 'foto' && FOTO.test(a || '')))) return nein(404, 'Unbekannt.');
  const bytes = await req.arrayBuffer();
  if (bytes.byteLength < 100 || bytes.byteLength > (istStand ? MAX_STAND : MAX_FOTO)) return nein(413, 'Zu groß oder leer.');
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== 'KKJR2') return nein(400, 'Nur verschlüsselte Daten.');
  if (!istStand) {
    const k = `foto2:${id}:${a}`;
    const da = await env.SPIEGEL.get(k, 'stream');
    if (da) { await da.cancel(); return json(200, { schon: true }); } // nie überschreiben
    await env.SPIEGEL.put(k, bytes);
    return json(201, { ok: true });
  }
  const alle = await staende(env, id);
  if (alle[0] && Date.now() - Date.parse(alle[0].schluessel.slice(0, 24)) < MIN_ABSTAND_MS) return nein(429, 'Gerade erst gesichert. Bitte kurz warten.');
  const zeit = new Date().toISOString();
  const schluessel = `${zeit}_${crypto.randomUUID().slice(0, 8)}`;
  await env.SPIEGEL.put(`stand2:${id}:${schluessel}`, bytes, { metadata: { zeit, groesse: bytes.byteLength, version: kurz(req.headers.get('X-Version'), 20) } });
  try { await aufraeumen(env, id, [{ schluessel }, ...alle]); } catch (e) { /* nächstes Mal */ }
  return json(201, { schluessel, zeit });
}

export default {
  async fetch(req, env) {
    try {
      return await bearbeiten(req, env);
    } catch (e) {
      // z. B. Tages-Kontingent erschöpft: verständlich antworten, das Gerät versucht es später wieder
      console.error(e);
      return new Response(JSON.stringify({ fehler: 'Der Online-Spiegel hat gerade ein Problem.' }), { status: 500, headers: kopf(req, env, { 'Content-Type': 'application/json; charset=utf-8' }) });
    }
  },
};
