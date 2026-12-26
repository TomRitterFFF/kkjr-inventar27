/*
 * Bruchtest – NUR für den Testserver (node werkzeuge/testserver.js <port> --bruchtest), nie auf dem Tablet.
 * Unten in der Mitte ein Umschalter: Beispieldaten · Schlimmster Fall · Leer · Je 1 · 1.000 Gegenstände.
 * Die Daten gehen durch dieselbe Tür wie echte Daten (Inventar.importJson / ausleiheAnlegen) – an der App selbst wird nichts verändert.
 * Läuft auf eigenem Port = eigene Datenbank im Browser; echte Daten oder die normale Vorschau werden nicht berührt.
 * Alle Werte bleiben in den Grenzen der App (Namen 120 Zeichen, Barcode 64, Bemerkung 1000).
 */
(() => {
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  const ZUSTAENDE = [['demo', 'Beispieldaten'], ['worst', 'Schlimmster Fall'], ['leer', 'Leer'], ['eins', 'Je 1'], ['tausend', '1.000 Teile']];
  const MERKER = 'bruchtest-daten';
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const gewuenscht = new URLSearchParams(location.search).get('daten') || 'demo';
  const LEER = { euroboxen: [], artikel: [], vorgaenge: [], vorgang_positionen: [], foerderer: [], vormerkungen: [], pakete: [], inventuren: [], anleitungen: [] };
  const kopie = (x) => JSON.parse(JSON.stringify(x));
  const kuerzen = (s, n = 120) => (s.length > n ? s.slice(0, n) : s);

  async function bereit() {
    for (let i = 0; i < 300; i++) {
      try {
        // eslint-disable-next-line no-undef
        if (typeof Inventar !== 'undefined' && Inventar.alleArtikel && document.querySelector('main')) { Inventar.alleArtikel(); return; }
      } catch (e) { /* App startet noch */ }
      await w(100);
    }
    throw new Error('App nicht bereit');
  }

  /* eslint-disable no-undef */
  async function demo() {
    await Inventar.importJson(kopie(LEER));
    await Inventar.beispieldaten();
  }

  const leihbar = () => Inventar.alleArtikel().filter((a) => !a.eurobox_id && !a.verbrauch && a.status === 'verfuegbar' && a.verfuegbar > 0);

  async function worst() {
    await demo();
    const d = Inventar.exportJson();
    const boxen = [...d.euroboxen].sort((a, b) => a.id - b.id);
    const art = [...d.artikel].sort((a, b) => a.id - b.id);
    // Boxen: sehr lang (an der Grenze), sehr kurz, mit Emoji, langer Lagerort
    if (boxen[0]) boxen[0].name = kuerzen('Veranstaltungstechnik – Kabeltrommeln, Verlängerungen & Mehrfachsteckdosen (Sommerfest, Weihnachtsmarkt, Jugendkulturtage)');
    if (boxen[1]) boxen[1].name = 'Ton';
    if (boxen[2]) boxen[2].name = 'Erste-Hilfe-Koffer 🩹 DIN 13157';
    if (boxen[3]) boxen[3].lagerort = 'hinten links unter der Treppe, hinter den Getränkekisten (Schlüssel im Büro)';
    // Gegenstände: ein langes zusammengesetztes Wort ohne Trennstelle, die volle Länge, ein ganz kurzer Name, Emoji, große und kleine Zahlen
    const namen = [
      'Schutzkontaktverlängerungskabeltrommel',
      kuerzen('Bierzeltgarnitur (Tisch 220 × 50 cm + 2 Bänke), Holz natur, Gestell klappbar – bitte nur trocken lagern und nicht im Regen stehen lassen'),
      'Ei',
      'Lautsprecherstativ-Transporttasche 🎶',
      kuerzen('Beamer Epson EB-W49 inkl. HDMI-Kabel 10 m, Fernbedienung, Ersatzlampe und Transportkoffer (gepolstert, mit Rollen) – Stand 2026'),
    ];
    art.forEach((a, i) => { if (namen[i]) a.name = namen[i]; });
    const vb = art.find((a) => a.verbrauch);
    if (vb) { vb.gesamtzahl = 1250; vb.verfuegbar = 1250; }
    const einzel = art.find((a, i) => i > 4 && !a.verbrauch);
    if (einzel) { einzel.gesamtzahl = 1; einzel.verfuegbar = 1; }
    const lang = art.find((a) => a.barcode && !a.eurobox_id);
    if (lang) lang.barcode = '(01)04012345678901(10)LOT-2026-0815(21)SN-0000123456789';
    await Inventar.importJson(d);

    // Offene Ausleihen mit schwierigen Namen (über die echte Ausleihe-Funktion)
    const personen = [
      { person: kuerzen('Aleksandra Wiśniewska-Kowalczyk (Jugendfeuerwehr Musterstadt-Beispielhausen, Kinder- und Jugendring Musterland e. V.)'),
        bemerkung: 'Abholung erst nach 18 Uhr, Rückgabe übernimmt der Hausmeister. Bitte vorher anrufen, falls etwas fehlt – die Box war beim letzten Mal unvollständig und wir mussten nachkaufen.' },
      { person: 'Jo', bemerkung: '' },
      { person: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com', bemerkung: '' },
    ];
    for (const [i, p] of personen.entries()) {
      const frei = leihbar();
      const pos = frei.slice(0, i === 0 ? 3 : 1).map((a) => ({ artikel_id: a.id, menge: Math.min(a.verfuegbar, i === 0 ? 2 : 1) }));
      if (!pos.length) continue;
      await Inventar.ausleiheAnlegen({ ...p, positionen: pos, rueckgabe_geplant: i === 0 ? Inventar.plusTage(Inventar.heute(), 3) : '' });
    }
  }

  async function eins() {
    await demo();
    const d = Inventar.exportJson();
    const box = [...d.euroboxen].sort((a, b) => a.id - b.id)[0];
    const inBox = d.artikel.find((a) => box && a.eurobox_id === box.id);
    const lose = d.artikel.find((a) => !a.eurobox_id && !a.verbrauch);
    d.euroboxen = box ? [box] : [];
    d.artikel = [inBox, lose].filter(Boolean).map((a) => ({ ...a, gesamtzahl: 1, verfuegbar: 1 }));
    d.pakete = [];
    d.vormerkungen = [];
    await Inventar.importJson(d);
    const a = leihbar()[0];
    if (a) await Inventar.ausleiheAnlegen({ person: 'Jo', positionen: [{ artikel_id: a.id, menge: 1 }] });
  }

  async function tausend() {
    await demo();
    const d = Inventar.exportJson();
    const vorlage = d.artikel.find((a) => !a.eurobox_id && !a.verbrauch) || d.artikel[0];
    let id = Math.max(...d.artikel.map((a) => a.id)) + 1;
    const dinge = ['Verlängerungskabel', 'Biertischgarnitur', 'Pavillon 3 × 3 m', 'Kabeltrommel', 'Funkgerät', 'Megafon', 'Warnweste', 'Spielekiste'];
    for (let i = 0; i < 1000; i++) {
      d.artikel.push({ ...vorlage, id, name: `${dinge[i % dinge.length]} Nr. ${i + 1}`, barcode: `KKJR-T${String(i + 1).padStart(5, '0')}`,
        gesamtzahl: 1 + (i % 12), verfuegbar: 1 + (i % 12) });
      id++;
    }
    await Inventar.importJson(d);
  }
  /* eslint-enable no-undef */

  const BAUEN = { demo, worst, leer: () => Inventar.importJson(kopie(LEER)), eins, tausend }; // eslint-disable-line no-undef

  function umschalter(text) {
    const leiste = document.createElement('div');
    leiste.id = 'bruchtest';
    leiste.setAttribute('style', 'position:fixed;left:6px;bottom:6px;z-index:99999;opacity:.85;display:flex;gap:2px;padding:3px;'
      + 'background:#e3e6ea;border-radius:10px;box-shadow:0 1px 6px rgba(0,0,0,.2);font:12px system-ui,sans-serif;');
    // zugeklappt nur eine kleine Pille mit dem aktiven Datensatz – verdeckt so nichts von der App
    const knopfStil = 'border:0;border-radius:7px;padding:5px 9px;cursor:pointer;font:inherit;color:#222;';
    const pille = document.createElement('button');
    pille.type = 'button';
    pille.textContent = `Daten: ${(ZUSTAENDE.find(([k]) => k === gewuenscht) || ['', gewuenscht])[1]} ▸`;
    pille.setAttribute('style', `${knopfStil}background:#fff;font-weight:600;`);
    pille.addEventListener('click', () => { offen = !offen; zeigen(); });
    leiste.appendChild(pille);
    let offen = false;
    const wahl = [];
    const zeigen = () => { wahl.forEach((b) => { b.style.display = offen ? '' : 'none'; }); pille.textContent = pille.textContent.replace(/[▸◂]$/, offen ? '◂' : '▸'); };
    for (const [k, name] of ZUSTAENDE) {
      const b = document.createElement('button');
      wahl.push(b);
      b.type = 'button';
      b.textContent = name;
      const an = k === gewuenscht;
      b.setAttribute('style', `${knopfStil}${an ? 'background:#fff;font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.15);' : 'background:transparent;'}`);
      b.addEventListener('click', () => { const u = new URL(location.href); u.searchParams.set('daten', k); location.href = u.href; });
      leiste.appendChild(b);
    }
    zeigen();
    if (text) { offen = true; zeigen(); const s = document.createElement('span'); s.textContent = text; s.setAttribute('style', 'padding:5px 8px;color:#a33;'); leiste.appendChild(s); }
    document.body.appendChild(leiste);
  }

  (async () => {
    try {
      await bereit();
      let stand = null;
      try { stand = localStorage.getItem(MERKER); } catch (e) { /* egal */ }
      if (stand !== gewuenscht && BAUEN[gewuenscht]) {
        umschalter('lädt …');
        await BAUEN[gewuenscht]();
        try { localStorage.setItem(MERKER, gewuenscht); } catch (e) { /* egal */ }
        location.reload();
        return;
      }
      umschalter('');
    } catch (err) {
      console.warn('Bruchtest', err);
      umschalter(`Fehler: ${err.message}`);
    }
  })();
})();
