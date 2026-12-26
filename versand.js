/*
 * KKJR Inventar – Zusatz-Modul Mail-Versand (nur geladen, wenn es eingeschaltet ist; siehe Module in index.html)
 *
 * Genau zwei Dinge für Mitglieder, beide nur auf eigenen Wunsch am Tablet:
 *   1. Erinnerung einen Tag vor der Rückgabe (Knopf auf dem Beleg nach der Ausleihe)
 *   2. Den aktuellen Katalog zuschicken lassen (Knopf im Katalog)
 * Versendet wird von der Android-App ab 1.7.0 über das Postfach aus den E-Mail-Einstellungen (AppMail in index.html).
 *
 * Datenschutz: Adressen stehen nur im localStorage dieses Tablets – also in keiner Sicherung, keinem Export und nicht auf dem Laptop.
 * Die Adresse einer Erinnerung wird gelöscht, sobald die Ausleihe zurück ist; die Katalog-Adresse wird gar nicht gespeichert.
 * In den Mails steht kein Name. An feste Empfänger (z. B. Händler) schickt dieses Modul nichts.
 */
(() => {
  'use strict';
  const ABLAGE = 'kkjr-erinnerungen';
  const ZAEHLER = 'kkjr-mail-kiosk';
  const JE_STUNDE = 10; // am Kiosk ausgelöste Mails: Schutz davor, dass jemand fremde Adressen zumüllt
  const PRUEF_MS = 10 * 60 * 1000;
  const q = (s, r = document) => r.querySelector(s);
  const adresseOk = (a) => a.length <= 120 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(a);
  const datum = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const st = { timer: null };

  const bereit = () => AppMail.kann() && Boolean(AppMail.konto());
  const lesen = (k, ersatz) => { try { return JSON.parse(localStorage.getItem(k)) || ersatz; } catch (e) { return ersatz; } };
  const schreiben = (k, w) => { try { localStorage.setItem(k, JSON.stringify(w)); } catch (e) { /* egal */ } };
  const erinnerungen = () => lesen(ABLAGE, []);

  const senden = (mail) => AppMail.senden(mail);

  // ---------- Mails ----------
  const fuss = () => `Diese Mail hast du dir selbst am Tablet ${THEMA.desTeams} gewünscht.`;

  function erinnerungMail(v, bestaetigung) {
    const was = v.positionen.map((p) => `${p.menge}× ${p.artikel_name}`);
    const kopf = bestaetigung ? `Danke! Wir erinnern dich einen Tag vorher.` : 'Kleine Erinnerung: Deine Ausleihe muss bald zurück.';
    const text = [kopf, '', `Zurück bis: ${datum(v.bis)}`, `Ausleihe Nr. ${v.id}`, '', ...was, '',
      'Zum Zurückgeben am Tablet „Etwas zurückgeben“ wählen.', '', `${fuss()} Deine Adresse wird nach der Rückgabe gelöscht.`].join('\n');
    return { betreff: bestaetigung ? `${THEMA.kurz}: zurück bis ${datum(v.bis)}` : `${THEMA.kurz}-Erinnerung: bitte bis ${datum(v.bis)} zurückgeben`, text };
  }

  const GRUPPEN = [['Ausstattung', (a) => !a.verbrauch && !['buch', 'film', 'spray'].includes(a.art)], ['Bücher', (a) => a.art === 'buch'], ['Filme', (a) => a.art === 'film'],
    ['Verbrauchsmaterial', (a) => a.verbrauch && !['buch', 'film', 'spray'].includes(a.art)], ['Graffiti-Dosen', (a) => a.art === 'spray']];

  function katalogMail() {
    const alle = Inventar.alleArtikel().filter((a) => a.status !== 'ausgemustert').sort((x, y) => x.name.localeCompare(y.name, 'de'));
    const stand = new Date().toLocaleDateString('de-DE');
    const zusatz = (a) => [a.art === 'film' && a.film && a.film.fsk !== '' && a.film.fsk != null ? `FSK ${a.film.fsk}` : '', bestandText(a)].filter(Boolean).join(' · ');
    const gruppen = GRUPPEN.map(([t, passt]) => [t, alle.filter(passt)]).filter(([, l]) => l.length);
    const text = [`${THEMA.kurz}-Katalog – Stand ${stand}`, '', ...gruppen.flatMap(([t, l]) => [`${t} (${l.length})`,
      ...l.map((a) => `- ${a.name}${zusatz(a) ? ` (${zusatz(a)})` : ''}`), '']), fuss()].join('\n');
    const html = `<div style="font-family:Arial,sans-serif;color:#142033;max-width:640px"><h1 style="font-size:22px">${THEMA.kurz}-Katalog</h1><p>Stand ${esc(stand)} – was du bei uns ausleihen kannst.</p>
      ${gruppen.map(([t, l]) => `<h2 style="font-size:17px;margin:20px 0 6px">${esc(t)} <span style="color:#5b6b82;font-weight:400">(${l.length})</span></h2>
      <ul style="margin:0;padding-left:18px">${l.map((a) => `<li>${esc(a.name)}${zusatz(a) ? ` <span style="color:#5b6b82">– ${esc(zusatz(a))}</span>` : ''}</li>`).join('')}</ul>`).join('')}
      <p style="color:#5b6b82;margin-top:24px">${esc(fuss())}</p></div>`;
    return { betreff: `${THEMA.kurz}-Katalog, Stand ${stand}`, text, html };
  }

  /** Grenze für Mails, die am Kiosk jemand auslösen kann */
  function kioskErlaubt() {
    const jetzt = Date.now();
    const liste = lesen(ZAEHLER, []).filter((t) => jetzt - t < 3600000);
    if (liste.length >= JE_STUNDE) return false;
    schreiben(ZAEHLER, [...liste, jetzt]);
    return true;
  }

  // ---------- Erinnerungen ----------
  async function erinnerungAnlegen(vorgangId, an) {
    const v = Inventar.laufendeAusleihen().find((x) => x.id === vorgangId);
    if (!v || !v.bis) throw new Error('Für diese Ausleihe gibt es keinen Rückgabetag.');
    await senden({ an, ...erinnerungMail(v, true) });
    const schonFaellig = v.bis <= Inventar.plusTage(Inventar.heute(), 1); // die Bestätigung reicht dann als Erinnerung
    schreiben(ABLAGE, [...erinnerungen().filter((e) => e.vorgang !== vorgangId), { vorgang: vorgangId, an, gesendet: schonFaellig }]);
  }

  async function pruefen() {
    const laufend = new Map(Inventar.laufendeAusleihen().map((v) => [v.id, v]));
    const uebrig = erinnerungen().filter((e) => laufend.has(e.vorgang)); // zurück = Adresse sofort weg
    schreiben(ABLAGE, uebrig);
    const stunde = new Date().getHours();
    if (!bereit() || stunde < 8 || stunde >= 20) return;
    for (const e of uebrig) {
      const v = laufend.get(e.vorgang);
      if (e.gesendet || !v.bis || v.bis > Inventar.plusTage(Inventar.heute(), 1)) continue;
      try {
        await senden({ an: e.an, ...erinnerungMail(v, false) });
        schreiben(ABLAGE, erinnerungen().map((x) => (x.vorgang === e.vorgang ? { ...x, gesendet: true } : x)));
      } catch (err) { console.warn('Erinnerung', err.message); } // Tablet offline: beim nächsten Durchlauf noch einmal
    }
  }

  // ---------- Fenster ----------
  function adresseDialog({ titel, text, knopf, los }) {
    const m = Modal.open({
      title: titel, wide: true,
      body: `<p class="lead">${text}</p>
        <label class="feld"><span>Deine E-Mail-Adresse</span>
          <input id="versand-an" data-tastatur="mail" inputmode="none" type="text" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="name@beispiel.de"></label>`,
      footer: `<button class="btn ghost" data-action="modal-close">Abbrechen</button>
        <button class="btn primary big" data-versand-los>${Icon.send} ${knopf}</button>`,
    });
    q('[data-versand-los]', m).addEventListener('click', async (e) => {
      const an = q('#versand-an', m).value.trim();
      if (!adresseOk(an)) return Feedback.err('Bitte prüf die Adresse – sie sieht nicht vollständig aus.');
      if (!kioskErlaubt()) return Feedback.err('Gerade wurden viele Mails verschickt. Bitte später noch einmal.');
      e.currentTarget.disabled = true;
      const knopfEl = q('[data-versand-los]', m);
      try {
        const fertig = await los(an);
        Modal.close();
        fensterFertig(fertig);
      } catch (err) {
        knopfEl.disabled = false;
        Feedback.err(`Das hat nicht geklappt: ${err.message}`);
      }
    });
  }

  function klick(e) {
    const b = e.target.closest('[data-versand]');
    if (!b) return;
    const was = b.dataset.versand;
    if (was === 'katalog') {
      return adresseDialog({ titel: 'Katalog per Mail', knopf: 'Katalog schicken', text: 'Wir schicken dir den aktuellen Katalog. <b>Deine Adresse wird nicht gespeichert.</b>',
        los: async (an) => { await senden({ an, ...katalogMail() }); return { titel: 'Der Katalog ist unterwegs!', text: 'Schau gleich in dein Postfach.' }; } });
    }
    if (was === 'erinnerung') {
      const id = Number(b.dataset.vorgang);
      adresseDialog({ titel: 'An die Rückgabe erinnern', knopf: 'Erinnere mich', text: 'Du bekommst gleich eine kurze Bestätigung und einen Tag vor der Rückgabe eine Erinnerung. <b>Nach der Rückgabe wird deine Adresse gelöscht.</b>',
        los: async (an) => { await erinnerungAnlegen(id, an); return { titel: 'Alles klar!', text: 'Wir erinnern dich einen Tag vor der Rückgabe.' }; } });
    }
  }

  /** Knöpfe, die der Kern an seinen Stellen einhängt; ohne eingerichtetes Postfach erscheint nichts */
  function slot(ort, daten) {
    if (!bereit()) return '';
    if (ort === 'katalog-kopf') return `<button class="btn ghost kat-wunsch-knopf" data-versand="katalog">${Icon.send} Katalog per Mail</button>`;
    if (ort === 'beleg' && daten && daten.rueckgabe_geplant) return `<button class="btn small ghost" data-versand="erinnerung" data-vorgang="${daten.id}">${Icon.send} Per Mail erinnern</button>`;
    return '';
  }

  function status() {
    const wartend = erinnerungen().filter((e) => !e.gesendet).length;
    if (!AppMail.kann()) return { ok: false, text: 'Braucht die Android-App ab Version 1.7.0.' };
    if (!AppMail.konto()) return { ok: false, text: 'Erst das Postfach einrichten (Einstellungen → E-Mail).' };
    return { ok: true, text: `Absender ${AppMail.konto().adresse}${wartend ? ` · ${wartend} ${wartend === 1 ? 'Erinnerung wartet' : 'Erinnerungen warten'}` : ''}` };
  }

  function start() {
    document.addEventListener('click', klick);
    st.timer = setInterval(() => pruefen().catch((e) => Module.fehler('versand', e)), PRUEF_MS);
    return pruefen();
  }

  function stop() {
    clearInterval(st.timer);
    document.removeEventListener('click', klick);
  }

  Module.registrieren('versand', { start, stop, status, slot,
    _test: { katalogMail, erinnerungMail, erinnerungAnlegen, pruefen, erinnerungen, kioskErlaubt, adresseOk } });
})();
