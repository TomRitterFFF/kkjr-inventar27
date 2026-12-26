/*
 * Selbsttest – läuft im Browser (Edge ohne Fenster) gegen die echte App.
 * Wird von selbsttest.ps1 vor jedem Schritt neu geladen; jeder Schritt liefert einen kurzen Text oder wirft einen Fehler.
 * JavaScript-Fehler der App (auch console.error) lassen den Schritt ebenfalls scheitern.
 */
(() => {
  if (!window.__fehlerHook) {
    window.__fehlerHook = true;
    window.__fehler = [];
    window.addEventListener('error', (e) => window.__fehler.push(`Fehler: ${e.message}`));
    window.addEventListener('unhandledrejection', (e) => window.__fehler.push(`Promise: ${e.reason && e.reason.message ? e.reason.message : e.reason}`));
    const alt = console.error;
    console.error = (...a) => { window.__fehler.push(`console.error: ${a.map((x) => (x && x.message) || String(x)).join(' ')}`); alt(...a); };
  }
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const toast = () => [...document.querySelectorAll('[class*=toast]')].map((e) => e.textContent).pop() || '';
  const pruef = (bed, text) => { if (!bed) throw new Error(text); };
  const klick = (el, was) => { pruef(el, `Nicht gefunden: ${was || el}`); el.click(); };
  const $1 = (sel) => document.querySelector(sel);
  const knopf = (re) => [...document.querySelectorAll('[data-action]')].find((b) => re.test(b.textContent));
  const artikel = (re) => Speicher.alle('artikel').find((a) => re.test(a.name));
  const box = (re) => Speicher.alle('euroboxen').find((b) => re.test(b.name));
  const LEGACY = ['euroboxen', 'artikel', 'vorgaenge', 'vorgang_positionen', 'foerderer', 'vormerkungen', 'pakete', 'inventuren'];
  const dbOeffnen = (name, v, up) => new Promise((res, rej) => { const r = indexedDB.open(name, v); if (up) r.onupgradeneeded = () => up(r.result); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  async function adminAuf() {
    if (Admin.isOpen()) return;
    Admin.open();
    await w(300);
    const tippen = async (pin) => {
      for (const d of pin) { klick([...document.querySelectorAll('.pin-modal button')].find((b) => b.textContent.trim() === d), `PIN-Taste ${d}`); await w(60); }
      await w(500);
    };
    // Neue Datenbank: Start-PIN 1234 öffnet nichts, sondern verlangt eine eigene PIN (zweimal)
    if (Inventar.pinIstStandard()) {
      await tippen('1234');
      pruef(!Admin.isOpen() && /Eigene PIN/.test(document.body.textContent), 'Start-PIN öffnet die Verwaltung ohne eigene PIN');
      await tippen('1234');
      pruef(!Admin.isOpen() && Inventar.pinIstStandard(), 'Start-PIN lässt sich als eigene PIN nehmen');
      await tippen('2468');
      await tippen('2468');
    } else await tippen('2468');
    pruef(Admin.isOpen(), 'Verwaltung ließ sich nicht öffnen');
  }
  async function adminZu() { if (Admin.isOpen()) { klick($1('.adm-sperren'), 'Sperren'); await w(300); } }
  async function tab(id) { klick($1(`.adm-link[data-tab="${id}"]`), `Menüpunkt ${id}`); await w(350); }
  async function kioskStart() { await adminZu(); Modal.closeAll(); App.nachHause(); await w(300); }

  window.__T = {
    /** auf einer leeren Seite: Datenbank wie bei einer alten App-Version (Struktur 4) anlegen */
    async altdatenAnlegen() {
      for (const d of await indexedDB.databases()) await new Promise((r) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = () => r(); });
      const db = await dbOeffnen('kkjr-inventar', 4, (d) => {
        d.createObjectStore('einstellungen', { keyPath: 'schluessel' });
        for (const s of LEGACY) d.createObjectStore(s, { keyPath: 'id' });
        d.createObjectStore('snapshots', { keyPath: 'datum' });
        d.createObjectStore('fotos', { keyPath: 'id' });
      });
      const tx = db.transaction(['euroboxen', 'artikel', 'fotos'], 'readwrite');
      for (let i = 1; i <= 30; i++) tx.objectStore('euroboxen').put({ id: i, barcode: `BOX-${String(i).padStart(4, '0')}`, name: `Altbestand Kiste ${i}`, platz: null });
      for (let i = 1; i <= 80; i++) tx.objectStore('artikel').put({ id: i, barcode: `ART-${String(i).padStart(4, '0')}`, name: `Altbestand Teil ${i}`, gesamtzahl: 2, eurobox_id: (i % 30) + 1, status: 'verfuegbar' });
      tx.objectStore('fotos').put({ id: 'box:1', data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' });
      await new Promise((r) => { tx.oncomplete = r; });
      db.close();
      return 'alte Datenbank (Struktur 4) mit 30 Boxen, 80 Teilen und 1 Foto angelegt';
    },

    /** nach dem Start der neuen Version: Sicherung angelegt, alles noch da, kein Schreibschutz */
    async upgradePruefen() {
      await w(300);
      pruef(!$1('.start-fehler'), `App hat nicht gestartet: ${($1('.start-fehler-grund') || {}).textContent}`);
      pruef(!Speicher.nurLesen(), `Schreibschutz aktiv: ${Speicher.nurLesen()}`);
      pruef(Speicher.alle('euroboxen').length === 30 && Speicher.alle('artikel').length === 80 && Speicher.foto('box:1'), 'Nach dem Umbau fehlen Daten');
      const s = await Speicher.sicherungenListe();
      pruef(s.length && s[0].boxen === 30 && s[0].artikel === 80 && s[0].fotos === 1, 'Keine vollständige Update-Sicherung');
      return `Umbau ok, alle Daten da, Sicherung „${s[0].grund}“`;
    },

    /** frisch starten: alle Daten löschen (auf leerer Seite aufrufen) */
    async allesLoeschen() {
      for (const d of await indexedDB.databases()) await new Promise((r) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = () => r(); });
      try { localStorage.clear(); } catch (e) { /* egal */ }
      return 'Testdaten gelöscht';
    },

    async beispieldaten() {
      await w(300);
      await Inventar.beispieldaten();
      const kleb = artikel(/Klebestift/);
      await Inventar.artikelSpeichern(kleb.id, { ...kleb, verbrauch: 'ja', mindestbestand: 10 });
      const tech = box(/Technik/);
      await Inventar.pruefungSpeichern('box', tech.id, { bezeichnung: 'Elektroprüfung', art: 'pruefung', faellig: Inventar.plusTage(Inventar.heute(), -2), intervall_monate: 12, sperren: true });
      pruef(Inventar.alleArtikel().some((a) => a.pruef_gesperrt), 'Überfällige Prüfung sperrt nicht');
      return `${Speicher.alle('euroboxen').length} Boxen, ${Speicher.alle('artikel').length} Gegenstände, Verbrauch + Prüftermin eingerichtet`;
    },

    /** Android-App-Update: was wird angeboten? Nur Neueres; alte App lädt per Chrome, ab 1.6.0 lädt die App selbst */
    async appUpdate() {
      const neu = { version: '1.6.0', code: 7, datei: 'KKJR-Inventar-1.6.0.apk' };
      pruef(appUpdateStand(null, { code: 0 }, true) === null, 'Ohne Angabe in version.json wird ein Update angeboten');
      pruef(appUpdateStand(neu, { code: 7 }, true) === null, 'Gleiche App-Version wird als Update angeboten');
      pruef(appUpdateStand({ ...neu, code: 6 }, { code: 7 }, true) === null, 'Ältere App wird als Update angeboten');
      const alt = appUpdateStand(neu, { code: 0 }, true);
      pruef(alt && !alt.selbst && !alt.unbekannt, 'App ohne Versionsmeldung: Download über Chrome fehlt');
      const eigen = appUpdateStand({ ...neu, code: 8 }, { code: 7 }, true);
      pruef(eigen && eigen.selbst, 'App ab 1.6.0 soll selbst laden');
      pruef(appUpdateStand(neu, { code: 0 }, false).unbekannt, 'Im Browser: als unbekannt kennzeichnen');
      return 'nur Neueres · alte App über Chrome · ab 1.6.0 selbst';
    },

    /** Ausleihe am Kiosk: Box scannen, Name, abhaken, bestätigen, am Tablet unterschreiben */
    async ausleihe() {
      await kioskStart();
      klick(knopf(/ausleihen/i), 'Kachel „Etwas ausleihen“');
      await w(300);
      const b = box(/Bastelbox/);
      Scanner.handler(b.barcode);
      await w(300);
      pruef(/Bastelbox/.test(toast()), `Scan der Box: ${toast()}`);
      klick($1('[data-action="zur-kasse"]'), 'Weiter');
      await w(300);
      // Name und Gruppe in zwei Feldern; nur Gruppe reicht nicht
      const g = $1('#f-gruppe');
      pruef(g, 'Feld „Gruppe / Verein“ fehlt');
      g.value = 'Testgruppe';
      g.dispatchEvent(new Event('input', { bubbles: true }));
      klick($1('[data-action="zum-pruefen"]'), 'Weiter: Prüfen');
      await w(300);
      pruef($1('#f-name'), 'Ohne Namen ging es trotzdem weiter');
      const p = $1('#f-name');
      p.value = 'Selbsttest';
      p.dispatchEvent(new Event('input', { bubbles: true }));
      klick($1('[data-action="bis-chip"]'), 'Rückgabetag wählen');
      await w(200);
      klick($1('[data-action="zum-pruefen"]'), 'Weiter: Prüfen');
      await w(300);
      for (const k of document.querySelectorAll('[data-action="abhaken"]')) { k.click(); await w(80); }
      klick($1('[data-action="ausleihe-bestaetigen"]'), 'Ausleihe abschließen');
      await w(900);
      const c = $1('#us-canvas');
      pruef(c, 'Unterschriftsfeld fehlt');
      const r = c.getBoundingClientRect();
      const ev = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: r.left + x * r.width, clientY: r.top + y * r.height, pointerId: 1, pointerType: 'touch' }));
      ev('pointerdown', 0.1, 0.6);
      for (let i = 1; i <= 25; i++) ev('pointermove', 0.1 + i * 0.03, 0.6 - Math.sin(i / 3) * 0.2);
      ev('pointerup', 0.85, 0.6);
      klick($1('[data-action="us-speichern"]'), 'Unterschreiben');
      await w(700);
      const v = Speicher.alle('vorgaenge').filter((x) => x.typ === 'ausleihe').pop();
      pruef(v && v.person === 'Selbsttest – Testgruppe', `Ausleihe nicht (richtig) gespeichert: ${v && v.person}`);
      pruef(v.unterschrift && Inventar.unterschrift(v.id), 'Unterschrift nicht gespeichert');
      pruef(Vertrag.html(Inventar.vorgangDetail(v.id)).includes('v-bild'), 'Unterschrift fehlt im Leihvertrag');
      // Abschluss: Beleg mit Rückgabetag + QR-Kalendertermin (ohne Namen)
      pruef(v.rueckgabe_geplant, 'Rückgabetag nicht gespeichert');
      await w(800);
      const qr = $1('#beleg-qr');
      pruef(qr && qr.querySelector('svg'), 'Beleg ohne QR-Code');
      const termin = qr.dataset.inhalt;
      pruef(termin.includes(`DTSTART;VALUE=DATE:${v.rueckgabe_geplant.replace(/-/g, '')}`) && !termin.includes('Selbsttest'), `QR-Termin falsch: ${termin}`);
      pruef(/Zurück bis/.test($1('.beleg').textContent), 'Beleg ohne Rückgabetag');
      return `Ausleihe #${v.id} (${Inventar.vorgangDetail(v.id).positionen.length} Positionen) gespeichert und unterschrieben, Beleg mit QR-Termin`;
    },

    /** Katalog: alle Gegenstände sichtbar, Karte öffnet, „Ausleihen“ legt den Gegenstand in die Auswahl */
    async katalog() {
      await kioskStart();
      // großes, echtes Foto (1600×1200): darf nicht aus seinem Kasten in den Text ragen
      const mitFoto = Inventar.alleArtikel().find((x) => x.status !== 'ausgemustert');
      const c = document.createElement('canvas'); c.width = 1600; c.height = 1200;
      const g2 = c.getContext('2d'); g2.fillStyle = '#3a6b35'; g2.fillRect(0, 0, 1600, 1200);
      await Inventar.fotoSetzen('artikel', mitFoto.id, c.toDataURL('image/jpeg', 0.6));
      klick($1('[data-action="katalog-oeffnen"]'), 'Knopf „Katalog“');
      await w(400);
      // Seiten statt Scrollen: Kachel ggf. über "Nächste Seite" suchen; dabei alle Kacheln zählen
      // nur ‹ / › vorhanden: zur Seite 0 = so lange „Vorherige Seite“, bis es nicht mehr geht
      const seiteZu = async () => {
        for (let i = 0; i < 30; i++) {
          const b = $1('.kat-seiten [aria-label="Vorherige Seite"]');
          if (!b || b.disabled) return;
          b.click(); await w(250);
        }
      };
      const kachelFinden = async (id) => {
        await seiteZu(0);
        for (let i = 0; i < 30; i++) {
          const k = $1(`.kat-kachel[data-id="${id}"]`);
          if (k) return k;
          const weiter = $1('.kat-seiten [aria-label="Nächste Seite"]');
          if (!weiter || weiter.disabled) return null;
          weiter.click(); await w(250);
        }
        return null;
      };
      const r0 = $1('.katalog-raster');
      pruef(r0.scrollHeight <= r0.clientHeight + 1, `Katalog muss gescrollt werden (${r0.scrollHeight} > ${r0.clientHeight})`);
      let gezaehlt = 0;
      await seiteZu(0);
      for (let i = 0; i < 30; i++) {
        gezaehlt += document.querySelectorAll('.kat-kachel').length;
        const weiter = $1('.kat-seiten [aria-label="Nächste Seite"]');
        if (!weiter || weiter.disabled) break;
        weiter.click(); await w(250);
      }
      const kachel = await kachelFinden(mitFoto.id);
      const bild = kachel && kachel.querySelector('.kat-bild img');
      pruef(bild, 'Foto fehlt im Katalog');
      await (bild.decode ? bild.decode().catch(() => {}) : w(200));
      const rb = bild.getBoundingClientRect();
      const rk = kachel.querySelector('.kat-bild').getBoundingClientRect();
      pruef(rb.height <= rk.height + 1 && rb.bottom <= kachel.querySelector('.kat-text').getBoundingClientRect().top + 1,
        `Foto ragt in den Text (${Math.round(rb.height)} px statt ${Math.round(rk.height)} px)`);
      const anzahl = Inventar.alleArtikel().filter((a) => a.status !== 'ausgemustert').length;
      pruef(gezaehlt === anzahl, `Katalog zeigt auf allen Seiten ${gezaehlt} statt ${anzahl} Gegenstände`);
      pruef(!/Mittelgeber|anmerkung/i.test($1('.katalog-raster').innerText), 'Katalog zeigt interne Angaben');
      const a = Inventar.alleArtikel().find((x) => x.status === 'verfuegbar' && !x.pruef_gesperrt && x.verfuegbar > 0);
      klick(await kachelFinden(a.id), a.name);
      await w(300);
      pruef($1('.kat-detail'), 'Detailkarte öffnet nicht');
      klick($1('[data-action="kat-ausleihen"]'), 'Ausleihen');
      await w(400);
      pruef(document.body.classList.contains('mode-ausleihe') && /1 Stück|1 gewählt/.test($1('.rueck-korb').innerText), 'Ausleihen aus dem Katalog legt nichts in die Auswahl');
      // Anleitung an der Box: Gegenstand darin zeigt „Anleitung“, lässt sich ansehen und hat „Drucken“
      await kioskStart();
      const mitBox = Inventar.alleArtikel().find((x) => x.eurobox_id && x.status !== 'ausgemustert');
      const anl = await Inventar.anleitungSpeichern(null, { titel: 'Selbsttest-Anleitung', text: '1. Erster Schritt\n! Achtung', zu: [{ typ: 'box', id: mitBox.eurobox_id }] }, []);
      klick($1('[data-action="katalog-oeffnen"]'), 'Knopf „Katalog“');
      await w(400);
      klick(await kachelFinden(mitBox.id), mitBox.name);
      await w(300);
      klick($1('.modal [data-action="kat-anleitung"]'), 'Knopf Anleitung in der Detailkarte');
      await w(300);
      const anlFenster = [...document.querySelectorAll('.modal')].pop();
      pruef(/Selbsttest-Anleitung/.test(anlFenster.innerText) && anlFenster.querySelector('.an-schritte')
        && anlFenster.querySelector('[data-action="anl-druck"]'), 'Anleitung im Katalog wird nicht angezeigt oder „Drucken“ fehlt');
      await Inventar.anleitungLoeschen(anl.id || Inventar.anleitungenListe().find((x) => x.titel === 'Selbsttest-Anleitung').id);
      // Stufe 3: Schritt für Schritt, Abhaken, Rückmeldung ohne Namen
      const seiten = anleitungSeiten('# Packliste\n- Gestell\n# Aufbauen\n1. Eins\n[Bild:abcd1234]\n! Vorsicht\n2. Zwei\n[Verkabelung]\n1. A -> B: XLR\n[/Verkabelung]\n# Schluss\n[ ] Alles da?\n[ ] Sauber?');
      pruef(seiten.length === 4 && /Packliste/.test(seiten[0]) && /# Aufbauen\n1\. Eins\n\[Bild:abcd1234\]\n! Vorsicht/.test(seiten[1]) && /Verkabelung/.test(seiten[2]) && /Alles da\?\n\[ \] Sauber/.test(seiten[3]), `Seiten falsch: ${JSON.stringify(seiten)}`);
      pruef(anleitungChecks('1. Los\n[ ] Alles da?\n- [x] Sauber?').join('|') === 'Alles da?|Sauber?', 'Punkte zum Abhaken falsch');
      Modal.closeAll();
      const anl2 = await Inventar.anleitungSpeichern(null, { titel: 'Stufe-3-Test', text: '1. Eins\n2. Zwei\n[ ] Alles da?', zu: [{ typ: 'box', id: mitBox.eurobox_id }] });
      klick(await kachelFinden(mitBox.id), mitBox.name);
      await w(300);
      klick([...document.querySelectorAll('.modal [data-action="kat-anleitung"]')].find((b) => /Stufe-3/.test(b.textContent)), 'Anleitung');
      await w(300);
      klick([...document.querySelectorAll('.modal')].pop().querySelector('[data-action="anl-schritte"]'), 'Schritt für Schritt');
      await w(300);
      const sf = $1('.anl-schritt-modal');
      pruef(sf && /Seite 1 von 3/.test(sf.textContent) && sf.querySelector('[data-sch="-1"]').hidden, 'Schritt für Schritt startet falsch');
      klick(sf.querySelector('[data-sch="1"]'), 'Weiter'); await w(100);
      klick(sf.querySelector('[data-sch="1"]'), 'Weiter'); await w(100);
      klick(sf.querySelector('.an-check li'), 'Abhaken'); await w(100);
      pruef(sf.querySelector('.an-check li.an-haken') && /Fertig/.test(sf.querySelector('[data-sch="1"]').textContent), 'Abhaken oder „Fertig“ fehlt');
      klick(sf.querySelector('[data-sch="-1"]'), 'Zurück'); await w(100);
      klick(sf.querySelector('[data-sch="1"]'), 'Wieder vor'); await w(100);
      pruef(sf.querySelector('.an-check li.an-haken'), 'Haken geht beim Blättern verloren');
      klick(sf.querySelector('[data-action="anl-fehler"]'), 'Hier stimmt was nicht'); await w(300);
      klick($1('[data-an-fehler-los]'), 'Abschicken'); await w(300);
      pruef(/Danke fürs Melden/.test(($1('.fenster-fertig') || {}).textContent || ''), 'Abschluss nach „Was stimmt nicht?“ fehlt');
      const rm = Inventar.wuensche().find((x) => x.art === 'anleitung');
      pruef(rm && rm.anleitung === anl2.id && /Stufe-3-Test/.test(rm.text) && Inventar.statistik().offene_wuensche >= 1, 'Rückmeldung zur Anleitung fehlt');
      await Inventar.wunschLoeschen(rm.schluessel);
      Modal.closeAll();
      await Inventar.anleitungLoeschen(anl2.id);
      await kioskStart();
      return `${anzahl} Gegenstände auf Seiten ohne Scrollen, Karte, „Ausleihen“ und Anleitung ok`;
    },

    /** Einpacken: bei 2 Stück reicht EIN Scan nicht – erst der zweite hakt ab */
    async einpacken() {
      await kioskStart();
      const a = Inventar.alleArtikel().find((x) => !x.eurobox_id && !x.verbrauch && x.barcode && x.status === 'verfuegbar' && x.verfuegbar >= 2);
      pruef(a, 'Kein Gegenstand ohne Box mit Barcode und mindestens 2 Stück für den Test');
      klick(knopf(/ausleihen/i), 'Kachel „Etwas ausleihen“');
      await w(300);
      klick($1('[data-action="aus-kategorie"][data-kat="gegenstaende"]'), 'Einzelne Gegenstände');
      await w(200);
      for (let i = 0; i < 2; i++) { klick($1(`[data-action="art-kachel"][data-id="${a.id}"]`), a.name); await w(150); }
      klick($1('[data-action="zur-kasse"]'), 'Weiter');
      await w(300);
      const p = $1('#f-name');
      p.value = 'Selbsttest Einpacken';
      p.dispatchEvent(new Event('input', { bubbles: true }));
      klick($1('[data-action="zum-pruefen"]'), 'Weiter: Prüfen');
      await w(300);
      const zeile = () => $1(`.haken-zeile[data-key="artikel:${a.id}"]`);
      pruef(zeile() && /2×/.test(zeile().textContent), 'Zeile „2×“ fehlt beim Einpacken');
      Scanner.handler(a.barcode);
      await w(300);
      pruef(zeile().classList.contains('teilweise') && !zeile().classList.contains('ok'), 'Ein Scan hat schon beide Stück abgehakt');
      Scanner.handler(a.barcode);
      await w(300);
      pruef(zeile().classList.contains('ok'), 'Nach dem zweiten Scan nicht abgehakt');
      await kioskStart();
      return `${a.name}: 1. Scan „1 von 2“, 2. Scan abgehakt`;
    },

    /** Tippen in Suchfeldern: das Feld bleibt dasselbe (sonst schließt Android die Bildschirmtastatur) */
    async tastatur() {
      await kioskStart();
      const tippen = async (el, text) => {
        for (const z of text) { el.value += z; el.dispatchEvent(new Event('input', { bubbles: true })); await w(60); }
      };
      klick(knopf(/ausleihen/i), 'Kachel „Etwas ausleihen“');
      await w(300);
      const aus = $1('#aus-suche');
      aus.focus();
      await tippen(aus, 'ba');
      pruef($1('#aus-suche') === aus && document.activeElement === aus, 'Ausleihe: Suchfeld wurde beim Tippen ersetzt');
      pruef(aus.value === 'ba' && document.querySelectorAll('.rk-kachel').length > 0, 'Ausleihe: Suche zeigt nichts an');
      await tippen(aus, 'x');
      pruef(aus.value === 'bax', 'Ausleihe: Tastendruck doppelt oder verloren (Zuhörer mehrfach?)');
      aus.value = ''; aus.dispatchEvent(new Event('input', { bubbles: true })); aus.blur();
      await adminAuf();
      await tab('gegenstaende');
      const s = $1('[data-suche="gegenstaende"]');
      s.focus();
      await tippen(s, 'ba');
      await w(300);
      pruef($1('[data-suche="gegenstaende"]') === s && document.activeElement === s, 'Verwaltung: Suchfeld wurde beim Tippen ersetzt');
      s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); s.blur();
      await w(300);
      pruef(typeof TastaturLog.liste === 'function', 'Tastatur-Protokoll fehlt');
      // Assistent "Neuer Gegenstand": kein Textfeld darf sich von selbst aktivieren (sonst springt die Tastatur auf)
      const textfeld = () => { const a = document.activeElement; return a && a.id !== 'scanner' && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !['checkbox', 'radio'].includes(a.type); };
      klick($1('[data-action="a-art-neu"]'), 'Neuer Gegenstand');
      await w(500);
      pruef(!textfeld(), `Assistent aktiviert von selbst ein Textfeld: ${document.activeElement && document.activeElement.id}`);
      for (let i = 0; i < 3 && $1('.modal [data-w="weiter"]'); i++) {
        const name = $1('.modal .w-inhalt input[type="text"]');
        if (name && !name.value) { name.value = 'Selbsttest Tastatur'; name.dispatchEvent(new Event('input', { bubbles: true })); }
        klick($1('.modal [data-w="weiter"]'), 'Weiter'); await w(400);
        pruef(!textfeld(), `Assistent (Schritt ${i + 2}) aktiviert von selbst ein Textfeld: ${document.activeElement && document.activeElement.id}`);
      }
      Modal.closeAll();
      // Tastatur legt sich ÜBER die App (sichtbare Höhe 470 px): das aktive Feld muss sichtbar und nicht zugedeckt sein
      await kioskStart();
      klick(knopf(/ausleihen/i), 'Kachel „Etwas ausleihen“');
      await w(300);
      Scanner.handler(box(/Bastelbox/).barcode);
      await w(300);
      klick($1('[data-action="zur-kasse"]'), 'Weiter');
      await w(300);
      const bem = [...document.querySelectorAll('button')].find((b) => /Bemerkung hinzufügen/.test(b.textContent));
      if (bem) { bem.click(); await w(250); }
      const vv = window.visualViewport;
      for (const id of ['f-name', 'f-gruppe', 'f-bemerkung']) {
        const f = $1(`#${id}`);
        if (!f) continue;
        Object.defineProperty(vv, 'height', { configurable: true, get: () => 470 });
        f.focus({ preventScroll: true });
        vv.dispatchEvent(new Event('resize'));
        await w(500);
        const r = f.getBoundingClientRect();
        const oben = document.elementFromPoint(r.left + 20, Math.min(r.top + r.height / 2, 468));
        const ok = r.top >= 0 && r.bottom <= 471 && oben && (oben === f || f.contains(oben));
        f.blur();
        delete vv.height;
        vv.dispatchEvent(new Event('resize'));
        await w(250);
        pruef(ok, `Bei offener Tastatur ist #${id} nicht zu sehen (${Math.round(r.top)}–${Math.round(r.bottom)} px)`);
      }
      await kioskStart();
      return 'Suchfelder bleiben beim Tippen erhalten, Eingabefeld bleibt über der Tastatur sichtbar, Protokoll läuft';
    },

    /** Rückgabe: 2 Klebestifte verbraucht, ein Schaden gemeldet */
    async rueckgabe() {
      await kioskStart();
      const kleb = artikel(/Klebestift/);
      const vorher = kleb.gesamtzahl;
      const b = box(/Bastelbox/);
      Scanner.handler(b.barcode);
      await w(500);
      pruef($1('.vb-zeile') && !$1('.vb-zeile .stepper'), 'Schritt 1: Verbrauchsmaterial soll ohne Zähler mitkommen');
      klick($1('[data-action="r-pruefen"]'), 'Weiter: Prüfen & einräumen');
      await w(500);
      const vz = $1('.verbrauch-row');
      pruef(vz, 'Verbrauchsmaterial wird bei der Rückgabe nicht angezeigt');
      vz.querySelector('[data-delta="-1"]').click(); await w(150);
      $1('.verbrauch-row [data-delta="-1"]').click(); await w(150);
      klick($1('[data-action="st-problem"]'), 'Etwas fehlt oder ist kaputt');
      await w(200);
      const cb = $1('#st-kaputt'); cb.checked = true; cb.dispatchEvent(new Event('change'));
      const tx = $1('#st-text'); tx.value = 'Schere stumpf'; tx.dispatchEvent(new Event('input'));
      klick($1('[data-action="st-weiter"]'), 'Gemeldet – weiter');
      await w(400);
      pruef(!$1('#r-fertig'), 'Bestätigungs-Haken „alles zurückgeräumt“ ist noch da');
      const abschluss = $1('[data-action="rueckgabe-bestaetigen"]');
      pruef(abschluss && !abschluss.disabled, '„Rückgabe abschließen“ ist ohne Haken gesperrt');
      klick(abschluss, 'Rückgabe abschließen');
      await w(900);
      pruef(!Inventar.offeneAusleihen().some((v) => v.person === 'Selbsttest – Testgruppe'), 'Ausleihe ist nach der Rückgabe noch offen');
      pruef(Speicher.get('artikel', kleb.id).gesamtzahl === vorher - 2, 'Verbrauch wurde nicht vom Bestand abgezogen');
      pruef(Inventar.einkaufsliste().some((a) => a.id === kleb.id), 'Klebestift fehlt auf der Einkaufsliste');
      pruef(Inventar.historie('box', b.id).some((h) => h.typ === 'schaden' && /Schere/.test(h.text)), 'Schaden fehlt in der Historie');
      return `Rückgabe ok · Klebestifte ${vorher} → ${vorher - 2} · Schaden in der Historie`;
    },

    /** Viele Graffiti-Dosen: Kacheln beim Ausleihen nie plattgedrückt; bei der Rückgabe nur leere scannen, die Box ist egal */
    async dosen() {
      await kioskStart();
      const farbe = (code, hex) => ({ marke: 'montana', linie: 'Montana GOLD 400ml', code, name: `Test ${code}`, hex });
      const b1 = await Inventar.boxSpeichern(null, { name: 'Selbsttest-Dosenbox 1', barcode: 'TEST-DOSENBOX-1' });
      const b2 = await Inventar.boxSpeichern(null, { name: 'Selbsttest-Dosenbox 2', barcode: 'TEST-DOSENBOX-2' });
      const neu = (name, box, code, n, bc) => Inventar.artikelSpeichern(null, { name, gesamtzahl: n, eurobox_id: box ? box.id : null, barcode: bc || '', verbrauch: 'ja', art: 'spray', farbe: farbe(code, '#d02020') });
      const rot = await neu('Selbsttest Rot', b1, 'ST1', 2, 'TEST-DOSE-ROT');
      const rot2 = await neu('Selbsttest Rot (2. Box)', b2, 'ST1', 1); // gleiche Farbe in der anderen Box, ohne eigenen Code
      const gruen = await neu('Selbsttest Grün', b2, 'ST2', 2, 'TEST-DOSE-GRUEN');
      const fremd = await neu('Selbsttest Fremd', null, 'ST3', 3, 'TEST-DOSE-FREMD'); // nicht ausgeliehen
      // Fülldosen in einer eigenen Box, die nicht ausgeliehen wird (sonst verdrängen ihre Farbpaare die Statistik „Oft zusammen“)
      const b3 = await Inventar.boxSpeichern(null, { name: 'Selbsttest-Dosenbox 3', barcode: 'TEST-DOSENBOX-3' });
      for (let i = 0; i < 40; i++) await neu(`Selbsttest Füll ${i}`, b3, `SF${i}`, 1);
      // Ausleihe: viele Dosen auf einer Seite -> Kacheln bleiben lesbar (früher auf 24 px plattgedrückt)
      klick(knopf(/Etwas ausleihen/i), 'Kachel „Etwas ausleihen“');
      await w(400);
      klick($1('[data-action="aus-kategorie"][data-kat="gegenstaende"]'), 'Einzelne Gegenstände');
      await w(300);
      const spray = $1('[data-action="aus-art"][data-wert="spray"]');
      if (spray) { spray.click(); await w(300); }
      const kacheln = [...document.querySelectorAll('.rk-raster.dosen .rk-dose:not(.seite-weg)')];
      pruef(kacheln.length, 'Keine Dosen-Kacheln beim Ausleihen');
      const flach = Math.min(...kacheln.map((k) => k.getBoundingClientRect().height));
      pruef(flach >= 50, `Dosen-Kacheln plattgedrückt (${Math.round(flach)} px hoch)`);
      // Gleiche Farbe in zwei Boxen = eine Kachel mit allen Dosen
      const such = $1('#aus-suche');
      such.value = 'Selbsttest Rot'; such.dispatchEvent(new Event('input', { bubbles: true })); await w(400);
      const rotK = [...document.querySelectorAll('.rk-raster .rk-dose')];
      pruef(rotK.length === 1 && /3×/.test(rotK[0].textContent), `Gleiche Farbe nicht zusammengefasst: ${rotK.length} Kacheln`);
      // drei Mal antippen: 2 aus Box 1, die dritte aus Box 2
      for (let i = 0; i < 3; i++) { $1('.rk-raster .rk-dose').click(); await w(200); }
      const rotZeilen = [...document.querySelectorAll('.rueck-korb .cart-row')].filter((r) => /Selbsttest Rot/.test(r.textContent))
        .map((r) => Number((r.querySelector('.wert') || {}).textContent));
      pruef(rotZeilen.reduce((s, n) => s + n, 0) === 3, `Rot nicht aus beiden Boxen genommen: ${rotZeilen}`);
      such.value = ''; such.dispatchEvent(new Event('input', { bubbles: true })); await w(300);
      // Deutsche Farbwörter, aufgebraucht = „gerade leer“
      pruef(Inventar.suchText(Speicher.get('artikel', rot.id)).includes('rot'), 'Suche kennt das Farbwort „rot“ nicht');
      pruef(bestandText({ verbrauch: true, gesamtzahl: 0, verfuegbar: 0, status: 'verfuegbar' }) === 'gerade leer', 'Aufgebrauchtes heißt nicht „gerade leer“');
      // Code einer Dose, die so nicht eingetragen ist: über die Farbe finden
      const F = await Medien.farbenLaden();
      const [ean, ef] = [...F.proEan.entries()].find(([e]) => !Speicher.alle('artikel').some((x) => x.barcode === e));
      const ueberFarbe = await Inventar.artikelSpeichern(null, { name: 'Selbsttest Farbe ohne Code', gesamtzahl: 12, barcode: '', verbrauch: 'ja', art: 'spray', farbe: { marke: ef.marke, linie: ef.linie, code: ef.code, name: ef.name, hex: ef.hex } });
      Scanner.handler(ean); await w(700);
      pruef([...document.querySelectorAll('.rueck-korb .cart-row')].some((r) => /Selbsttest Farbe ohne Code/.test(r.textContent)), 'Dose wird nicht über die Farbe erkannt');
      // Große Menge: Zahl antippen und eintippen
      klick([...document.querySelectorAll('.rueck-korb .cart-row')].find((r) => /Farbe ohne Code/.test(r.textContent)).querySelector('.wert-knopf'), 'Zahl antippen');
      await w(400);
      const zf = $1('#stepper-zahl'); zf.value = '9'; klick($1('[data-zahl-ok]'), 'Übernehmen'); await w(300);
      pruef(/\b9\b/.test([...document.querySelectorAll('.rueck-korb .cart-row')].find((r) => /Farbe ohne Code/.test(r.textContent)).textContent), 'Eingetippte Anzahl nicht übernommen');
      await kioskStart();
      await Inventar.artikelLoeschen(ueberFarbe.id).catch(() => {});
      const alle = [rot, rot2, gruen];
      await Inventar.ausleiheAnlegen({ person: 'Selbsttest Dosen', ganze_box_ids: [b1.id, b2.id], positionen: alle.map((a) => ({ artikel_id: a.id, menge: a.gesamtzahl })) });
      // Rückgabe: Schritt 1 zeigt die Dosen als eine Zeile
      klick(knopf(/zurückgeben/i), 'Kachel „Etwas zurückgeben“');
      await w(300);
      Scanner.handler('TEST-DOSENBOX-1');
      await w(500);
      pruef($1('.dosen-zeile') && document.querySelectorAll('.rueck-korb .cart-row').length === 1, 'Schritt 1: Dosen sollen eine Zeile sein');
      klick($1('[data-action="r-pruefen"]'), 'Weiter: Prüfen & einräumen');
      await w(400);
      pruef($1('.leer-kopf'), 'Station „Leere Dosen“ fehlt');
      // Rot 3× leer: 2 aus Box 1, 1 aus Box 2 (gleiche Farbe) – das 4. Mal geht nicht
      for (let i = 0; i < 4; i++) { Scanner.handler('TEST-DOSE-ROT'); await w(200); }
      pruef(/3 leere Dosen/.test($1('.leer-kopf').textContent), `Rot falsch gezählt: ${$1('.leer-kopf').textContent}`);
      Scanner.handler('TEST-DOSE-GRUEN'); await w(200);
      Scanner.handler('TEST-DOSE-FREMD'); await w(200);
      pruef(/anderen Box/.test(document.querySelector('.station-mitte').textContent), 'Dose aus einer anderen Box wird nicht angenommen');
      // Grün war doch nicht leer
      klick([...document.querySelectorAll('.leer-row')].find((r) => /ST2/.test(r.textContent)).querySelector('[data-action="leer-weg"]'), 'Doch nicht leer');
      await w(200);
      pruef(/4 leere Dosen/.test($1('.leer-kopf').textContent), '„Doch nicht leer“ wirkt nicht');
      for (let i = 0; i < 6 && $1('[data-action="st-ok"]'); i++) { $1('[data-action="st-ok"]').click(); await w(300); }
      const fertig = $1('[data-action="rueckgabe-bestaetigen"]');
      pruef(fertig && !fertig.disabled, '„Rückgabe abschließen“ fehlt');
      fertig.click();
      await w(900);
      pruef(!Inventar.offeneAusleihen().some((v) => v.person === 'Selbsttest Dosen'), 'Dosen-Ausleihe ist noch offen');
      const z = (a) => Speicher.get('artikel', a.id).gesamtzahl;
      pruef(z(rot) === 0 && z(rot2) === 0 && z(gruen) === 2, `Bestand falsch: Rot ${z(rot)}, Rot (2. Box) ${z(rot2)}, Grün ${z(gruen)}`);
      pruef(z(fremd) === 2 && (Speicher.get('artikel', fremd.id).historie || []).some((h) => h.typ === 'gezaehlt' && /Leere Dose/.test(h.text)), 'Dose aus nicht ausgeliehener Box nicht abgezogen');
      return 'Dosen-Kacheln lesbar · 4 leere gescannt, Rest zurück · gleiche Farbe aus 2 Boxen und fremde Box gezählt';
    },

    /** Verbrauchsmaterial ohne Box komplett aufgebraucht: Rückgabe muss trotzdem abschließbar sein */
    async aufgebraucht() {
      await kioskStart();
      await Inventar.artikelSpeichern(null, { name: 'Selbsttest-Kreide', gesamtzahl: 5, barcode: 'TEST-KREIDE', verbrauch: 'ja', mindestbestand: 3 });
      const k = artikel(/Selbsttest-Kreide/);
      await Inventar.ausleiheAnlegen({ person: 'Selbsttest Kreide', positionen: [{ artikel_id: k.id, menge: 3 }] });
      await kioskStart();
      klick(knopf(/zurückgeben/i), 'Kachel „Etwas zurückgeben“');
      await w(300);
      Scanner.handler('TEST-KREIDE');
      await w(500);
      klick($1('[data-action="r-pruefen"]'), 'Weiter: Prüfen & einräumen');
      await w(400);
      for (let i = 0; i < 3; i++) { klick($1('.verbrauch-row [data-delta="-1"]'), 'weniger'); await w(100); }
      pruef(/aufgebraucht/i.test($1('.verbrauch-row').textContent), 'Hinweis „aufgebraucht“ fehlt');
      klick($1('[data-action="st-ok"]'), 'Erledigt – weiter');
      await w(400);
      const b = $1('[data-action="rueckgabe-bestaetigen"]');
      pruef(b && !b.disabled, '„Rückgabe abschließen“ ist gesperrt, obwohl alles aufgebraucht ist');
      b.click();
      await w(900);
      pruef(!Inventar.offeneAusleihen().some((v) => v.person === 'Selbsttest Kreide'), 'Ausleihe ist nach der Rückgabe noch offen');
      pruef(Speicher.get('artikel', k.id).gesamtzahl === 2, 'Bestand nicht um 3 gesenkt');
      pruef(Inventar.einkaufsliste().some((a) => a.id === k.id), 'Kreide fehlt auf der Einkaufsliste');
      await kioskStart();

      // Nur das Teil ohne Verbrauch kommt zurück -> die Kreide gilt als aufgebraucht, nichts bleibt offen
      const teil = Speicher.alle('artikel').find((a) => !a.eurobox_id && !a.verbrauch && a.status === 'verfuegbar');
      pruef(teil, 'Kein Gegenstand ohne Box für den Test');
      const neueAusleihe = async (person) => {
        await Inventar.ausleiheAnlegen({ person, positionen: [{ artikel_id: k.id, menge: 1 }, { artikel_id: teil.id, menge: 1 }] });
        const v = Speicher.alle('vorgaenge').filter((x) => x.typ === 'ausleihe').pop();
        return Speicher.alle('vorgang_positionen').filter((p) => p.vorgang_id === v.id);
      };
      let pos = await neueAusleihe('Selbsttest Rest');
      await Inventar.rueckgabeBuchen({ positionen: [{ position_id: pos.find((p) => p.artikel_id === teil.id).id, menge: 1 }] });
      pruef(!Inventar.offeneAusleihen().some((v) => v.person === 'Selbsttest Rest'), 'Nicht zurückgegebenes Verbrauchsmaterial bleibt offen');
      pruef(Speicher.get('artikel', k.id).gesamtzahl === 1, 'Nicht zurückgegebene Kreide nicht als aufgebraucht verbucht');

      // Altfall: Ausleihe "teilweise" mit nur noch Verbrauchsmaterial offen -> wird beim Start abgeschlossen
      pos = await neueAusleihe('Selbsttest Altfall');
      const tp = pos.find((p) => p.artikel_id === teil.id);
      const va = Speicher.get('vorgaenge', tp.vorgang_id);
      await Speicher.schreiben([{ store: 'vorgang_positionen', put: { ...tp, menge_zurueck: 1 } }, { store: 'vorgaenge', put: { ...va, status: 'teilweise' } }]);
      pruef(await Inventar.verbrauchRestAbschliessen() === 1, 'Altfall nicht abgeschlossen');
      pruef(!Inventar.offeneAusleihen().some((v) => v.person === 'Selbsttest Altfall'), 'Altfall bleibt offen');
      pruef(Speicher.get('artikel', k.id).gesamtzahl === 0, 'Altfall: Bestand nicht gesenkt');

      // Erst später zum Verbrauchsmaterial gemacht: 3 Stifte ausgeliehen, 1 zurück, anderes Teil fehlt noch
      await Inventar.artikelSpeichern(null, { name: 'Selbsttest-Stifte', gesamtzahl: 10, barcode: 'TEST-STIFTE' });
      const st = artikel(/Selbsttest-Stifte/);
      await Inventar.ausleiheAnlegen({ person: 'Selbsttest Stifte', positionen: [{ artikel_id: st.id, menge: 3 }, { artikel_id: teil.id, menge: 1 }] });
      const vs = Speicher.alle('vorgaenge').filter((x) => x.typ === 'ausleihe').pop();
      const sp = Speicher.alle('vorgang_positionen').find((p) => p.vorgang_id === vs.id && p.artikel_id === st.id);
      await Inventar.rueckgabeBuchen({ positionen: [{ position_id: sp.id, menge: 1 }] });
      const offenStifte = () => (Inventar.offeneAusleihen().find((v) => v.person === 'Selbsttest Stifte') || { positionen: [] })
        .positionen.filter((p) => p.artikel_id === st.id).reduce((s, p) => s + p.offen, 0);
      pruef(offenStifte() === 2, 'Vorbereitung: 2 Stifte sollten noch offen sein');
      await Inventar.artikelSpeichern(st.id, { ...Speicher.get('artikel', st.id), verbrauch: 'ja', mindestbestand: 0 });
      pruef(offenStifte() === 0, 'Stifte bleiben offen, obwohl sie jetzt Verbrauchsmaterial sind');
      pruef(Inventar.offeneAusleihen().some((v) => v.person === 'Selbsttest Stifte'), 'Das fehlende andere Teil muss weiter offen sein');
      pruef(Speicher.get('artikel', st.id).gesamtzahl === 8, 'Stifte: Bestand nicht um 2 gesenkt');
      await Inventar.rueckgabeBuchen({ positionen: [{ position_id: Speicher.alle('vorgang_positionen').find((p) => p.vorgang_id === vs.id && p.artikel_id === teil.id).id, menge: 1 }] });
      return 'aufgebraucht, nicht mitgebracht, Altfall und „später Verbrauchsmaterial“ – nichts bleibt offen';
    },

    /** E-Mail-Benachrichtigungen – Versand nachgebaut, es geht keine echte Mail raus */
    async mail() {
      await kioskStart();
      const gesendet = [];
      let offline = false;
      const nachbau = async (m2) => { if (offline) throw new Error('Keine Verbindung zum Mail-Server'); gesendet.push(m2); };
      try {
        pruef(!Mail.eingerichtet(), 'Mail darf ohne App nicht aktiv sein');
        await adminAuf();
        await tab('einstellungen');
        klick($1('[data-action="a-filter"][data-gruppe="einst"][data-wert="mail"]'), 'E-Mail-Einstellungen');
        await w(300);
        pruef(/Android-App ab Version 1\.7\.0/.test(document.body.textContent) && !/web3forms|Access Key/i.test(document.body.textContent), 'Hinweis auf die App fehlt oder Web3Forms steht noch da');
        AppMail.testErsatz(nachbau, null);
        await tab('start'); await tab('einstellungen');
        klick($1('[data-action="a-filter"][data-gruppe="einst"][data-wert="mail"]'), 'E-Mail-Einstellungen');
        await w(300);
        pruef($1('[data-action="a-mail-konto"]') && !Mail.eingerichtet(), 'Knopf „Postfach einrichten“ fehlt');
        AppMail.testErsatz(nachbau, { adresse: 'postfach@example.invalid', server: 'mail.example.invalid', port: 587 });
        await Mail.test();
        pruef(gesendet[0] && gesendet[0].an === 'postfach@example.invalid' && /Test/.test(gesendet[0].betreff), 'Test-Mail geht nicht ans Postfach');
        await Mail.speichern({ an: 'team@example.invalid' });
        await Mail.test();
        pruef(gesendet[1].an === 'team@example.invalid', 'Eingestellter Empfänger wird nicht benutzt');
        let fehler = '';
        try { await Mail.speichern({ an: 'keine-adresse' }); } catch (e) { fehler = e.message; }
        pruef(fehler, 'Ungültiger Empfänger wurde angenommen');
        await adminZu();

        // Ausleihe -> Sofort-Mail ohne Namen
        // Gegenstand mit mindestens 3 freien Stück (wird unten mehrfach ausgeliehen)
        const teil = Inventar.alleArtikel().filter((a) => !a.verbrauch && a.status === 'verfuegbar' && !a.pruef_gesperrt && a.verfuegbar >= 3)
          .sort((x, y) => y.verfuegbar - x.verfuegbar)[0];
        pruef(teil, 'Kein Gegenstand mit 3 freien Stück für den Test');
        await Inventar.ausleiheAnlegen({ person: 'Geheimer Name – Testverband', positionen: [{ artikel_id: teil.id, menge: 1 }] });
        await w(1000);
        const aus = gesendet.find((m2) => m2.betreff.startsWith(`[${THEMA.app}] `) && /\] (\S+ )?Ausleihe Nr\./.test(m2.betreff)); // Betreff z. B. „📦 Ausleihe Nr. 3 · …“
        pruef(aus && aus.text.includes(teil.name), 'Keine Mail zur Ausleihe');
        pruef(!/Geheimer|Testverband/.test(JSON.stringify(gesendet)), 'Mail enthält den Namen der Person');

        // "Rückgabe nur bei Meldung": Rückgabe ohne Meldung -> keine Mail
        await Mail.speichern({ rueckgabeNurMeldung: true });
        const v = Speicher.alle('vorgaenge').filter((x) => x.typ === 'ausleihe').pop();
        const p = Speicher.alle('vorgang_positionen').find((x) => x.vorgang_id === v.id);
        const vorher = gesendet.length;
        await Inventar.rueckgabeBuchen({ positionen: [{ position_id: p.id, menge: 1 }] });
        await w(800);
        pruef(gesendet.length === vorher && Mail.warteschlange() === 0, '„Rückgabe nur bei Meldung“: Mail ohne Meldung trotzdem verschickt');
        await Mail.speichern({ rueckgabeNurMeldung: false });

        // ohne Internet: Mail wartet und geht später raus
        offline = true;
        await Inventar.ausleiheAnlegen({ person: 'X', positionen: [{ artikel_id: teil.id, menge: 1 }] });
        await w(800);
        pruef(Mail.warteschlange() >= 1 && Mail.status().letzterFehler, 'Mail ohne Verbindung nicht gemerkt');
        offline = false;
        await Mail.senden();
        pruef(Mail.warteschlange() === 0, 'Warteschlange wurde nicht abgearbeitet');
        const log = Mail.protokoll();
        pruef(log.some((x) => x.ok === true) && log.some((x) => x.ok === false) && log.some((x) => x.ok === null), 'Mail-Protokoll unvollständig');

        const woche = Mail.wochenVorschau();
        pruef(woche && /Wochenbericht/.test(woche[0]) && !/Geheimer|Testverband/.test(woche[1]), 'Wochenbericht fehlt oder enthält Namen');
        const sich = Mail.sicherungVorschau();
        pruef(sich && /Sicherung/.test(sich[0]), 'Sicherungs-Warnung fehlt (es gab noch keine Sicherung)');
        // alter Zugangsschlüssel verschwindet vom Gerät
        await Speicher.setEinstellung('mail', JSON.stringify({ ...Mail.einstellungen(), schluessel: 'alt', kontingent: 250 }));
        await Mail.speichern({});
        pruef(!/schluessel|kontingent/.test(Speicher.einstellung('mail')), 'Alter Zugangsschlüssel bleibt gespeichert');
        return `Postfach, Empfänger, ${gesendet.length} Mails ohne Namen, Offline-Warteschlange, Wochenbericht, Sicherungs-Warnung`;
      } finally {
        AppMail.testErsatz();
        await Mail.speichern({ an: '' });
      }
    },

    /** gesperrte Box (überfällige Prüfung) lässt sich nicht ausleihen; nach "Erledigt" wieder frei */
    async pruefung() {
      await kioskStart();
      klick(knopf(/ausleihen/i), 'Kachel „Etwas ausleihen“');
      await w(300);
      const t = box(/Technik/);
      Scanner.handler(t.barcode);
      await w(300);
      pruef(/gesperrt/.test(toast()), `Gesperrte Box wurde nicht abgewiesen: ${toast()}`);
      await adminAuf();
      await tab('boxen');
      klick($1(`.l-zeile[data-id="${t.id}"]`), 'Box Technik');
      await w(400);
      const reiter = $1('.d-reiter-knopf[data-key^="Prüfungen"]');
      if (reiter) { reiter.click(); await w(300); }
      klick($1('.pruef-zeile [data-action="a-pruef-erledigt"]'), 'Erledigt');
      await w(300);
      klick(Modal.top() && Modal.top().querySelector('[data-pe-ok]'), 'Speichern');
      await w(600);
      pruef(!Inventar.alleArtikel().some((a) => a.pruef_gesperrt), 'Sperre nach „Erledigt“ nicht aufgehoben');
      pruef(Inventar.historie('box', t.id).some((h) => h.typ === 'pruefung'), 'Prüfung fehlt in der Historie');
      await kioskStart();
      return 'Sperre greift, „Erledigt“ hebt sie auf';
    },

    /** jede Seite der Verwaltung öffnen (inkl. Unterseiten und wichtiger Fenster) – ohne Fehler */
    async verwaltung() {
      await adminAuf();
      const tabs = [...document.querySelectorAll('.adm-link[data-tab]')].map((l) => l.dataset.tab);
      for (const t of tabs) {
        await tab(t);
        pruef(!/(TypeError|ReferenceError|undefined is not|is not a function)/.test($1('#admin-content').innerText), `Seite ${t} zeigt einen Fehler`);
      }
      await tab('lager');
      for (const s of ['uebersicht', 'umraeumen', 'einrichten']) { klick($1(`[data-action="a-lager-seite"][data-seite="${s}"]`), `Lager ${s}`); await w(300); }
      await tab('statistik');
      for (const s of ['ueberblick', 'farben', 'gegenstaende', 'gruppen', 'zeiten']) { klick($1(`[data-action="a-unter"][data-wert="${s}"]`), `Statistik ${s}`); await w(300); }
      await tab('boxen');
      klick($1('.l-zeile'), 'erste Box'); await w(300);
      for (const r of [...document.querySelectorAll('.d-reiter-knopf')].map((b) => b.dataset.key)) {
        klick($1(`.d-reiter-knopf[data-key="${CSS.escape(r)}"]`), `Reiter ${r}`); await w(200);
      }
      await tab('einstellungen');
      for (const k of ['tablet', 'drucker', 'leihvertrag', 'mail', 'sicherung', 'pin', 'test']) { klick($1(`[data-action="a-filter"][data-wert="${k}"]`), `Einstellungen ${k}`); await w(400); }
      await tab('start');
      for (const a of ['a-einkauf', 'a-pruef-liste']) { const k = $1(`[data-action="${a}"]`); if (k) { k.click(); await w(300); Modal.closeAll(); } }
      await tab('boxen');
      klick($1('.l-zeile'), 'erste Box'); await w(300);
      klick($1('[data-action="a-box-edit"]'), 'Box bearbeiten'); await w(300); Modal.closeAll();
      await tab('anleitungen');
      klick($1('.seite-kopf [data-action="a-anl-neu"]'), 'Neue Anleitung'); await w(300);
      // Anleitung mit Bausteinen schreiben: Enter = nächster Schritt, Achtung-Knopf, Speichern ergibt den gewohnten Text
      const ed = [...document.querySelectorAll('.modal')].pop();
      klick(ed.querySelector('[data-an-weiter]'), 'Weiter ohne Namen'); await w(100);
      pruef(ed.querySelector('.an-raster.start'), 'Weiter ging ohne Namen');
      klick(ed.querySelector('[data-an-start="leer"]'), 'Selbst schreiben'); await w(100);
      const tippe = (ta, t) => { ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); };
      ed.querySelector('[data-an="titel"]').value = 'Selbsttest-Bausteine';
      tippe(ed.querySelector('textarea[data-an-b="0"]'), 'Zelt auspacken');
      ed.querySelector('textarea[data-an-b="0"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await w(100);
      tippe(ed.querySelector('textarea[data-an-b="1"]'), 'Stangen stecken');
      klick(ed.querySelector('[data-an-neu="achtung"]'), 'Achtung-Baustein'); await w(100);
      tippe(ed.querySelector('textarea[data-an-b="2"]'), 'Nicht allein aufbauen');
      klick(ed.querySelector('[data-an-weiter]'), 'Weiter zum Aussehen'); await w(200);
      pruef(!ed.querySelector('[data-an-speichern]').hidden && ed.querySelector('[data-an-weiter]').hidden, 'Letzter Schritt: Speichern fehlt');
      klick(ed.querySelector('[data-an-speichern]'), 'Anleitung speichern'); await w(600);
      const gesp = Inventar.anleitungenListe().find((y) => y.titel === 'Selbsttest-Bausteine');
      pruef(gesp && gesp.text === '1. Zelt auspacken\n2. Stangen stecken\n! Nicht allein aufbauen', `Bausteine falsch gespeichert: ${gesp && JSON.stringify(gesp.text)}`);
      return `${tabs.length} Seiten, Lager- und Einstellungs-Unterseiten, Fenster geöffnet, Anleitung mit Bausteinen geschrieben`;
    },

    /** Anleitungen: Foto am Schritt, Kopie teilt Fotos, Entwurf übersteht die Sperre, Vorlagen, „Ohne Anleitung“ */
    async anleitungen() {
      await adminAuf();
      const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
      const a = await Inventar.anleitungSpeichern(null, { titel: 'Foto-Test', text: '1. Erster\n[Bild:abcd1234]\n2. Zweiter', zu: [], schrittBilder: { abcd1234: png } });
      const html = anleitungHtml(a.text);
      pruef(Speicher.foto('anbild:abcd1234') === png && (html.match(/<li>/g) || []).length === 2 && /<li>Erster<img class="an-schritt-bild"/.test(html), `Foto am Schritt falsch: ${html.slice(0, 200)}`);
      const kopie = await Inventar.anleitungSpeichern(null, { titel: 'Kopie-Test', text: a.text, zu: [] });
      await Inventar.anleitungLoeschen(a.id);
      pruef(Speicher.foto('anbild:abcd1234'), 'Foto weg, obwohl die Kopie es noch braucht');
      await Inventar.anleitungSpeichern(kopie.id, { titel: 'Kopie-Test', text: '1. Ohne Foto', zu: [] });
      pruef(!Speicher.foto('anbild:abcd1234'), 'Nicht mehr gebrauchtes Foto bleibt liegen');
      await Inventar.anleitungLoeschen(kopie.id);
      // Gestaltung: Thema aus dem Namen, Steckbrief, Layout; unbekannte Werte fallen weg, alte Anleitungen bleiben wie sie waren
      pruef(anleitungThemaVorschlag('Pavillon 3×3') === 'aufbau' && anleitungThemaVorschlag('Funkmikrofon') === 'technik' && anleitungThemaVorschlag('Kochtopf groß') === 'kueche'
        && anleitungThemaVorschlag('Spraydosen') === 'kreativ' && anleitungThemaVorschlag('Kubb') === 'spiel' && !anleitungThemaVorschlag('Sonstwas'), 'Thema-Vorschlag falsch');
      const alt = anleitungStil({ stil: { farbe: 'rot', gross: true } });
      pruef(alt.farbe === 'rot' && alt.layout === 'liste' && !alt.thema && !alt.zeichen.length && !anleitungSteckbrief(alt), 'Alte Anleitung ändert sich');
      const g = await Inventar.anleitungSpeichern(null, { titel: 'Gestaltung-Test', text: '1. Los', zu: [], stil: { thema: 'kueche', farbe: 'rot', layout: 'kompakt', personen: '2', dauer: '15 Minuten', zeichen: ['feuer', 'gibtsnicht'] } });
      const gs = anleitungStil(Inventar.anleitungenListe().find((y) => y.id === g.id));
      pruef(gs.thema === 'kueche' && gs.layout === 'kompakt' && gs.zeichen.join() === 'feuer', `Gestaltung nicht gespeichert: ${JSON.stringify(gs)}`);
      const blatt = anleitungBlattHtml(Inventar.anleitungenListe().find((y) => y.id === g.id));
      pruef(/layout-kompakt/.test(blatt) && /Küche &amp; Feuer/.test(blatt) && /2 Personen/.test(blatt) && /15 Minuten/.test(blatt) && /an-steck-zeichen/.test(blatt), 'Blatt zeigt die Gestaltung nicht');
      await Inventar.anleitungLoeschen(g.id);
      // Fehlende: Box ohne Anleitung, „Braucht keine“
      const fehlt = Inventar.anleitungenFehlen();
      pruef(fehlt.length > 0, 'Keine Box ohne Anleitung gefunden');
      await Inventar.anleitungFreiSetzen([`${fehlt[0].typ}:${fehlt[0].id}`]);
      pruef(Inventar.anleitungenFehlen().length === fehlt.length - 1, '„Braucht keine“ greift nicht');
      await Inventar.anleitungFreiSetzen([]);
      // Editor: Vorlage, Bausteine mit Foto im Text, Entwurf übersteht die Sperre
      await tab('anleitungen');
      klick($1('.seite-kopf [data-action="a-anl-neu"]'), 'Neue Anleitung'); await w(300);
      let ed = $1('.an-editor');
      klick(ed.querySelector('[data-an-vorlage="Checkliste"]'), 'Vorlage'); await w(150);
      pruef(ed.querySelectorAll('.an-baustein.check').length === 3, 'Vorlage nicht übernommen');
      ed.querySelector('[data-an="titel"]').value = 'Entwurf-Test';
      const ta = ed.querySelector('textarea[data-an-b="0"]');
      ta.value = 'Punkt eins';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      klick(ed.querySelector('[data-an-ansicht="vorschau"]'), 'Gestaltung'); await w(200);
      klick(ed.querySelector('[data-an-thema="kueche"]'), 'Thema'); await w(200);
      pruef(ed.querySelector('[data-an-zeichen="feuer"].aktiv') && ed.querySelector('.an-blatt .an-steck-zeichen'), 'Thema setzt keine Warnzeichen');
      const pf = ed.querySelector('[data-an-steck="personen"]');
      pf.value = '3';
      pf.dispatchEvent(new Event('input', { bubbles: true }));
      await w(100);
      pruef(ed.querySelector('[data-an-steck="personen"]') === pf && /3 Personen/.test(ed.querySelector('.an-blatt').textContent), 'Steckbrief zeichnet nicht mit oder Feld verliert den Fokus');
      klick(ed.querySelector('[data-an-ansicht="bausteine"]'), 'Bausteine'); await w(100);
      await w(800);
      Modal.closeAll(); // so schließt die Sperre den Editor
      await w(200);
      await tab('start'); await tab('anleitungen');
      pruef($1('.an-entwurf') && /Entwurf-Test/.test($1('.an-entwurf').textContent), 'Entwurf-Hinweis fehlt');
      klick($1('[data-action="a-anl-entwurf"]'), 'Entwurf weiter'); await w(300);
      ed = $1('.an-editor');
      pruef(ed.querySelector('[data-an="titel"]').value === 'Entwurf-Test' && ed.querySelector('textarea[data-an-b="0"]').value === 'Punkt eins', 'Entwurf nicht wiederhergestellt');
      klick(ed.querySelector('[data-an-speichern]'), 'Speichern'); await w(500);
      pruef(!$1('.an-entwurf') && !localStorage.getItem('kkjr-anleitung-entwurf'), 'Entwurf bleibt nach dem Speichern');
      await Inventar.anleitungLoeschen(Inventar.anleitungenListe().find((y) => y.titel === 'Entwurf-Test').id);
      await adminZu();
      return 'Foto am Schritt, Kopie teilt Fotos, Aufräumen, Ohne Anleitung, Vorlage, Entwurf übersteht die Sperre';
    },

    /** Umräumen mit Rückgängig */
    async umraeumen() {
      await adminAuf();
      await tab('lager');
      klick($1('[data-action="a-lager-seite"][data-seite="umraeumen"]'), 'Umräumen');
      await w(300);
      const b = box(/Erste Hilfe/);
      const vorher = b.platz;
      klick($1(`[data-action="a-um-waehle"][data-typ="box"][data-id="${b.id}"]`), 'Box wählen');
      await w(300);
      const ziel = vorher === 'R:A:5' ? 'R:A:4' : 'R:A:5';
      klick($1(`.lk-fach[data-fach="${ziel}"]`), `Ziel ${ziel}`);
      await w(500);
      pruef(Speicher.get('euroboxen', b.id).platz === ziel, 'Box wurde nicht umgeräumt');
      klick($1('[data-action="a-um-rueckgaengig"]'), 'Rückgängig');
      await w(500);
      pruef(Speicher.get('euroboxen', b.id).platz === vorher, 'Rückgängig hat nicht funktioniert');
      const c = $1('#admin-content');
      pruef(c.scrollHeight <= c.clientHeight + 1, `Umräumen-Seite muss gescrollt werden (${c.scrollHeight} > ${c.clientHeight} Pixel, Fenster ${innerWidth}×${innerHeight}, Fokus-Leiste ${Math.round(document.querySelector('.um-fokus').getBoundingClientRect().height)})`);
      await adminZu();
      return `Umräumen ${vorher} → ${ziel} und zurück`;
    },

    /** Scan, während das Suchfeld den Fokus hat: Code darf nicht in der Suche landen */
    async scanner() {
      await kioskStart();
      klick(knopf(/ausleihen/i), 'Kachel „Etwas ausleihen“');
      await w(300);
      const s = $1('#aus-suche');
      s.focus();
      s.value = 'ball';
      s.dispatchEvent(new Event('input', { bubbles: true }));
      await w(300);
      const feld = $1('#aus-suche');
      feld.focus();
      const code = box(/Spielekiste/).barcode;
      for (const z of code) feld.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: z, bubbles: true }));
      feld.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await w(500);
      pruef(/Spielekiste/.test(toast()), `Scan im Suchfeld nicht erkannt: ${toast()}`);
      pruef(($1('#aus-suche') || {}).value === 'ball', 'Suchfeld wurde verändert');
      await kioskStart();
      return 'Scan im Suchfeld erkannt, Suche unverändert';
    },

    /**
     * Zusatz-Module: aus = Datei wird gar nicht geladen; an/aus, Notschalter und Selbstschutz greifen.
     * Am Ende wieder aus – der Neustart prüft dann, dass ohne Modul nichts geladen wird.
     */
    async module() {
      await adminZu();
      const n = 'fern';
      pruef(!Module.gewollt(n) && !document.querySelector('script[data-modul]') && !Module.geladen(n), 'Modul läuft, obwohl es nie eingeschaltet wurde');
      await Module.schalten(n, true);
      await w(800);
      pruef(Module.laeuft(n) && document.querySelector(`script[data-modul="${n}"]`), 'Modul startet nach dem Einschalten nicht');
      await Module.schalten(n, false);
      pruef(!Module.laeuft(n), 'Ausschalten stoppt das Modul nicht');
      await Module.schalten(n, true);
      await w(300);
      Module.notausSetzen({ [n]: false });
      pruef(!Module.laeuft(n) && Module.gesperrt(n) === 'notaus', 'Notschalter greift nicht');
      Module.notausSetzen({});
      await w(300);
      pruef(Module.laeuft(n), 'Nach dem Notschalter startet das Modul nicht wieder');
      await Module.fehler(n, new Error('Selbsttest'));
      pruef(!Module.laeuft(n) && Module.gesperrt(n) === 'fehler', 'Selbstschutz schaltet nicht ab');
      window.__fehler.splice(0); // der absichtliche Fehler gehört zum Test
      await Module.schalten(n, true);
      await w(300);
      pruef(Module.laeuft(n) && !Module.gesperrt(n), 'Wieder einschalten nach Fehler klappt nicht');
      await Module.schalten(n, false);
      pruef(Speicher.alle('euroboxen').length >= 4, 'Daten nach Modul-Test weg');
      return 'aus = nicht geladen · an/aus · Notschalter · Selbstschutz ok';
    },

    /** Raumplan: aus = kein Reiter; zeichnen, ziehen, Rückgängig; Boxen und Gegenstände behalten ihren Platz; Plan in der Sicherung */
    /** Online-Sicherung: nur Verschlüsseltes verlässt das Gerät, Zurückholen liefert alles (Spiegel im Browser nachgespielt) */
    async themen() {
      const vorher = THEMA.id;
      pruef(vorher === EINRICHTUNG.thema, `Ohne Auswahl gilt nicht das Thema der Einrichtung: ${vorher}`);
      await adminAuf();
      await tab('einstellungen');
      klick($1('[data-action="a-filter"][data-wert="tablet"]'), 'Einstellungen Tablet');
      await w(400);
      const texte = [];
      try {
        for (const id of ['neutral', 'kkjr']) {
          const s = $1('#thema-wahl');
          pruef(s, 'Auswahl „Aussehen“ fehlt');
          s.value = id;
          s.dispatchEvent(new Event('change', { bubbles: true }));
          await w(500);
          pruef(THEMA.id === id && Speicher.einstellung('thema') === id, `Thema ${id} nicht übernommen`);
          pruef(getComputedStyle($1('.adm-marke .logo')).backgroundImage.startsWith('url("data:image/'), `Thema ${id}: Logo fehlt`);
          pruef(Object.keys(THEMEN.kkjr).every((k) => k in THEMEN[id]), `Thema ${id} ist unvollständig`);
          const v = Vertrag.einstellungen();
          texte.push([getComputedStyle(document.documentElement).getPropertyValue('--blue').trim(), v.organisation, v.bedingungen, document.title].join('|'));
        }
        pruef(!/KKJR/.test(texte[0]) && /KKJR/.test(texte[1]) && texte[0].split('|')[0] !== texte[1].split('|')[0], `Themen unterscheiden sich nicht richtig: ${texte.join(' / ')}`);
      } finally {
        await Speicher.setEinstellung('thema', vorher);
        themaAnwenden(vorher);
        await kioskStart();
      }
      return 'Neutral und KKJR auswählbar · Name, Logo, Farben, Vertrag wechseln sofort';
    },
    async spiegel() {
      const n = 'spiegel';
      pruef(!Module.geladen(n), 'Online-Sicherung geladen, obwohl das hier nicht das Tablet im Betrieb ist');
      // Spiegel im Browser nachspielen (keine echte Verbindung)
      const BASIS = 'http://spiegel.selbsttest';
      const ablage = new Map();
      const echt = window.fetch;
      const kurve = { name: 'ECDH', namedCurve: 'P-256' };
      const paar = await crypto.subtle.generateKey(kurve, true, ['deriveBits']);
      const schloss = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('raw', paar.publicKey))));
      let zustand = 'neu';
      let verfaelschen = false;
      const meldungen = [];
      const antwort = (d, status = 200) => new Response(JSON.stringify(d), { status });
      window.fetch = async (url, o = {}) => {
        if (!String(url).startsWith(BASIS)) return echt(url, o);
        const pfad = decodeURIComponent(String(url).slice(BASIS.length));
        if (pfad === '/v1/melden') { meldungen.push(o.body); return antwort({ zustand, schloss: zustand === 'frei' ? schloss : undefined }); }
        if (zustand !== 'frei') return antwort({ fehler: 'nicht freigegeben' }, 403);
        if (o.method === 'PUT') {
          const k = pfad === '/v1/stand' ? `stand${ablage.size}` : pfad.split('/').pop();
          ablage.set(k, new Uint8Array(o.body));
          return antwort({ schluessel: k }, 201);
        }
        const b = ablage.get(pfad.split('/').pop());
        return verfaelschen ? new Response(b.slice(1)) : new Response(b);
      };
      const auspacken = async (b) => {
        const vorn = b.slice(0, 70);
        const pub = await crypto.subtle.importKey('raw', b.slice(5, 70), kurve, false, []);
        const basis = await crypto.subtle.importKey('raw', await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, paar.privateKey, 256), 'HKDF', false, ['deriveKey']);
        const k = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: vorn, info: new TextEncoder().encode('KKJR Inventar Online-Sicherung') }, basis, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
        const gz = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(70, 82), additionalData: vorn }, k, b.slice(82));
        return JSON.parse(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
      };
      const kioskAlt = Speicher.einstellung('kiosk') || '{}';
      let t = null;
      try {
        // Selbststart: nur mit eingeschalteten nächtlichen Updates (bzw. in der App), „aus“ gilt weiter
        localStorage.setItem('kkjr-spiegel-test', BASIS);
        await Speicher.setEinstellung('kiosk', JSON.stringify({ ...JSON.parse(kioskAlt), autoUpdate: false }));
        pruef(!Module.gewollt(n), 'Online-Sicherung startet auf einem beliebigen Computer');
        await Speicher.setEinstellung('kiosk', JSON.stringify({ ...JSON.parse(kioskAlt), autoUpdate: true }));
        pruef(Module.gewollt(n), 'Online-Sicherung startet auf dem Tablet nicht von selbst');
        await Module.schalten(n, false);
        pruef(!Module.gewollt(n), 'Ausgeschaltet, startet aber trotzdem von selbst');
        await Module.schalten(n, true);
        await w(400);
        pruef(Module.laeuft(n), 'Online-Sicherung startet nicht');
        t = Module.schnittstelle(n)._test;
        pruef(t.geplant() !== null && t.geplant() < 60000, 'Nach dem Start ist keine Meldung eingeplant');
        const a = Speicher.alle('artikel')[0];
        await Speicher.fotoSetzen(`artikel:${a.id}`, `data:image/png;base64,${btoa('selbsttest-foto-'.repeat(50))}`);
        // 1. Ohne Freigabe: nur Anzahlen, keine Daten
        pruef(await t.sichern() === null && ablage.size === 0, 'Ohne Freigabe wurden Daten geschickt');
        pruef(Object.keys(JSON.parse(meldungen[0])).sort().join() === 'boxen,gegenstaende,geraet,version,vorgaenge', 'Meldung enthält mehr als Anzahlen');
        // 2. Freigabe: alles kommt, verschlüsselt und vollständig
        zustand = 'frei';
        pruef(await t.sichern(), 'Nach der Freigabe wird nicht gesichert');
        const staende = () => [...ablage.keys()].filter((x) => x.startsWith('stand'));
        pruef(staende().length === 1 && ablage.size > 1, 'Stand oder Foto nicht hochgeladen');
        const alles = [...ablage.values()].map((b) => new TextDecoder('latin1').decode(b)).join('|');
        pruef(!alles.includes(a.name) && !alles.includes('selbsttest-foto') && !/person|artikel_name/.test(alles), 'Online liegt Klartext');
        const zurueck = await auspacken(ablage.get(staende()[0]));
        const jetzt = Inventar.exportJson();
        for (const s of ['euroboxen', 'artikel', 'vorgaenge', 'vorgang_positionen', 'vormerkungen']) {
          pruef(JSON.stringify(zurueck[s]) === JSON.stringify(jetzt[s]), `Zurückgeholt: ${s} weicht ab`);
        }
        const fotos = await Promise.all(zurueck.foto_ids.map((k) => auspacken(ablage.get(k))));
        pruef(fotos.length === jetzt.fotos.length && fotos.some((f) => f.id === `artikel:${a.id}`), 'Foto fehlt nach dem Zurückholen');
        pruef(!JSON.stringify(jetzt).includes(JSON.parse(localStorage.getItem(t.ABLAGE)).token), 'Geräte-Kennung steht in der Sicherung');
        // 3. Änderung: dauerhaft gemerkt, bald eingeplant, erst nach bestandener Gegenprobe erledigt
        await Inventar.artikelSpeichern(a.id, { ...Speicher.get('artikel', a.id), anmerkungen: 'Spiegel-Test' });
        pruef(localStorage.getItem(t.OFFEN), 'Änderung ist nicht dauerhaft gemerkt');
        pruef(t.geplant() !== null && t.geplant() <= 120000, 'Nach einer Änderung ist keine Sicherung eingeplant');
        verfaelschen = true;
        let fehler = '';
        try { await t.sichern(); } catch (e) { fehler = e.message; }
        pruef(/nicht richtig an/.test(fehler) && localStorage.getItem(t.OFFEN) && t.status().ok === false, 'Beschädigte Sicherung gilt als erledigt');
        verfaelschen = false;
        pruef(await t.sichern() && !localStorage.getItem(t.OFFEN) && t.status().ok === true, 'Nachholen klappt nicht');
        // 4. Fremdes Schloss wird nicht angenommen
        const e = JSON.parse(localStorage.getItem(t.ABLAGE));
        localStorage.setItem(t.ABLAGE, JSON.stringify({ ...e, schloss: 'anderes' }));
        const vorher = ablage.size;
        try { await t.sichern(); fehler = ''; } catch (x) { fehler = x.message; }
        pruef(/ausgetauscht/.test(fehler) && ablage.size === vorher, 'Ausgetauschtes Schloss wird angenommen');
        await Speicher.fotoSetzen(`artikel:${a.id}`, null);
      } finally {
        await Module.schalten(n, false);
        window.fetch = echt;
        if (t) [t.ABLAGE, t.STATUS, t.OFFEN, t.FOTOS_OBEN].forEach((k) => localStorage.removeItem(k));
        localStorage.removeItem('kkjr-spiegel-test');
        await Speicher.setEinstellung('kiosk', kioskAlt);
      }
      return 'Startet nur auf dem Tablet von selbst · ohne Freigabe nur Anzahlen · danach alles verschlüsselt und vollständig · Gegenprobe · Änderung wird nachgeholt';
    },

    /** Update-Sicherungen: Fotos nur einmal, Reste von Abbrüchen weg, alte Ablage lesbar; getrennte Verbindung und voller Speicher */
    async sicherungen() {
      const neuDb = () => dbOeffnen('kkjr-inventar-updatesicherung2');
      const holen = (db, store, was = 'getAll', ...a) => new Promise((res, rej) => { const r = db.transaction(store).objectStore(store)[was](...a); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const ablegen = async (name, store, wert) => { const db = await dbOeffnen(name); const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(wert); await new Promise((r) => { tx.oncomplete = r; }); db.close(); };
      const ids = ['artikel:901', 'artikel:902', 'artikel:903'];
      const echtTx = IDBDatabase.prototype.transaction;
      try {
        for (let i = 0; i < 25; i++) await Speicher.fotoSetzen(`artikel:${910 + i}`, `data:image/png;base64,${btoa(`Bild ${i}`.repeat(50))}`);
        for (const id of ids) await Speicher.fotoSetzen(id, 'data:image/png;base64,AAAA');
        const fotos = () => JSON.stringify(Speicher.alleFotos().sort((a, b) => (a.id < b.id ? -1 : 1)));
        const vorher = fotos();
        await Speicher.sicherungAnlegen('Selbsttest eins');
        let db = await neuDb();
        const bilder = (await holen(db, 'bilder', 'getAllKeys')).length;
        db.close();
        // Rest eines Abbruchs und eine Sicherung in der alten Ablage
        await ablegen('kkjr-inventar-updatesicherung2', 'kopf', { id: '2099-01-01T00:00:00.000Z', bilder: [], fertig: false });
        await ablegen('kkjr-inventar-updatesicherung', 'sicherungen', { id: '2098-01-01T00:00:00.000Z', grund: 'alte Ablage', app_version: '2.0.0', daten: { euroboxen: [{ id: 1 }], artikel: [], vorgaenge: [], fotos: [{ id: 'box:1', data: 'x' }] } });
        await Speicher.sicherungAnlegen('Selbsttest zwei');
        db = await neuDb();
        const koepfe = await holen(db, 'kopf');
        const danach = (await holen(db, 'bilder', 'getAllKeys')).length;
        db.close();
        pruef(koepfe.every((k) => k.fertig), 'Rest einer abgebrochenen Sicherung bleibt liegen');
        pruef(danach === bilder, `Fotos liegen doppelt in den Sicherungen (${bilder} → ${danach})`);
        const liste = await Speicher.sicherungenListe();
        const alt = liste.find((x) => x.grund === 'alte Ablage');
        pruef(alt && alt.boxen === 1 && alt.fotos === 1 && (await Speicher.sicherungLaden(alt.id)).daten.fotos.length === 1, 'Sicherung in der alten Ablage nicht mehr lesbar');
        pruef(liste.length <= 5, `${liste.length} statt höchstens 5 Sicherungen`);
        const zwei = liste.find((x) => x.grund === 'Selbsttest zwei');
        const artikelVorher = JSON.stringify(Speicher.alle('artikel'));
        await Speicher.schreiben([{ store: 'fotos', clear: true }, { store: 'artikel', del: Speicher.alle('artikel')[0].id }]);
        await Speicher.sicherungWiederherstellen(zwei.id);
        pruef(fotos() === vorher && JSON.stringify(Speicher.alle('artikel')) === artikelVorher, 'Wiederhergestellter Stand ist nicht gleich');
        // Der Browser hat die Verbindung getrennt: neu verbinden statt aufgeben
        let einmal = true;
        IDBDatabase.prototype.transaction = function (...a) { if (einmal && this.name === 'kkjr-inventar') { einmal = false; this.close(); } return echtTx.apply(this, a); };
        await Speicher.setEinstellung('selbsttest_speicher', 1);
        pruef(!einmal && Speicher.einstellung('selbsttest_speicher') === 1, 'Nach getrennter Verbindung wird nicht gespeichert');
        // Voller Speicher: klar sagen, nichts vortäuschen, danach geht es weiter
        IDBDatabase.prototype.transaction = function (...a) { const tx = echtTx.apply(this, a); if (a[1] === 'readwrite') setTimeout(() => { try { tx.abort(); } catch (e) { /* schon fertig */ } }, 0); const put = tx.objectStore.bind(tx); tx.objectStore = (n) => { const s = put(n); s.put = () => { tx.abort(); }; return s; }; return tx; };
        let meldung = '';
        try { await Speicher.setEinstellung('selbsttest_speicher', 2); } catch (e) { meldung = e.message; }
        pruef(/kein Platz/.test(meldung) && $1('.voll-banner') && Speicher.einstellung('selbsttest_speicher') === 1, 'Voller Speicher wird nicht gemeldet');
        IDBDatabase.prototype.transaction = echtTx;
        await Speicher.setEinstellung('selbsttest_speicher', 3);
        pruef(!$1('.voll-banner'), 'Hinweis bleibt nach gelungenem Speichern stehen');
      } finally {
        IDBDatabase.prototype.transaction = echtTx;
        await Speicher.schreiben([...ids, ...Array.from({ length: 25 }, (_, i) => `artikel:${910 + i}`)].map((id) => ({ store: 'fotos', del: id })).concat({ store: 'einstellungen', del: 'selbsttest_speicher' }));
        const db = await dbOeffnen('kkjr-inventar-updatesicherung');
        const tx = db.transaction('sicherungen', 'readwrite');
        tx.objectStore('sicherungen').delete('2098-01-01T00:00:00.000Z');
        await new Promise((r) => { tx.oncomplete = r; });
        db.close();
      }
      return 'Fotos nur einmal abgelegt · Abbruch-Reste weg · alte Sicherungen lesbar · Wiederherstellen gleich · voller Speicher wird gemeldet';
    },

    async speicher() {
      // Eigener Online-Speicher: Anmelden mit Benutzername und Passwort (Server nachgespielt; mit echtem PHP: werkzeuge/speicher/test.js)
      const n = 'spiegel';
      const BASIS = 'http://speicher.selbsttest';
      const PASSWORT = 'selbsttest-passwort';
      const echt = window.fetch;
      const paar = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
      const schloss = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('raw', paar.publicKey))));
      const ablage = new Map();
      const antwort = (d, status = 200) => new Response(JSON.stringify(d), { status });
      let angemeldet = null;
      window.fetch = async (url, o = {}) => {
        if (!String(url).startsWith(BASIS)) return echt(url, o);
        const pfad = String(url).slice(BASIS.length);
        if (pfad === '/v1/anmelden') {
          const d = JSON.parse(o.body);
          if (d.benutzer !== 'tablet' || d.passwort !== PASSWORT) return antwort({ fehler: 'Benutzername oder Passwort stimmt nicht.' }, 401);
          angemeldet = o.headers.Authorization;
          return antwort({ zustand: 'frei', schloss });
        }
        if (o.headers.Authorization !== angemeldet) return antwort({ fehler: 'nicht angemeldet' }, 401);
        if (pfad === '/v1/melden') return antwort({ zustand: 'frei', schloss });
        if (o.method === 'PUT') { const k = `k${ablage.size}`; ablage.set(k, new Uint8Array(o.body)); return antwort({ schluessel: k }, 201); }
        return new Response(ablage.get(pfad.split('/').pop()));
      };
      let t = null;
      try {
        localStorage.setItem('kkjr-speicher-test', BASIS);
        localStorage.setItem('kkjr-spiegel-test', BASIS); // nie die echte Online-Sicherung ansprechen
        await Module.schalten(n, true);
        await w(300);
        t = Module.schnittstelle(n)._test;
        t.zielWaehlen();
        pruef(!localStorage.getItem(t.ZIEL), 'Vor der Anmeldung ist der eigene Speicher schon aktiv');
        await adminAuf();
        await tab('einstellungen');
        klick($1('[data-action="a-filter"][data-wert="sicherung"]'), 'Einstellungen Sicherung');
        await w(500);
        const eingeben = async (passwort) => {
          const f = $1('[data-speicher-form]');
          pruef(f, 'Anmeldefenster fehlt');
          pruef(!f.contains(document.activeElement), 'Textfeld im Anmeldefenster wird von selbst aktiviert');
          f.benutzer.value = 'tablet';
          f.passwort.value = passwort;
          klick($1('[data-spiegel="anmelden-los"]'), 'Anmelden');
          await w(400);
        };
        klick($1('[data-spiegel="anmelden"]'), 'Anmelden öffnen');
        await w(200);
        await eingeben('falsch');
        pruef(/stimmt nicht/.test($1('[data-speicher-fehler]').textContent) && !localStorage.getItem(t.ZIEL), 'Falsches Passwort wird angenommen');
        await eingeben(PASSWORT);
        pruef(/Angemeldet/.test(document.body.textContent) && localStorage.getItem(t.ZIEL), 'Anmeldung klappt nicht');
        pruef(!Object.values({ ...localStorage }).some((v) => v.includes(PASSWORT)) && !JSON.stringify(Inventar.exportJson()).includes(PASSWORT), 'Passwort wird gespeichert');
        Modal.closeAll();
        for (let i = 0; i < 40 && !t.status().zeit; i++) await w(150);
        pruef(t.status().ok === true && ablage.size > 0, 'Nach der Anmeldung wird nicht gesichert');
        pruef([...ablage.values()].every((b) => new TextDecoder().decode(b.slice(0, 5)) === 'KKJR2'), 'Unverschlüsselte Daten im Online-Speicher');
      } finally {
        await Module.schalten(n, false);
        window.fetch = echt;
        if (t) {
          [t.ZIEL, 'kkjr-speicher', 'kkjr-speicher-status', 'kkjr-speicher-offen', 'kkjr-speicher-fotos', 'kkjr-speicher-test', 'kkjr-spiegel-test'].forEach((k) => localStorage.removeItem(k));
          t.zielWaehlen();
          [t.ABLAGE, t.STATUS, t.OFFEN, t.FOTOS_OBEN].forEach((k) => localStorage.removeItem(k));
        }
        Modal.closeAll();
        await kioskStart();
      }
      return 'Falsches Passwort abgewiesen · Anmeldung · Passwort wird nicht gespeichert · danach verschlüsselt gesichert';
    },

    async raumplan() {
      await adminZu();
      const n = 'raumplan';
      pruef(!Module.geladen(n) && !Module.slot('lager-raumplan'), 'Raumplan aktiv, obwohl nie eingeschaltet');
      const lagerVorher = Speicher.einstellung('lager');
      const plaetze = () => JSON.stringify([...Speicher.alle('artikel'), ...Speicher.alle('euroboxen')].map((x) => [x.id, x.platz]));
      const plaetzeVorher = plaetze();
      await adminAuf();
      await tab('lager');
      pruef(!$1('[data-action="a-lager-seite"][data-seite="raumplan"]'), 'Reiter Raumplan da, obwohl das Modul aus ist');
      await adminZu();
      await Module.schalten(n, true);
      await w(500);
      pruef(Module.laeuft(n), 'Raumplan startet nicht');
      const t = Module.schnittstelle(n)._test;
      await adminAuf();
      await tab('lager');
      klick($1('[data-action="a-lager-seite"][data-seite="raumplan"]'), 'Reiter Raumplan');
      await w(350);
      klick($1('[data-rp-tat="vorlage"]'), 'Vier Räume anlegen');
      await w(200); await t.fertig();
      pruef(t.lesen().raeume.map((r) => r.name).join() === 'Raum,Küche,Lager,Klo', 'Vier Räume fehlen');
      klick($1('[data-rp-tat="setzen"][data-art="regal"]'), 'Regal in den Plan');
      await w(200); await t.fertig();
      const d = t.lesen().dinge[0];
      pruef(d && d.art === 'regal' && Inventar.lager().regale.some((r) => r.id === d.bezug), 'Regal steht nicht im Plan');
      const c = $1('.admin-content');
      pruef(c.scrollHeight <= c.clientHeight + 1, `Raumplan scrollt (${c.scrollHeight} statt ${c.clientHeight})`);
      // Ziehen: Regal verschieben, Raster 10 cm, Rückgängig holt es zurück
      const ziehen = (sel, nachX, nachY) => {
        const el = $1(sel);
        pruef(el, `Nicht gefunden: ${sel}`);
        const r = el.getBoundingClientRect();
        const o = { bubbles: true, cancelable: true, pointerId: 1, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
        el.dispatchEvent(new PointerEvent('pointerdown', o));
        const f = $1('.rp-flaeche');
        f.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: o.clientX + nachX, clientY: o.clientY + nachY }));
        f.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: o.clientX + nachX, clientY: o.clientY + nachY }));
      };
      ziehen(`[data-rp-typ="ding"][data-rp-id="${d.id}"] rect`, 60, 40);
      await w(150); await t.fertig();
      const d2 = t.lesen().dinge[0];
      pruef(d2.x > d.x && d2.y > d.y && d2.x % 10 === 0 && d2.y % 10 === 0, `Regal nicht verschoben (${d.x}/${d.y} → ${d2.x}/${d2.y})`);
      klick($1('[data-rp-tat="rueckgaengig"]'), 'Rückgängig');
      await w(150); await t.fertig();
      pruef(t.lesen().dinge[0].x === d.x, 'Rückgängig greift nicht');
      // Raum verschieben nimmt mit, was darin steht
      ziehen('[data-rp-typ="raum"][data-rp-id="r1"] rect', 50, 0);
      await w(150); await t.fertig();
      const r1 = t.lesen().raeume[0];
      pruef(r1.x > 0 && t.lesen().dinge[0].x - d.x === r1.x, 'Regal wandert nicht mit dem Raum');
      // neuer Ort wird ein normaler Platz
      klick($1('.rp-flaeche'), 'Fläche');
      $1('.rp-flaeche').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 1, clientY: 1 }));
      await w(150);
      klick($1('[data-rp-tat="ort"]'), 'Neuer Ort');
      await w(250);
      $1('.modal .eingabe-feld').value = 'Schreibtisch Test';
      klick($1('.modal [data-ok]'), 'OK');
      await w(450); await t.fertig();
      const ort = Inventar.lager().orte.find((o) => o.name === 'Schreibtisch Test');
      pruef(ort && t.lesen().dinge.some((x) => x.art === 'ort' && x.bezug === ort.id), 'Neuer Ort fehlt im Plan');
      pruef(Inventar.platzText(`O:${ort.id}`) === 'Schreibtisch Test', 'Neuer Ort ist kein Platz');
      pruef(plaetze() === plaetzeVorher, 'Raumplan hat Plätze von Boxen oder Gegenständen geändert');
      pruef(Inventar.exportJson().einstellungen.some((e) => e.schluessel === 'raumplan'), 'Raumplan fehlt in der Sicherung');
      // Ansicht: zeigt, was wo steht, Suche führt zum Platz, nichts lässt sich verschieben
      const box = Speicher.alle('euroboxen')[0];
      await Inventar.platzSetzen([{ typ: 'box', id: box.id }], `O:${ort.id}`);
      klick($1('[data-rp-tat="schliessen"]') || $1('[data-rp-tat="modus"][data-modus="ansehen"]'), 'Auswahl schließen');
      await w(100);
      klick($1('[data-rp-tat="modus"][data-modus="ansehen"]'), 'Fertig');
      await w(200);
      pruef($1('.rp.ansehen') && !$1('.rp-suchfeld').hidden, 'Ansicht öffnet nicht');
      pruef($1('.rp-liste').textContent.includes('Raum') && !$1('.rp-griff'), 'Räume fehlen in der Ansicht');
      const feld = $1('[data-rp-suche]');
      feld.value = box.name;
      feld.dispatchEvent(new Event('input', { bubbles: true }));
      await w(150);
      klick($1(`[data-rp-tat="zeige"][data-platz="O:${ort.id}"]`), 'Suchtreffer');
      await w(200);
      pruef($1('.rp-ding.an') && $1(`.rp-seite [data-action="a-waehle"][data-seite="boxen"][data-id="${box.id}"]`), 'Suche zeigt den Platz nicht');
      pruef($1('.rp-zahl'), 'Anzahl fehlt im Plan');
      const vorherPlan = Speicher.einstellung('raumplan');
      ziehen('.rp-ding.an rect', 80, 0);
      await w(150); await t.fertig();
      pruef(Speicher.einstellung('raumplan') === vorherPlan, 'In der Ansicht lässt sich etwas verschieben');
      await Speicher.schreiben([{ store: 'euroboxen', put: box }]);
      // Raumname weicht aus: nie unter einem Regal oder Ort, solange eine Ecke frei ist
      const eckRaum = { name: 'Raum', x: 0, y: 0, b: 600, t: 500 };
      const eckName = t.raumSchrift(eckRaum, [{ x: 0, y: 0, b: 300, t: 100 }], 30);
      pruef(eckName.x > 300, `Raumname liegt unter dem Regal (x ${eckName.x})`);
      const voll = [[0, 0], [400, 0], [0, 400], [400, 400]].map(([x, y]) => ({ x, y, b: 200, t: 100 }));
      pruef(t.raumSchrift(eckRaum, voll, 30).x < 100, 'Alle Ecken belegt: Raumname fehlt oben links');
      // Wegweiser am Kiosk: Ziel im Plan, Platz außerhalb des Plans und Modul aus zeigen die Regal-Leiste
      const regal = t.lesen().dinge.find((x) => x.art === 'regal').bezug;
      const anderes = Inventar.lager().regale.find((r) => r.id !== regal);
      const weg = (p, o = {}) => { const h = document.createElement('div'); h.innerHTML = regalGrafik(p, { nurZiel: true, klein: true, ...o }); return h; };
      const mitPlan = weg(`R:${regal}:1`, { holen: true });
      pruef(mitPlan.querySelector('.rp-weg .rp-ziel') && mitPlan.querySelector('.rb.mit-plan') && mitPlan.querySelector('.rb-fach.hier') && !mitPlan.querySelector('.rb-raum'), 'Wegweiser zeigt das Ziel nicht im Plan');
      pruef(/Hier liegt es/.test(mitPlan.textContent) && /Hierhin/.test(weg(`R:${regal}:1`).querySelector('figcaption').textContent), 'Wegweiser nennt den Raum nicht');
      if (anderes) pruef(!weg(`R:${anderes.id}:1`).querySelector('.rp-weg') && weg(`R:${anderes.id}:1`).querySelector('.rb-raum'), 'Platz außerhalb des Plans: Regal-Leiste fehlt');
      const waehlen = weg(`R:${regal}:1`, { waehlbar: true, zeige: regal });
      pruef(waehlen.querySelector(`.rp-weg [data-action="st-regal"][data-regal="${regal}"]`), 'Rückgabe: Regal im Plan nicht antippbar');
      pruef(weg(null, { waehlbar: true }).querySelector('.rp-weg') && !weg(null, { waehlbar: true }).querySelector('.rp-ziel'), 'Rückgabe ohne Platz: Plan fehlt');
      await Speicher.setEinstellung('raumplan', JSON.stringify({ ...t.lesen(), dinge: [...t.lesen().dinge, { id: 'd99', art: 'tablet', bezug: null, name: null, x: 20, y: 20, b: 40, t: 40 }] }));
      pruef(/Du bist hier/.test(weg(`R:${regal}:1`).textContent), '„Du bist hier“ fehlt');
      // aus: Reiter weg, Plan bleibt erhalten
      await adminZu();
      await Module.schalten(n, false);
      await adminAuf();
      await tab('lager');
      pruef(!$1('.rp') && !$1('[data-action="a-lager-seite"][data-seite="raumplan"]'), 'Raumplan bleibt sichtbar, obwohl das Modul aus ist');
      pruef(t.lesen().raeume.length === 4, 'Plan beim Ausschalten verloren');
      pruef(!/rp-weg/.test(regalGrafik(`R:${regal}:1`, { nurZiel: true })), 'Wegweiser zeigt den Plan, obwohl das Modul aus ist');
      await adminZu();
      await Speicher.setEinstellung('lager', lagerVorher);
      await Speicher.setEinstellung('raumplan', '{}');
      window.__fehler.splice(0);
      return 'aus = kein Reiter · Räume, Regal, Ort · Ziehen im Raster · Rückgängig · Raum nimmt mit · Plätze unverändert · Sicherung · Ansicht mit Suche · Wegweiser am Kiosk';
    },

    /** Mail-Versand: aus = keine Knöpfe; Erinnerung nur bis zur Rückgabe, Adresse in keinem Export; Katalog ohne Namen; Grenze am Kiosk */
    async versand() {
      await adminZu();
      const n = 'versand';
      pruef(!Module.geladen(n) && !Module.slot('katalog-kopf'), 'Mail-Versand aktiv, obwohl nie eingeschaltet');
      await Module.schalten(n, true);
      await w(500);
      pruef(Module.laeuft(n), 'Mail-Versand startet nicht');
      pruef(!Module.slot('katalog-kopf'), 'Ohne App erscheint ein Mail-Knopf');
      pruef(/1\.7\.0/.test(Module.status(n).text), 'Hinweis auf die App fehlt');
      await adminAuf();
      await tab('einstellungen');
      klick($1('[data-action="a-filter"][data-gruppe="einst"][data-wert="mail"]'), 'E-Mail-Einstellungen');
      await w(300);
      pruef($1('[data-action="a-modul"][data-modul="versand"]'), 'Mail-Versand fehlt unter Einstellungen → E-Mail');
      await adminZu();
      const t = Module.schnittstelle(n)._test;
      const raus = [];
      AppMail.testErsatz(async (m2) => { raus.push(m2); }, { adresse: 'test@example.invalid' });
      pruef(/Katalog per Mail/.test(Module.slot('katalog-kopf')), 'Katalog-Knopf fehlt');
      pruef(['a@b.de', 'x.y+z@beispiel-ort.de'].every(t.adresseOk) && !['a@b', 'a b@c.de', 'a@b.de,c@d.de', 'a@b.de\nBcc:x@y.de'].some(t.adresseOk), 'Adressprüfung falsch');
      // Katalog: alle Gegenstände, kein Name, nichts gespeichert
      const km = t.katalogMail();
      const ein = Inventar.alleArtikel().find((a) => a.status !== 'ausgemustert');
      pruef(km.text.includes(ein.name) && km.html.includes('<ul'), 'Katalog-Mail unvollständig');
      // Erinnerung: Bestätigung sofort, Erinnerung am Vortag, nach der Rückgabe ist die Adresse weg
      const frei = Inventar.alleArtikel().find((a) => a.verfuegbar > 0 && !a.verbrauch && !a.pruef_gesperrt);
      const morgen = Inventar.plusTage(Inventar.heute(), 1);
      const spaeter = Inventar.plusTage(Inventar.heute(), 5);
      const v = await Inventar.ausleiheAnlegen({ person: 'Geheime Person', positionen: [{ artikel_id: frei.id, menge: 1 }], rueckgabe_geplant: spaeter });
      await t.erinnerungAnlegen(v.id, 'mitglied@example.invalid');
      pruef(raus.length === 1 && raus[0].an === 'mitglied@example.invalid' && !JSON.stringify(raus[0]).includes('Geheime Person'), 'Bestätigung falsch oder mit Name');
      pruef(!JSON.stringify(Inventar.exportJson()).includes('mitglied@example.invalid'), 'Adresse steht im Export');
      await t.pruefen();
      pruef(raus.length === 1, 'Erinnerung zu früh');
      const orig = Speicher.get('vorgaenge', v.id);
      await Speicher.schreiben([{ store: 'vorgaenge', put: { ...orig, rueckgabe_geplant: morgen } }]);
      const stunde = new Date().getHours();
      await t.pruefen();
      if (stunde >= 8 && stunde < 20) {
        pruef(raus.length === 2 && /Erinnerung/.test(raus[1].betreff), 'Erinnerung am Vortag fehlt');
        await t.pruefen();
        pruef(raus.length === 2, 'Erinnerung doppelt');
      }
      const pos = Inventar.laufendeAusleihen().find((x) => x.id === v.id);
      const pid = Speicher.alle('vorgang_positionen').find((p) => p.vorgang_id === v.id).id;
      await Inventar.rueckgabeBuchen({ positionen: [{ position_id: pid, menge: pos.positionen[0].menge }] });
      await t.pruefen();
      pruef(!t.erinnerungen().length && !localStorage.getItem('kkjr-erinnerungen').includes('mitglied@'), 'Adresse nach der Rückgabe nicht gelöscht');
      // Grenze am Kiosk
      localStorage.removeItem('kkjr-mail-kiosk');
      let erlaubt = 0;
      for (let i = 0; i < 15; i++) if (t.kioskErlaubt()) erlaubt++;
      pruef(erlaubt === 10, `Kiosk-Grenze: ${erlaubt}`);
      localStorage.removeItem('kkjr-mail-kiosk');
      AppMail.testErsatz();
      await Module.schalten(n, false);
      pruef(!Module.slot('katalog-kopf'), 'Knopf bleibt nach dem Ausschalten');
      return 'aus = keine Knöpfe · ohne App nichts · Katalog ohne Namen · Erinnerung am Vortag · Adresse nach Rückgabe weg, in keinem Export · Grenze am Kiosk';
    },

    /**
     * Fernverwaltung (Tablet-Seite des Moduls): Koppeln nur mit Code, Lesen ohne Personen, Schreiben nur Erlaubtes,
     * Konflikt bei veraltetem Stand, Seite für den Laptop mit vorgeschaltetem Modul. Ohne Android-App – Anfragen direkt.
     */
    async fremddaten() {
      // Eine manipulierte Sicherung oder ein Laptop darf am Tablet keinen Programmcode ausführen
      window.__fremdcode = 0;
      const gift = (v) => `${v}"><img src=x onerror="window.__fremdcode++">`;
      const probe = document.createElement('div');
      probe.innerHTML = gift('Gegenprobe');
      document.body.append(probe);
      await w(300);
      probe.remove();
      pruef(window.__fremdcode === 1, 'Gegenprobe schlägt nicht an');
      window.__fremdcode = 0;
      const vorher = Inventar.exportJson();
      const kopie = (x) => JSON.parse(JSON.stringify(x));
      const a = kopie(vorher.artikel.find((x) => x.status === 'verfuegbar' && x.gesamtzahl));
      const nr = Math.max(...vorher.artikel.map((x) => x.id)) + 1000;
      const boese = { ...a, id: nr, barcode: 'GIFT-1', name: gift('Giftprobe'), eurobox_id: null, gesamtzahl: gift(3), preis: gift(1), mindestbestand: gift(1), platz: gift('R:A:1') };
      const lager = JSON.stringify({ regale: [{ id: gift('A'), name: gift('Regal'), ebenen: gift(5) }], orte: [{ id: gift('o1'), name: gift('Garage') }] });
      const bild = 'data:image/png;base64,AA==';
      try {
        // Eine ganz normale Sicherung kommt Zeichen für Zeichen zurück, auch mit Anführungszeichen und < > im Text
        const normal = kopie(vorher);
        normal.artikel[0].name = 'Kabel „3 m“ <lang> & "rot"';
        normal.artikel[0].anmerkungen = '5 > 3';
        await Inventar.importJson(kopie(normal));
        const zurueck = Inventar.exportJson();
        for (const s of ['euroboxen', 'artikel', 'vorgaenge', 'vorgang_positionen', 'pakete', 'anleitungen', 'fotos', 'vormerkungen', 'foerderer']) {
          pruef(JSON.stringify(zurueck[s]) === JSON.stringify(normal[s]), `Normale Sicherung kommt verändert zurück: ${s}`);
        }
        await Inventar.importJson({
          ...kopie(vorher), artikel: [...kopie(vorher.artikel), boese], einstellungen: [{ schluessel: 'lager', wert: lager }],
          fotos: [...kopie(vorher.fotos || []), { id: `artikel:${nr}`, data: gift('data:image/png;base64,AA') }, { id: `artikel:${a.id}`, data: bild }],
        });
        const x = Speicher.get('artikel', nr);
        pruef(x && x.name === boese.name && ![x.gesamtzahl, x.preis, x.platz].some((v) => /[<>"]/.test(String(v))), 'Fremde Werte nicht entschärft');
        pruef(!Speicher.foto(`artikel:${nr}`) && Speicher.foto(`artikel:${a.id}`) === bild, 'Fotos falsch geprüft');
        pruef(!/[<"]/.test(JSON.parse(Speicher.einstellung('lager')).regale[0].id), 'Regal-Kennung nicht entschärft');
        await kioskStart();
        klick($1('[data-action="katalog-oeffnen"]'), 'Katalog');
        await w(400);
        await adminAuf();
        for (const t of ['gegenstaende', 'lager', 'etiketten']) { await tab(t); await w(300); }
        pruef(window.__fremdcode === 0, 'Fremder Programmcode wurde ausgeführt');
      } finally {
        await Inventar.importJson(vorher);
        await kioskStart();
        delete window.__fremdcode;
      }
      return 'Manipulierte Sicherung läuft nicht als Programm · normale Sicherung kommt unverändert zurück';
    },
    async fernverwaltung() {
      await adminZu();
      await Module.schalten('fern', true);
      await w(500);
      const intern = (() => { try { return Module.schnittstelle('fern')._test; } catch (e) { return null; } })();
      pruef(intern, 'Fernverwaltung: Test-Zugang fehlt');
      const anfrage = async (m2, p, b, token) => {
        const r = await intern.bearbeiten({ m: m2, p, h: token ? { 'x-fern-token': token, 'x-fern-version': APP_VERSION } : {}, b: b ? JSON.stringify(b) : '' });
        return { s: r.s, o: r.t.startsWith('application/json') ? JSON.parse(r.b) : r.b };
      };
      // ohne Code kein Koppeln, falscher Code abgelehnt
      pruef((await anfrage('POST', '/api/koppeln', { code: '000000' })).s === 403, 'Koppeln ohne aktiven Code möglich');
      intern.st.code = { code: '424242', bis: Date.now() + 60000, fehlversuche: 0 };
      pruef((await anfrage('POST', '/api/koppeln', { code: '111111' })).s === 403, 'Falscher Code angenommen');
      const k = await anfrage('POST', '/api/koppeln', { code: '424242', name: 'Selbsttest-Laptop' });
      pruef(k.s === 200 && k.o.token, `Koppeln klappt nicht: ${JSON.stringify(k.o)}`);
      pruef((await anfrage('POST', '/api/koppeln', { code: '424242' })).s === 403, 'Code ließ sich zweimal benutzen');
      const t = k.o.token;
      pruef((await anfrage('GET', '/api/stand', null, 'falsch')).s === 401, 'Lesen ohne gültige Kopplung möglich');
      // Lesen: Daten da, aber keine Personen
      const st = (await anfrage('GET', '/api/stand', null, t)).o;
      pruef(st.daten.artikel.length === Speicher.alle('artikel').length, 'Gegenstände fehlen im Stand');
      const echt = Speicher.alle('vorgaenge').find((v) => v.person);
      pruef(echt && !st.daten.vorgaenge.some((v) => v.person === echt.person), 'Namen werden an den Laptop übertragen');
      pruef(!JSON.stringify(st).includes('unterschrift:'), 'Unterschriften im Stand');
      // Schreiben: Gegenstand ja (mit Sicherung vorher), Ausleihe/PIN/Unterschrift nein
      const a = Speicher.alle('artikel')[0];
      const fp = (await anfrage('POST', '/api/schreiben', { ops: [{ store: 'artikel', put: { ...a, name: `${a.name} (Fern)` } }] }, t));
      pruef(fp.s === 200 && Speicher.get('artikel', a.id).name.endsWith('(Fern)'), `Schreiben vom Laptop klappt nicht: ${JSON.stringify(fp.o)}`);
      pruef((await Speicher.sicherungenListe()).some((x) => /Fernverwaltung/.test(x.grund)), 'Keine Sicherung vor der ersten Fern-Änderung');
      for (const op of [{ store: 'vorgaenge', put: { id: 99999, typ: 'ausleihe' } }, { store: 'einstellungen', put: { schluessel: 'admin_pin', wert: 'x' } },
        { store: 'fotos', put: { id: 'unterschrift:1', data: 'x' } }, { store: 'artikel', clear: true }]) {
        pruef((await anfrage('POST', '/api/schreiben', { ops: [op] }, t)).s === 403, `Gesperrter Auftrag durchgelassen: ${op.store}`);
      }
      // Druck-Warteschlange: Laptop legt einen Auftrag ab und kann ihn zurückziehen
      const dk = 'druckauftrag:selbsttest-1';
      const dw = JSON.stringify({ zeit: new Date().toISOString(), von: 'Selbsttest', format: 'niimbot-50x30', eintraege: [{ typ: 'artikel', id: a.id, anzahl: 2 }] });
      pruef((await anfrage('POST', '/api/schreiben', { ops: [{ store: 'einstellungen', put: { schluessel: dk, wert: dw } }] }, t)).s === 200
        && Inventar.druckauftraege().some((x) => x.schluessel === dk), 'Druckauftrag vom Laptop kommt nicht an');
      const anFoto = 'data:image/png;base64,AAAA';
      pruef((await anfrage('POST', '/api/schreiben', { ops: [{ store: 'fotos', put: { id: 'anbild:fern1234', data: anFoto } }] }, t)).s === 200, 'Foto einer Anleitung am Laptop abgewiesen');
      const giftBild = { id: 'anbild:fern1234', data: `${anFoto}"><img src=x>` };
      pruef((await anfrage('POST', '/api/schreiben', { ops: [{ store: 'fotos', put: giftBild }] }, t)).s === 400, 'Laptop darf falsches Foto speichern');
      const vorGift = JSON.parse(JSON.stringify(Speicher.get('artikel', a.id)));
      pruef((await anfrage('POST', '/api/schreiben', { ops: [{ store: 'artikel', put: { ...vorGift, gesamtzahl: '3<img src=x>' } }] }, t)).s === 200
        && Speicher.get('artikel', a.id).gesamtzahl === '3‹img src=x›', 'Werte vom Laptop werden nicht entschärft');
      await Speicher.schreiben([{ store: 'artikel', put: vorGift }]);
      pruef((await anfrage('POST', '/api/schreiben', { ops: [{ store: 'fotos', del: 'anbild:fern1234' }] }, t)).s === 200, 'Anleitungs-Foto lässt sich am Laptop nicht löschen');
      pruef((await anfrage('POST', '/api/schreiben', { ops: [{ store: 'einstellungen', del: dk }] }, t)).s === 200
        && !Inventar.druckauftraege().length, 'Druckauftrag lässt sich nicht zurückziehen');
      // zwei Geräte: getrennte Nummern-Blöcke für neue Einträge; doppelter Barcode wird am Tablet abgelehnt
      intern.st.code = { code: '434343', bis: Date.now() + 60000, fehlversuche: 0 };
      const t2 = (await anfrage('POST', '/api/koppeln', { code: '434343', name: 'Zweites Gerät' })).o.token;
      const ids1 = (await anfrage('GET', '/api/ids?store=artikel', null, t)).o.ids.artikel;
      const ids2 = (await anfrage('GET', '/api/ids?store=artikel', null, t2)).o.ids.artikel;
      pruef(ids1.length && ids2.length && !ids1.some((x) => ids2.includes(x)), 'Zwei Geräte bekommen dieselben Nummern');
      const neuId = Speicher.neueId('artikel');
      pruef(!ids1.includes(neuId) && !ids2.includes(neuId), 'Tablet vergibt eine für ein Gerät reservierte Nummer');
      const doppelt = await anfrage('POST', '/api/schreiben', { ops: [{ store: 'artikel', put: { id: ids2[0], name: 'Doppelt', gesamtzahl: 1, status: 'verfuegbar', barcode: String(a.barcode || 'X').toLowerCase() } }] }, t2);
      pruef(!a.barcode || doppelt.s === 409, 'Doppelter Barcode von einem zweiten Gerät angenommen');
      // veralteter Stand (anderer Fingerabdruck) wird abgelehnt
      const kf = await anfrage('POST', '/api/schreiben', { ops: [{ store: 'artikel', put: { ...a, name: 'veraltet' } }], basis: { [`artikel|${a.id}`]: 'alt-0' } }, t);
      pruef(kf.s === 409 && Speicher.get('artikel', a.id).name !== 'veraltet', 'Konflikt (veralteter Stand) nicht erkannt');
      // Änderung kommt als Ereignis an
      const ev = (await anfrage('GET', `/api/ereignisse?seit=${st.seq}`, null, t)).o;
      pruef(ev.aend && ev.aend.some((x) => x.store === 'artikel' && x.key === a.id), 'Änderung kommt nicht als Ereignis an');
      // Seite für den Laptop: Modul vorgeschaltet
      const seite = await anfrage('GET', '/', null);
      pruef(seite.s === 200 && seite.o.includes('KKJR_FERN_CLIENT') && seite.o.indexOf('fern.js') < seite.o.indexOf('const Speicher'), 'Laptop-Seite ohne Fern-Modul');
      // Statistik am Laptop: Seite freigegeben, aber ohne Namen (Verbände stammen aus dem Namensfeld und bleiben am Tablet)
      pruef(/FERN_SEITEN = \[[^\]]*'statistik'/.test(seite.o), 'Statistik fehlt in der Fernverwaltung');
      pruef(st.daten.vorgaenge.every((v) => !v.person || v.person === '—'), 'Laptop bekommt Namen oder Verbände');
      // Module am Laptop: nur Raumplan wird gemeldet, die Datei kommt vom Tablet
      pruef(Object.keys(JSON.parse(st.einstellungen.module)).join() === 'raumplan', 'Laptop erfährt mehr als den Raumplan-Schalter');
      pruef((await anfrage('GET', '/raumplan.js', null)).s === 200, 'raumplan.js fehlt für den Laptop');
      pruef((await anfrage('POST', '/api/schreiben', { ops: [{ store: 'einstellungen', put: { schluessel: 'module', wert: '{}' } }] }, t)).s === 403, 'Laptop darf Module schalten');
      // Markieren: am Laptop erlaubt, am Kiosk gesperrt
      pruef(/body\.fern-client \{[^}]*user-select: text/.test(seite.o) && getComputedStyle(document.body).userSelect === 'none', 'Markieren am Laptop oder Sperre am Kiosk stimmt nicht');
      // das Scanner-Feld darf am Laptop keinen Fokus holen, sonst verschwindet jede Markierung sofort wieder
      pruef(/\.pause \|\| window\.FernSpeicher\) return/.test(Scanner.focus.toString()), 'Scanner holt am Laptop den Fokus');
      await Speicher.schreiben([{ store: 'artikel', put: { ...Speicher.get('artikel', a.id), name: a.name } }]);
      await Module.schalten('fern', false);
      window.__fehler.splice(0);
      return 'Koppeln · keine Namen · nur Erlaubtes · Druck-Warteschlange · 2 Geräte: eigene Nummern, Barcode doppelt erkannt · Konflikt · Sicherung · Live';
    },

    /**
     * Bücher & Spraydosen: ISBN/Dosen erkennen, Buch nachschlagen (Internet nachgestellt), Assistent für Buch und Dose,
     * Werkzeug „erkennen“ für schon Erfasstes (Namen bleiben), Graffiti im Katalog mit Farbfamilien und ähnlichen Farben.
     */
    async buecherDosen() {
      await kioskStart();
      const pz = (z) => { let s = 0; for (let i = 0; i < 12; i++) s += Number(z[i]) * (i % 2 ? 3 : 1); return z + ((10 - (s % 10)) % 10); };
      // Erkennen
      pruef(Medien.isbn('978-3-551-55167-2') === '9783551551672' && Medien.isbn('3551551677') === '9783551551672', 'ISBN wird nicht erkannt');
      pruef(!Medien.isbn('9783551551673') && !Medien.isbn('ART-0001'), 'Falsche ISBN wird angenommen');
      await Medien.farbenLaden();
      const F = Medien.geladen();
      pruef(F.alle.length > 800, `Farbtabelle zu klein: ${F.alle.length}`);
      const montana = F.alle.find((e) => e.marke === 'montana' && e.ean && e.hex && e.familie === 'gruen');
      const m1 = Medien.dose(montana.ean);
      pruef(m1 && m1.sicher && m1.farbe.code === montana.code, 'Montana-Strichcode nicht erkannt');
      const loopCode = pz('802102500391');
      const l1 = Medien.dose(loopCode);
      pruef(l1 && l1.sicher && l1.farbe.code === 'LP-391', 'Loop-Strichcode nicht erkannt');
      pruef(/MAXI/i.test(Medien.dose(pz('802102508415')).farbe.linie), 'Loop MAXI nicht erkannt');
      pruef(Medien.dose(pz('404850099999')).marke === 'montana' && !Medien.dose(pz('404850099999')).sicher, 'Unbekannte Montana-Dose: Marke fehlt');
      pruef(!Medien.dose('ART-0001') && !Medien.dose('9783551551672'), 'Kein Dosen-Strichcode wird als Dose erkannt');
      pruef(Medien.doseAusName('Loop LP-100 weiß').farbe.code === 'LP-100', 'Dose im Namen nicht erkannt');
      // Molotow: Premium mit Strichcode, I LOVE GRAFFITI ohne Farbnummer (24 Farben, nur Marke am Strichcode erkennbar)
      const molo = F.alle.filter((e) => e.marke === 'molotow');
      const ilg = molo.filter((e) => /I LOVE GRAFFITI/.test(e.linie));
      pruef(ilg.length === 24 && ilg.some((e) => e.name === 'Bogotá Green') && ilg.find((e) => /Tunnel Black/.test(e.name)).hex === '#000000', `I LOVE GRAFFITI: ${ilg.length} Farben`);
      const premium = molo.find((e) => e.ean && e.code === '214');
      pruef(premium && Medien.dose(premium.ean).farbe === premium, 'Molotow-Strichcode nicht erkannt');
      pruef(Medien.dose(pz('425039767570')).marke === 'molotow' && !Medien.dose(pz('425039767570')).sicher, 'I-LOVE-GRAFFITI-Dose: Marke fehlt');
      pruef(Medien.doseAusName('Molotow 214').farbe === premium, 'Molotow-Nummer im Namen nicht erkannt');
      pruef(Medien.doseAusName('I Love Graffiti Berlin Yellow').farbe.hex === '#f5cd0c', 'I-LOVE-GRAFFITI-Farbe im Namen nicht erkannt');
      pruef(ilg.every((e) => e.hex), `I LOVE GRAFFITI ohne Farbwert: ${ilg.filter((e) => !e.hex).map((e) => e.name).join(', ')}`);
      pruef(Medien.doseAusName('ILG Subway Series 400 ml Glasgow Orange').farbe.hex === '#eb7206' && Medien.doseAusName('I Love Graffiti Bogota Green').sicher, 'I-LOVE-GRAFFITI-Name trotz anderer Schreibweise nicht erkannt');
      // gespeicherte Dosen ohne Farbwert: Tabelle füllt nach, auch mit früherer Schreibweise; eigene Farben bleiben unberührt
      const ilgLinie = 'I LOVE GRAFFITI Subway Series 400ml';
      pruef(Medien.farbeNachtragen({ art: 'spray', name: 'Dose', farbe: { marke: 'molotow', linie: ilgLinie, code: '', name: 'Kiyv Blue', hex: '' } })?.hex === '#0089c1', 'Farbwert bei gespeicherter Dose nicht nachgetragen');
      pruef(Medien.farbeNachtragen({ art: 'spray', name: 'I LOVE GRAFFITI Subway Series Osaka Green', farbe: null })?.hex === '#008e3d', 'Dose ohne Farbe nicht über den Namen gefunden');
      pruef(!Medien.farbeNachtragen({ art: 'spray', name: 'Dose', farbe: { marke: 'molotow', linie: ilgLinie, name: 'Berlin Yellow', hex: '#123456' } }) && !Medien.farbeNachtragen({ art: 'spray', name: 'Irgendwas', farbe: { marke: 'andere', name: 'Hausfarbe', hex: '' } }), 'Farbe fälschlich nachgetragen');
      pruef(!molo.find((e) => e.name === 'Marble').effekt, 'Molotow Marble fälschlich als Effektlack');
      pruef(Medien.familie('#1e8a3a') === 'gruen' && Medien.familie('#101010') === 'grau' && Medien.abstand('#00ff00', '#00ee00') < 10, 'Farbfamilie/Abstand falsch');

      // Internet nachstellen (keine echten Anfragen im Selbsttest)
      const echt = window.fetch;
      const anfragen = [];
      window.fetch = async (url, opt) => {
        const u = String(url);
        anfragen.push(u);
        if (u.includes('services.dnb.de')) {
          return new Response(`<?xml version="1.0"?><searchRetrieveResponse><records><record><recordData><dc xmlns:dc="http://purl.org/dc/elements/1.1/">
            <dc:title>Selbsttest-Buch : Ein Untertitel / Erika Muster. Aus dem Engl. von Max Probe</dc:title><dc:creator>Muster, Erika [Verfasser]</dc:creator>
            <dc:creator>Probe, Max [Übersetzer]</dc:creator><dc:publisher>Berlin : Testverlag</dc:publisher><dc:date>2021</dc:date><dc:language>ger</dc:language>
            <dc:format>123 S.</dc:format></dc></recordData></record></records></searchRetrieveResponse>`, { status: 200 });
        }
        if (u.includes('googleapis.com')) return new Response(JSON.stringify({ items: [{ volumeInfo: { title: 'Selbsttest-Buch', description: '<p>Ein Klappentext für den Test.</p>' } }] }), { status: 200 });
        if (u.includes('openlibrary.org') || u.includes('archive.org')) return new Response('{}', { status: 404 });
        if (u.includes('query.wikidata.org')) {
          const b = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: String(v) }]));
          return new Response(JSON.stringify({ results: { bindings: [
            b({ item: 'http://www.wikidata.org/entity/Q1', titel: 'Selbsttest-Film', jahr: 2019, dauer: '97', fsk: 'FSK 12', regie: 'Erika Muster', genres: 'Abenteuerfilm', wiki: 'https://de.wikipedia.org/wiki/Selbsttest-Film', istSerie: 0 }),
            b({ item: 'http://www.wikidata.org/entity/Q2', titel: 'Selbsttest-Film 2', jahr: 2021, fsk: 'FSK 6', istSerie: 0 }),
          ] } }), { status: 200 });
        }
        if (u.includes('de.wikipedia.org')) return new Response(JSON.stringify({ extract: 'Ein Film für den Selbsttest.' }), { status: 200 });
        return echt(url, opt);
      };
      try {
        const b = await Medien.buchSuchen('9783161484100');
        pruef(b && b.titel === 'Selbsttest-Buch' && b.untertitel === 'Ein Untertitel', `Titel falsch: ${b && b.titel}`);
        pruef(b.autoren.join() === 'Erika Muster', `Übersetzer bei den Autoren: ${b.autoren}`);
        pruef(b.verlag === 'Testverlag' && b.jahr === '2021' && b.seiten === 123 && b.beschreibung === 'Ein Klappentext für den Test.', 'Buchdaten unvollständig');
        pruef(anfragen.every((u) => /9783161484100/.test(u) || /archive\.org/.test(u)), 'Es wurde mehr als die ISBN übertragen');

        // Buch scannen → Assistent
        await adminAuf();
        await tab('gegenstaende');
        await Admin.handleScan('9783161484100');
        await w(500);
        pruef(/Buch erkannt/.test(($1('.modal') || {}).textContent || ''), 'Unbekannte ISBN: kein „Buch erkannt“');
        klick($1('[data-neu="artikel"]'), 'Buch anlegen');
        await w(800);
        pruef(($1('#w-name') || {}).value === 'Selbsttest-Buch – Ein Untertitel', `Name nicht übernommen: ${($1('#w-name') || {}).value}`);
        const weiter = async () => { klick([...document.querySelectorAll('.assistent [data-w="weiter"]')].pop(), 'Weiter'); await w(250); };
        await weiter(); // Anzahl
        pruef(!$1('#w-verbrauch'), 'Buch: Haken „Verbrauchsmaterial“ wird angeboten (Bücher werden nicht verbraucht)');
        await weiter(); // Wohin
        klick($1('[data-ortart="frei"]'), 'Ohne Box');
        await w(200);
        await weiter(); // Mittelgeber (Barcode-Schritt entfällt)
        await weiter(); // Anschaffung
        await weiter(); // Prüfen
        klick($1('[data-w="speichern"]'), 'Speichern');
        await w(700);
        const buch = Speicher.alle('artikel').find((a) => a.barcode === '9783161484100');
        pruef(buch && buch.art === 'buch' && buch.buch.autoren === 'Erika Muster' && buch.buch.verlag === 'Testverlag', 'Buch nicht richtig gespeichert');
        Modal.closeAll();

        // Dose scannen → Assistent (Farbe erkannt, Verbrauch an)
        await Admin.handleScan(loopCode);
        await w(500);
        pruef(/Spraydose erkannt/.test(($1('.modal') || {}).textContent || ''), 'Loop-Dose: kein „Spraydose erkannt“');
        klick($1('[data-neu="artikel"]'), 'Dose anlegen');
        await w(400);
        // Art wechseln leert Name und Felder; zurück zur Dose erkennt der gescannte Code die Farbe wieder
        const doseName = $1('#w-name').value;
        pruef(doseName, 'Dose: Name nicht vorgeschlagen');
        klick($1('[data-wart="film"]'), 'Film');
        await w(250);
        pruef(!$1('#w-name').value && !$1('#w-fsuche').value, `Wechsel zu Film: Feld nicht leer (${$1('#w-name').value})`);
        $1('#w-name').value = 'Getippt';
        $1('#w-name').dispatchEvent(new Event('input', { bubbles: true }));
        klick($1('[data-wart="buch"]'), 'Buch');
        await w(250);
        pruef(!$1('#w-name').value && !$1('#w-isbn').value, 'Wechsel zu Buch: Feld nicht leer');
        klick($1('[data-wart="spray"]'), 'Spraydose');
        await w(250);
        pruef($1('#w-name').value === doseName, `Zurück zur Dose: ${$1('#w-name').value}`);
        await w(800);
        pruef(/LP-391/.test(($1('.w-dose') || {}).textContent || ''), 'Farbe im Assistenten fehlt');
        await weiter();
        pruef($1('#w-verbrauch').checked, 'Dose nicht als Verbrauchsmaterial vorgeschlagen');
        await weiter();
        klick($1('[data-ortart="frei"]'), 'Ohne Box');
        await w(200);
        await weiter(); await weiter(); await weiter();
        klick($1('[data-w="speichern"]'), 'Speichern');
        await w(700);
        const dose = Speicher.alle('artikel').find((a) => a.barcode === loopCode);
        pruef(dose && dose.art === 'spray' && dose.farbe.code === 'LP-391' && dose.verbrauch && dose.mindestbestand === 1, 'Dose nicht richtig gespeichert');
        Modal.closeAll();

        // schon Erfasstes erkennen: Namen bleiben, Sicherung vorher
        await Inventar.artikelSpeichern(null, { name: 'Unsere grüne Dose', gesamtzahl: 2, barcode: montana.ean, status: 'verfuegbar' });
        await Inventar.artikelSpeichern(null, { name: 'Dose Loop LP-100', gesamtzahl: 1, status: 'verfuegbar' });
        const sicherungenVorher = (await Speicher.sicherungenListe()).length;
        klick($1('[data-action="a-erkennen"]'), 'Bücher & Dosen erkennen');
        await w(1200);
        const zeilen = document.querySelectorAll('.er-zeile').length;
        pruef(zeilen >= 2, `Werkzeug findet zu wenig: ${zeilen}`);
        klick($1('[data-er="los"]'), 'Übernehmen');
        await w(1000);
        const gruen = Speicher.alle('artikel').find((a) => a.barcode === montana.ean);
        pruef(gruen.art === 'spray' && gruen.name === 'Unsere grüne Dose' && gruen.verbrauch, 'Erkennen hat Namen geändert oder nichts gesetzt');
        pruef(Speicher.alle('artikel').find((a) => a.name === 'Dose Loop LP-100').farbe.code === 'LP-100', 'Dose im Namen nicht übernommen');
        pruef((await Speicher.sicherungenListe()).length > sicherungenVorher, 'Keine Sicherung vor dem Erkennen');

        // Film: Strichcode der Hülle → „Film (DVD/Blu-ray)“ → suchen, antippen, Medium → gespeichert mit FSK
        const filme = await Medien.filmSuchen('Selbsttest-Film [DVD]');
        pruef(filme.length === 2 && filme[0].fsk === '12' && filme[0].dauer === 97, 'Filmsuche liefert falsche Daten');
        pruef(Medien.filmTitelSauber('Findet Nemo (Special Edition) Blu-ray') === 'Findet Nemo', 'Filmtitel wird nicht gesäubert');
        const hulle = '4010232050583';
        await Admin.handleScan(hulle);
        await w(500);
        klick($1('[data-neu="film"]'), 'Film (DVD/Blu-ray)');
        await w(600);
        const fsuche = $1('#w-fsuche');
        fsuche.value = 'Selbsttest-Film';
        fsuche.dispatchEvent(new Event('input', { bubbles: true }));
        klick($1('[data-w-fsuche]'), 'Film suchen');
        await w(600);
        klick($1('[data-w-ftreffer="0"]'), 'Treffer');
        await w(600);
        klick($1('[data-w-medium="Blu-ray"]'), 'Blu-ray');
        await w(200);
        pruef(($1('#w-name') || {}).value === 'Selbsttest-Film', 'Filmtitel nicht als Name übernommen');
        await weiter(); await weiter();
        klick($1('[data-ortart="frei"]'), 'Ohne Box');
        await w(200);
        await weiter(); await weiter(); await weiter();
        klick($1('[data-w="speichern"]'), 'Speichern');
        await w(700);
        const film = Speicher.alle('artikel').find((a) => a.barcode === hulle);
        pruef(film && film.art === 'film' && film.film.fsk === '12' && film.film.medium === 'Blu-ray' && film.film.beschreibung === 'Ein Film für den Selbsttest.',
          `Film nicht richtig gespeichert: ${JSON.stringify(film && film.film)}`);
        Modal.closeAll();

        // Suche findet Autor und Farbcode
        pruef(Inventar.suchText(Speicher.get('artikel', buch.id)).includes('muster') && Inventar.suchText(dose).includes('lp-391'), 'Suche über Autor/Farbcode fehlt');
      } finally {
        window.fetch = echt;
      }

      // Katalog: Graffiti mit Farbfamilie und ähnlichen Farben
      await kioskStart();
      klick($1('[data-action="katalog-oeffnen"]'), 'Katalog');
      await w(300);
      klick($1('[data-action="kat-filter"][data-wert="spray"]'), 'Graffiti');
      await w(300);
      pruef(document.querySelectorAll('.kat-dose').length >= 3, 'Graffiti-Kacheln fehlen');
      klick($1('[data-action="kat-familie"][data-wert="gruen"]'), 'Grün');
      await w(300);
      const gruene = [...document.querySelectorAll('.kat-dose')];
      pruef(gruene.length === 1, `Farbfamilie Grün: ${gruene.length} statt 1 Kachel`);
      klick($1('[data-action="kat-filter"][data-wert="buch"]'), 'Bücher');
      await w(300);
      pruef(/Selbsttest-Buch/.test(($1('.katalog-raster') || {}).textContent || ''), 'Buch fehlt im Katalog');
      klick($1('.kat-kachel'), 'Buch-Kachel');
      await w(400);
      pruef(/Erika Muster/.test(($1('.modal') || {}).textContent || ''), 'Autor fehlt im Katalog-Detail');
      Modal.closeAll();
      klick($1('[data-action="kat-filter"][data-wert="film"]'), 'Filme');
      await w(300);
      pruef(/Selbsttest-Film/.test(($1('.katalog-raster') || {}).textContent || ''), 'Film fehlt im Katalog');
      klick($1('[data-action="kat-fsk"][data-wert="6"]'), 'bis FSK 6');
      await w(300);
      pruef(!/Selbsttest-Film/.test(($1('.katalog-raster') || {}).textContent || ''), 'FSK-12-Film erscheint unter „bis 6“');
      await kioskStart();
      return 'ISBN/Montana/Loop erkannt · Buch nachgeschlagen · Assistent Buch+Dose+Film · Erkennen ohne Namensänderung · Katalog Graffiti/Bücher/Filme (FSK)';
    },

    /**
     * Verbrauch zählen (Dosen scannen → Bestand übernehmen, Historie, Sicherung) und Wünsche aus dem Katalog (ohne Namen).
     */
    async einheitlich() {
      // Roter Faden (CLAUDE.md): Wortliste, und zwei Knöpfe einer Rückfrage heißen nie gleich
      const quelle = await (await fetch('index.html', { cache: 'no-store' })).text();
      const text = quelle.split('\n').filter((z) => !/^\s*(\/\/|\*|\/\*|<!--)/.test(z)).map((z) => z.replace(/\s\/\/\s.*$/, '')).join('\n');
      const verboten = [[/\bPersonal\b/, 'Team'], [/zurückbring/, 'zurückgeben'], [/Lagerplatz/, 'Platz'], [/\bSachen\b/, 'Gegenstände'], [/\bDinge\b/, 'Gegenstände oder Teile'], [/\bStandort\b/, 'Platz'], [/ok: 'Abbrechen/, 'Tat nennen, z. B. Verwerfen'], [/\} CSV</, 'Tabelle speichern'], [/Als Tabelle speichern/, 'Tabelle speichern'], [/\} Liste drucken</, 'Drucken']];
      for (const [muster, statt] of verboten) { const m = muster.exec(text); pruef(!m, `Wortliste: „${m && text.slice(Math.max(0, m.index - 40), m.index + 30)}“ – besser: ${statt}`); }
      const antwort = confirmDialog('Test', { ok: 'Verwerfen', nein: 'Weiter zählen', danger: true });
      await w(100);
      const knoepfe = [...Modal.top().querySelectorAll('.modal-foot button')];
      pruef(knoepfe.map((b) => b.textContent.trim()).join('|') === 'Weiter zählen|Verwerfen', 'Rückfrage zeigt die Knöpfe falsch');
      klick(knoepfe[0], 'Weiter zählen');
      pruef(await antwort === false, 'Rückfrage: „Weiter zählen“ darf nicht verwerfen');
      pruef(ZEITEN.startseite === 10000 && ZEITEN.beleg === 45000 && ZEITEN.verwaltungSperre === 300000, 'Wartezeiten stimmen nicht');
      // Kurze Aufgabe: Vormerken endet mit dem gemeinsamen Abschluss, ohne Namen, und schließt sich selbst
      await kioskStart();
      const vt = await Inventar.artikelSpeichern(null, { name: 'Faden-Test', gesamtzahl: 3, status: 'verfuegbar' });
      klick($1('[data-action="kal-oeffnen"]'), 'Kalender'); await w(300);
      klick($1('[data-action="vormerken"]'), 'Etwas vormerken'); await w(300);
      const tippe = (sel, wert) => { const f = $1(sel); pruef(f, `Feld fehlt: ${sel}`); f.value = wert; f.dispatchEvent(new Event('input', { bubbles: true })); };
      tippe('#vm-name', 'Faden-Person'); tippe('#vm-suche', 'Faden-Test'); await w(200);
      klick($1('[data-vm][data-d="1"]'), 'Stück'); await w(100);
      const dauer = ZEITEN.fensterFertigSek;
      ZEITEN.fensterFertigSek = 1;
      klick($1('#vm-ok'), 'Vormerken'); await w(400);
      ZEITEN.fensterFertigSek = dauer;
      const ff = ($1('.fenster-fertig') || {}).textContent || '';
      pruef(/Vorgemerkt!/.test(ff) && /1 Stück/.test(ff), `Abschluss nach dem Vormerken fehlt: ${ff}`);
      pruef(!ff.includes('Faden-Person'), 'Abschluss zeigt den Namen');
      await w(1000);
      pruef(!$1('.fenster-fertig'), 'Abschluss schließt sich nicht selbst');
      const vmNeu = Speicher.alle('vormerkungen').find((x) => x.person.includes('Faden-Person'));
      pruef(vmNeu, 'Vormerkung nicht gespeichert');
      await Inventar.vormerkungStornieren(vmNeu.id);
      await Inventar.artikelLoeschen(vt.id);
      await kioskStart();
      return 'Wortliste · Rückfrage · Wartezeiten · Abschluss kurzer Aufgaben';
    },

    async verbrauchWuensche() {
      await kioskStart();
      // Wunsch im Katalog abschicken
      klick($1('[data-action="katalog-oeffnen"]'), 'Katalog');
      await w(300);
      klick($1('[data-action="kat-wunsch"]'), 'Etwas wünschen');
      await w(300);
      klick($1('[data-wart="buch"]'), 'Buch');
      const feld = $1('#wunsch-text');
      feld.value = 'Gregs Tagebuch 5';
      klick($1('[data-wunsch-los]'), 'Wunsch abschicken');
      await w(400);
      pruef(/Wunsch ist angekommen/.test(($1('.fenster-fertig') || {}).textContent || ''), 'Abschluss nach dem Wunsch fehlt');
      klick($1('.fenster-fertig [data-action="modal-close"]'), 'Fertig');
      const wu = Inventar.wuensche();
      pruef(wu.length === 1 && wu[0].art === 'buch' && wu[0].text === 'Gregs Tagebuch 5' && !('person' in wu[0]), 'Wunsch nicht gespeichert');
      klick($1('[data-action="kat-wunsch"]'), 'Etwas wünschen (gleich nochmal)');
      await w(300);
      $1('#wunsch-text').value = 'Noch einer';
      klick($1('[data-wunsch-los]'), 'Wunsch abschicken');
      await w(300);
      pruef(Inventar.wuensche().length === 1, 'Zweiter Wunsch sofort danach wurde nicht gebremst');
      await kioskStart();
      // Verwaltung: Wunsch sehen und erledigen
      await adminAuf();
      pruef(Inventar.statistik().offene_wuensche === 1, 'Offener Wunsch wird nicht gezählt');
      await tab('schaeden');
      klick($1('[data-gruppe="schaeden"][data-wert="katalog"]'), 'Wünsche aus dem Katalog');
      await w(300);
      pruef(/Gregs Tagebuch 5/.test(document.body.textContent), 'Wunsch fehlt in der Verwaltung');
      klick($1('[data-action="a-wunsch"]'), 'Erledigt');
      await w(300);
      pruef(Inventar.statistik().offene_wuensche === 0, 'Wunsch lässt sich nicht erledigen');
      // Verbrauch zählen: Kreide hat 5 im Regal (Selbsttest-Kreide aus dem Prüftermin-Schritt?) – eigene Dose anlegen
      await Inventar.artikelSpeichern(null, { name: 'Zähl-Dose', gesamtzahl: 4, barcode: 'TEST-ZAEHL', verbrauch: 'ja', mindestbestand: 3, status: 'verfuegbar' });
      await tab('inventur');
      klick($1('[data-action="a-verbrauch-zaehlen"]'), 'Verbrauch zählen');
      await w(300);
      pruef($1('.vz-zeile .wert.offen'), 'Nicht Gezähltes ist nicht als offen erkennbar');
      await Admin.handleScan('TEST-ZAEHL');
      await Admin.handleScan('TEST-ZAEHL');
      await w(300);
      pruef(/1 übernehmen/.test(($1('[data-vz="los"]') || {}).textContent || ''), 'Abweichung nach dem Zählen nicht erkannt');
      const vorher = (await Speicher.sicherungenListe()).length;
      klick($1('[data-vz="los"]'), 'Übernehmen');
      await w(800);
      const a = Speicher.alle('artikel').find((x) => x.barcode === 'TEST-ZAEHL');
      pruef(a.gesamtzahl === 2 && (a.historie || []).some((h) => h.typ === 'gezaehlt'), `Bestand nicht übernommen: ${a.gesamtzahl}`);
      pruef((await Speicher.sicherungenListe()).length > vorher, 'Keine Sicherung vor dem Übernehmen');
      pruef(Inventar.einkaufsliste().some((x) => x.id === a.id), 'Gezählte Dose fehlt auf der Einkaufsliste');
      await kioskStart();
      // Gleicher Wunsch wird gezählt statt doppelt; Status und Notiz; Geplantes zählt nicht mehr als offen
      await Inventar.wunschAnlegen({ art: 'film', text: 'Findet Dorie!' });
      const zweit = await Inventar.wunschAnlegen({ art: 'film', text: 'findet   dorie' });
      const anderArt = await Inventar.wunschAnlegen({ art: 'buch', text: 'Findet Dorie' });
      const dorie = Inventar.wuensche().find((x) => x.art === 'film' && /Dorie/.test(x.text));
      pruef(zweit.stimmen === 2 && dorie.stimmen === 2 && anderArt.stimmen === 1, `Gleiche Wünsche nicht gezählt: ${dorie.stimmen}`);
      const vorPlan = Inventar.statistik().offene_wuensche;
      await Inventar.wunschSetzen(dorie.schluessel, { status: 'geplant', notiz: 'im Frühjahr' });
      const geplant = Inventar.wuensche().find((x) => x.schluessel === dorie.schluessel);
      pruef(geplant.status === 'geplant' && geplant.notiz === 'im Frühjahr' && !geplant.erledigt_am && Inventar.statistik().offene_wuensche === vorPlan - 1, 'Status „Geplant“ falsch');
      await Inventar.wunschSetzen(dorie.schluessel, { status: 'abgelehnt' });
      pruef(Inventar.wuensche().find((x) => x.schluessel === dorie.schluessel).erledigt_am, 'Abgelehnt zählt nicht als abgeschlossen');
      await Speicher.setEinstellung('wunsch:alt-123456', JSON.stringify({ zeit: '2026-10-01 10:00:00', art: 'sonst', text: 'Alter Wunsch', hex: null, erledigt_am: '2026-10-02 10:00:00' }));
      const altW = Inventar.wuensche().find((x) => x.text === 'Alter Wunsch');
      pruef(altW.status === 'erledigt' && altW.stimmen === 1, 'Alter Wunsch wird nicht richtig gelesen');
      for (const x of Inventar.wuensche().filter((y) => /Dorie|Alter Wunsch/.test(y.text))) await Inventar.wunschLoeschen(x.schluessel);
      // Tagesbericht nennt offene Wünsche, erledigte nicht mehr
      await Inventar.wunschAnlegen({ art: 'film', text: 'Berichtstest-Wunsch' });
      pruef(/WÜNSCHE AUS DEM KATALOG/.test(Mail.berichtVorschau(true)[1]) && /Berichtstest-Wunsch/.test(Mail.berichtVorschau(true)[1]), 'Offener Wunsch fehlt im Tagesbericht');
      await Inventar.wunschErledigt(Inventar.wuensche().find((x) => x.text === 'Berichtstest-Wunsch').schluessel);
      pruef(!/Berichtstest-Wunsch/.test(Mail.berichtVorschau(true)[1]), 'Erledigter Wunsch steht noch im Tagesbericht');
      // Statistik Dosen & Farben: Merkmal an der Ausleihe bleibt, auch wenn der Gegenstand später geändert wird
      const rot = await Inventar.artikelSpeichern(null, { name: 'Statistik Rot', gesamtzahl: 9, verbrauch: 'ja', mindestbestand: 1, status: 'verfuegbar', art: 'spray', farbe: { marke: 'montana', linie: 'Montana GOLD 400ml', code: 'R1', name: 'Rot Eins', hex: '#d02020' } });
      const blau = await Inventar.artikelSpeichern(null, { name: 'Statistik Blau', gesamtzahl: 9, verbrauch: 'ja', mindestbestand: 1, status: 'verfuegbar', art: 'spray', farbe: { marke: 'loop', linie: 'LOOP 400 ml', code: 'B1', name: 'Blau Eins', hex: '#1e63d6' } });
      const fv = await Inventar.ausleiheAnlegen({ person: 'Statistik-Person', positionen: [{ artikel_id: rot.id, menge: 3 }, { artikel_id: blau.id, menge: 1 }] });
      const pr = Speicher.alle('vorgang_positionen').find((p) => p.vorgang_id === fv.id && p.artikel_id === rot.id);
      pruef(pr.merkmal && pr.merkmal.art === 'spray' && pr.merkmal.hex === '#d02020', 'Farbe wird bei der Ausleihe nicht mitgespeichert');
      await Inventar.rueckgabeBuchen({ positionen: [{ position_id: pr.id, menge: 1, verbraucht: 2 }] });
      const fs = Inventar.farbStatistik({ von: null, bis: null });
      const zr = fs.top.find((x) => x.id === rot.id);
      const monatNr = fs.monate.indexOf(Inventar.heute().slice(0, 7));
      pruef(zr && zr.ausgeliehen === 3 && zr.verbraucht === 2 && fs.familien.find((x) => x.k === 'rot').ausgeliehen[monatNr] >= 3, `Farbstatistik falsch: ${JSON.stringify(zr)}`);
      pruef(fs.paare.some((p) => [p.a.id, p.b.id].includes(rot.id) && [p.a.id, p.b.id].includes(blau.id)), 'Oft zusammen fehlt');
      pruef(!JSON.stringify(fs).includes('Statistik-Person'), 'Farbstatistik enthält Personen');
      await Inventar.artikelSpeichern(rot.id, { ...Speicher.get('artikel', rot.id), farbe: { ...Speicher.get('artikel', rot.id).farbe, hex: '#1e63d6' } });
      pruef(Inventar.farbStatistik({}).top.find((x) => x.id === rot.id).hex === '#d02020', 'Spätere Änderung verfälscht die Statistik');
      pruef(Inventar.farbStatistik({ bis: '2999-12-31' }).monate.slice(-1)[0] === Inventar.heute().slice(0, 7), 'Diagramm zeigt Monate in der Zukunft');
      // Gelöschte Dosen bleiben getrennt und behalten Ausleihe und Verbrauch
      const weg1 = await Inventar.artikelSpeichern(null, { name: 'Weg Eins', gesamtzahl: 5, verbrauch: 'ja', mindestbestand: 1, status: 'verfuegbar', art: 'spray', farbe: { marke: 'loop', linie: 'LOOP 400 ml', code: 'W1', name: 'Weg Eins', hex: '#43a047' } });
      const weg2 = await Inventar.artikelSpeichern(null, { name: 'Weg Zwei', gesamtzahl: 5, verbrauch: 'ja', mindestbestand: 1, status: 'verfuegbar', art: 'spray', farbe: { marke: 'loop', linie: 'LOOP 400 ml', code: 'W2', name: 'Weg Zwei', hex: '#8e24aa' } });
      const wv = await Inventar.ausleiheAnlegen({ person: 'Statistik-Person', positionen: [{ artikel_id: weg1.id, menge: 2 }, { artikel_id: weg2.id, menge: 2 }] });
      await Inventar.rueckgabeBuchen({ positionen: Speicher.alle('vorgang_positionen').filter((p) => p.vorgang_id === wv.id).map((p) => ({ position_id: p.id, menge: 1, verbraucht: 1 })) });
      await Inventar.artikelLoeschen(weg1.id); await Inventar.artikelLoeschen(weg2.id);
      const wegZeilen = Inventar.farbStatistik({}).top.filter((x) => /^Weg /.test(x.name));
      pruef(wegZeilen.length === 2 && wegZeilen.every((x) => x.ausgeliehen === 2 && x.verbraucht === 1), `Gelöschte Dosen falsch: ${JSON.stringify(wegZeilen)}`);
      pruef(Inventar.farbStatistik({}).paare.some((p) => p.a.name === 'Weg Eins' && p.b.name === 'Weg Zwei'), 'Gelöschte Dosen fehlen bei Oft zusammen');
      // CSV: keine Objekte in Zellen, Felder späterer Zeilen fehlen nicht, keine Formeln aus Eingaben
      for (const t of ['positionen', 'artikel', 'vorgaenge']) pruef(!/object Object/.test(Inventar.exportCsv(t)), `CSV ${t} enthält Objekte`);
      pruef(/;farbe/.test(Inventar.exportCsv('positionen').split('\r\n')[0]), 'CSV ohne Spalte Farbe');
      pruef(Inventar.toCsv([{ a: 1 }, { a: '=1+1', b: -2 }]).includes("'=1+1;-2"), 'CSV schützt nicht vor Formeln');
      // Sicherung: Wünsche, Monatsstände und Lager kommen mit, PIN und Mail-Zugang nie
      await Speicher.setEinstellung('statistik:2001-01', '{"zeit":"test"}');
      const sich = Inventar.exportJson();
      const sichKeys = sich.einstellungen.map((r) => r.schluessel);
      pruef(sichKeys.includes('statistik:2001-01') && sichKeys.some((k) => k.startsWith('wunsch:')), 'Sicherung ohne Wünsche oder Monatsstände');
      pruef(!sichKeys.some((k) => /pin|mail|module|kiosk|niimbot/.test(k)), `Geheimes oder Geräte-Wert in der Sicherung: ${sichKeys}`);
      await Speicher.schreiben([{ store: 'einstellungen', del: 'statistik:2001-01' }]);
      const pinVorher = Speicher.einstellung('admin_pin');
      const { fotos: ohneFotos, ...sichOhneFotos } = sich;
      await Inventar.importJson({ ...sichOhneFotos, einstellungen: [...sich.einstellungen, { schluessel: 'admin_pin', wert: 'fremd' }] });
      pruef(Speicher.einstellung('statistik:2001-01') === '{"zeit":"test"}', 'Wiederherstellen bringt Einstellungen nicht zurück');
      pruef(Speicher.einstellung('admin_pin') === pinVorher, 'Sicherung darf die PIN nicht überschreiben');
      await Speicher.schreiben([{ store: 'einstellungen', del: 'statistik:2001-01' }]);
      // Einmal im Monat der Bestand, Zähler für Anleitungen
      const mk = `statistik:${Inventar.heute().slice(0, 7)}`;
      await Speicher.schreiben([{ store: 'einstellungen', del: mk }]);
      await Inventar.statistikMonatMerken();
      const stand1 = Speicher.einstellung(mk);
      pruef(stand1 && JSON.parse(stand1).je.spray.stueck > 0, 'Monatsstand fehlt');
      await Inventar.statistikMonatMerken();
      pruef(Speicher.einstellung(mk) === stand1, 'Monatsstand wird überschrieben');
      await Inventar.anleitungAufruf(4242); await Inventar.anleitungAufruf(4242);
      pruef(Inventar.anleitungAufrufe()[4242] === 2, 'Aufrufe werden nicht gezählt');
      await Speicher.setEinstellung('anleitung_aufrufe', '{}');
      // Mindestbestand-Vorschlag: 2 Verbrauchs-Ereignisse nötig; 10 Stück in unter 30 Tagen = 10 je Monat
      const ma = await Inventar.artikelSpeichern(null, { name: 'Selbsttest-Vorrat', gesamtzahl: 20, verbrauch: 'ja', mindestbestand: 2, status: 'verfuegbar' });
      const vorschlag = (mo) => Inventar.mindestVorschlaege(mo).find((x) => x.id === ma.id);
      await Inventar.bestandGezaehlt([{ id: ma.id, gezaehlt: 14 }]);
      pruef(!vorschlag(1), 'Vorschlag schon nach einem Ereignis');
      await Inventar.bestandGezaehlt([{ id: ma.id, gezaehlt: 10 }]);
      pruef(vorschlag(1) && vorschlag(1).vorschlag === 10 && vorschlag(2).vorschlag === 20, `Vorschlag falsch: ${JSON.stringify(vorschlag(1))}`);
      await adminAuf();
      await tab('inventur');
      klick($1('[data-action="a-mindest-pruefen"]'), 'Mindestbestand prüfen');
      await w(300);
      pruef($1(`[data-mv-id="${ma.id}"]`), 'Vorschlag fehlt im Fenster');
      pruef(!$1('[data-mv="los"]').hidden && $1('[data-mv="zu"]').hidden, 'Mit Vorschlag gehört „Übernehmen“ ins Fenster, nicht „Schließen“');
      Modal.closeAll();
      await Inventar.mindestbestaendeSetzen([{ id: ma.id, mindestbestand: 10 }]);
      const mb = Speicher.get('artikel', ma.id);
      pruef(mb.mindestbestand === 10 && mb.historie.some((h) => h.typ === 'mindest') && !vorschlag(1), 'Mindestbestand nicht übernommen');
      // Nachbestellliste: Montana-Artikelnummer, Loop-Strichcode aus der LP-Nummer
      const Ft = await Medien.farbenLaden();
      const mon = Ft.alle.find((e) => e.marke === 'montana' && e.ean && e.ean.startsWith('4048500'));
      pruef(Medien.bestellDaten(Medien.farbeFuerArtikel(mon), '').artikelnummer === mon.ean.slice(7), 'Montana-Artikelnummer fehlt');
      const lp = Ft.alle.find((e) => e.marke === 'loop' && e.code === 'LP-391' && e.linie === 'LOOP 400 ml');
      pruef(Medien.dose(Medien.bestellDaten(Medien.farbeFuerArtikel(lp), '').ean).farbe.code === 'LP-391', 'Loop-Strichcode falsch');
      pruef(Medien.bestellDaten({ marke: 'andere', name: 'x' }, 'KKJR-1').ean === '', 'Eigener Barcode als Strichcode ausgegeben');
      await adminZu();
      return 'Wunsch ohne Namen (gebremst) · in der Verwaltung erledigt · Dosen gezählt 4 → 2 mit Historie, Sicherung, Einkaufsliste · Mindestbestand-Vorschlag · Bestelldaten';
    },

    /**
     * Kiosk für Neulinge: Filme ab FSK 12 nur mit Selbstauskunft („Bist du mindestens …?“, nur die Stufe wird gespeichert);
     * bei „Wer leiht aus?“ erscheinen frühere Namen erst nach 2 Buchstaben und nur, wenn ein Wort so anfängt.
     */
    async kioskNeulinge() {
      await kioskStart();
      const film = Speicher.alle('artikel').find((a) => a.art === 'film' && Number((a.film || {}).fsk) >= 12);
      pruef(film, 'Kein FSK-Film aus dem Schritt „Bücher, Dosen & Filme“ vorhanden');
      klick(knopf(/ausleihen/i), 'Kachel „Etwas ausleihen“');
      await w(300);
      // „Nein“ → nicht in der Auswahl
      Scanner.handler(film.barcode);
      await w(400);
      pruef(/FSK|Jahren/.test(($1('.modal') || {}).textContent || ''), 'Keine Altersfrage beim FSK-Film');
      klick([...document.querySelectorAll('.modal button')].find((b) => /Abbrechen/.test(b.textContent)), 'Nein');
      await w(400);
      const inAuswahl = () => [...document.querySelectorAll('.cart-row')].some((r) => r.textContent.includes(film.name));
      pruef(!inAuswahl(), 'Film trotz „Nein“ in der Auswahl');
      // „Ja“ → in der Auswahl, wird beim zweiten Mal nicht erneut gefragt
      Scanner.handler(film.barcode);
      await w(400);
      klick([...document.querySelectorAll('.modal button')].find((b) => /Ja, ich bin/.test(b.textContent)), 'Ja');
      await w(400);
      pruef(inAuswahl(), 'Film nach „Ja“ nicht in der Auswahl');
      // Namensliste: anfangs leer, nach 2 Buchstaben nur passende
      klick($1('[data-action="zur-kasse"]'), 'Weiter');
      await w(300);
      pruef(!document.querySelectorAll('#person-liste .pl-zeile').length, 'Frühere Namen sind ohne Tippen sichtbar');
      const n = $1('#f-name');
      n.value = 'S';
      n.dispatchEvent(new Event('input', { bubbles: true }));
      await w(200);
      pruef(!document.querySelectorAll('#person-liste .pl-zeile').length, 'Namen schon nach 1 Buchstaben sichtbar');
      n.value = 'Se';
      n.dispatchEvent(new Event('input', { bubbles: true }));
      await w(200);
      const zeilen = [...document.querySelectorAll('#person-liste .pl-zeile')].map((z) => z.dataset.person);
      pruef(zeilen.length >= 1 && zeilen.every((p) => p.toLowerCase().split(/[\s–—-]+/).some((wo) => wo.startsWith('se'))), `Namensliste falsch: ${zeilen.join(', ')}`);
      n.value = 'Neuling';
      n.dispatchEvent(new Event('input', { bubbles: true }));
      klick($1('[data-action="zum-pruefen"]'), 'Weiter: Prüfen');
      await w(300);
      for (const k of document.querySelectorAll('[data-action="abhaken"]')) { k.click(); await w(80); }
      klick($1('[data-action="ausleihe-bestaetigen"]'), 'Ausleihe abschließen');
      await w(900);
      const v = Speicher.alle('vorgaenge').filter((x) => x.typ === 'ausleihe').pop();
      pruef(v && v.person === 'Neuling' && v.fsk_bestaetigt === Number(film.film.fsk), `Bestätigung nicht im Vorgang: ${v && v.fsk_bestaetigt}`);
      await kioskStart();
      return `FSK ${film.film.fsk}: „Nein“ verhindert, „Ja“ bestätigt (im Vorgang) · Namen erst ab 2 Buchstaben, nur Wortanfänge`;
    },

    /** nach einem Neustart: Daten da, Service Worker aktiv, ausgeschaltete Module nicht geladen */
    async nachNeustart() {
      await w(500);
      pruef(Speicher.alle('euroboxen').length >= 4 && Speicher.alle('vorgaenge').length >= 2, 'Daten nach Neustart weg');
      pruef(navigator.serviceWorker && navigator.serviceWorker.controller, 'Service Worker steuert die App nicht');
      pruef(!document.querySelector('script[data-modul]'), 'Ausgeschaltetes Modul wurde beim Start geladen');
      return `Daten da (${Speicher.alle('vorgaenge').length} Vorgänge), Service Worker aktiv, Module aus`;
    },

    /** Server weg: App startet trotzdem mit allen Daten (auch die Moduldatei liegt offline bereit) */
    async offline() {
      await w(500);
      pruef(typeof APP_VERSION === 'string' && Speicher.alle('euroboxen').length >= 4, 'App startet offline nicht');
      pruef(await caches.match('fern.js', { ignoreSearch: true }), 'fern.js fehlt im Offline-Speicher');
      pruef(await caches.match('farbtabellen.js', { ignoreSearch: true }), 'farbtabellen.js fehlt im Offline-Speicher');
      pruef(await caches.match('qrcode.js', { ignoreSearch: true }), 'qrcode.js fehlt im Offline-Speicher');
      pruef(await caches.match('versand.js', { ignoreSearch: true }), 'versand.js fehlt im Offline-Speicher');
      pruef(await caches.match('raumplan.js', { ignoreSearch: true }), 'raumplan.js fehlt im Offline-Speicher');
      return `offline gestartet (Version ${APP_VERSION})`;
    },

    fehler() { return window.__fehler.splice(0); },
  };
})();
