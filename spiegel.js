/*
 * KKJR Inventar – Zusatz-Modul Online-Sicherung (siehe Module in index.html)
 *
 * Ablauf, ohne dass jemand am Tablet etwas tippt:
 *   1. Nach dem Update meldet sich das Gerät beim Online-Spiegel (Cloudflare-Worker „inventar-spiegel“, siehe
 *      werkzeuge/spiegel): nur Gerätename, Version und Anzahlen – noch KEINE Daten.
 *   2. Der Inhaber sieht das Gerät auf der Seite des Spiegels und antwortet „Alle Daten schicken“.
 *   3. Mit der Antwort kommt das „Schloss“ (öffentlicher Schlüssel, ECDH P-256). Damit verschlüsselt das Gerät alles und
 *      lädt es hoch, danach nach jeder Änderung wieder. Öffnen kann es die Sicherungen selbst nicht: Der
 *      Wiederherstellungsschlüssel entsteht auf der Seite des Spiegels im Browser des Inhabers und kommt nie hierher.
 *
 * Auf dem Gerät liegen nur eine zufällige Geräte-Kennung und das Schloss (localStorage, nicht in Sicherungen).
 * Ein einmal angenommenes Schloss wird nie gegen ein anderes getauscht. Was noch nicht online ist, merkt sich das Gerät
 * dauerhaft und holt es nach einem Neustart nach. Als gesichert gilt ein Stand erst, wenn er zurückgeholt und gleich ist.
 * Fotos werden einzeln abgelegt und nur einmal hochgeladen; ein Stand enthält ihre IDs.
 * In der Fernverwaltung (Laptop als Gast des Tablets) läuft das Modul nicht – dort gibt es nur eine Kopie ohne Namen.
 */
