/*
 * KKJR Inventar – Zusatz-Modul Raumplan (nur geladen, wenn es eingeschaltet ist; siehe Module in index.html)
 *
 * Zeichnet die Räume von oben: Räume, Regale, sonstige Orte (Tische, Boden …), dazu Türen, Fenster und Möbel zur Orientierung.
 * Unter Lager & Plätze → Raumplan zeigt die Ansicht, was wo steht; „Plan bearbeiten“ führt zum Zeichnen (am besten am Laptop).
 *
 * Daten: eigene Einstellung „raumplan“ (kommt in die Sicherung). Alle Maße in Zentimetern, Raster 10 cm.
 *   { raeume: [{ id, name, x, y, b, t }], dinge: [{ id, art, bezug, name, x, y, b, t }] }
 *   art = regal | ort | tuer | fenster | moebel | tablet; bezug = Regal-ID bzw. Ort-ID aus den Lagerplätzen.
 * Am Kiosk zeigt der Wegweiser (Ausleihe, Rückgabe) das Ziel im Plan; steht der Platz nicht im Plan, bleibt die Regal-Leiste.
 * Der Plan sagt nur, wo ein Regal oder Ort steht. Boxen und Gegenstände behalten ihren Platz (R:A:3, O:o1), Etiketten bleiben gültig.
 */
