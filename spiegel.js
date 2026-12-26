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
 *
 * Eigener Online-Speicher (werkzeuge/speicher, z. B. auf dem Webspace der Einrichtung): Steht in einrichtung.js eine Adresse
 * unter „speicher“, meldet das Team das Tablet einmal mit Benutzername und Passwort an. Ab dann geht alles dorthin statt zum
 * Spiegel. Das Passwort wird nicht gespeichert, nur die Geräte-Kennung. Bis zur Anmeldung läuft der Spiegel weiter.
 * In der Fernverwaltung (Laptop als Gast des Tablets) läuft das Modul nicht – dort gibt es nur eine Kopie ohne Namen.
 */
(() => {
  'use strict';
  const ADRESSE = EINRICHTUNG.spiegel; // siehe einrichtung.js
  const SPEICHER = EINRICHTUNG.speicher; // eigener Online-Speicher, leer = gibt es nicht
  const ZIEL = 'kkjr-speicher-an'; // gesetzt nach der Anmeldung am eigenen Online-Speicher
  const speicherAdresse = () => { try { return localStorage.getItem('kkjr-speicher-test') || SPEICHER; } catch (e) { return SPEICHER; } };
  let eigener; // true = eigener Online-Speicher
  let ABLAGE; // { token, fotoGeheimnis, schloss }
  let STATUS; // { zeit, ok, fehler, groesse, fotos, fotosOffen }
  let OFFEN; // Zeitpunkt der letzten Änderung, die noch nicht online ist
  let FOTOS_OBEN; // { seit, adresse, ids, tag, heute }
  /** Spiegel und eigener Speicher haben getrennte Merker: Nichts vom einen gilt versehentlich für den anderen */
  function zielWaehlen() {
    try { eigener = Boolean(speicherAdresse() && localStorage.getItem(ZIEL)); } catch (e) { eigener = false; }
    ABLAGE = eigener ? 'kkjr-speicher' : 'kkjr-spiegel2';
    [STATUS, OFFEN, FOTOS_OBEN] = ['status', 'offen', 'fotos'].map((x) => `${ABLAGE}-${x}`);
  }
  zielWaehlen();
  const BUENDELN_MS = 2 * 60 * 1000; // Änderungen 2 Minuten sammeln
  const START_MS = 20 * 1000; // nach dem Start: erst die App in Ruhe laden lassen
  const NOCHMAL_MS = 15 * 60 * 1000; // nach einem Fehler
  const FRAGEN_MS = 5 * 60 * 1000; // solange die Freigabe fehlt
  const TAEGLICH_MS = 24 * 60 * 60 * 1000;
  const FOTOS_JE_TAG = () => (eigener ? 5000 : 600); // Cloudflare erlaubt 1.000 Schreibvorgänge am Tag, der Rest bleibt für die Stände
  const MAGIC = new TextEncoder().encode('KKJR2');
  const st = { timer: null, faellig: 0, uhr: null, laeuft: false, nochmal: false, aktiv: false, zustand: '' };
  const q = (s, r = document) => r.querySelector(s);

  const adresse = () => { if (eigener) return speicherAdresse(); try { return localStorage.getItem('kkjr-spiegel-test') || ADRESSE; } catch (e) { return ADRESSE; } };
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

  const lage = () => {
    const n = (s) => Speicher.alle(s).length;
    return { geraet: geraetName(), version: APP_VERSION, boxen: n('euroboxen'), gegenstaende: n('artikel'), vorgaenge: n('vorgaenge') };
  };
  /** Einmal am Tablet: mit Benutzername und Passwort am eigenen Online-Speicher anmelden */
  async function anmelden(benutzer, passwort) {
    if (st.laeuft) throw new Error('Gerade läuft noch eine Sicherung. Bitte in einer Minute noch einmal versuchen.');
    const e = { token: zufall(), fotoGeheimnis: zufall(), schloss: null };
    let r;
    try {
      r = await fetch(`${speicherAdresse()}/v1/anmelden`, {
        method: 'PUT', cache: 'no-store', body: JSON.stringify({ benutzer, passwort, ...lage() }),
        headers: { Authorization: `Bearer ${e.token}`, 'Content-Type': 'application/octet-stream' },
      });
    } catch (x) { throw new Error('Keine Verbindung zum Online-Speicher. Ist das Internet da?'); }
    const a = await r.json().catch(() => ({}));
    if (!r.ok || !a.schloss) throw new Error(a.fehler || `Der Online-Speicher antwortet mit Fehler ${r.status}.`);
    // Wer sich neu anmeldet, bekommt nie still ein anderes Schloss untergeschoben
    const alt = lesen('kkjr-speicher', {});
    if (alt.schloss && alt.schloss !== a.schloss) throw new Error('Der Schlüssel des Online-Speichers wurde ausgetauscht. Zur Sicherheit wird nichts hochgeladen.');
    schreiben('kkjr-speicher', { ...e, schloss: a.schloss });
    localStorage.setItem(ZIEL, '1');
    zielWaehlen();
    localStorage.removeItem(FOTOS_OBEN);
    st.zustand = 'frei';
    schreiben(OFFEN, Date.now());
    planen(1000);
    melden();
  }

  /** Beim Spiegel melden (nur Anzahlen, keine Namen) → true, wenn die Freigabe da ist */
  async function freigabeHolen() {
    const a = await anfrage('PUT', '/v1/melden', { body: JSON.stringify(lage()) });
    st.zustand = a.zustand;
    if (a.zustand !== 'frei') return false;
    const e = kennung();
    if (!e.schloss) schreiben(ABLAGE, { ...e, schloss: a.schloss });
    else if (e.schloss !== a.schloss) throw new Error('Der Schlüssel der Online-Sicherung wurde ausgetauscht. Zur Sicherheit wird nichts hochgeladen.');
    return true;
  }

  // ---------- Sichern ----------
  async function sichern() {
    if (window.FernSpeicher || !adresse()) return null;
    if (st.laeuft) { st.nochmal = true; return null; }
    st.laeuft = true;
    st.nochmal = false;
    melden();
    try {
      if (!(await freigabeHolen())) {
        schreiben(STATUS, { ...status(), ok: true, fehler: '' });
        planen(['ersetzt', 'gesperrt'].includes(st.zustand) ? TAEGLICH_MS : FRAGEN_MS);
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
      if (oben.heute >= FOTOS_JE_TAG()) { rest++; continue; }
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
  const kurzAdresse = (a) => a.replace(/^https?:\/\//, '');
  function karte() {
    if (window.FernSpeicher) return '';
    const s = status();
    const frei = Boolean(kennung().schloss);
    const alt = s.zeit && Date.now() - Date.parse(s.zeit) > 2 * TAEGLICH_MS;
    const problem = s.ok === false ? `<p class="rot-text">${esc(s.fehler || 'Unbekanntes Problem.')} <small class="meta">Das Gerät versucht es in 15 Minuten wieder.</small></p>` : '';
    if (eigener && ['ersetzt', 'gesperrt'].includes(st.zustand)) {
      return `<div class="spiegel-karte"><p class="rot-text">${st.zustand === 'gesperrt' ? 'Dieses Gerät wurde gesperrt.' : 'Ein anderes Gerät hat übernommen.'} Es sichert nicht mehr online.</p>
        <div class="einst-fuss"><button class="btn primary" data-spiegel="anmelden">Neu anmelden</button></div></div>`;
    }
    const wechsel = !eigener && speicherAdresse() ? `<p class="meta">Neu: euer eigener Online-Speicher (${esc(kurzAdresse(speicherAdresse()))}). Dafür das Gerät einmal anmelden.</p>
        <div class="einst-fuss"><button class="btn primary" data-spiegel="anmelden">Anmelden</button></div>` : '';
    if (!eigener && !ADRESSE) return `<div class="spiegel-karte">${wechsel}</div>`;
    if (st.zustand === 'ersetzt') return '<div class="spiegel-karte"><p class="rot-text">Ein anderes Gerät hat übernommen. Dieses hier sichert nicht mehr online.</p>' + wechsel + '</div>';
    if (!frei) return `<div class="spiegel-karte">${problem || '<p class="meta">Das Gerät hat sich gemeldet und wartet auf die Freigabe. Bis dahin verlässt nichts dieses Gerät außer Anzahlen.</p>'}${wechsel}</div>`;
    return `
      <div class="spiegel-karte">
        <dl class="steckbrief">
          <dt>Zuletzt gesichert</dt><dd>${st.laeuft ? 'läuft gerade …' : s.zeit ? `<b class="${alt ? 'rot-text' : ''}">${wann(s.zeit)}</b> <small class="meta">· ${mb(s.groesse || 0)}, ${s.fotos || 0} Fotos${s.fotosOffen ? ` (${s.fotosOffen} folgen noch)` : ''}</small>` : '<span class="orange-text">noch nie</span>'}</dd>
        </dl>
        ${problem}
        <p class="meta">Das Gerät sichert nach jeder Änderung selbst. ${eigener ? 'Ansehen und zurückholen' : 'Zurückholen'} geht am Computer: ${esc(kurzAdresse(adresse()))}</p>
        ${wechsel}
        <div class="einst-fuss">
          <button class="btn ${wechsel ? 'ghost' : 'primary'}" data-spiegel="jetzt" ${st.laeuft ? 'disabled' : ''}>${Icon.upload || Icon.download} Jetzt sichern</button>
        </div>
      </div>`;
  }

  function anmeldeFenster() {
    const m = Modal.open({
      title: 'Am Online-Speicher anmelden',
      body: `<form data-speicher-form autocomplete="off">
        <p class="meta">Adresse: <b>${esc(kurzAdresse(speicherAdresse()))}</b></p>
        <label class="feld"><span>Benutzername</span><input name="benutzer" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="tablet"></label>
        <label class="feld"><span>Passwort</span><input name="passwort" type="password" autocomplete="off"></label>
        <p class="rot-text" data-speicher-fehler role="alert"></p></form>`,
      footer: '<button class="btn ghost" data-spiegel-zu>Abbrechen</button><button class="btn primary" data-spiegel="anmelden-los">Anmelden</button>',
    });
    return m;
  }
  async function anmeldenLos(b) {
    const f = q('[data-speicher-form]');
    const fehler = q('[data-speicher-fehler]', f);
    fehler.textContent = '';
    if (!f.benutzer.value.trim() || !f.passwort.value) { fehler.textContent = 'Bitte Benutzername und Passwort eingeben.'; return; }
    b.disabled = true;
    try {
      await anmelden(f.benutzer.value, f.passwort.value);
      f.passwort.value = '';
      fensterFertig({ titel: 'Angemeldet', text: 'Das Tablet sichert ab jetzt im eigenen Online-Speicher. Die erste Sicherung läuft gerade.' });
    } catch (e) { fehler.textContent = e.message; b.disabled = false; }
  }

  function klick(ev) {
    const k = ev.target.closest && ev.target.closest('[data-spiegel^="anmelden"], [data-spiegel-zu]');
    if (k && !k.disabled) {
      ev.preventDefault();
      if (k.dataset.spiegel === 'anmelden') anmeldeFenster();
      else if (k.dataset.spiegel === 'anmelden-los') anmeldenLos(k);
      else Modal.closeAll();
      return;
    }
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
    _test: { geplant: () => (st.timer ? st.faellig - Date.now() : null), packen, sichern, status, anmelden, get ABLAGE() { return ABLAGE; }, get STATUS() { return STATUS; }, get OFFEN() { return OFFEN; }, get FOTOS_OBEN() { return FOTOS_OBEN; }, zielWaehlen, ZIEL },
  });
})();
