/*
 * Seite des Online-Speichers für die Leitung: einrichten, anmelden, Tablet sehen, Daten ansehen.
 * Alles Geheime passiert hier im Browser: Der Wiederherstellungsschlüssel entsteht hier und wird nie übertragen.
 * Sitzung und geöffnete Daten stehen nur im Arbeitsspeicher der offenen Seite.
 */
(() => {
  'use strict';
  const q = (s) => document.querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0, 1 – beim Abtippen nicht zu verwechseln
  const te = (t) => new TextEncoder().encode(t);
  const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
  const ausB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const KURVE = { name: 'ECDH', namedCurve: 'P-256' };
  const TEILE = ['einrichten', 'neu', 'anmelden', 'uebersicht', 'daten'];
  let sitzung = '';
  let stand = null;
  let offen = null; // geöffnete Sicherung
  let blatt = 'ausleihen';
  let erst = null; // Angaben der ersten Einrichtung
  let uhr = null;

  const zeigen = (was) => { TEILE.forEach((t) => { q(`#${t}`).hidden = t !== was; }); q('#abmelden').hidden = !sitzung; };
  const sagen = (t, art = '') => { q('#meldung').textContent = t; q('#meldung').className = art; };
  const norm = (t) => String(t).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const zeit = (iso) => (iso ? new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–');
  const tag = (t) => (/^\d{4}-\d\d-\d\d/.test(t || '') ? `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}` : '–');

  async function holen(pfad, daten, methode = daten ? 'PUT' : 'GET') {
    let r;
    try {
      r = await fetch(pfad, { method: methode, cache: 'no-store', body: daten ? JSON.stringify(daten) : undefined, headers: sitzung ? { Authorization: `Bearer ${sitzung}` } : {} });
    } catch (e) { throw new Error('Keine Verbindung. Ist das Internet da?'); }
    if (r.status === 401 && sitzung && pfad !== 'v1/passwort') { sitzung = ''; weg(); zeigen('anmelden'); }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).fehler || `Fehler ${r.status}`);
    return r;
  }

  // ---------- Verschlüsselung (gleiches Format wie spiegel.js auf dem Tablet) ----------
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

  // ---------- Übersicht ----------
  async function laden() {
    stand = await (await holen('v1/uebersicht')).json();
    const g = stand.geraete;
    const mit = g.filter((x) => x.staende.length);
    const LAGE = { frei: 'Angemeldet', ersetzt: 'Ersetzt durch ein anderes Gerät', gesperrt: 'Gesperrt' };
    q('#geraete').innerHTML = g.length ? g.map((x) => `<section class="karte"><h2>${esc(x.name || 'Gerät')}</h2>
      <p><b>${esc(LAGE[x.zustand] || x.zustand)}</b> · ${esc(x.boxen)} Boxen · ${esc(x.gegenstaende)} Gegenstände · ${esc(x.vorgaenge)} Vorgänge · Version ${esc(x.version)}</p>
      <p>${x.staende[0] ? `Zuletzt gesichert: <b>${esc(zeit(x.staende[0].zeit))}</b>` : 'Noch nichts gesichert.'}</p>
      ${x.zustand === 'frei' ? `<button class="zweit" data-sperren="${esc(x.id)}">Gerät sperren</button>` : ''}</section>`).join('')
      : '<section class="karte"><p>Noch ist kein Tablet angemeldet. Am Tablet: Team → Einstellungen → Sicherung → „Anmelden“.</p></section>';
    const gewaehlt = q('#wahl').value;
    q('#wahl').innerHTML = mit.map((x) => `<optgroup label="${esc(x.name || 'Gerät')}">${x.staende.map((s, i) => `<option value="${esc(x.id)}/${esc(s.schluessel)}">${esc(zeit(s.zeit))}${i ? '' : ' (neuester)'}</option>`).join('')}</optgroup>`).join('');
    if ([...q('#wahl').options].some((o) => o.value === gewaehlt)) q('#wahl').value = gewaehlt;
    q('#oeffnen').hidden = !mit.length;
    q('#konto').innerHTML = stand.konten.map((k) => `<option value="${esc(k.name)}">${esc(k.name)} (${k.rolle === 'leitung' ? 'Leitung' : 'Tablet'})</option>`).join('');
  }

  // ---------- Daten ansehen (nur lesen) ----------
  async function oeffnen() {
    const [id, schluessel] = q('#wahl').value.split('/');
    sagen('Wird geöffnet …');
    const privat = await tresorOeffnen(q('#rs').value);
    offen = { id, privat, daten: await auspacken(await (await holen(`v1/lesen/${id}/stand/${schluessel}`)).arrayBuffer(), privat) };
    q('#rs').value = '';
    sagen('');
    q('#stand').textContent = `Stand vom ${zeit(offen.daten.exportiert_am)}. Nur zum Ansehen, geändert wird am Tablet.`;
    blaettern('ausleihen');
    zeigen('daten');
  }
  function weg() { offen = null; q('#tabelle').innerHTML = ''; q('#suche').value = ''; }
  const liste = (k) => (Array.isArray(offen.daten[k]) ? offen.daten[k] : []);
  function zeilen() {
    const box = new Map(liste('euroboxen').map((b) => [b.id, b]));
    if (blatt === 'boxen') return [['Box', 'Platz', 'Inhalt'], liste('euroboxen').map((b) => [b.name, b.platz || b.lagerort, `${liste('artikel').filter((a) => a.eurobox_id === b.id).length} Gegenstände`])];
    if (blatt === 'gegenstaende') {
      return [['Gegenstand', 'Anzahl', 'Wo', 'Zustand'], liste('artikel').map((a) => [a.name, a.gesamtzahl, a.eurobox_id ? `Box ${(box.get(a.eurobox_id) || {}).name || ''}` : a.platz || a.lagerort, { verfuegbar: 'in Ordnung', defekt: 'defekt', ausgemustert: 'ausgemustert' }[a.status] || a.status])];
    }
    const heute = new Date().toLocaleDateString('sv-SE');
    const je = new Map();
    for (const p of liste('vorgang_positionen')) { if (!je.has(p.vorgang_id)) je.set(p.vorgang_id, []); je.get(p.vorgang_id).push(p); }
    return [['Wer', 'Was', 'Seit', 'Zurück bis'], liste('vorgaenge').filter((v) => v.typ === 'ausleihe' && v.status === 'offen')
      .sort((a, b) => String(a.rueckgabe_geplant || '9').localeCompare(String(b.rueckgabe_geplant || '9')))
      .map((v) => [v.person, (je.get(v.id) || []).map((p) => [p, p.menge - (p.menge_zurueck || 0)]).filter(([, n]) => n > 0).map(([p, n]) => `${n}× ${p.artikel_name}`).join(', '),
        tag(v.datum), v.rueckgabe_geplant ? `${tag(v.rueckgabe_geplant)}${v.rueckgabe_geplant.slice(0, 10) < heute ? ' – überfällig' : ''}` : '–'])];
  }
  function blaettern(b) {
    blatt = b;
    document.querySelectorAll('[data-blatt]').forEach((x) => x.classList.toggle('an', x.dataset.blatt === b));
    const [kopf, alle] = zeilen();
    const s = q('#suche').value.trim().toLowerCase();
    const treffer = alle.filter((z) => !s || z.some((x) => String(x == null ? '' : x).toLowerCase().includes(s)));
    q('#tabelle').innerHTML = treffer.length ? `<table><thead><tr>${kopf.map((k) => `<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${
      treffer.slice(0, 500).map((z) => `<tr>${z.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>${treffer.length > 500 ? `<p class="leise">500 von ${treffer.length} gezeigt. Bitte suchen.</p>` : ''}`
      : `<p>${s ? 'Nichts gefunden.' : blatt === 'ausleihen' ? 'Gerade ist nichts ausgeliehen.' : 'Hier ist noch nichts.'}</p>`;
  }
  async function alsDatei() {
    const { id, privat, daten } = offen;
    const { foto_ids: ids = [], ...rest } = daten;
    const fotos = [];
    for (let i = 0; i < ids.length; i += 4) {
      sagen(`Fotos werden geholt: ${fotos.length} von ${ids.length}`);
      fotos.push(...await Promise.all(ids.slice(i, i + 4).map(async (k) => {
        try { return await auspacken(await (await holen(`v1/lesen/${id}/foto/${k}`)).arrayBuffer(), privat); } catch (e) { return null; }
      })));
    }
    const da = fotos.filter(Boolean);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...rest, fotos: da })], { type: 'application/json' }));
    a.download = `inventar-online-${String(daten.exportiert_am).slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    const fehlt = ids.length - da.length;
    sagen(fehlt ? `Gespeichert, aber ${fehlt} Fotos fehlen noch. Später noch einmal versuchen.` : 'Gespeichert. Am Tablet: Einstellungen → Sicherung → „Wiederherstellen“.', fehlt ? 'schlecht' : 'gut');
  }

  // ---------- Knöpfe ----------
  const tun = (fn) => async (e) => {
    e.preventDefault();
    const knopf = e.submitter || e.target.closest('button');
    if (knopf) knopf.disabled = true;
    sagen('');
    try { await fn(e); } catch (x) { sagen(x.message, 'schlecht'); } finally { if (knopf) knopf.disabled = false; }
  };
  const werte = (f) => Object.fromEntries(new FormData(f));
  q('#einrichten').addEventListener('submit', tun(async (e) => {
    const d = werte(e.target);
    if (d.leitungPasswort === d.tabletPasswort) throw new Error('Leitung und Tablet brauchen verschiedene Passwörter.');
    erst = { ...d, ...(await schluesselErzeugen()) };
    q('#schluessel').textContent = erst.schluessel;
    q('#ende').value = '';
    zeigen('neu');
  }));
  q('#neu').addEventListener('submit', tun(async () => {
    if (norm(q('#ende').value) !== norm(erst.schluessel).slice(-4)) throw new Error('Die letzten 4 Zeichen stimmen nicht. Bitte noch einmal vergleichen.');
    const { schluessel, ...d } = erst; // der Schlüssel selbst verlässt den Browser nicht
    await holen('v1/einrichten', d);
    erst = null;
    q('#schluessel').textContent = '';
    q('#einrichten').reset();
    zeigen('anmelden');
    sagen('Eingerichtet. Jetzt mit dem Zugang der Leitung anmelden.', 'gut');
  }));
  q('#anmelden').addEventListener('submit', tun(async (e) => {
    sitzung = (await (await holen('v1/leitung', werte(e.target))).json()).sitzung;
    e.target.reset();
    await laden();
    zeigen('uebersicht');
    clearInterval(uhr);
    uhr = setInterval(() => { if (sitzung && !q('#uebersicht').hidden && !document.hidden) laden().catch((x) => sagen(x.message, 'schlecht')); }, 30000);
  }));
  q('#geraete').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sperren]');
    if (!b || !confirm('Dieses Gerät sperren? Es kann dann nichts mehr ablegen, bis sich jemand dort neu anmeldet.')) return;
    tun(async () => { await holen(`v1/sperren/${b.dataset.sperren}`, {}); await laden(); sagen('Gerät gesperrt.', 'gut'); })(e);
  });
  q('#oeffnen').addEventListener('submit', tun(oeffnen));
  q('#passwort').addEventListener('submit', tun(async (e) => {
    await holen('v1/passwort', { ...werte(e.target), konto: q('#konto').value });
    e.target.reset();
    sagen('Passwort geändert.', 'gut');
  }));
  q('#abmelden').addEventListener('click', tun(async () => {
    try { await holen('v1/abmelden', {}); } finally { sitzung = ''; stand = null; weg(); zeigen('anmelden'); }
  }));
  document.querySelectorAll('[data-blatt]').forEach((b) => b.addEventListener('click', () => blaettern(b.dataset.blatt)));
  q('#suche').addEventListener('input', () => blaettern(blatt));
  q('#zu').addEventListener('click', () => { weg(); sagen(''); zeigen('uebersicht'); });
  q('#datei').addEventListener('click', tun(alsDatei));
  document.querySelectorAll('[data-zurueck]').forEach((b) => b.addEventListener('click', () => { erst = null; zeigen(b.dataset.zurueck); }));

  /** Vor dem Einrichten: Ist der Ordner mit den Daten wirklich von außen gesperrt? Sonst geht es nicht weiter. */
  async function start() {
    const d = await (await holen('v1')).json();
    if (d.bereit) { zeigen('anmelden'); return; }
    const r = await fetch('daten/EINRICHTUNGSCODE.txt', { cache: 'no-store' });
    if (r.ok) throw new Error('Halt: Der Ordner „daten“ ist von außen lesbar. Bitte prüfen, ob die Datei .htaccess mit hochgeladen wurde, und die Seite neu laden.');
    zeigen('einrichten');
  }
  start().catch((e) => sagen(e.message, 'schlecht'));
})();