(() => {
  'use strict';
  const SCHLUESSEL = 'raumplan';
  const RASTER = 10;
  const MASSE = { regal: [200, 50], ort: [120, 60], tuer: [90, 10], fenster: [120, 10], moebel: [100, 60], tablet: [40, 40] };
  const NAMEN = { tuer: 'Tür', fenster: 'Fenster', moebel: 'Möbelstück', tablet: 'Tablet' };
  const VORLAGE = [['Raum', 0, 0, 600, 500], ['Küche', 600, 0, 400, 250], ['Lager', 600, 250, 250, 250], ['Klo', 850, 250, 150, 250]];
  const q = (s, r = document) => r.querySelector(s);
  const st = { plan: { raeume: [], dinge: [] }, modus: null, suche: '', hier: null, wahl: null, zug: null, verlauf: [], sicht: null, kette: Promise.resolve(), offen: 0, stil: null };

  const raster = (v) => Math.round(v / RASTER) * RASTER;
  const meter = (cm) => (cm / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function lesen() {
    let o = {};
    try { o = JSON.parse(Speicher.einstellung(SCHLUESSEL) || '{}') || {}; } catch (e) { o = {}; }
    return { raeume: Array.isArray(o.raeume) ? o.raeume : [], dinge: Array.isArray(o.dinge) ? o.dinge : [] };
  }

  /** speichert der Reihe nach; ein Fehler (z. B. keine Verbindung zum Tablet) wird gemeldet, der Plan bleibt sichtbar */
  function speichern() {
    const text = JSON.stringify(st.plan);
    st.offen += 1;
    st.kette = st.kette.then(() => Speicher.setEinstellung(SCHLUESSEL, text))
      .catch((e) => Feedback.err(`Der Raumplan wurde nicht gespeichert: ${e.message}`))
      .then(() => { st.offen -= 1; });
    return st.kette;
  }
  /** jede Änderung läuft hier durch: vorher merken (Rückgängig), danach speichern und zeichnen */
  function aendern(tat) {
    st.verlauf.push(JSON.stringify(st.plan));
    if (st.verlauf.length > 30) st.verlauf.shift();
    tat();
    zeichnen();
    return speichern();
  }

  const lagerRegal = (id) => Inventar.lager().regale.find((r) => r.id === id);
  const lagerOrt = (id) => Inventar.lager().orte.find((o) => o.id === id);
  /** Regal oder Ort kann in den Lagerplätzen gelöscht worden sein: dann gehört es nicht mehr in den Plan */
  const gibtEs = (d) => (d.art === 'regal' ? Boolean(lagerRegal(d.bezug)) : d.art === 'ort' ? Boolean(lagerOrt(d.bezug)) : true);
  const dinge = () => st.plan.dinge.filter(gibtEs);
  function dingName(d) {
    if (d.art === 'regal') return (lagerRegal(d.bezug) || {}).name || '';
    if (d.art === 'ort') return (lagerOrt(d.bezug) || {}).name || '';
    return d.name || NAMEN[d.art] || '';
  }
  const gewaehlt = () => {
    if (!st.wahl) return null;
    const liste = st.wahl.typ === 'raum' ? st.plan.raeume : st.plan.dinge;
    return liste.find((x) => x.id === st.wahl.id) || null;
  };
  function neueId(buchstabe) {
    const alle = [...st.plan.raeume, ...st.plan.dinge].map((x) => Number(String(x.id).slice(1)) || 0);
    return `${buchstabe}${Math.max(0, ...alle) + 1}`;
  }
  const mitte = (x) => [x.x + x.b / 2, x.y + x.t / 2];
  const liegtIn = (d, r) => { const [mx, my] = mitte(d); return mx >= r.x && mx <= r.x + r.b && my >= r.y && my <= r.y + r.t; };

  function grenzen(raeume = st.plan.raeume, liste = dinge()) {
    const alle = [...raeume, ...liste];
    if (!alle.length) return { x: 0, y: 0, b: 1000, t: 500 };
    const x = Math.min(...alle.map((a) => a.x));
    const y = Math.min(...alle.map((a) => a.y));
    return { x, y, b: Math.max(...alle.map((a) => a.x + a.b)) - x, t: Math.max(...alle.map((a) => a.y + a.t)) - y };
  }

  /** Raumname in die erste freie Ecke des Raums; sind alle belegt, oben links (er liegt immer obenauf) */
  function raumSchrift(r, liste, groesse) {
    const b = r.name.length * groesse * 0.62;
    const h = groesse * 1.3;
    const rand = groesse * 0.5;
    const links = r.x + rand;
    const rechts = r.x + r.b - rand - b;
    const oben = r.y + rand;
    const unten = r.y + r.t - rand - h;
    const ecken = [[links, oben], [rechts, oben], [links, unten], [rechts, unten]];
    const [x, y] = ecken.find(([ex, ey]) => !liste.some((d) => d.x < ex + b && d.x + d.b > ex && d.y < ey + h && d.y + d.t > ey)) || ecken[0];
    return { x, y: y + groesse };
  }
  const raumName = (r, liste, groesse, klasse = '') => {
    const p = raumSchrift(r, liste, groesse);
    return `<text class="rp-name ${klasse}" x="${p.x}" y="${p.y}" font-size="${groesse}">${esc(r.name)}</text>`;
  };

  // ---------- Was steht wo? ----------
  /** Plätze eines Regals (oberste Ebene zuerst) bzw. eines Orts: [[Platz-Schlüssel, Überschrift]] */
  function plaetzeVon(d) {
    if (d.art === 'ort') return [[`O:${d.bezug}`, '']];
    if (d.art !== 'regal') return [];
    const r = lagerRegal(d.bezug);
    const ebenen = Array.from({ length: r ? r.ebenen : 0 }, (_, i) => i + 1);
    if (Inventar.lager().ebene1 === 'unten') ebenen.reverse();
    return ebenen.map((e) => [`R:${d.bezug}:${e}`, `Ebene ${e}`]);
  }
  const teile = (karte, p) => { const x = karte.get(p); return x ? x.boxen.length + x.artikel.length : 0; };
  const anzahl = (karte, d) => plaetzeVon(d).reduce((n, [p]) => n + teile(karte, p), 0);
  const raumVon = (d) => st.plan.raeume.find((r) => liegtIn(d, r)) || null;
  const imRaum = (r) => dinge().filter((d) => raumVon(d) === r);
  const teileText = (n) => (n ? `${n} ${n === 1 ? 'Teil' : 'Teile'}` : 'leer');

  const chip = (x, typ) => `<button type="button" class="platz-chip ${typ}" data-action="a-waehle" data-seite="${typ === 'box' ? 'boxen' : 'gegenstaende'}" data-id="${x.id}" title="${esc(x.name)}">
    ${typ === 'box' ? Icon.box : Icon.tag}<span>${esc(x.name)}</span></button>`;
  function inhaltHtml(d, karte) {
    const teilHtml = plaetzeVon(d).map(([p, titel]) => {
      const x = karte.get(p) || { boxen: [], artikel: [] };
      if (!teile(karte, p) && p !== st.hier) return '';
      return `${titel ? `<h4 class="${p === st.hier ? 'rp-hier' : ''}">${esc(titel)}</h4>` : ''}
        <div class="platz-chips">${x.boxen.map((b) => chip(b, 'box')).join('')}${x.artikel.map((a) => chip(a, 'artikel')).join('')}</div>`;
    }).join('');
    return teilHtml || leerZeile('Hier steht noch nichts.');
  }

  /** Suche nach Boxen und Gegenständen; Gegenstände in einer Box stehen dort, wo die Box steht */
  function suchen(text) {
    const t = text.toLowerCase();
    const passt = (x) => `${x.name} ${x.barcode || ''}`.toLowerCase().includes(t);
    const boxen = Speicher.alle('euroboxen').filter(passt).map((b) => ({ typ: 'box', name: b.name, platz: b.platz }));
    const artikel = Speicher.alle('artikel').filter((a) => a.status !== 'ausgemustert' && passt(a)).map((a) => {
      const box = a.eurobox_id ? Speicher.get('euroboxen', a.eurobox_id) : null;
      return { typ: 'artikel', name: a.name, platz: box ? box.platz : a.platz, box: box ? box.name : '' };
    });
    return [...boxen, ...artikel].slice(0, 30);
  }
  const dingZuPlatz = (p) => {
    const m = /^R:([^:]+):|^O:(.+)$/.exec(p || '');
    return m ? dinge().find((d) => (m[1] ? d.art === 'regal' && d.bezug === m[1] : d.art === 'ort' && d.bezug === m[2])) || null : null;
  };

  function ansehenHtml() {
    const { karte, ohnePlatz } = Inventar.regalBelegung();
    const bearbeiten = `<button type="button" class="btn ghost" data-rp-tat="modus" data-modus="zeichnen">${Icon.edit} Plan bearbeiten</button>`;
    const schliessen = `<button type="button" class="btn primary" data-rp-tat="schliessen">Schließen</button>`;
    if (st.suche.trim().length >= 2) {
      const liste = suchen(st.suche.trim());
      return `<div class="rp-liste"><h3>Gefunden</h3>${liste.length ? `<div class="rp-offen">${liste.map((x) => {
        const d = dingZuPlatz(x.platz);
        const wo = [x.box ? `in „${x.box}“` : '', x.platz ? Inventar.platzText(x.platz) : 'kein fester Platz', x.platz && !d ? 'noch nicht im Plan' : ''].filter(Boolean).join(' · ');
        return `<button type="button" class="btn ghost rp-treffer" data-rp-tat="zeige" data-platz="${esc(x.platz || '')}" ${d ? '' : 'disabled'}>
          ${x.typ === 'box' ? Icon.box : Icon.tag}<span><b>${esc(x.name)}</b><small>${esc(wo)}</small></span></button>`;
      }).join('')}</div>` : leerZeile('Nichts gefunden. Prüfe die Schreibweise oder suche nach dem Barcode.')}</div>
        <div class="rp-fuss">${bearbeiten}</div>`;
    }
    const x = gewaehlt();
    if (x && st.wahl.typ === 'ding') {
      const r = raumVon(x);
      const lagerplatz = ['regal', 'ort'].includes(x.art);
      return `<div class="rp-liste"><h3>${esc(dingName(x))}</h3>
          <p class="meta">${esc(r ? r.name : 'außerhalb der Räume')}${lagerplatz ? ` · ${teileText(anzahl(karte, x))}` : ''}</p>
          ${lagerplatz ? inhaltHtml(x, karte) : leerZeile('Das zeigt nur, wo was ist.')}</div>
        <div class="rp-fuss">${bearbeiten}${schliessen}</div>`;
    }
    if (x) {
      const drin = imRaum(x).filter((d) => ['regal', 'ort'].includes(d.art));
      return `<div class="rp-liste"><h3>${esc(x.name)}</h3>
          ${drin.length ? drin.map((d) => `<h4>${esc(dingName(d))}</h4>${d.art === 'regal'
            ? `<p class="meta"><button type="button" class="btn small ghost" data-rp-tat="waehle" data-typ="ding" data-id="${esc(d.id)}">${teileText(anzahl(karte, d))} ansehen</button></p>`
            : inhaltHtml(d, karte)}`).join('') : leerZeile('In diesem Raum steht noch kein Regal und kein Ort.')}</div>
        <div class="rp-fuss">${bearbeiten}${schliessen}</div>`;
    }
    const lose = dinge().filter((d) => !raumVon(d) && anzahl(karte, d)).reduce((n, d) => n + anzahl(karte, d), 0);
    const drin = new Set(dinge().flatMap((d) => plaetzeVon(d).map(([p]) => p)));
    const nichtImPlan = [...karte.keys()].filter((p) => !drin.has(p)).reduce((n, p) => n + teile(karte, p), 0);
    const ohne = ohnePlatz.boxen.length + ohnePlatz.artikel.length;
    return `<div class="rp-liste"><h3>Räume</h3>
        <div class="rp-offen">${st.plan.raeume.map((r) => `<button type="button" class="btn ghost rp-treffer" data-rp-tat="waehle" data-typ="raum" data-id="${esc(r.id)}">
          ${Icon.pin}<span><b>${esc(r.name)}</b><small>${teileText(imRaum(r).reduce((n, d) => n + anzahl(karte, d), 0))}</small></span></button>`).join('')}</div>
        ${nichtImPlan + lose ? `<p class="meta rp-hinweis">${teileText(nichtImPlan + lose)} auf Plätzen, die noch in keinem Raum stehen.</p>` : ''}
        ${ohne ? `<p class="meta rp-hinweis">${teileText(ohne)} ohne festen Platz.</p>` : ''}</div>
      <div class="rp-fuss">${bearbeiten}</div>`;
  }

  // ---------- Wegweiser am Kiosk ----------
  /** Plan von oben mit Ziel; liest den gespeicherten Plan (der Editor kann gerade etwas anderes zeigen) */
  function wegweiser({ platz, holen, waehlbar, zeige }) {
    const plan = lesen();
    if (!plan.raeume.length) return '';
    const liste = plan.dinge.filter(gibtEs);
    const m = /^R:([^:]+):|^O:(.+)$/.exec(platz || '');
    const ziel = m ? liste.find((d) => (m[1] ? d.art === 'regal' && d.bezug === m[1] : d.art === 'ort' && d.bezug === m[2])) : null;
    if (platz && !ziel) return '';
    if (!platz && !waehlbar) return '';
    const g = grenzen(plan.raeume, liste);
    const rand = Math.max(g.b, g.t) * 0.04 + 10;
    const s = { x: g.x - rand, y: g.y - rand, b: g.b + 2 * rand, t: g.t + 2 * rand };
    const fs = Math.max(s.b, s.t) / 26;
    const zielRaum = ziel ? plan.raeume.find((r) => liegtIn(ziel, r)) : null;
    const raum = (r) => `<g class="rp-raum ${r === zielRaum ? 'hier' : ''}"><rect x="${r.x}" y="${r.y}" width="${r.b}" height="${r.t}"/></g>`;
    const ding = (d) => {
      if (d.art === 'tablet') {
        const [mx, my] = mitte(d);
        const halb = fs * 2.6; // halbe Textbreite: die Beschriftung bleibt im Bild, auch wenn das Tablet an der Wand hängt
        const tx = Math.min(Math.max(mx, s.x + halb), s.x + s.b - halb);
        const ty = my - fs * 0.85 < s.y + fs ? my + fs * 1.6 : my - fs * 0.85;
        return `<g class="rp-du"><circle cx="${mx}" cy="${my}" r="${fs * 0.55}"/><text x="${tx}" y="${ty}" text-anchor="middle" font-size="${fs * 0.85}">Du bist hier</text></g>`;
      }
      const platzDing = ['regal', 'ort'].includes(d.art);
      const wahlId = d.art === 'regal' ? d.bezug : 'O';
      const tippbar = waehlbar && platzDing;
      // große Trefferfläche: im kleinen Plan wäre ein Regal sonst nur fingerbreit
      const rand2 = fs;
      return `<g class="rp-ding rp-${esc(d.art)} ${d === ziel ? 'rp-ziel' : ''} ${tippbar && zeige === wahlId ? 'gezeigt' : ''}"${tippbar ? ` data-action="st-regal" data-regal="${esc(wahlId)}" role="button" aria-label="${esc(dingName(d))}"` : ''}>
        <rect x="${d.x}" y="${d.y}" width="${d.b}" height="${d.t}" rx="${Math.min(4, d.t / 4)}"/>
        ${d.art === 'regal' ? `<text x="${d.x + d.b / 2}" y="${d.y + d.t / 2 + fs * 0.34}" text-anchor="middle" font-size="${fs}">${esc(d.bezug)}</text>` : ''}
        ${tippbar ? `<rect class="rp-tippen" x="${d.x - rand2}" y="${d.y - rand2}" width="${d.b + 2 * rand2}" height="${d.t + 2 * rand2}"/>` : ''}</g>`;
    };
    const abstand = fs * 0.5;
    const ring = ziel ? `<rect class="rp-ring" x="${ziel.x - abstand}" y="${ziel.y - abstand}" width="${ziel.b + 2 * abstand}" height="${ziel.t + 2 * abstand}" rx="${abstand}"/>` : '';
    // das Ziel zuletzt zeichnen, damit nichts darüber liegt
    const reihe = [...liste.filter((d) => d !== ziel), ...(ziel ? [ziel] : [])];
    return `<figure class="rp-weg">
      <svg viewBox="${s.x} ${s.y} ${s.b} ${s.t}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Plan der Räume von oben">
        ${plan.raeume.map(raum).join('')}${reihe.map(ding).join('')}${ring}${plan.raeume.map((r) => raumName(r, liste, fs, r === zielRaum ? 'hier' : '')).join('')}</svg>
      ${zielRaum ? `<figcaption>${holen ? 'Hier liegt es' : 'Hierhin'}: <b>${esc(zielRaum.name)}</b></figcaption>` : ''}</figure>`;
  }

  // ---------- Zeichnen ----------
  function sichtBerechnen() {
    const g = grenzen();
    const rand = Math.max(g.b, g.t) * 0.06 + 20;
    st.sicht = { x: g.x - rand, y: g.y - rand, b: g.b + 2 * rand, t: g.t + 2 * rand };
  }

  function bild() {
    const s = st.sicht;
    const fs = Math.max(s.b, s.t) / 36; // Schriftgröße im Maßstab des Plans
    const istWahl = (typ, id) => st.wahl && st.wahl.typ === typ && st.wahl.id === id;
    const ansehen = st.modus === 'ansehen';
    const karte = ansehen ? Inventar.regalBelegung().karte : null;
    const zahl = (d) => {
      const n = ansehen ? anzahl(karte, d) : 0;
      return n ? `<g class="rp-zahl"><circle cx="${d.x + d.b}" cy="${d.y}" r="${fs * 0.85}"/><text x="${d.x + d.b}" y="${d.y + fs * 0.34}" text-anchor="middle" font-size="${fs * 0.9}">${n}</text></g>` : '';
    };
    const raum = (r) => `<g class="rp-raum ${istWahl('raum', r.id) ? 'an' : ''}" data-rp-typ="raum" data-rp-id="${esc(r.id)}">
      <rect x="${r.x}" y="${r.y}" width="${r.b}" height="${r.t}"/></g>`;
    const ding = (d) => {
      const name = dingName(d);
      const passt = name.length * fs * 0.56 <= d.b; // zu lange Namen: Regale zeigen ihr Kürzel, sonst abgeschnitten
      const kurz = passt ? name : d.art === 'regal' ? d.bezug : `${name.slice(0, Math.max(1, Math.floor(d.b / (fs * 0.56)) - 1))}…`;
      const beschriftet = !['tuer', 'fenster'].includes(d.art); // das Tablet heißt am Kiosk „Du bist hier“
      return `<g class="rp-ding rp-${esc(d.art)} ${istWahl('ding', d.id) ? 'an' : ''}" data-rp-typ="ding" data-rp-id="${esc(d.id)}">
        <title>${esc(name)}</title><rect x="${d.x}" y="${d.y}" width="${d.b}" height="${d.t}" rx="${Math.min(4, d.t / 4)}"/>
        ${beschriftet ? `<text x="${d.x + d.b / 2}" y="${d.y + d.t / 2 + fs * 0.34}" text-anchor="middle" font-size="${fs}">${esc(kurz)}</text>` : ''}${zahl(d)}</g>`;
    };
    const x = gewaehlt();
    const groesse = fs * 1.5;
    const griff = x && !ansehen ? `<rect class="rp-griff" data-rp-griff="1" x="${x.x + x.b - groesse / 2}" y="${x.y + x.t - groesse / 2}" width="${groesse}" height="${groesse}" rx="${groesse / 4}"/>` : '';
    return `<svg class="rp-svg" viewBox="${s.x} ${s.y} ${s.b} ${s.t}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Raumplan von oben">
      ${st.plan.raeume.map(raum).join('')}${dinge().map(ding).join('')}${st.plan.raeume.map((r) => raumName(r, dinge(), fs * 1.15)).join('')}${griff}</svg>`;
  }

  function flaecheHtml() {
    if (st.plan.raeume.length || dinge().length) return bild();
    return `<div class="rp-leer">${Icon.pin}<p><b>Noch kein Raumplan.</b> Lege eure vier Räume an und zieh sie danach an die richtige Stelle.</p>
      <button type="button" class="btn primary big" data-rp-tat="vorlage">${Icon.plus} Küche, Raum, Lager und Klo anlegen</button></div>`;
  }

  function seiteHtml() {
    if (st.modus === 'ansehen') return ansehenHtml();
    const x = gewaehlt();
    const zurueck = `<button type="button" class="btn ghost" data-rp-tat="rueckgaengig" ${st.verlauf.length ? '' : 'disabled'}>${Icon.back} Rückgängig</button>`;
    if (x) {
      const raum = st.wahl.typ === 'raum';
      const lagerplatz = !raum && ['regal', 'ort'].includes(x.art);
      return `<div class="rp-liste">
          <h3>${esc(raum ? x.name : dingName(x))}</h3>
          <p class="meta">${meter(x.b)} × ${meter(x.t)} m. Ziehen verschiebt, das Quadrat an der Ecke ändert die Größe.</p>
          ${raum ? '<p class="meta">Was im Raum steht, wandert beim Verschieben mit.</p>' : ''}
          ${lagerplatz ? '<p class="meta">Der Name kommt aus Lager & Plätze → Einrichten.</p>' : ''}
          <div class="rp-knoepfe">
            ${raum ? '' : `<button type="button" class="btn ghost" data-rp-tat="drehen">${Icon.umraeumen} Drehen</button>`}
            ${lagerplatz ? '' : `<button type="button" class="btn ghost" data-rp-tat="umbenennen">${Icon.edit} Umbenennen</button>`}
            <button type="button" class="btn ghost ${raum ? 'danger-text' : ''}" data-rp-tat="entfernen">${raum ? `${Icon.trash} Raum löschen` : `${Icon.x} Aus dem Plan nehmen`}</button>
          </div>
        </div>
        <div class="rp-fuss">${zurueck}<button type="button" class="btn primary" data-rp-tat="schliessen">Schließen</button></div>`;
    }
    const l = Inventar.lager();
    const drin = new Set(dinge().map((d) => `${d.art}:${d.bezug}`));
    const offen = [...l.regale.map((r) => ['regal', r.id, r.name, Icon.regal]), ...l.orte.map((o) => ['ort', o.id, o.name, Icon.pin])]
      .filter(([art, id]) => !drin.has(`${art}:${id}`));
    const hatRaum = st.plan.raeume.length > 0;
    return `<div class="rp-liste">
        <h3>Noch nicht im Plan</h3>
        ${offen.length ? `<p class="meta">Antippen stellt es in den Plan, dann an die richtige Stelle ziehen.</p>
          <div class="rp-offen">${offen.map(([art, id, name, ic]) => `<button type="button" class="btn ghost" data-rp-tat="setzen" data-art="${art}" data-bezug="${esc(id)}" ${hatRaum ? '' : 'disabled'}>${ic} <span>${esc(name)}</span></button>`).join('')}</div>`
          : leerZeile('Alle Regale und Orte stehen im Plan.')}
        <h3>Dazu zeichnen</h3>
        <div class="rp-knoepfe">
          <button type="button" class="btn ghost" data-rp-tat="ort" ${hatRaum ? '' : 'disabled'}>${Icon.pin} Neuer Ort (Tisch, Boden …)</button>
          <button type="button" class="btn ghost" data-rp-tat="raum">${Icon.plus} Raum</button>
          <button type="button" class="btn ghost" data-rp-tat="zeug" data-art="tuer" ${hatRaum ? '' : 'disabled'}>${Icon.plus} Tür</button>
          <button type="button" class="btn ghost" data-rp-tat="zeug" data-art="fenster" ${hatRaum ? '' : 'disabled'}>${Icon.plus} Fenster</button>
          <button type="button" class="btn ghost" data-rp-tat="zeug" data-art="moebel" ${hatRaum ? '' : 'disabled'}>${Icon.plus} Möbelstück</button>
          ${dinge().some((d) => d.art === 'tablet') ? '' : `<button type="button" class="btn ghost" data-rp-tat="zeug" data-art="tablet" ${hatRaum ? '' : 'disabled'}>${Icon.plus} Tablet („Du bist hier“)</button>`}
        </div>
      </div>
      <div class="rp-fuss">${zurueck}${hatRaum ? '<button type="button" class="btn primary" data-rp-tat="modus" data-modus="ansehen">Fertig</button>' : ''}</div>`;
  }

  function zeichnen() {
    const f = q('.rp-flaeche');
    if (!f) return;
    if (!st.zug) sichtBerechnen();
    f.innerHTML = flaecheHtml();
    const s = q('.rp-inhalt');
    if (s) s.innerHTML = seiteHtml();
    q('.rp').classList.toggle('ansehen', st.modus === 'ansehen');
    const feld = q('.rp-suchfeld');
    if (feld) feld.hidden = st.modus !== 'ansehen';
  }

  function suchfeldLeeren() {
    st.suche = '';
    const f = q('[data-rp-suche]');
    if (f) f.value = '';
  }

  // ---------- Ziehen (Maus und Finger) ----------
  function punkt(m, e) {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
  }
  function druck(e) {
    const flaeche = e.target.closest && e.target.closest('.rp-flaeche');
    const svg = flaeche && q('.rp-svg', flaeche);
    if (!svg) return;
    const griff = e.target.closest('[data-rp-griff]');
    const g = e.target.closest('[data-rp-typ]');
    st.hier = null;
    if (!griff && !g) { st.wahl = null; return zeichnen(); }
    if (st.modus === 'ansehen') { st.wahl = { typ: g.dataset.rpTyp, id: g.dataset.rpId }; suchfeldLeeren(); return zeichnen(); }
    if (!griff) st.wahl = { typ: g.dataset.rpTyp, id: g.dataset.rpId };
    const x = gewaehlt();
    if (!x) return;
    const m = svg.getScreenCTM().inverse();
    const mit = !griff && st.wahl.typ === 'raum' ? st.plan.dinge.filter((d) => liegtIn(d, x)).map((d) => ({ d, x: d.x, y: d.y })) : [];
    st.zug = { griff: Boolean(griff), m, start: punkt(m, e), x: x.x, y: x.y, b: x.b, t: x.t, mit, vorher: JSON.stringify(st.plan), bewegt: false };
    // das Bild wird beim Ziehen neu gezeichnet; der Finger bleibt an der Fläche
    try { flaeche.setPointerCapture(e.pointerId); } catch (x) { /* Maus ohne Zeiger-Kennung: Ziehen geht trotzdem */ }
    e.preventDefault();
    zeichnen();
  }
  function zug(e) {
    const z = st.zug;
    const x = z && gewaehlt();
    if (!x) return;
    const p = punkt(z.m, e);
    const dx = raster(p.x - z.start.x);
    const dy = raster(p.y - z.start.y);
    if (!dx && !dy && !z.bewegt) return;
    z.bewegt = true;
    if (z.griff) {
      x.b = Math.max(RASTER, z.b + dx);
      x.t = Math.max(RASTER, z.t + dy);
    } else {
      x.x = z.x + dx;
      x.y = z.y + dy;
      for (const a of z.mit) { a.d.x = a.x + dx; a.d.y = a.y + dy; }
    }
    zeichnen();
  }
  function los() {
    const z = st.zug;
    if (!z) return;
    st.zug = null;
    if (z.bewegt) {
      st.verlauf.push(z.vorher);
      if (st.verlauf.length > 30) st.verlauf.shift();
      speichern();
    }
    zeichnen();
  }

  // ---------- Knöpfe ----------
  /** neue Dinge landen in der Mitte des gewählten Raums, sonst des ersten */
  function zielRaum() {
    const x = gewaehlt();
    return (st.wahl && st.wahl.typ === 'raum' && x) || st.plan.raeume[0];
  }
  function dingDazu(art, bezug, name = null) {
    const [b, t] = MASSE[art];
    const r = zielRaum();
    const [mx, my] = mitte(r);
    const d = { id: neueId('d'), art, bezug, name, x: raster(mx - b / 2), y: raster(my - t / 2), b, t };
    return aendern(() => { st.plan.dinge.push(d); st.wahl = { typ: 'ding', id: d.id }; });
  }

  const TATEN = {
    vorlage: () => aendern(() => {
      st.plan.raeume = VORLAGE.map(([name, x, y, b, t], i) => ({ id: `r${i + 1}`, name, x, y, b, t }));
    }),
    async raum() {
      const name = String(await eingabeDialog('Neuer Raum', 'Wie heißt der Raum?', 'z. B. Flur') || '').trim().slice(0, 40);
      if (!name) return;
      const g = grenzen();
      const r = { id: neueId('r'), name, x: st.plan.raeume.length ? raster(g.x + g.b + 20) : 0, y: st.plan.raeume.length ? raster(g.y) : 0, b: 300, t: 300 };
      await aendern(() => { st.plan.raeume.push(r); st.wahl = { typ: 'raum', id: r.id }; });
    },
    setzen: (el) => dingDazu(el.dataset.art, el.dataset.bezug),
    async ort() {
      const name = String(await eingabeDialog('Neuer Ort', 'Wie heißt der Ort?', 'z. B. Schreibtisch oder Boden neben der Tür') || '').trim().slice(0, 60);
      if (!name) return;
      const l = Inventar.lager();
      const vorher = new Set(l.orte.map((o) => o.id));
      await Inventar.lagerSpeichern({ ...l, orte: [...l.orte, { name }] });
      const neu = Inventar.lager().orte.find((o) => !vorher.has(o.id));
      if (neu) await dingDazu('ort', neu.id);
    },
    async zeug(el) {
      const art = el.dataset.art;
      if (art !== 'moebel') return dingDazu(art, null);
      const name = String(await eingabeDialog('Neues Möbelstück', 'Wie heißt es? Es zeigt nur, wo was ist, und nimmt keine Gegenstände auf.', 'z. B. Sofa') || '').trim().slice(0, 40);
      return name ? dingDazu(art, null, name) : null;
    },
    drehen: () => aendern(() => {
      const d = gewaehlt();
      const [mx, my] = mitte(d);
      [d.b, d.t] = [d.t, d.b];
      d.x = raster(mx - d.b / 2);
      d.y = raster(my - d.t / 2);
    }),
    async umbenennen() {
      const x = gewaehlt();
      const name = String(await eingabeDialog('Umbenennen', 'Wie soll es heißen?', x.name || '') || '').trim().slice(0, 40);
      if (name) await aendern(() => { x.name = name; });
    },
    async entfernen() {
      const x = gewaehlt();
      if (st.wahl.typ === 'raum') {
        if (!(await confirmDialog(`Raum „${x.name}“ aus dem Plan löschen? Was darin steht, bleibt im Plan.`, { ok: 'Raum löschen', danger: true }))) return;
        await aendern(() => { st.plan.raeume = st.plan.raeume.filter((r) => r !== x); st.wahl = null; });
      } else {
        await aendern(() => { st.plan.dinge = st.plan.dinge.filter((d) => d !== x); st.wahl = null; });
      }
    },
    rueckgaengig() {
      const alt = st.verlauf.pop();
      if (!alt) return null;
      st.plan = JSON.parse(alt);
      st.wahl = null;
      zeichnen();
      return speichern();
    },
    schliessen() { st.wahl = null; st.hier = null; zeichnen(); },
    modus(el) { st.modus = el.dataset.modus; st.wahl = null; st.hier = null; suchfeldLeeren(); zeichnen(); },
    waehle(el) { st.wahl = { typ: el.dataset.typ, id: el.dataset.id }; st.hier = null; zeichnen(); },
    zeige(el) {
      const d = dingZuPlatz(el.dataset.platz);
      if (!d) return;
      st.wahl = { typ: 'ding', id: d.id };
      st.hier = el.dataset.platz;
      suchfeldLeeren();
      zeichnen();
    },
  };

  function klick(e) {
    const el = e.target.closest && e.target.closest('[data-rp-tat]');
    if (!el || el.disabled || !TATEN[el.dataset.rpTat]) return;
    Promise.resolve(TATEN[el.dataset.rpTat](el)).catch((err) => Feedback.err(err.message));
  }

  function tippen(e) {
    if (!e.target.matches || !e.target.matches('[data-rp-suche]')) return;
    st.suche = e.target.value;
    st.wahl = null;
    st.hier = null;
    zeichnen();
  }

  // ---------- Einbindung ----------
  function slot(ort, daten) {
    if (ort === 'wegweiser') return wegweiser(daten);
    if (ort !== 'lager-raumplan') return '';
    // beim Ziehen oder Speichern ist der eigene Stand der neuere
    if (!st.zug && !st.offen) st.plan = lesen();
    if (!st.modus) st.modus = st.plan.raeume.length ? 'ansehen' : 'zeichnen'; // Ansicht zuerst: nichts verschiebt sich aus Versehen
    if (!st.zug) sichtBerechnen();
    const ansehen = st.modus === 'ansehen';
    return `<div class="rp ${ansehen ? 'ansehen' : ''}"><div class="rp-flaeche">${flaecheHtml()}</div><aside class="rp-seite panel">
      <label class="w-suche rp-suchfeld" ${ansehen ? '' : 'hidden'}>${Icon.search}<input type="search" data-halten data-rp-suche value="${esc(st.suche)}" placeholder="Wo ist …?" aria-label="Box oder Gegenstand suchen"></label>
      <div class="rp-inhalt">${seiteHtml()}</div></aside></div>`;
  }

  function status() {
    const p = lesen();
    const n = p.raeume.length;
    return { ok: true, text: n ? `${n} ${n === 1 ? 'Raum' : 'Räume'} im Plan` : 'Noch kein Plan gezeichnet (Lager & Plätze → Raumplan)' };
  }

  const STIL = `
    .rp { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 14px; -webkit-user-select: none; user-select: none; }
    .rp-flaeche { position: relative; min-height: 0; min-width: 0; background: var(--surface, #fff); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; touch-action: none; }
    .rp-svg { display: block; width: 100%; height: 100%; }
    .rp-svg rect { vector-effect: non-scaling-stroke; }
    .rp-raum rect { fill: #f6f8fb; stroke: #47566b; stroke-width: 3; cursor: move; }
    .rp-name { fill: var(--muted); font-weight: 700; pointer-events: none; paint-order: stroke; stroke: #fff; stroke-width: .22em; stroke-linejoin: round; }
    .rp-raum.an rect { fill: var(--accent-soft); stroke: var(--accent); }
    .rp-ding rect { stroke-width: 2; cursor: move; }
    .rp-ding text { font-weight: 700; pointer-events: none; }
    .rp-regal rect { fill: #cfe6ea; stroke: var(--blue); }
    .rp-regal text { fill: var(--blue-d); }
    .rp-ort rect { fill: var(--orange-soft); stroke: var(--orange); }
    .rp-ort text { fill: var(--orange-d); }
    .rp-moebel rect { fill: #e9edf3; stroke: #9aa7b8; }
    .rp-moebel text { fill: var(--muted); font-weight: 500; }
    .rp-tuer rect { fill: #fff; stroke: #47566b; stroke-dasharray: 6 4; }
    .rp-fenster rect { fill: #bfe3f3; stroke: #3a8fb7; }
    .rp-ding.an rect { stroke: var(--accent); stroke-width: 4; }
    .rp-griff { fill: var(--accent); stroke: #fff; stroke-width: 2; cursor: nwse-resize; }
    .rp-leer { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 24px; text-align: center; }
    .rp-leer > svg { width: 44px; height: 44px; color: var(--muted); }
    .rp.ansehen .rp-svg rect { cursor: pointer; }
    .rp-zahl circle { fill: var(--navy); }
    .rp-zahl text { fill: #fff; font-weight: 700; }
    .rp-ding.an rect, .rp-raum.an rect { animation: rpZiel 1.4s ease-in-out infinite; }
    @keyframes rpZiel { 50% { stroke-opacity: .35; } }
    @media (prefers-reduced-motion: reduce) { .rp-ding.an rect, .rp-raum.an rect { animation: none; } }
    .rp:not(.ansehen) .rp-ding.an rect, .rp:not(.ansehen) .rp-raum.an rect { animation: none; }
    .rp-tablet rect { fill: var(--navy); stroke: var(--navy); }
    .rp-tablet text { fill: #fff; }
    .rp-weg { margin: 0; min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 4px; }
    .rp-weg svg { display: block; width: 100%; flex: 1 1 auto; min-height: 0; max-height: 300px; background: var(--surface-2, #f1f4f8); border-radius: 12px; }
    .rp-weg rect, .rp-weg circle { vector-effect: non-scaling-stroke; }
    .rp-weg figcaption { text-align: center; font-size: 1rem; color: var(--muted); }
    .rp-weg figcaption b { color: var(--text); }
    .rp-weg .rp-raum rect { fill: #fff; stroke: #7c8a9c; stroke-width: 2; cursor: default; }
    .rp-weg .rp-raum.hier rect { fill: var(--accent-soft); stroke: var(--rb-ziel, var(--accent)); stroke-width: 3; }
    .rp-weg .rp-name { fill: #66748a; }
    .rp-weg .rp-name.hier { fill: var(--text); }
    .rp-weg .rp-ding rect { fill: #dfe5ec; stroke: #aab5c3; stroke-width: 1; cursor: default; }
    .rp-weg .rp-ding text { fill: #66748a; }
    .rp-weg .rp-tuer rect, .rp-weg .rp-fenster rect { fill: #fff; }
    .rp-weg .rp-ziel rect { fill: var(--rb-ziel, var(--accent)); stroke: var(--rb-ziel, var(--accent)); }
    .rp-weg .rp-ziel text { fill: #fff; }
    .rp-weg .rp-ding rect.rp-tippen { fill: transparent; stroke: none; cursor: pointer; }
    .rp-weg .rp-ding.gezeigt rect:not(.rp-tippen) { stroke: var(--navy); stroke-width: 3; }
    .rp-weg .rp-ring { fill: none; stroke: var(--rb-ziel, var(--accent)); stroke-width: 3; animation: rpRing 1.2s ease-in-out infinite alternate; }
    @keyframes rpRing { 0% { opacity: 1; } 100% { opacity: .15; } }
    @media (prefers-reduced-motion: reduce) { .rp-weg .rp-ring { animation: none; } }
    .rp-weg .rp-du circle { fill: var(--navy); stroke: #fff; stroke-width: 2; }
    .rp-weg .rp-du text { fill: var(--navy); font-weight: 800; }
    .rb.holen .rp-weg .rp-raum.hier rect { fill: var(--green-soft); stroke: var(--green); }
    .rb.holen .rp-weg .rp-ziel rect { fill: var(--green); stroke: var(--green); }
    .rb.holen .rp-weg .rp-ring { stroke: var(--green); }
    .pack-links .rb.mit-plan { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 12px; align-items: center; }
    .station-seite .rb.mit-plan { display: flex; flex-direction: column; gap: 8px; }
    .station-seite .rp-weg svg { height: 170px; flex: none; }
    .station-seite .rb:has(.rb-anderes) .rp-weg svg { height: 115px; } /* Hinweis „richtig wäre …“: alles bleibt ohne Scrollen sichtbar */
    .rp-seite { display: flex; flex-direction: column; min-height: 0; gap: 10px; margin: 0; }
    .rp-suchfeld[hidden] { display: none; }
    .rp-inhalt { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
    .rp-liste h4 { margin: 10px 0 4px; font-size: .9rem; }
    .rp-liste h4.rp-hier { color: var(--green); }
    .rp-hinweis { margin-top: 10px !important; }
    .rp .platz-chips { margin-bottom: 4px; }
    .rp .platz-chip { max-width: 100%; }
    .rp .platz-chip span { overflow: hidden; text-overflow: ellipsis; }
    .rp-treffer { min-height: 52px; }
    .rp-treffer > span { display: flex; flex-direction: column; min-width: 0; text-align: left; font-weight: 500; }
    .rp-treffer b, .rp-treffer small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rp-treffer small { color: var(--muted); }
    .rp-liste { flex: 1; min-height: 0; overflow-y: auto; }
    .rp-liste h3 { margin: 0 0 6px; }
    .rp-liste h3:not(:first-child) { margin-top: 14px; }
    .rp-liste .meta { margin: 0 0 8px; }
    .rp-offen, .rp-knoepfe { display: flex; flex-direction: column; gap: 6px; }
    .rp-offen .btn, .rp-knoepfe .btn { justify-content: flex-start; text-align: left; }
    .rp-offen .btn span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rp-fuss { display: flex; flex-wrap: wrap; gap: 8px; }
    .rp-fuss .btn { flex: 1 1 130px; min-width: 0; padding-inline: 8px; white-space: nowrap; }
    @media (max-width: 700px) { .rp { grid-template-columns: minmax(0, 1fr); grid-template-rows: 55vh auto; } }`;

  function start() {
    st.stil = document.createElement('style');
    st.stil.textContent = STIL;
    document.head.appendChild(st.stil);
    document.addEventListener('click', klick);
    document.addEventListener('input', tippen);
    document.addEventListener('pointerdown', druck);
    document.addEventListener('pointermove', zug);
    document.addEventListener('pointerup', los);
    document.addEventListener('pointercancel', los);
  }

  function stop() {
    if (st.stil) st.stil.remove();
    document.removeEventListener('click', klick);
    document.removeEventListener('input', tippen);
    document.removeEventListener('pointerdown', druck);
    document.removeEventListener('pointermove', zug);
    document.removeEventListener('pointerup', los);
    document.removeEventListener('pointercancel', los);
  }

  Module.registrieren('raumplan', { start, stop, status, slot, _test: { lesen, st, raumSchrift, fertig: () => st.kette } });
})();
