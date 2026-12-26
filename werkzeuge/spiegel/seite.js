/*
 * Die Seite des Online-Spiegels für den Inhaber: Gerät sehen, „Alle Daten schicken“ antworten, Sicherung öffnen.
 * Alles Geheime passiert hier im Browser: Der Wiederherstellungsschlüssel entsteht hier und wird nie übertragen.
 * Der Zugangscode bleibt nur im Arbeitsspeicher der offenen Seite.
 */
function programm() {
  'use strict';
  const q = (s) => document.querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0, 1 – beim Abtippen nicht zu verwechseln
  const te = (t) => new TextEncoder().encode(t);
  const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
  const ausB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const KURVE = { name: 'ECDH', namedCurve: 'P-256' };
  let code = '';
  let stand = null;
  let uhr = null;
  let neuFuer = null; // { id, schluessel, schloss, tresor } während der ersten Freigabe

  async function holen(pfad, o = {}) {
    let r;
    try { r = await fetch(pfad, { ...o, cache: 'no-store', headers: { Authorization: `Bearer ${code}` } }); } catch (e) { throw new Error('Keine Verbindung. Ist das Internet da?'); }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).fehler || `Fehler ${r.status}`);
    return r;
  }
  const sagen = (t, art = '') => { q('#meldung').textContent = t; q('#meldung').className = art; };
  const norm = (t) => String(t).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const zeit = (iso) => new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  async function tresorSchluessel(text) {
    const basis = await crypto.subtle.importKey('raw', te(norm(text)), 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: te('KKJR Inventar Online-Sicherung'), info: te('tresor') }, basis,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function schluesselErzeugen() {
    // 32 Zeichen zu je 5 Bit = 160 Bit Zufall
    const text = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => B32[x & 31]).join('').replace(/(.{4})(?=.)/g, '$1-');
    const paar = await crypto.subtle.generateKey(KURVE, true, ['deriveBits']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await tresorSchluessel(text), await crypto.subtle.exportKey('pkcs8', paar.privateKey));
    return { schluessel: text, schloss: b64(await crypto.subtle.exportKey('raw', paar.publicKey)), tresor: `${b64(iv)}${b64(ct)}` };
  }
  async function tresorOeffnen(text) {
    if (norm(text).length !== 32) throw new Error('Der Wiederherstellungsschlüssel hat 32 Zeichen, z. B. ABCD-EFGH-…');
    const t = stand.tresor; // 12 Bytes IV = genau 16 Zeichen
    let roh;
    try { roh = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ausB64(t.slice(0, 16)) }, await tresorSchluessel(text), ausB64(t.slice(16))); } catch (e) {
      throw new Error('Dieser Wiederherstellungsschlüssel passt nicht.');
    }
    return crypto.subtle.importKey('pkcs8', roh, KURVE, false, ['deriveBits']);
  }
  async function auspacken(buf, privat) {
    const b = new Uint8Array(buf);
    if (new TextDecoder().decode(b.slice(0, 5)) !== 'KKJR2') throw new Error('Das ist keine Online-Sicherung.');
    const vorn = b.slice(0, 70);
    const pub = await crypto.subtle.importKey('raw', b.slice(5, 70), KURVE, false, []);
    const basis = await crypto.subtle.importKey('raw', await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, privat, 256), 'HKDF', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: vorn, info: te('KKJR Inventar Online-Sicherung') }, basis, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const gz = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(70, 82), additionalData: vorn }, k, b.slice(82));
    return JSON.parse(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  }

  async function laden() {
    stand = await (await holen('/v1/uebersicht')).json();
    zeichnen();
  }
  function zeichnen() {
    const g = [...stand.geraete].sort((a, b) => (a.gesehen < b.gesehen ? 1 : -1));
    q('#anmelden').hidden = true;
    q('#geraete').hidden = false;
    q('#liste').innerHTML = g.length ? g.map((x) => {
      const letzter = x.staende[0];
      const lage = x.zustand === 'neu' ? 'Wartet auf eure Antwort. Es wurden noch keine Daten geschickt.'
        : x.zustand === 'ersetzt' ? 'Ersetzt. Dieses Gerät schickt nichts mehr, seine Sicherungen bleiben lesbar.'
          : letzter ? `Zuletzt gesichert: <b>${esc(zeit(letzter.zeit))}</b>` : 'Antwort ist unterwegs. Das Tablet holt sie sich in den nächsten Minuten ab.';
      return `<section class="karte"><h2>${esc(x.name || 'Gerät')}</h2>
        <p>${esc(x.boxen)} Boxen · ${esc(x.gegenstaende)} Gegenstände · ${esc(x.vorgaenge)} Ausleihen · Version ${esc(x.version)}</p>
        <p class="leise">Zum ersten Mal gemeldet: ${esc(zeit(x.seit))} · zuletzt: ${esc(zeit(x.gesehen))}</p>
        <p>${lage}</p>
        ${x.zustand === 'frei' ? '' : `<button data-frei="${esc(x.id)}">Alle Daten schicken</button>`}
        ${letzter ? `<button class="zweit" data-oeffnen="${esc(x.id)}">Sicherung öffnen</button>` : ''}</section>`;
    }).join('') : '<section class="karte"><p>Noch hat sich kein Gerät gemeldet. Das Tablet meldet sich von selbst, sobald es das Update hat.</p></section>';
  }

  async function freigeben(id) {
    const anderes = stand.geraete.find((x) => x.zustand === 'frei' && x.id !== id);
    if (anderes && !confirm(`Gerade sichert schon „${anderes.name}“. Soll dieses Gerät übernehmen? Das andere schickt dann nichts mehr.`)) return;
    if (stand.tresor) { await abschicken(id, {}); return; }
    neuFuer = { id, ...(await schluesselErzeugen()) };
    q('#schluessel').textContent = neuFuer.schluessel;
    q('#ende').value = '';
    q('#neu').hidden = false;
    q('#geraete').hidden = true;
  }
  async function abschicken(id, d) {
    await holen(`/v1/freigeben/${id}`, { method: 'PUT', body: JSON.stringify(d) });
    sagen('Antwort ist raus: Das Tablet schickt jetzt alle Daten.', 'gut');
    neuFuer = null;
    q('#schluessel').textContent = '';
    q('#neu').hidden = true;
    q('#oeffnen').hidden = true;
    await laden();
  }

  function oeffnenZeigen(id) {
    const x = stand.geraete.find((y) => y.id === id);
    q('#oeffnen').dataset.id = id;
    q('#wahl').innerHTML = x.staende.map((s, i) => `<option value="${esc(s.schluessel)}">${esc(zeit(s.zeit))}${i ? '' : ' (neueste)'}</option>`).join('');
    q('#ergebnis').innerHTML = '';
    q('#oeffnen').hidden = false;
    q('#geraete').hidden = true;
  }
  async function oeffnen() {
    const id = q('#oeffnen').dataset.id;
    const box = q('#ergebnis');
    box.textContent = 'Wird geöffnet …';
    const privat = await tresorOeffnen(q('#rs').value);
    const lesen = async (art, k) => auspacken(await (await holen(`/v1/lesen/${id}/${art}/${encodeURIComponent(k)}`)).arrayBuffer(), privat);
    const daten = await lesen('stand', q('#wahl').value);
    const ids = daten.foto_ids || [];
    const fotos = [];
    for (let i = 0; i < ids.length; i += 4) {
      fotos.push(...await Promise.all(ids.slice(i, i + 4).map((k) => lesen('foto', k).catch(() => null))));
      box.textContent = `Fotos werden geholt: ${fotos.length} von ${ids.length}`;
    }
    delete daten.foto_ids;
    daten.fotos = fotos.filter(Boolean);
    const fehlt = ids.length - daten.fotos.length;
    const n = (k) => (Array.isArray(daten[k]) ? daten[k].length : 0);
    box.innerHTML = `<p class="gut"><b>Die Sicherung lässt sich öffnen.</b></p>
      <p>Stand ${esc(zeit(daten.exportiert_am))}: ${n('euroboxen')} Boxen, ${n('artikel')} Gegenstände, ${n('vorgaenge')} Ausleihen, ${daten.fotos.length} Fotos.</p>
      ${fehlt ? `<p class="schlecht">${fehlt} Fotos fehlen noch. Schau später noch einmal nach.</p>` : ''}
      <p>Die Datei enthält Namen und Unterschriften <b>unverschlüsselt</b>. Nur auf einem Computer eurer Einrichtung speichern.</p>
      <button id="datei">Als Datei speichern</button>`;
    q('#datei').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(daten)], { type: 'application/json' }));
      a.download = `kkjr-inventar-online-${String(daten.exportiert_am).slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    });
  }

  const tun = (fn) => async (e) => {
    e.preventDefault();
    sagen('');
    try { await fn(e); } catch (x) { sagen(x.message, 'schlecht'); if (!q('#oeffnen').hidden) q('#ergebnis').innerHTML = ''; }
  };
  q('#anmelden').addEventListener('submit', tun(async () => {
    code = q('#code').value.trim();
    await laden();
    q('#code').value = '';
    clearInterval(uhr);
    uhr = setInterval(() => { if (!q('#geraete').hidden) laden().catch((x) => sagen(x.message, 'schlecht')); }, 20000);
  }));
  q('#liste').addEventListener('click', tun(async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.frei) await freigeben(b.dataset.frei);
    else oeffnenZeigen(b.dataset.oeffnen);
  }));
  q('#neu').addEventListener('submit', tun(async () => {
    if (norm(q('#ende').value) !== norm(neuFuer.schluessel).slice(-4)) throw new Error('Die letzten 4 Zeichen stimmen nicht. Bitte noch einmal vergleichen.');
    await abschicken(neuFuer.id, { schloss: neuFuer.schloss, tresor: neuFuer.tresor });
  }));
  q('#oeffnen').addEventListener('submit', tun(oeffnen));
  document.querySelectorAll('[data-zurueck]').forEach((b) => b.addEventListener('click', () => {
    neuFuer = null;
    q('#rs').value = '';
    q('#neu').hidden = true; q('#oeffnen').hidden = true; q('#geraete').hidden = false;
  }));
}

const STIL = `
  :root { color-scheme: light dark; --rand: #8886; --akzent: #1f5fbf; }
  body { font: 1.05rem/1.5 system-ui, sans-serif; max-width: 44rem; margin: 0 auto; padding: 1.25rem; }
  h1 { font-size: 1.5rem; } h2 { font-size: 1.2rem; margin: 0; }
  [hidden] { display: none !important; }
  .karte { border: 1px solid var(--rand); border-radius: 14px; padding: 1rem 1.25rem; margin: 1rem 0; }
  label { display: block; margin: 1rem 0; } input, select { display: block; width: 100%; box-sizing: border-box; font: inherit; padding: .7rem; margin-top: .3rem; border: 1px solid var(--rand); border-radius: 10px; }
  button { font: inherit; font-weight: 600; padding: .8rem 1.2rem; margin: .3rem .5rem .3rem 0; border-radius: 10px; border: 2px solid var(--akzent); background: var(--akzent); color: #fff; cursor: pointer; }
  button.zweit { background: none; color: inherit; border-color: var(--rand); }
  .leise { opacity: .75; font-size: .92rem; } .gut { color: light-dark(#17692f, #7ddc97); } .schlecht { color: light-dark(#b3261e, #ff9d94); }
  #meldung:not(:empty) { padding: .8rem 1rem; border: 2px solid; border-radius: 10px; font-weight: 600; }
  #schluessel { font: 700 1.3rem/1.7 ui-monospace, Consolas, monospace; text-align: center; padding: 1rem; border: 2px dashed var(--rand); border-radius: 12px; user-select: all; }`;

// __name: Wrangler setzt beim Hochladen Aufrufe dieser Hilfsfunktion in den Code ein, im Browser gibt es sie sonst nicht
const HTML = (nonce) => `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Inventar: Online-Sicherung</title><style nonce="${nonce}">${STIL}</style></head><body>
<h1>Inventar: Online-Sicherung</h1>
<p id="meldung" role="status"></p>
<form id="anmelden" class="karte"><p>Hier seht ihr das Tablet und holt seine Daten.</p>
  <label>Zugangscode (steht in Bitwarden)<input id="code" type="password" autocomplete="off" required></label>
  <button>Weiter</button></form>
<div id="geraete" hidden><p class="leise">Prüft vor der Antwort, ob es euer Tablet ist: Stimmen die Anzahlen ungefähr? Die Seite aktualisiert sich selbst.</p><div id="liste"></div></div>
<form id="neu" class="karte" hidden><h2>Euer Wiederherstellungsschlüssel</h2>
  <p>Nur damit lassen sich die Daten öffnen. <b>Ohne ihn sind sie verloren, auch für euch.</b> Er wird nur dieses eine Mal angezeigt.</p>
  <div id="schluessel"></div>
  <p>Jetzt in Bitwarden speichern und auf Papier sicher aufbewahren. Nicht per Mail oder Chat verschicken.</p>
  <label>Zur Kontrolle: die letzten 4 Zeichen<input id="ende" autocomplete="off" maxlength="5" required></label>
  <button type="button" class="zweit" data-zurueck>Abbrechen</button><button>Alle Daten schicken</button></form>
<form id="oeffnen" class="karte" hidden><h2>Sicherung öffnen</h2>
  <label>Stand<select id="wahl"></select></label>
  <label>Wiederherstellungsschlüssel (steht in Bitwarden)<input id="rs" type="password" autocomplete="off" required></label>
  <button type="button" class="zweit" data-zurueck>Zurück</button><button>Öffnen und prüfen</button>
  <div id="ergebnis"></div></form>
<script nonce="${nonce}">const __name = (f) => f; (${programm.toString()})();</script></body></html>`;

export function seite() {
  const nonce = crypto.randomUUID().replace(/-/g, '');
  return new Response(HTML(nonce), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
    },
  });
}
