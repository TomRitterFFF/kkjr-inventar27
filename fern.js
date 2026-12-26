'use strict';
/*
 * Modul „Fernverwaltung (Laptop)“ für KKJR Inventar.
 *
 * Laptops im selben WLAN verwalten Boxen, Gegenstände & Co. – die Daten bleiben NUR auf dem Tablet.
 *
 *   Laptop-Browser ──WLAN──▶ Android-App „KKJR Inventar“ (kleiner Server, Port 8080, ab App 1.5.0)
 *                                 │ leitet jede Anfrage über die App-Brücke an die Seite weiter
 *                                 ▼
 *                           Tablet-Seite (dieses Modul, „Gastgeber“): liefert die App an den Laptop aus,
 *                           beantwortet Lese- und Schreibaufträge (Erlaubt-Liste), meldet Änderungen live an alle.
 *
 * Auf dem Tablet wird diese Datei nur geladen, wenn das Modul eingeschaltet ist (siehe „Module“ in index.html).
 * Auf dem Laptop schiebt das Tablet sie VOR das Hauptprogramm (window.KKJR_FERN_CLIENT): dort ersetzt sie den
 * Speicher durch eine Kopie der Tablet-Daten (window.FernSpeicher) – Schreiben geht als Auftrag ans Tablet.
 *
 * Sicherheit: Koppeln nur mit 6-stelligem Code, der am Tablet (Verwaltung, PIN) angezeigt wird (2 Minuten, einmalig);
 * höchstens 4 Geräte; Personen, Unterschriften, PIN und E-Mail-Zugang werden nie übertragen; geschrieben werden
 * nur Boxen, Gegenstände, Mittelgeber, Packlisten, Anleitungen, deren Fotos und die Lager-/Etiketten-Einstellungen.
 * Vor der ersten Änderung je Gerät legt das Tablet eine Sicherung an.
 */