(() => {
  'use strict';
  const ADRESSE = EINRICHTUNG.spiegel; // siehe einrichtung.js
  const ABLAGE = 'kkjr-spiegel2'; // { token, fotoGeheimnis, schloss }
  const STATUS = 'kkjr-spiegel2-status'; // { zeit, ok, fehler, groesse, fotos, fotosOffen }
  const OFFEN = 'kkjr-spiegel2-offen'; // Zeitpunkt der letzten Änderung, die noch nicht online ist
  const FOTOS_OBEN = 'kkjr-spiegel2-fotos'; // { seit, adresse, ids, tag, heute }
  const BUENDELN_MS = 2 * 60 * 1000; // Änderungen 2 Minuten sammeln
  const START_MS = 20 * 1000; // nach dem Start: erst die App in Ruhe laden lassen
  const NOCHMAL_MS = 15 * 60 * 1000; // nach einem Fehler
  const FRAGEN_MS = 5 * 60 * 1000; // solange die Freigabe fehlt
  const TAEGLICH_MS = 24 * 60 * 60 * 1000;
  const FOTOS_JE_TAG = 600; // Cloudflare erlaubt 1.000 Schreibvorgänge am Tag, der Rest bleibt für die Stände
  const MAGIC = new TextEncoder().encode('KKJR2');
  const st = { timer: null, faellig: 0, uhr: null, laeuft: false, nochmal: false, aktiv: false, zustand: '' };
  const q = (s, r = document) => r.querySelector(s);

  const adresse = () => { try { return localStorage.getItem('kkjr-spiegel-test') || ADRESSE; } catch (e) { return ADRESSE; } };
  const lesen = (k, ersatz) => { try { return JSON.parse(localStorage.getItem(k)) || ersatz; } catch (e) { return ersatz; } };
  const schreiben = (k, w) => localStorage.setItem(k, JSON.stringify(w));
  const status = () => lesen(STATUS, {});
  const melden = () => window.dispatchEvent(new CustomEvent('kkjr-module')); // Einstellungen zeichnen neu
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const zufall = () => hex(crypto.getRandomValues(new Uint8Array(32)));
  const ausB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

  /** Kennung dieses Geräts (entsteht beim ersten Mal). Lässt sie sich nicht merken, lieber gar nicht anfangen. */
  function kennung() {
    let e = lesen(ABLAGE, null);
    if (!e || !e.token) {
      e = { token: zufall(), fotoGeheimnis: zufall(), schloss: null };
      schreiben(ABLAGE, e);
    }
    return e;
  }

  // ---------- Packen: JSON → gzip → AES-GCM; vorne „KKJR2“ + 65 Bytes Einmal-Schlüssel + 12 Bytes IV ----------
  const strom = async (daten, umwandler) => new Uint8Array(await new Response(new Blob([daten]).stream().pipeThrough(umwandler)).arrayBuffer());
  async function packen(obj, schloss) {
    const gz = await strom(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip'));
    const kurve = { name: 'ECDH', namedCurve: 'P-256' };
    const fuer = await crypto.subtle.importKey('raw', ausB64(schloss), kurve, false, []);
    const einmal = await crypto.subtle.generateKey(kurve, true, ['deriveBits']);
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', einmal.publicKey));
    const geheim = await crypto.subtle.deriveBits({ name: 'ECDH', public: fuer }, einmal.privateKey, 256);
    const vorn = new Uint8Array(MAGIC.length + pub.length);
    vorn.set(MAGIC, 0); vorn.set(pub, MAGIC.length);
    const basis = await crypto.subtle.importKey('raw', geheim, 'HKDF', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: vorn, info: new TextEncoder().encode('KKJR Inventar Online-Sicherung') },
      basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: vorn }, k, gz));
    const out = new Uint8Array(vorn.length + iv.length + ct.length);
    out.set(vorn, 0); out.set(iv, vorn.length); out.set(ct, vorn.length + iv.length);
    return out;
  }
  async function fotoId(foto, geheimnis) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(geheimnis), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(JSON.stringify(foto))));
  }
  const pruefsumme = async (b) => hex(await crypto.subtle.digest('SHA-256', b));

  // ---------- Verbindung zum Spiegel ----------
  async function anfrage(methode, pfad, { body, kopf = {}, art = 'json' } = {}) {
    let r;
    try {
      r = await fetch(`${adresse()}${pfad}`, {
        method: methode, body, cache: 'no-store',
        headers: { Authorization: `Bearer ${kennung().token}`, ...(body ? { 'Content-Type': 'application/octet-stream' } : {}), ...kopf },
      });
    } catch (e) {
      throw new Error('Keine Verbindung zur Online-Sicherung.');
    }
    if (!r.ok) {
      let t = '';
      try { t = (await r.json()).fehler || ''; } catch (e) { /* egal */ }
      throw Object.assign(new Error(t || `Online-Sicherung antwortet mit Fehler ${r.status}.`), { status: r.status });
    }
    return art === 'bytes' ? r.arrayBuffer() : r.json();
  }

  /** Beim Spiegel melden (nur Anzahlen, keine Namen) → true, wenn die Freigabe da ist */
  async function freigabeHolen() {
    const n = (s) => Speicher.alle(s).length;
    const a = await anfrage('PUT', '/v1/melden', {
      body: JSON.stringify({ geraet: geraetName(), version: APP_VERSION, boxen: n('euroboxen'), gegenstaende: n('artikel'), vorgaenge: n('vorgaenge') }),
    });
    st.zustand = a.zustand;
    if (a.zustand !== 'frei') return false;
    const e = kennung();
    if (!e.schloss) schreiben(ABLAGE, { ...e, schloss: a.schloss });
    else if (e.schloss !== a.schloss) throw new Error('Der Schlüssel der Online-Sicherung wurde ausgetauscht. Zur Sicherheit wird nichts hochgeladen.');
    return true;
  }

  // ---------- Sichern ----------
  async function sichern() {
    if (window.FernSpeicher) return null;
    if (st.laeuft) { st.nochmal = true; return null; }
    st.laeuft = true;
    st.nochmal = false;
    melden();
    try {
      if (!(await freigabeHolen())) {
        schreiben(STATUS, { ...status(), ok: true, fehler: '' });
        planen(st.zustand === 'ersetzt' ? TAEGLICH_MS : FRAGEN_MS);
        return null;
      }
      const { schloss, fotoGeheimnis } = kennung();
      const offen = lesen(OFFEN, 0);
      const daten = Inventar.exportJson();
      const fotos = daten.fotos || [];
      delete daten.fotos;
      const ids = [];
      for (const f of fotos) ids.push(await fotoId(f, fotoGeheimnis));
      daten.foto_ids = ids;
      // 1. Stand zuerst (klein und am wichtigsten), dann zurückholen und vergleichen
      const paket = await packen(daten, schloss);
      const { schluessel } = await anfrage('PUT', '/v1/stand', { body: paket, kopf: { 'X-Version': APP_VERSION } });
      const zurueck = await anfrage('GET', `/v1/stand/${encodeURIComponent(schluessel)}`, { art: 'bytes' });
      if (await pruefsumme(zurueck) !== await pruefsumme(paket)) throw new Error('Die Sicherung kam nicht richtig an.');
      if (lesen(OFFEN, 0) === offen) localStorage.removeItem(OFFEN); // inzwischen nichts Neues geändert
      schreiben(STATUS, { zeit: new Date().toISOString(), ok: true, groesse: paket.length, fotos: ids.length, fotosOffen: status().fotosOffen || 0 });
      // 2. Fotos, die noch fehlen
      const rest = await fotosHochladen(fotos, ids, schloss);
      schreiben(STATUS, { ...status(), fotosOffen: rest });
      if (rest) planen(60 * 60 * 1000);
      else try { await Inventar.sicherungErstellt(); } catch (x) { /* Schreibschutz: Online-Stand ist trotzdem da */ }
      return true;
    } catch (err) {
      schreiben(STATUS, { ...status(), ok: false, fehler: String(err.message || err).slice(0, 200) });
      planen(NOCHMAL_MS);
      throw err;
    } finally {
      st.laeuft = false;
      if (st.nochmal) planen(BUENDELN_MS);
      melden();
    }
  }
  /** Fehlende Fotos hochladen → Anzahl, die für heute übrig bleibt */
  async function fotosHochladen(fotos, ids, schloss) {
    const tag = new Date().toISOString().slice(0, 10);
    let oben = lesen(FOTOS_OBEN, {});
    // einmal pro Woche alles neu anbieten (der Spiegel überschreibt nie)
    if (!oben.seit || Date.now() - oben.seit > 7 * TAEGLICH_MS || oben.adresse !== adresse()) oben = { ...oben, seit: Date.now(), adresse: adresse(), ids: [] };
    if (oben.tag !== tag) oben = { ...oben, tag, heute: 0 };
    const schon = new Set(oben.ids);
    let rest = 0;
    for (let i = 0; i < fotos.length; i++) {
      if (schon.has(ids[i])) continue;
      if (oben.heute >= FOTOS_JE_TAG) { rest++; continue; }
      const a = await anfrage('PUT', `/v1/foto/${ids[i]}`, { body: await packen(fotos[i], schloss) });
      schon.add(ids[i]);
      if (!a.schon) oben.heute++;
      oben.ids = [...schon].slice(-5000);
      schreiben(FOTOS_OBEN, oben);
    }
    return rest;
  }
  /** Nächste Sicherung einplanen; ein früherer Termin gewinnt */
  function planen(ms) {
    if (!st.aktiv) return;
    const wann = Date.now() + ms;
    if (st.timer && st.faellig <= wann) return;
    clearTimeout(st.timer);
    st.faellig = wann;
    st.timer = setTimeout(() => { st.timer = null; sichern().catch((e) => console.warn('Online-Sicherung:', e.message)); }, ms);
  }
  // nur echte Datenänderungen zählen – nicht die eigenen Merker („letzte Sicherung“) und nicht Modul-Schalter
  const egal = (o) => o.store === 'einstellungen' && /^(letzte_sicherung|module|module_fehler)$/.test(String((o.put && o.put.schluessel) || o.del || ''));
  function geaendert(e) {
    const ops = (e && e.detail) || [];
    if (ops.length && ops.every(egal)) return;
    try { schreiben(OFFEN, Math.max(Date.now(), lesen(OFFEN, 0) + 1)); } catch (x) { /* voll: der Timer läuft trotzdem */ }
    if (st.laeuft) st.nochmal = true;
    planen(kennung().schloss ? BUENDELN_MS : FRAGEN_MS);
  }
  function wache() {
    const s = status();
    if (!s.zeit || s.ok === false || s.fotosOffen || lesen(OFFEN, 0) || Date.now() - Date.parse(s.zeit) > TAEGLICH_MS - 60 * 60 * 1000) planen(START_MS);
  }

  // ---------- Anzeige in Einstellungen → Sicherung ----------
  const wann = (iso) => {
    if (!iso) return 'noch nie';
    const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (min < 1) return 'gerade eben';
    if (min < 60) return `vor ${min} Min.`;
    if (min < 48 * 60) return `vor ${Math.round(min / 60)} Std.`;
    return `vor ${Math.round(min / 1440)} Tagen`;
  };
  const mb = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`);
  function geraetName() {
    const app = typeof AppNachrichten !== 'undefined' && AppNachrichten.inApp && AppNachrichten.inApp();
    return app ? 'Tablet (App)' : /Android/.test(navigator.userAgent) ? 'Tablet (Browser)' : 'Computer';
  }
  function karte() {
    if (window.FernSpeicher) return '';
    const s = status();
    const frei = Boolean(kennung().schloss);
    const alt = s.zeit && Date.now() - Date.parse(s.zeit) > 2 * TAEGLICH_MS;
    const problem = s.ok === false ? `<p class="rot-text">${esc(s.fehler || 'Unbekanntes Problem.')} <small class="meta">Das Gerät versucht es in 15 Minuten wieder.</small></p>` : '';
    if (st.zustand === 'ersetzt') return '<div class="spiegel-karte"><p class="rot-text">Ein anderes Gerät hat übernommen. Dieses hier sichert nicht mehr online.</p></div>';
    if (!frei) return `<div class="spiegel-karte">${problem || '<p class="meta">Das Gerät hat sich gemeldet und wartet auf die Freigabe. Bis dahin verlässt nichts dieses Gerät außer Anzahlen.</p>'}</div>`;
    return `
      <div class="spiegel-karte">
        <dl class="steckbrief">
          <dt>Zuletzt gesichert</dt><dd>${st.laeuft ? 'läuft gerade …' : s.zeit ? `<b class="${alt ? 'rot-text' : ''}">${wann(s.zeit)}</b> <small class="meta">· ${mb(s.groesse || 0)}, ${s.fotos || 0} Fotos${s.fotosOffen ? ` (${s.fotosOffen} folgen noch)` : ''}</small>` : '<span class="orange-text">noch nie</span>'}</dd>
        </dl>
        ${problem}
        <p class="meta">Das Gerät sichert nach jeder Änderung selbst. Zurückholen geht am Computer: ${esc(adresse().replace(/^https?:\/\//, ''))}</p>
        <div class="einst-fuss">
          <button class="btn primary" data-spiegel="jetzt" ${st.laeuft ? 'disabled' : ''}>${Icon.upload || Icon.download} Jetzt sichern</button>
        </div>
      </div>`;
  }

  function klick(ev) {
    const b = ev.target.closest && ev.target.closest('[data-spiegel="jetzt"]');
    if (!b || b.disabled) return;
    ev.preventDefault();
    sichern().then((ok) => { if (ok) Feedback.ok('Verschlüsselt online gesichert'); }).catch((e) => Feedback.err(e.message));
  }

  Module.registrieren('spiegel', {
    start() {
      if (window.FernSpeicher) return; // Laptop als Gast: keine Online-Sicherung (er hat nur eine Kopie ohne Namen)
      kennung();
      st.aktiv = true;
      document.addEventListener('kkjr-geschrieben', geaendert);
      document.addEventListener('click', klick, true);
      st.uhr = setInterval(wache, 60 * 60 * 1000);
      wache();
    },
    stop() {
      st.aktiv = false;
      document.removeEventListener('kkjr-geschrieben', geaendert);
      document.removeEventListener('click', klick, true);
      clearInterval(st.uhr);
      clearTimeout(st.timer);
      st.timer = null;
    },
    status: () => ({ eingerichtet: Boolean(kennung().schloss), ...status() }),
    slot(ort) { return ort === 'sicherung' ? karte() : ''; },
    _test: { geplant: () => (st.timer ? st.faellig - Date.now() : null), packen, sichern, status, ABLAGE, STATUS, OFFEN, FOTOS_OBEN },
  });
})();