(() => {
  // ---------------- gemeinsame Regeln (Tablet und Laptop) ----------------
  const SPIEGEL = ['euroboxen', 'artikel', 'foerderer', 'pakete', 'anleitungen', 'vorgaenge', 'vorgang_positionen', 'vormerkungen'];
  const SCHREIBBAR = ['euroboxen', 'artikel', 'foerderer', 'pakete', 'anleitungen', 'fotos', 'einstellungen'];
  const EINSTELLUNGEN = ['lager', 'raumplan', 'etiketten', 'anleitung_frei'];
  // Druck-Warteschlange: jeder Auftrag ein eigener Eintrag „druckauftrag:…“ (anlegen/zurückziehen am Laptop, drucken am Tablet)
  const istDruckauftrag = (key) => /^druckauftrag:[a-z0-9-]{4,40}$/.test(String(key));
  const istWunsch = (key) => /^wunsch:[a-z0-9-]{4,40}$/.test(String(key)); // Wünsche aus dem Katalog: am Laptop sehen und abhaken
  const einstellungErlaubt = (key) => EINSTELLUNGEN.includes(key) || istDruckauftrag(key) || istWunsch(key);
  const MAX_GERAETE = 4;
  const fotoErlaubt = (id) => /^(box|artikel):\d+$|^anleitung:\d+:\d+$|^anbild:[a-z0-9]{4,16}$/.test(String(id));
  const schluesselVon = (store, row) => (store === 'einstellungen' ? row.schluessel : row.id);

  /** Personenbezogenes bleibt auf dem Tablet: Namen und freie Texte der Ausleihen/Vormerkungen werden ersetzt */
  function anonym(store, row) {
    if (!row) return row;
    const weg = (v, ersatz) => (v ? ersatz : v);
    if (store === 'vorgaenge') {
      return { ...row, person: weg(row.person, '—'), bemerkung: '', wunsch: weg(row.wunsch, '(Meldung)'),
        zustand_rueckgabe: weg(row.zustand_rueckgabe, '(Meldung)'), unterschrift: undefined };
    }
    if (store === 'vormerkungen') {
      return { ...row, person: weg(row.person, '—'), bemerkung: '', telefon: '', kontakt: '' };
    }
    return row;
  }

  /** stabiler Fingerabdruck eines Datensatzes (Schlüssel sortiert) – zum Erkennen gleichzeitiger Änderungen */
  function fingerabdruck(row) {
    if (row === null || row === undefined) return 'leer';
    const sortiert = (v) => (Array.isArray(v) ? v.map(sortiert)
      : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortiert(v[k])])) : v);
    const t = JSON.stringify(sortiert(row));
    let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return `${h.toString(16)}-${t.length}`;
  }

  const fehler = (status, text, extra = {}) => Object.assign(new Error(text), { status, ...extra });
  /**
   * Wird hier gerade etwas bearbeitet (Fenster offen oder Lager → Einrichten)? Dann darf dieser Stand eine Änderung,
   * die inzwischen von einem anderen Gerät kam, nicht still überschreiben.
   */
  const bearbeitet = () => Boolean(document.querySelector('.modal, .lager-einrichten'));

  if (window.KKJR_FERN_CLIENT === true) klient(); else gastgeber();

  // =====================================================================================================
  // TABLET („Gastgeber“): beantwortet die Anfragen, die der Server der Android-App weiterleitet
  // =====================================================================================================
  function gastgeber() {
    const st = {
      an: false,
      server: null, // { laeuft, ip, port, fehler } – meldet die Android-App
      sitzungen: new Map(), // token -> { name, seit, zuletzt, gesichert }
      code: null, // { code, bis, fehlversuche }
      seq: 0,
      log: [], // [{ seq, aend: [...] }] – die letzten Änderungen für die Laptops
      warten: [], // offene „Gibt's was Neues?“-Anfragen
      protokoll: [], // Änderungen von Laptops (für die Anzeige am Tablet)
      ab: [], // Abmelde-Funktionen
      teile: new Map(), // id -> gesammelte Stücke einer großen Anfrage
      fremd: new Set(), // "store|key", die ein Laptop geändert hat, während am Tablet ein Fenster offen war
      vomLaptop: false,
    };

    /** Speichern am Tablet ablehnen, wenn das offene Fenster einen inzwischen vom Laptop geänderten Datensatz überschreiben würde */
    function tabletPruefen(ops) {
      if (st.vomLaptop) return;
      if (!bearbeitet()) { st.fremd.clear(); return; }
      if (ops.some((o) => st.fremd.has(`${o.store}|${o.put ? schluesselVon(o.store, o.put) : o.del}`))) {
        throw fehler(409, 'Das wurde inzwischen am Laptop geändert – bitte das Fenster (bzw. Lager → Einrichten) schließen, neu öffnen und erneut speichern.');
      }
    }
    const LOG_MAX = 400;
    const WARTEN_MS = 20000;
    const SITZUNG_MS = 60 * 60 * 1000; // 1 Stunde ohne Kontakt -> Gerät gilt als getrennt

    const appKann = () => typeof AppNachrichten !== 'undefined' && AppNachrichten.kann('fern');
    const testBruecke = () => { try { return localStorage.getItem('kkjr-fern-testbruecke') || ''; } catch (e) { return ''; } };
    const melden = () => window.dispatchEvent(new CustomEvent('kkjr-module'));

    // ---------- Weiterleitung zur App (bzw. zur Test-Brücke am PC) ----------
    function antwortSenden(id, res) {
      const b = res.b || '';
      if (st.testLaeuft) {
        fetch(`${testBruecke()}/antwort`, { method: 'POST', body: JSON.stringify({ typ: 'fern-antwort', id, ...res, b }) }).catch(() => {});
        return;
      }
      const STUECK = 90000; // eine Nachricht an die App darf nicht beliebig groß sein
      const von = Math.max(1, Math.ceil(b.length / STUECK));
      for (let i = 0; i < von; i++) {
        AppNachrichten.senden(JSON.stringify({ typ: 'fern-antwort', id, s: res.s, t: res.t, b64: Boolean(res.b64), teil: i, von, b: b.slice(i * STUECK, (i + 1) * STUECK) }));
      }
    }

    function nachrichtVonApp(text) {
      let o;
      try { o = JSON.parse(text); } catch (e) { return; }
      if (o.typ === 'fern-status') {
        st.server = { laeuft: Boolean(o.laeuft), ip: o.ip || '', port: o.port || 8080, fehler: o.fehler || '' };
        melden();
        return;
      }
      if (o.typ !== 'fern-anfrage') return;
      // große Anfragen (z. B. Fotos) kommen in Stücken
      if (o.von > 1) {
        const t = st.teile.get(o.id) || [];
        t[o.teil] = o.b || '';
        st.teile.set(o.id, t);
        if (t.filter((x) => x !== undefined).length < o.von) return;
        st.teile.delete(o.id);
        o.b = t.join('');
      }
      bearbeiten(o).then((res) => antwortSenden(o.id, res));
    }

    async function testSchleife() {
      while (st.testLaeuft) {
        try {
          const r = await fetch(`${testBruecke()}/abholen`, { cache: 'no-store' });
          if (r.status === 200) {
            const o = await r.json();
            bearbeiten(o).then((res) => antwortSenden(o.id, res));
          }
        } catch (e) { await new Promise((ok) => setTimeout(ok, 1500)); }
      }
    }

    // ---------- Anfragen ----------
    const json = (s, daten) => ({ s, t: 'application/json; charset=utf-8', b: JSON.stringify(daten) });
    const DATEIEN = { 'fern.js': 'text/javascript', 'einrichtung.js': 'text/javascript', 'themen.js': 'text/javascript', 'icon.svg': 'image/svg+xml', 'icon-192.png': 'image/png', 'icon-512.png': 'image/png',
      'manifest.webmanifest': 'application/manifest+json', 'niimbluelib.min.js': 'text/javascript', 'farbtabellen.js': 'text/javascript', 'qrcode.js': 'text/javascript', 'raumplan.js': 'text/javascript' };

    async function bearbeiten(o) {
      try {
        const url = new URL(o.p || '/', 'http://tablet');
        const pfad = url.pathname;
        if (o.m === 'GET' && (pfad === '/' || pfad === '/index.html')) return await seiteAusliefern();
        const datei = pfad.slice(1);
        if (o.m === 'GET' && DATEIEN[datei]) return await dateiAusliefern(datei);
        if (!pfad.startsWith('/api/')) return { s: 404, t: 'text/plain; charset=utf-8', b: 'Nicht gefunden' };
        const kopf = Object.fromEntries(Object.entries(o.h || {}).map(([k, v]) => [k.toLowerCase(), v]));
        const body = o.b ? JSON.parse(o.b) : {};
        const route = `${o.m} ${pfad}`;
        if (route === 'GET /api/info') return json(200, { app: 'KKJR Inventar', version: APP_VERSION, koppeln: Boolean(codeGueltig()) });
        if (route === 'POST /api/koppeln') return json(200, koppeln(body));
        // alles Weitere nur mit gültiger Sitzung und gleicher App-Version
        const s = st.sitzungen.get(kopf['x-fern-token'] || '');
        if (!s) return json(401, { fehler: 'Nicht (mehr) gekoppelt – bitte neu verbinden.' });
        if (kopf['x-fern-version'] && kopf['x-fern-version'] !== APP_VERSION) {
          return json(409, { fehler: `Das Tablet hat jetzt Version ${APP_VERSION} – bitte die Seite am Laptop neu laden.`, neuLaden: true });
        }
        s.zuletzt = Date.now();
        if (route === 'GET /api/stand') return json(200, { ...stand(), ids: idsFuer() });
        if (route === 'GET /api/ids') return json(200, { ids: idsFuer([url.searchParams.get('store')]) });
        if (route === 'GET /api/ereignisse') return json(200, await ereignisse(Number(url.searchParams.get('seit')) || 0));
        if (route === 'GET /api/foto') return json(200, { id: url.searchParams.get('id'), data: fotoErlaubt(url.searchParams.get('id')) ? Speicher.foto(url.searchParams.get('id')) : null });
        if (route === 'POST /api/schreiben') return json(200, await schreiben(s, body));
        if (route === 'POST /api/trennen') { trennen(kopf['x-fern-token']); return json(200, { ok: true }); }
        return json(404, { fehler: 'Unbekannte Anfrage.' });
      } catch (e) {
        return json(e.status || 500, { fehler: e.message || String(e), konflikt: Boolean(e.konflikt) });
      }
    }

    /** Die App selbst an den Laptop: gleiche Version wie das Tablet, Modul vorweg im Laptop-Modus */
    async function seiteAusliefern() {
      const r = await fetch('./', { cache: 'force-cache' });
      let html = await r.text();
      const vorweg = `<script>window.KKJR_FERN_CLIENT = true;</script><script src="fern.js?v=${encodeURIComponent(APP_VERSION)}"></script>`;
      html = html.replace(/<head>/i, `<head>${vorweg}`).replace(/<link rel="manifest"[^>]*>/i, '');
      return { s: 200, t: 'text/html; charset=utf-8', b: html };
    }

    async function dateiAusliefern(datei) {
      const r = await fetch(datei, { cache: 'force-cache' });
      if (!r.ok) return { s: 404, t: 'text/plain', b: '' };
      const typ = DATEIEN[datei];
      if (typ.startsWith('image/png')) {
        const bytes = new Uint8Array(await r.arrayBuffer());
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return { s: 200, t: typ, b64: true, b: btoa(bin) };
      }
      return { s: 200, t: `${typ}; charset=utf-8`, b: await r.text() };
    }

    // ---------- Koppeln ----------
    const codeGueltig = () => (st.code && st.code.bis > Date.now() ? st.code : null);
    function neuerCode() {
      const z = new Uint32Array(1);
      crypto.getRandomValues(z);
      st.code = { code: String(z[0] % 1000000).padStart(6, '0'), bis: Date.now() + 2 * 60 * 1000, fehlversuche: 0 };
      return st.code;
    }
    function koppeln(body) {
      const c = codeGueltig();
      if (!c) throw fehler(403, 'Kein Code aktiv – am Tablet „Laptop koppeln“ tippen.');
      if (String(body.code || '').trim() !== c.code) {
        c.fehlversuche++;
        if (c.fehlversuche >= 5) st.code = null; // zu viele Fehlversuche: Code verfällt
        throw fehler(403, 'Code stimmt nicht.');
      }
      aufraeumen();
      if (st.sitzungen.size >= MAX_GERAETE) throw fehler(429, `Es sind schon ${MAX_GERAETE} Geräte verbunden – am Tablet eins trennen.`);
      st.code = null; // einmalig
      const t = new Uint8Array(24);
      crypto.getRandomValues(t);
      const token = [...t].map((x) => x.toString(16).padStart(2, '0')).join('');
      const name = String(body.name || 'Laptop').trim().slice(0, 30) || 'Laptop';
      st.sitzungen.set(token, { name, seit: Date.now(), zuletzt: Date.now(), gesichert: false });
      Modal.closeAll();
      toast(`🖥️ „${name}“ ist jetzt verbunden.`, 'ok', 5000);
      anzeigen();
      return { token, version: APP_VERSION, name };
    }
    function trennen(token) {
      const s = st.sitzungen.get(token);
      if (!s) return;
      st.sitzungen.delete(token);
      toast(`🖥️ „${s.name}“ getrennt.`, 'info', 4000);
      anzeigen();
    }
    function aufraeumen() {
      for (const [t, s] of st.sitzungen) if (Date.now() - s.zuletzt > SITZUNG_MS) st.sitzungen.delete(t);
    }

    // ---------- Lesen ----------
    function stand() {
      const daten = {};
      for (const s of SPIEGEL) daten[s] = Speicher.alle(s).map((r) => anonym(s, r));
      const einstellungen = {};
      for (const k of EINSTELLUNGEN) einstellungen[k] = Speicher.einstellung(k);
      for (const r of Speicher.alle('einstellungen')) if (istDruckauftrag(r.schluessel) || istWunsch(r.schluessel)) einstellungen[r.schluessel] = r.wert;
      // nur zum Lesen: welche Module auch am Laptop laufen (geschrieben wird „module“ von dort nie)
      einstellungen.thema = THEMA.id;
      einstellungen.module = JSON.stringify({ raumplan: Module.aktiv('raumplan') });
      const fotos = Speicher.alleFotos().map((f) => f.id).filter(fotoErlaubt);
      return { version: APP_VERSION, seq: st.seq, daten, einstellungen, fotos };
    }

    /**
     * Nummern für neue Einträge: Jedes Gerät bekommt einen eigenen Block (das Tablet vergibt diese nicht mehr).
     * So bekommen zwei Geräte, die im selben Moment etwas anlegen, nie dieselbe Nummer.
     */
    const NEUE_IDS = ['euroboxen', 'artikel', 'foerderer', 'pakete', 'anleitungen'];
    function idsFuer(stores = NEUE_IDS) {
      const ids = {};
      for (const s of stores) if (NEUE_IDS.includes(s) && Speicher.idsReservieren) ids[s] = Speicher.idsReservieren(s, 25);
      return ids;
    }

    /** „Gibt's was Neues seit …?“ – antwortet sofort oder spätestens nach 20 s (leer) */
    function ereignisse(seit) {
      const neu = () => {
        if (seit > st.seq || (st.log.length && seit < st.log[0].seq - 1)) return { seq: st.seq, neu: true }; // zu alt: alles neu holen
        const aend = st.log.filter((x) => x.seq > seit);
        if (aend.some((x) => x.neu)) return { seq: st.seq, neu: true };
        return aend.length ? { seq: st.seq, aend: aend.flatMap((x) => x.aend) } : null;
      };
      const sofort = neu();
      if (sofort) return Promise.resolve(sofort);
      return new Promise((ok) => {
        const w = { ok, timer: null, neu };
        w.timer = setTimeout(() => { st.warten = st.warten.filter((x) => x !== w); ok({ seq: st.seq, aend: [] }); }, WARTEN_MS);
        st.warten.push(w);
      });
    }

    /** jede gespeicherte Änderung (vom Tablet selbst oder von einem Laptop) für die Laptops merken */
    function geschrieben(ev) {
      const ops = ev.detail || [];
      const aend = [];
      let alles = false;
      for (const o of ops) {
        if (o.clear) { alles = true; continue; }
        const key = o.put ? schluesselVon(o.store, o.put) : o.del;
        if (SPIEGEL.includes(o.store)) aend.push({ store: o.store, key, row: o.put ? anonym(o.store, o.put) : null });
        else if (o.store === 'fotos' && fotoErlaubt(key)) aend.push({ store: 'fotos', key, row: o.put ? { id: key } : null }); // Foto selbst holt der Laptop bei Bedarf
        else if (o.store === 'einstellungen' && einstellungErlaubt(key)) aend.push({ store: 'einstellungen', key, row: o.put || null });
      }
      if (!aend.length && !alles) return;
      st.seq++;
      st.log.push({ seq: st.seq, aend, neu: alles });
      if (st.log.length > LOG_MAX) st.log.splice(0, st.log.length - LOG_MAX);
      const w = st.warten.splice(0);
      for (const x of w) { clearTimeout(x.timer); x.ok(x.neu() || { seq: st.seq, aend: [] }); }
    }

    // ---------- Schreiben (nur Erlaubtes, nie über eine fremde Änderung hinweg) ----------
    function pruefen(ops, basis) {
      if (!Array.isArray(ops) || !ops.length || ops.length > 2000) throw fehler(400, 'Ungültiger Auftrag.');
      for (const o of ops) {
        if (!o || !SCHREIBBAR.includes(o.store)) throw fehler(403, `„${o && o.store}“ darf am Laptop nicht geändert werden.`);
        if (o.clear || (!o.put && o.del === undefined)) throw fehler(403, 'Löschen ganzer Bereiche ist am Laptop nicht erlaubt.');
        const key = o.put ? schluesselVon(o.store, o.put) : o.del;
        if (o.store === 'einstellungen' && !(EINSTELLUNGEN.includes(key) && o.put) && !istDruckauftrag(key) && !istWunsch(key)) throw fehler(403, 'Diese Einstellung geht nur am Tablet.');
        if (o.store === 'einstellungen' && o.put && istDruckauftrag(key) && String(o.put.wert || '').length > 200000) throw fehler(413, 'Druckauftrag zu groß.');
        if (o.store === 'fotos' && !fotoErlaubt(key)) throw fehler(403, 'Nur Fotos von Boxen, Gegenständen und Anleitungen.');
        if (!['einstellungen', 'fotos'].includes(o.store) && !Number.isInteger(key)) throw fehler(400, 'Ungültige Nummer.');
        // Barcodes doppelt? (zwei Geräte haben im selben Moment denselben neuen Barcode gespeichert)
        if (['artikel', 'euroboxen', 'pakete'].includes(o.store) && o.put && o.put.barcode) {
          const n = (s) => String(s || '').trim().toUpperCase();
          const c = n(o.put.barcode);
          const anderer = ['euroboxen', 'artikel', 'pakete'].some((s2) => Speicher.alle(s2).some((x) => {
            if (n(x.barcode) !== c || (s2 === o.store && x.id === key)) return false;
            const imAuftrag = ops.find((p) => p.put && p.store === s2 && p.put.id === x.id); // bekommt im selben Auftrag einen anderen
            return !imAuftrag || n(imAuftrag.put.barcode) === c;
          }));
          if (anderer) throw fehler(409, `Barcode „${o.put.barcode}“ wurde gerade auf einem anderen Gerät vergeben – bitte noch einmal speichern (es gibt dann einen neuen).`, { konflikt: true });
        }
        const jetzt = o.store === 'einstellungen'
          ? (Speicher.einstellung(key) === null ? null : { schluessel: key, wert: Speicher.einstellung(key) })
          : o.store === 'fotos' ? (Speicher.foto(key) ? { id: key, data: Speicher.foto(key) } : null)
            : Speicher.get(o.store, key);
        const erwartet = basis ? basis[`${o.store}|${key}`] : undefined;
        if (erwartet !== undefined && erwartet !== fingerabdruck(jetzt && o.store !== 'fotos' ? anonym(o.store, jetzt) : jetzt)) {
          throw fehler(409, 'Das wurde inzwischen auf einem anderen Gerät geändert – bitte noch einmal öffnen und erneut speichern.', { konflikt: true });
        }
      }
    }

    function schreiben(s, body) {
      return Speicher.exklusiv(async () => {
        pruefen(body.ops, body.basis);
        // Was vom Laptop kommt, wird am Tablet angezeigt: nichts davon darf dort als Programm laufen
        body.ops = body.ops.map((o) => (o.put ? { ...o, put: Inventar.fremdSauber(o.store, o.put) } : o));
        if (body.ops.some((o) => o.put === null)) throw fehler(400, 'Das Foto hat ein unbekanntes Format.');
        if (!s.gesichert) { // vor der ersten Änderung je Gerät: Sicherung wie vor Updates
          await Speicher.sicherungAnlegen(`vor Fernverwaltung („${s.name}“)`);
          s.gesichert = true;
        }
        st.vomLaptop = true;
        try { await Speicher.schreiben(body.ops); } finally { st.vomLaptop = false; }
        // ist am Tablet gerade ein Fenster offen, darf es diese Datensätze nicht mehr still überschreiben
        if (bearbeitet()) body.ops.forEach((o) => st.fremd.add(`${o.store}|${o.put ? schluesselVon(o.store, o.put) : o.del}`));
        protokollieren(s.name, body.ops);
        window.dispatchEvent(new CustomEvent('kkjr-fern-aenderung')); // Tablet-Verwaltung neu zeichnen
        // neuer Druckauftrag vom Laptop: am Tablet sofort sichtbar machen
        const auftrag = body.ops.find((o) => o.store === 'einstellungen' && o.put && istDruckauftrag(o.put.schluessel));
        if (auftrag) {
          let n = 0;
          try { n = JSON.parse(auftrag.put.wert).eintraege.reduce((t, e) => t + (e.anzahl || 1), 0); } catch (e) { /* egal */ }
          if (autoAn()) setTimeout(autoDrucken, 300); // sofort drucken (Einstellungen → Etikettendrucker)
          else toast(`🏷️ ${n || ''} Etikett${n === 1 ? '' : 'en'} von „${s.name}“ – Verwaltung → Etiketten → „Jetzt drucken“`, 'info', 8000);
        }
        return { ok: true, seq: st.seq };
      });
    }

    function protokollieren(geraet, ops) {
      const NAMEN = { euroboxen: 'Box', artikel: 'Gegenstand', foerderer: 'Mittelgeber', pakete: 'Packliste', anleitungen: 'Anleitung', fotos: 'Foto', einstellungen: 'Einstellung/Druckauftrag' };
      const teile = ops.slice(0, 3).map((o) => `${NAMEN[o.store] || o.store}${o.put && o.put.name ? ` „${o.put.name}“` : ''} ${o.put ? 'gespeichert' : 'gelöscht'}`);
      st.protokoll.unshift({ zeit: new Date(), geraet, text: teile.join(', ') + (ops.length > 3 ? ` (+${ops.length - 3})` : '') });
      st.protokoll.length = Math.min(st.protokoll.length, 50);
    }

    // ---------- Etiketten-Aufträge vom Laptop automatisch drucken (Einstellungen → Etikettendrucker) ----------
    let autoLaeuft = false;
    let letzterHinweis = 0;
    const autoAn = () => typeof Niimbot !== 'undefined' && Niimbot.einstellungen().autoFern === true;
    const hinweis = (text) => { if (Date.now() - letzterHinweis > 5 * 60 * 1000) { letzterHinweis = Date.now(); toast(text, 'err', 9000); } };

    async function autoDrucken() {
      if (!st.an || autoLaeuft || !autoAn() || typeof Etiketten === 'undefined' || !Etiketten.direktDrucken) return;
      if (!Inventar.druckauftraege().length) return;
      autoLaeuft = true;
      try {
        if (!Niimbot.status().verbunden) {
          // bekannten Drucker ohne Antippen wieder verbinden; geht das nicht, wartet der Auftrag
          try { await Niimbot.verbinden(); } catch (e) {
            hinweis('🏷️ Automatisch drucken: Etikettendrucker nicht verbunden – am Tablet einmal „Drucker verbinden“ tippen. Die Aufträge warten unter „Etiketten“.');
            return;
          }
        }
        // immer den ältesten wartenden Auftrag nehmen – auch die, die während des Druckens noch dazukommen
        const erledigt = new Set();
        for (let a = Inventar.druckauftraege()[0]; a && !erledigt.has(a.schluessel); a = Inventar.druckauftraege().find((x) => !erledigt.has(x.schluessel))) {
          erledigt.add(a.schluessel);
          if (Niimbot.status().druckt) break;
          try {
            const n = await Etiketten.direktDrucken(a.eintraege, a.format);
            await Inventar.druckauftraegeErledigt([a.schluessel]);
            toast(`🏷️ ${n} Etikett${n === 1 ? '' : 'en'} von „${a.von}“ automatisch gedruckt`, 'ok', 5000);
          } catch (e) {
            hinweis(`🏷️ Automatisch drucken angehalten: ${e.message} Der Auftrag wartet unter „Etiketten“.`);
            break;
          }
        }
      } finally {
        autoLaeuft = false;
        window.dispatchEvent(new CustomEvent('kkjr-fern-aenderung'));
      }
    }

    // ---------- Anzeige am Tablet ----------
    function anzeigen() {
      let p = document.getElementById('fern-pille');
      const n = st.sitzungen.size;
      if (!st.an || !n) { if (p) p.remove(); melden(); return; }
      if (!p) {
        p = document.createElement('div');
        p.id = 'fern-pille';
        p.setAttribute('role', 'status');
        document.body.appendChild(p);
      }
      p.textContent = `🖥️ ${n === 1 ? `„${[...st.sitzungen.values()][0].name}“ verbunden` : `${n} Geräte verbunden`}`;
      melden();
    }

    /** Fenster „Laptop koppeln“: Adresse + Code (läuft nach 2 Minuten ab) */
    function koppelnFenster() {
      if (!st.server || !st.server.laeuft) return toast('Der Server in der App läuft noch nicht – Modul aus- und wieder einschalten.', 'err', 6000);
      const c = neuerCode();
      const adresse = `http://${st.server.ip || '?'}:${st.server.port}`;
      const m = Modal.open({
        title: 'Laptop oder Handy koppeln',
        body: `<div class="fern-koppeln">
          <ol>
            <li>Laptop oder Handy ins <b>selbe WLAN</b> wie das Tablet.</li>
            <li>Dort im Browser öffnen:<div class="fern-adresse">${esc(adresse)}</div></li>
            <li>Diesen Code dort eingeben:<div class="fern-code">${c.code.slice(0, 3)} ${c.code.slice(3)}</div></li>
          </ol>
          <p class="meta" data-fern-rest>Gültig noch 2:00 Minuten · einmalig</p></div>`,
        footer: '<button class="btn primary" data-action="modal-close">Fertig</button>',
      });
      const uhr = setInterval(() => {
        const rest = Math.max(0, Math.round((c.bis - Date.now()) / 1000));
        const el = m.querySelector('[data-fern-rest]');
        if (!el || !m.isConnected) { clearInterval(uhr); return; }
        el.textContent = st.code === c ? `Gültig noch ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')} Minuten · einmalig` : 'Code verbraucht bzw. abgelaufen.';
        if (!rest) clearInterval(uhr);
      }, 1000);
    }

    function geraeteHtml() {
      const zeilen = [...st.sitzungen.entries()].map(([t, s]) => `
        <div class="fern-geraet"><span>🖥️ <b>${esc(s.name)}</b> <small class="meta">seit ${new Date(s.seit).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</small></span>
          <button type="button" class="btn small ghost" data-fern-aktion="trennen" data-token="${t}">Trennen</button></div>`).join('');
      const prot = st.protokoll.slice(0, 4).map((x) => `<li><small class="meta">${x.zeit.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} · ${esc(x.geraet)}:</small> ${esc(x.text)}</li>`).join('');
      return `<div class="fern-host">
        ${zeilen || '<small class="meta">Noch kein Gerät verbunden.</small>'}
        ${prot ? `<ul class="fern-prot">${prot}</ul>` : ''}
        <button type="button" class="btn small secondary" data-fern-aktion="koppeln" ${st.server && st.server.laeuft ? '' : 'disabled'}>🖥️ Laptop oder Handy koppeln</button></div>`;
    }

    function klick(e) {
      const b = e.target.closest('[data-fern-aktion]');
      if (!b) return;
      if (b.dataset.fernAktion === 'koppeln') koppelnFenster();
      if (b.dataset.fernAktion === 'trennen') trennen(b.dataset.token);
    }

    const STIL = `
      #fern-pille { position: fixed; right: 10px; bottom: 8px; z-index: 9000; padding: 3px 10px; border-radius: 99px;
        background: #131200; color: #fff; font-size: .78rem; font-weight: 700; box-shadow: 0 2px 8px rgba(0,0,0,.2); pointer-events: none; }
      .fern-host { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; align-items: flex-start; }
      .fern-geraet { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; }
      .fern-prot { margin: 0; padding-left: 18px; font-size: .85rem; }
      .fern-koppeln ol { padding-left: 22px; line-height: 1.5; }
      .fern-koppeln li { margin-bottom: 12px; }
      .fern-adresse { font: 700 1.5rem/1.3 ui-monospace, Consolas, monospace; margin-top: 4px; }
      .fern-code { font: 800 2.6rem/1.2 ui-monospace, Consolas, monospace; letter-spacing: .12em; margin-top: 4px; }`;

    // ---------- an / aus ----------
    function start() {
      st.an = true;
      if (!document.getElementById('fern-stil')) {
        const s = document.createElement('style');
        s.id = 'fern-stil';
        s.textContent = STIL;
        document.head.appendChild(s);
      }
      document.addEventListener('kkjr-geschrieben', geschrieben);
      document.addEventListener('click', klick);
      if (Speicher.vorSchreiben) st.ab.push(Speicher.vorSchreiben(tabletPruefen));
      // automatisch drucken: beim Einschalten des Hakens und sobald der Drucker (wieder) verbunden ist
      const auto = () => setTimeout(autoDrucken, 300);
      window.addEventListener('kkjr-druck-auto', auto);
      st.ab.push(() => window.removeEventListener('kkjr-druck-auto', auto));
      if (typeof Niimbot !== 'undefined') {
        let warVerbunden = Niimbot.status().verbunden;
        st.ab.push(Niimbot.beobachten((s) => { if (s.verbunden && !warVerbunden) auto(); warVerbunden = s.verbunden; }));
      }
      auto(); // was beim Start schon wartet
      st.ab.push(() => document.removeEventListener('kkjr-geschrieben', geschrieben));
      st.ab.push(() => document.removeEventListener('click', klick));
      if (testBruecke()) { // nur am PC zum Ausprobieren (werkzeuge\fern-testbruecke.js statt der Android-App)
        st.testLaeuft = true;
        st.server = { laeuft: true, ip: 'localhost', port: 8080, fehler: '' };
        // die Test-Brücke kennt die WLAN-Adresse des PCs (wie die App die des Tablets)
        fetch(`${testBruecke()}/info`).then((r) => r.json()).then((i) => {
          if (i.ips && i.ips[0]) { st.server = { ...st.server, ip: i.ips[0], port: i.port || 8080 }; melden(); }
        }).catch(() => {});
        testSchleife();
      } else if (typeof AppNachrichten !== 'undefined') {
        st.ab.push(AppNachrichten.hoeren(nachrichtVonApp));
        if (appKann()) AppNachrichten.senden(JSON.stringify({ typ: 'fern', an: true }));
      }
      const t = setInterval(() => { aufraeumen(); anzeigen(); }, 60000);
      const t2 = setInterval(() => { if (!bearbeitet()) st.fremd.clear(); }, 500); // Fenster zu = wieder aktuell
      st.ab.push(() => clearInterval(t), () => clearInterval(t2));
      anzeigen();
    }

    function stop() {
      st.an = false;
      st.testLaeuft = false;
      if (appKann()) AppNachrichten.senden(JSON.stringify({ typ: 'fern', an: false }));
      st.ab.splice(0).forEach((f) => { try { f(); } catch (e) { /* egal */ } });
      st.sitzungen.clear();
      st.code = null;
      st.server = null;
      st.warten.splice(0).forEach((x) => { clearTimeout(x.timer); x.ok({ seq: st.seq, aend: [] }); });
      anzeigen();
    }

    function status() {
      if (!st.an) return { ok: false, text: 'aus' };
      if (!st.server) {
        return { ok: false, text: !AppNachrichten.inApp() ? 'eingeschaltet – funktioniert nur in der Android-App auf dem Tablet'
          : appKann() ? 'eingeschaltet – Server startet …' : 'eingeschaltet – braucht die Android-App ab Version 1.5.0' };
      }
      if (!st.server.laeuft) return { ok: false, text: `Server läuft nicht${st.server.fehler ? `: ${st.server.fehler}` : ''}` };
      return { ok: true, text: `bereit unter http://${st.server.ip}:${st.server.port}`, html: geraeteHtml() };
    }

    Module.registrieren('fern', { start, stop, status, _test: { bearbeiten, st } });
  }

  // =====================================================================================================
  // LAPTOP: Kopie der Tablet-Daten als „Speicher“; Schreiben = Auftrag ans Tablet
  // =====================================================================================================
  function klient() {
    const TOKEN = 'kkjr-fern-token';
    const NAME = 'kkjr-fern-name';
    const cache = { einstellungen: new Map(), fotos: new Map() };
    SPIEGEL.forEach((s) => { cache[s] = new Map(); });
    const naechsteId = {};
    const fotoIds = new Set();
    const fotoLaedt = new Set();
    const fremd = new Set(); // "store|key", die anderswo geändert wurden, während hier ein Fenster offen war
    const idPool = {}; // store -> vom Tablet für dieses Gerät freigehaltene Nummern
    const idLaedt = new Set();
    const k = { token: null, name: '', seq: 0, verbunden: false, letzterFehler: '' };
    let kette = Promise.resolve();
    try { k.token = sessionStorage.getItem(TOKEN); k.name = localStorage.getItem(NAME) || ''; } catch (e) { /* egal */ }

    const geaendert = (() => { let t = null; return () => { clearTimeout(t); t = setTimeout(() => window.dispatchEvent(new CustomEvent('kkjr-fern-aenderung')), 80); }; })();

    async function api(methode, pfad, daten) {
      let r;
      try {
        r = await fetch(pfad, {
          method: methode,
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'x-fern-token': k.token || '', 'x-fern-version': typeof APP_VERSION === 'string' ? APP_VERSION : '' },
          body: daten === undefined ? undefined : JSON.stringify(daten),
        });
      } catch (e) {
        verbindung(false, 'Keine Verbindung zum Tablet.');
        throw fehler(0, 'Keine Verbindung zum Tablet – nichts gespeichert. Ist das Tablet an und im selben WLAN?');
      }
      let o = {};
      try { o = await r.json(); } catch (e) { /* leer */ }
      if (r.status === 401) { k.token = null; try { sessionStorage.removeItem(TOKEN); } catch (e) { /* egal */ } }
      if (r.status === 409 && o.neuLaden) { setTimeout(() => location.reload(), 2500); }
      if (!r.ok) throw fehler(r.status, o.fehler || `Fehler ${r.status}`, { konflikt: Boolean(o.konflikt) });
      return o;
    }

    function verbindung(ok, text = '') {
      if (k.verbunden === ok && k.letzterFehler === text) return;
      k.verbunden = ok;
      k.letzterFehler = text;
      document.body.classList.toggle('fern-getrennt', !ok);
      const b = document.getElementById('fern-banner');
      if (b) b.textContent = ok ? '' : `⚠️ ${text} Änderungen sind gerade nicht möglich – es wird weiter versucht …`;
      if (!ok || document.getElementById('main')) geaendert();
    }

    function zeileSetzen(store, key, row) {
      if (store === 'fotos') {
        if (row) { fotoIds.add(key); cache.fotos.delete(key); } else { fotoIds.delete(key); cache.fotos.delete(key); }
        return;
      }
      if (!cache[store]) return;
      if (row) cache[store].set(key, row); else cache[store].delete(key);
      if (store !== 'einstellungen') naechsteId[store] = Math.max(naechsteId[store] || 1, Number(key) + 1 || 1);
    }

    async function standLaden() {
      const s = await api('GET', '/api/stand');
      for (const st of SPIEGEL) {
        cache[st].clear();
        for (const r of s.daten[st] || []) cache[st].set(r.id, r);
        naechsteId[st] = Math.max(0, ...cache[st].keys()) + 1;
      }
      cache.einstellungen.clear();
      for (const [key, wert] of Object.entries(s.einstellungen || {})) if (wert !== null) cache.einstellungen.set(key, { schluessel: key, wert });
      fotoIds.clear();
      (s.fotos || []).forEach((id) => fotoIds.add(id));
      cache.fotos.clear();
      for (const [st, liste] of Object.entries(s.ids || {})) idPool[st] = [...liste];
      k.seq = s.seq;
      verbindung(true);
    }

    /** Nummern-Vorrat auffüllen, bevor er leer ist (das Tablet hält sie für dieses Gerät frei) */
    function idNachfuellen(store) {
      if (idLaedt.has(store) || !k.token) return;
      idLaedt.add(store);
      api('GET', `/api/ids?store=${encodeURIComponent(store)}`).then((r) => {
        if (r.ids && r.ids[store]) idPool[store] = [...(idPool[store] || []), ...r.ids[store]];
      }).catch(() => {}).finally(() => idLaedt.delete(store));
    }

    /** dauernd beim Tablet nachfragen, was sich geändert hat (antwortet spätestens nach 20 s) */
    async function horchen() {
      let pause = 1000;
      for (;;) {
        if (!k.token) return;
        try {
          const e = await api('GET', `/api/ereignisse?seit=${k.seq}`);
          verbindung(true);
          pause = 1000;
          if (e.neu) { await standLaden(); geaendert(); continue; }
          if (e.aend && e.aend.length) {
            // Ist hier gerade ein Fenster offen (z. B. „Gegenstand bearbeiten“), merken, was anderswo geändert wurde:
            // Speichern dieses Fensters würde die fremde Änderung sonst still überschreiben
            const fenster = Boolean(bearbeitet());
            for (const a of e.aend) {
              const vorher = a.store === 'fotos' ? null : a.store === 'einstellungen' ? cache.einstellungen.get(a.key) : cache[a.store] && cache[a.store].get(a.key);
              if (fenster && a.store !== 'fotos' && fingerabdruck(vorher || null) !== fingerabdruck(a.row || null)) fremd.add(`${a.store}|${a.key}`);
              zeileSetzen(a.store, a.key, a.row);
            }
            geaendert();
          }
          k.seq = Math.max(k.seq, e.seq || 0);
        } catch (err) {
          if (err.status === 401) { verbindung(false, 'Die Kopplung wurde am Tablet beendet.'); setTimeout(() => location.reload(), 3000); return; }
          verbindung(false, 'Keine Verbindung zum Tablet.');
          await new Promise((ok) => setTimeout(ok, pause));
          pause = Math.min(pause * 2, 15000);
        }
      }
    }

    /** Bildschirm „Mit dem Tablet verbinden“ (Code eingeben) */
    function koppelnBildschirm() {
      return new Promise((fertig) => {
        const el = document.createElement('div');
        el.className = 'fern-start';
        el.innerHTML = `<form class="fern-karte" autocomplete="off">
            <h1>🖥️ Mit dem Tablet verbinden</h1>
            <p>Am Tablet: <b>Verwaltung → Einstellungen → Testen &amp; Fehlersuche → Fernverwaltung → „Laptop oder Handy koppeln“</b>.
              Den angezeigten Code hier eingeben.</p>
            <label>Code vom Tablet<input name="code" inputmode="numeric" maxlength="7" placeholder="123 456" required></label>
            <label>Name dieses Geräts<input name="name" maxlength="30" placeholder="z. B. Laptop Büro, Handy Lisa" value="${String(k.name).replace(/"/g, '&quot;')}" required></label>
            <p class="fern-meldung" role="alert"></p>
            <button type="submit">Verbinden</button>
          </form>`;
        document.body.appendChild(el);
        const form = el.querySelector('form');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const knopf = form.querySelector('button');
          const meldung = form.querySelector('.fern-meldung');
          knopf.disabled = true;
          meldung.textContent = '';
          try {
            const name = form.name.value.trim() || 'Laptop';
            const r = await api('POST', '/api/koppeln', { code: form.code.value.replace(/\D/g, ''), name });
            k.token = r.token;
            k.name = r.name;
            try { sessionStorage.setItem(TOKEN, r.token); localStorage.setItem(NAME, name); } catch (x) { /* egal */ }
            el.remove();
            fertig();
          } catch (x) {
            meldung.textContent = x.message;
            knopf.disabled = false;
          }
        });
      });
    }

    const STIL = `
      .fern-start { position: fixed; inset: 0; z-index: 9500; display: flex; align-items: center; justify-content: center; background: #eef2f6; padding: 16px; }
      .fern-karte { background: #fff; border-radius: 20px; padding: 28px; max-width: 520px; width: 100%; box-shadow: 0 20px 50px rgba(0,0,0,.15);
        display: flex; flex-direction: column; gap: 14px; font-family: system-ui, sans-serif; }
      .fern-karte h1 { margin: 0; font-size: 1.5rem; }
      .fern-karte label { display: flex; flex-direction: column; gap: 6px; font-weight: 650; color: #445; }
      .fern-karte input { font-size: 1.3rem; padding: 10px 12px; border: 2px solid #ccd3dd; border-radius: 12px; }
      .fern-karte input[name="code"] { font: 800 1.8rem ui-monospace, Consolas, monospace; letter-spacing: .15em; }
      .fern-karte button { min-height: 52px; border: 0; border-radius: 14px; background: #131200; color: #fff; font-size: 1.1rem; font-weight: 700; cursor: pointer; }
      .fern-karte button:disabled { opacity: .5; }
      .fern-meldung { color: #c62828; font-weight: 600; margin: 0; min-height: 1.2em; }
      #fern-banner:empty { display: none; }
      #fern-banner { position: fixed; left: 50%; top: 10px; transform: translateX(-50%); z-index: 9600; background: #c62828; color: #fff;
        padding: 8px 16px; border-radius: 12px; font-weight: 700; box-shadow: 0 6px 20px rgba(0,0,0,.25); }
      .fern-schirm { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; min-height: 60vh; text-align: center; }
      .fern-schirm h1 { margin: 0; }
      .fern-schirm .btn-reihe { display: flex; gap: 12px; }
      .fern-marke { display: inline-flex; align-items: center; gap: 6px; }
      .fern-punkt { width: 9px; height: 9px; border-radius: 50%; background: #2ecc71; box-shadow: 0 0 0 3px rgba(46,204,113,.25); }
      body.fern-getrennt .fern-punkt { background: #e74c3c; box-shadow: 0 0 0 3px rgba(231,76,60,.25); }`;

    window.FernSpeicher = {
      async init() {
        const s = document.createElement('style');
        s.textContent = STIL;
        document.head.appendChild(s);
        const banner = document.createElement('div');
        banner.id = 'fern-banner';
        banner.setAttribute('role', 'alert');
        document.body.appendChild(banner);
        document.title = `${THEMA.app} – Fernverwaltung`;
        for (;;) {
          if (!k.token) await koppelnBildschirm();
          try {
            await standLaden();
            break;
          } catch (e) {
            if (e.status !== 401) {
              banner.textContent = `⚠️ ${e.message}`;
              await new Promise((ok) => setTimeout(ok, 3000));
            }
          }
        }
        banner.textContent = '';
        document.addEventListener('click', (e) => {
          if (!e.target.closest('[data-fern-aktion="trennen-selbst"]')) return;
          api('POST', '/api/trennen', {}).catch(() => {}).finally(() => {
            try { sessionStorage.removeItem(TOKEN); } catch (x) { /* egal */ }
            location.reload();
          });
        });
        setInterval(() => { if (!bearbeitet()) fremd.clear(); }, 500); // Fenster zu = wieder aktueller Stand
        horchen();
      },
      /** Bildschirm hinter der Verwaltung (statt Ausleihe/Rückgabe) */
      startHtml() {
        const e = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        return `<div class="fern-schirm">
          <h1>🖥️ Fernverwaltung</h1>
          <p>${k.verbunden ? `Verbunden mit dem Tablet · dieses Gerät: <b>${e(k.name)}</b>` : 'Keine Verbindung zum Tablet.'}</p>
          <div class="btn-reihe">
            <button class="btn primary" data-action="admin">Verwaltung öffnen</button>
            <button class="btn ghost" data-fern-aktion="trennen-selbst">Trennen</button>
          </div></div>`;
      },
      /** Name dieses Geräts (z. B. für Druckaufträge ans Tablet) */
      geraet: () => k.name || 'Laptop',
      alle: (store) => [...(cache[store] || new Map()).values()],
      get: (store, id) => (cache[store] ? cache[store].get(id) || null : null),
      istDemo: () => false,
      neueId(store) {
        const pool = idPool[store];
        if (pool && pool.length) {
          const id = pool.shift();
          if (pool.length < 8) idNachfuellen(store);
          return id;
        }
        // Vorrat leer (sollte kaum vorkommen): wie bisher – das Tablet meldet notfalls „inzwischen geändert“
        idNachfuellen(store);
        naechsteId[store] = naechsteId[store] || 1;
        return naechsteId[store]++;
      },
      einstellung: (key) => (cache.einstellungen.get(key) || {}).wert ?? null,
      setEinstellung(key, wert) {
        // nur Lager und Etiketten gehören dem Tablet; alles andere (Ansichts-Vorlieben) bleibt auf diesem Laptop
        if (!EINSTELLUNGEN.includes(key)) { cache.einstellungen.set(key, { schluessel: key, wert }); return Promise.resolve(); }
        return this.schreiben([{ store: 'einstellungen', put: { schluessel: key, wert } }]);
      },
      foto(id) {
        if (cache.fotos.has(id)) return cache.fotos.get(id);
        if (fotoIds.has(id) && !fotoLaedt.has(id) && k.token) {
          fotoLaedt.add(id);
          api('GET', `/api/foto?id=${encodeURIComponent(id)}`).then((r) => { cache.fotos.set(id, r.data || null); geaendert(); })
            .catch(() => {}).finally(() => fotoLaedt.delete(id));
        }
        return null;
      },
      fotoSetzen(id, data) { return this.schreiben([data ? { store: 'fotos', put: { id, data } } : { store: 'fotos', del: id }]); },
      alleFotos: () => [...cache.fotos.entries()].filter(([, d]) => d).map(([id, data]) => ({ id, data })),
      exklusiv(fn) { const p = kette.then(() => fn()); kette = p.catch(() => {}); return p; },
      vorSchreiben: () => () => {},
      /** Schreiben = Auftrag ans Tablet; mitgeschickt wird, wie der Datensatz hier vorher aussah (gleichzeitige Änderungen erkennen) */
      async schreiben(ops) {
        if (!ops.length) return;
        if (!k.verbunden) throw fehler(0, 'Keine Verbindung zum Tablet – nichts gespeichert.');
        if (!bearbeitet()) fremd.clear(); // kein Fenster offen: nichts kann veraltet sein
        else if (ops.some((o) => fremd.has(`${o.store}|${o.put ? schluesselVon(o.store, o.put) : o.del}`))) {
          throw fehler(409, 'Das wurde inzwischen auf einem anderen Gerät geändert – bitte das Fenster (bzw. Lager → Einrichten) schließen, neu öffnen und erneut speichern.', { konflikt: true });
        }
        const basis = {};
        for (const o of ops) {
          const key = o.put ? schluesselVon(o.store, o.put) : o.del;
          const vorher = o.store === 'fotos' ? (fotoIds.has(key) ? undefined : null) // Fotos: nur „gab es noch nicht“ prüfen
            : o.store === 'einstellungen' ? (cache.einstellungen.get(key) || null) : (cache[o.store] ? cache[o.store].get(key) || null : null);
          if (vorher !== undefined) basis[`${o.store}|${key}`] = fingerabdruck(vorher);
        }
        await api('POST', '/api/schreiben', { ops, basis });
        for (const o of ops) {
          const key = o.put ? schluesselVon(o.store, o.put) : o.del;
          if (o.store === 'fotos') { if (o.put) { fotoIds.add(key); cache.fotos.set(key, o.put.data); } else { fotoIds.delete(key); cache.fotos.delete(key); } } else zeileSetzen(o.store, key, o.put ? anonym(o.store, o.put) : null);
        }
      },
      dump() { throw fehler(0, 'Sicherungen gibt es nur am Tablet.'); },
      ersetzen() { return Promise.reject(fehler(0, 'Wiederherstellen geht nur am Tablet.')); },
      taeglicherSnapshot: () => Promise.resolve(),
      snapshotsListe: () => Promise.resolve([]),
      snapshotLaden: () => Promise.resolve(null),
      speicherInfo: () => Promise.resolve({ persistent: null, belegt: null, verfuegbar: null }),
      nurLesen: () => (k.verbunden ? null : 'Keine Verbindung zum Tablet.'),
      sicherungenListe: () => Promise.resolve([]),
      sicherungLaden: () => Promise.resolve(null),
      sicherungAnlegen: () => Promise.resolve(),
      sicherungWiederherstellen() { return Promise.reject(fehler(0, 'Wiederherstellen geht nur am Tablet.')); },
      ruhig: () => kette,
    };
  }
})();
