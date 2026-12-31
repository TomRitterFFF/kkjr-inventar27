/* Der ganze Weg im echten Browser: Server einrichten, Zugänge anlegen, zwei Tablets anmelden, gleichzeitig das letzte Stück buchen */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { MUSTER, muster, notfallkopie, PAPIER } from '../importieren/hilfe.ts';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let laptop: Page; let t1: Page; let t2: Page;
const LEITUNG = 'leitung-passwort-1'; const TABLET = 'tablet-passwort-22';
const bilder = process.env.BILDER;
if (bilder) mkdirSync(bilder, { recursive: true });
/** Jede Seite, an der der Test vorbeikommt, muss die Gestaltungsregeln erfüllen */
const seite = async (p: Page, name: string, kiosk = false, getippt = false) => {
  if (bilder) await p.screenshot({ path: path.join(bilder, `${name}.png`) });
  const breit = p.viewportSize()!.width > 900;
  expect(await p.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk, breit }), name).toEqual([]);
  if (!getippt) expect(await p.evaluate(() => document.activeElement === document.body || document.activeElement?.tagName !== 'INPUT'), `${name}: kein Feld bekommt von selbst den Fokus`).toBe(true);
};
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const anmelden = async (p: Page, name: string, passwort: string, geraet: string) => {
  await p.getByLabel('Benutzername').fill(name);
  await p.getByLabel('Passwort').fill(passwort);
  await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet);
  await knopf(p, 'Gerät anmelden').click();
};

beforeAll(async () => { u = await umgebung(4391, 8793); [laptop, t1, t2] = [await u.geraet(), await u.geraet(), await u.geraet()]; });
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(p).toEqual([]); });

test('Server einrichten und Zugang für Tablets anlegen', async () => {
  await laptop.goto(u.adresse);
  await laptop.getByLabel('Einrichtungscode').fill('AAAA');
  await knopf(laptop, 'Weiter').click();
  await laptop.getByText('noch nicht vollständig').waitFor();
  await laptop.getByLabel('Einrichtungscode').fill(readFileSync(path.join(u.php.daten, 'EINRICHTUNGSCODE.txt'), 'utf8').trim());
  await seite(laptop, 'einrichten-1', false, true);
  await knopf(laptop, 'Weiter').click();
  await laptop.getByLabel('Passwort', { exact: true }).or(laptop.getByLabel(/^Passwort(?! noch)/)).first().fill(LEITUNG);
  await laptop.getByLabel('Passwort noch einmal').fill(LEITUNG);
  await knopf(laptop, 'Server einrichten').click();
  const papier = (await laptop.locator('.schluessel').textContent())!;
  await seite(laptop, 'einrichten-3');
  await laptop.getByLabel(/letzten vier Zeichen/).fill(papier.slice(-4).toLowerCase());
  await knopf(laptop, 'Weiter').click();
  await seite(laptop, 'einrichten-4');
  await knopf(laptop, 'Zur Anmeldung').click();
  await anmelden(laptop, 'leitung', 'falsches-passwort', 'Laptop');
  await laptop.getByText('Benutzername oder Passwort stimmt nicht.').waitFor();
  await anmelden(laptop, 'leitung', LEITUNG, 'Laptop der Leitung');
  await laptop.getByText('Noch keine Gegenstände').waitFor();
  await seite(laptop, 'verwaltung-leer');
  await knopf(laptop, 'Übungsdaten neu anlegen').click();
  await knopf(laptop, 'Übungsdaten ersetzen').click();
  await laptop.getByText('Knete geht zur Neige').waitFor();
  await seite(laptop, 'verwaltung-uebersicht');
  await knopf(laptop, 'Gegenstände').click();
  await laptop.getByText('Beamer').waitFor();
  await seite(laptop, 'verwaltung-gegenstaende');
  await knopf(laptop, 'Zugänge').click();
  await knopf(laptop, 'Neuer Zugang').click();
  await laptop.getByLabel('Neues Passwort').fill(TABLET);
  await laptop.getByLabel('Euer eigenes Passwort').fill(LEITUNG);
  await knopf(laptop, 'Zugang anlegen').click();
  await laptop.getByRole('dialog').waitFor({ state: 'detached' });
  await laptop.getByText('tablet', { exact: true }).waitFor();
  await seite(laptop, 'verwaltung-zugaenge');
});

const bisPruefen = async (p: Page, ding: string, name: string) => {
  await knopf(p, /Etwas ausleihen/).click();
  await p.getByText(ding, { exact: true }).waitFor();
  await seite(p, 'ausleihen-1', true);
  await knopf(p, `${ding}: mehr`).click();
  await knopf(p, 'Weiter').click();
  await seite(p, 'ausleihen-2', true);
  await knopf(p, 'Weiter').click();
  await p.getByText('Schreib bitte deinen Namen').waitFor();
  await p.getByLabel(/Dein Name/).fill(name);
  await knopf(p, 'In einer Woche').click();
  await knopf(p, 'Weiter').click();
  await knopf(p, 'Ausleihe abschließen').click();
  await p.getByText('Unterschreibe bitte noch').waitFor();
  await unterschreiben(p);
  await seite(p, 'ausleihen-3', true);
};
const unterschreiben = async (p: Page) => {
  const b = (await p.locator('.unterschrift').boundingBox())!;
  await p.mouse.move(b.x + 60, b.y + b.height / 2); await p.mouse.down();
  for (let i = 1; i < 12; i++) await p.mouse.move(b.x + 60 + i * 20, b.y + b.height / 2 + (i % 2 ? -25 : 25));
  await p.mouse.up();
};

test('Zwei Tablets wollen gleichzeitig den einzigen Beamer: genau eines bekommt ihn', async () => {
  for (const [p, n] of [[t1, 'Tablet am Eingang'], [t2, 'Tablet im Lager']] as const) {
    await p.goto(u.adresse);
    await p.getByText('Dieses Gerät anmelden').waitFor();
    await seite(p, 'anmelden');
    await anmelden(p, 'tablet', TABLET, n);
    await p.getByText('Was möchtest du tun?').waitFor();
    await seite(p, 'kiosk-start', true);
  }
  await Promise.all([bisPruefen(t1, 'Beamer', 'Jugendclub Nord'), bisPruefen(t2, 'Beamer', 'Pfadfinder Süd')]);
  await Promise.all([t1, t2].map(async (p) => { await knopf(p, 'Ausleihe abschließen').click(); await knopf(p, 'Ja, alles dabei').click(); }));
  const ausgang = await Promise.all([t1, t2].map((p) => Promise.race([
    p.getByText('Viel Spaß damit!').waitFor().then(() => 'bekommen'), p.getByText('„Beamer“ ist leider nicht mehr frei.').waitFor().then(() => 'zu spät'),
  ])));
  expect([...ausgang].sort()).toEqual(['bekommen', 'zu spät']);
  const [sieger, verlierer] = ausgang[0] === 'bekommen' ? [t1, t2] : [t2, t1];
  await seite(sieger!, 'fertig', true);
  expect(await sieger!.locator('body').textContent()).not.toMatch(/Jugendclub|Pfadfinder/); // kein Name bleibt stehen
  await verlierer!.locator('.zeile', { hasText: 'Beamer' }).getByText('ausgeliehen bis etwa').waitFor(); // die Liste ist gleich auf dem neuen Stand
  await seite(verlierer!, 'zu-spaet', true);
  await laptop.getByRole('button', { name: 'Gegenstände' }).click();
  await laptop.getByText('1 ausgeliehen', { exact: true }).waitFor(); // erscheint am Laptop von selbst
});

test('Internet weg mitten in der Buchung: sie wird nachgetragen und zählt nur einmal', async () => {
  const p = await u.geraet();
  await p.goto(u.adresse);
  await anmelden(p, 'tablet', TABLET, 'Tablet 3');
  await bisPruefen(p, 'Slackline', 'Klettergruppe');
  // Die Buchung kommt an, aber die Antwort nie
  let gesendet = 0;
  await p.route('**/v1/ausleihen?*', async (r) => { if (r.request().method() === 'POST') { gesendet++; await r.fetch().catch(() => undefined); await r.abort(); } else await r.continue(); });
  await knopf(p, 'Ausleihe abschließen').click(); await knopf(p, 'Ja, alles dabei').click();
  await p.getByText('Viel Spaß damit!').waitFor();
  await p.getByText('wird von selbst nachgetragen').waitFor(); // nicht so tun, als wäre es schon beim Server
  expect(gesendet).toBeGreaterThanOrEqual(2);
  await seite(p, 'ohne-antwort', true);
  await knopf(p, /Fertig/).click();
  await p.getByText('1 Buchung ist noch nicht übertragen').waitFor();
  await p.unroute('**/v1/ausleihen?*');
  await p.getByText('1 Buchung ist noch nicht übertragen').waitFor({ state: 'detached' });
  await laptop.getByRole('button', { name: /^Slackline/ }).click();
  await laptop.locator('.steckbrief').getByText('0', { exact: true }).waitFor();
  expect(await laptop.locator('.steckbrief').textContent()).toContain('Gesamt1Ausgeliehen1Frei0');
});

test('Zwei Laptops ändern dasselbe: der zweite sieht den neuen Stand, nichts wird still überschrieben', async () => {
  const zwei = await u.geraet(390, 844); // Smartphone
  await zwei.goto(u.adresse);
  await anmelden(zwei, 'leitung', LEITUNG, 'Handy');
  await zwei.getByRole('button', { name: /^Menü/ }).click(); await knopf(zwei, 'Gegenstände').click();
  for (const p of [laptop, zwei]) { await p.getByRole('button', { name: /^Frisbee/ }).click(); await knopf(p, 'Bearbeiten').click(); }
  await seite(zwei, 'handy-bearbeiten');
  await laptop.getByLabel('Name').fill('Frisbee rot');
  await zwei.getByLabel(/Wie viele/).fill('9');
  await knopf(laptop, 'Speichern').click();
  await laptop.getByRole('dialog').waitFor({ state: 'detached' });
  await knopf(zwei, 'Speichern').click();
  await zwei.getByText('Jemand anderes hat das gerade geändert').waitFor();
  expect(await zwei.getByLabel('Name').inputValue()).toBe('Frisbee rot');
  await zwei.getByLabel(/Wie viele/).fill('9');
  await knopf(zwei, 'Speichern').click();
  await zwei.getByRole('dialog').waitFor({ state: 'detached' });
  await laptop.getByRole('button', { name: /^Frisbee rot/ }).click();
  await laptop.locator('.steckbrief').getByText('9', { exact: true }).first().waitFor();
  await seite(zwei, 'handy-gegenstaende');
});

test('Statusseite zeigt die Tablets, ein gesperrtes fliegt sofort raus', async () => {
  await t2.evaluate(() => { const t = Date.now(); localStorage.geraeteprobe = JSON.stringify({ teile: { scanner: 'gut', papier: 'schlecht' }, lauf: { seit: t - 2 * 86400000, letzter: t - 60000, ausfaelle: [], pausen: 0, laengstePause: 0, proben: 5, fehler: 0, programmfehler: 0, akku: null, laedt: null } }); });
  const gemeldet = t2.waitForResponse((r) => r.url().includes('/v1/melden') && r.request().method() === 'POST');
  await t2.goto('about:blank'); await t2.goto(u.adresse);
  expect((await gemeldet).status()).toBe(200);
  await knopf(laptop, 'Geräte').click();
  await laptop.getByRole('button', { name: /Tablet im Lager/ }).click();
  await laptop.getByText('2 von 7 geprüft, klappt nicht: Papierdrucker').waitFor();
  await laptop.getByText('2 von 7 Tagen').waitFor();
  await laptop.getByText('Letzter Tagesstand auf dem Server').waitFor();
  await seite(laptop, 'verwaltung-geraete');
  await t2.goto(`${u.adresse}/app.webmanifest`);
  await t2.evaluate(() => new Promise((ok) => { localStorage.removeItem('geraeteprobe'); indexedDB.deleteDatabase('geraeteprobe').onsuccess = ok; }));
  await t2.goto('about:blank'); await t2.goto(u.adresse);
  await t2.getByText('Was möchtest du tun?').waitFor();
  await knopf(laptop, 'Gerät sperren').click();
  await seite(laptop, 'verwaltung-sperren');
  await laptop.getByRole('dialog').getByRole('button', { name: 'Gerät sperren' }).click();
  await laptop.getByText('gesperrt', { exact: true }).waitFor();
  await t2.getByText('Dieses Gerät ist gesperrt.').waitFor();
  await t2.reload();
  await t2.getByText('Dieses Gerät anmelden').waitFor(); // auch nach dem Neuladen
  // Passwort der Tablets ändern: das alte gilt nicht mehr, das neue liest weiter Namen
  await knopf(laptop, 'Zugänge').click();
  await laptop.locator('.zeile', { hasText: 'Tablet' }).getByRole('button').click();
  await laptop.getByLabel('Neues Passwort').fill('neues-tablet-passwort');
  await laptop.getByLabel('Euer eigenes Passwort').fill(LEITUNG);
  await seite(laptop, 'verwaltung-passwort', false, true);
  await laptop.getByRole('dialog').getByRole('button', { name: 'Passwort ändern' }).click();
  await laptop.getByRole('dialog').waitFor({ state: 'detached' });
  await anmelden(t2, 'tablet', TABLET, 'Tablet im Lager');
  await t2.getByText('Benutzername oder Passwort stimmt nicht.').waitFor();
  await anmelden(t2, 'tablet', 'neues-tablet-passwort', 'Tablet im Lager');
  await knopf(t2, /Etwas ausleihen/).click();
  await t2.getByText('Was nimmst du mit?').waitFor();
  expect(await t2.getByText('fehlt der Schlüssel').count()).toBe(0);
  await t1.reload();
  await t1.getByText('Was möchtest du tun?').waitFor(); // das andere bleibt angemeldet
});

const datei = (inhalt: string) => ({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(inhalt) });
test('Daten der bisherigen App übernehmen: ansehen, ersetzen, Tablets haben sofort alles', async () => {
  await knopf(laptop, 'Daten einlesen').click();
  const feld = laptop.getByLabel(/Welche Sicherung/);
  await seite(laptop, 'einlesen-1');
  await feld.setInputFiles(datei('{"foto":1}'));
  await knopf(laptop, 'Datei ansehen').click();
  await laptop.getByText('Das ist keine Sicherung der bisherigen App.').waitFor();
  // Verschlüsselte Notfall-Kopie mit Auffälligkeiten
  const d = muster(); d.artikel[1].barcode = 'BOX-0001'; d.zettel = [1]; d.vorgaenge[0].bemerkung = 'Schlüssel liegt bei Kim';
  // Eine offene Schadensmeldung und Reparaturen, wie die bisherige App sie speichert
  const ball = d.artikel.find((x: any) => x.name === 'Fußball'); ball.historie = [{ id: 'h1', datum: '2025-03-01T10:00:00.000Z', typ: 'repariert', text: 'Schlauch getauscht von Kim' }];
  Object.assign(d.vorgaenge.find((x: any) => x.typ === 'rueckgabe'), { status: 'meldung_offen', defekt: 1, zustand_rueckgabe: 'Fußball: Naht offen', meldung_details: [{ typ: 'artikel', id: ball.id, name: 'Fußball', kaputt: 'Naht offen', fehlt: [] }] });
  // Freie Ortsangabe, „Fehlte schon“, Anmerkungen am Mittelgeber und Wünsche, wie die bisherige App sie speichert
  d.euroboxen[0].lagerort = 'hinter der Leiter'; ball.lagerort = 'im Netz'; d.artikel.find((x: any) => x.name.startsWith('Bierzelt')).lagerort = 'im Büro hinter der Tür'; d.vorgaenge[0].fehlteile_bei_ausleihe = [{ artikel_id: 2, artikel_name: 'Frisbee', menge: 2, grund: 'defekt' }]; d.foerderer[0].anmerkungen = 'Bis 2030 aufheben';
  for (const [k, x] of Object.entries({ a: { art: 'farbe', text: 'Mehr Türkis', hex: '#00a0a0', stimmen: 3, status: 'offen' }, b: { art: 'film', text: 'Ein neuer Film', stimmen: 1, status: 'geplant', notiz: 'im Sommer kaufen' }, c: { art: 'sonst', text: 'Eine Hüpfburg', stimmen: 1, status: 'abgelehnt' } })) d.einstellungen.push({ schluessel: `wunsch:${k}`, wert: JSON.stringify({ zeit: '2026-12-01 10:00:00', ...x }) });
  // Eine abgeschlossene Inventur: Ergebnis und Funde sind dort anders aufgebaut als hier und werden verschlüsselt
  const zeile = (typ: string, x: any, soll: string, ist: string, status: string, info = '') => ({ typ, id: x.id, name: x.name, barcode: x.barcode, soll: 'R:A:1', soll_text: soll, ist: ist && 'R:A:2', ist_text: ist, status, info, gefunden_um: ist && '2025-11-03 10:05:00', inhalt: null }); const kubb = d.artikel.find((x: any) => x.name.startsWith('Wikinger'));
  d.inventuren.push({ id: 7, bereich: 'R:A', mit_inhalt: false, status: 'abgeschlossen', start: '2025-11-03 10:00:00', ende: '2025-11-03 11:00:00', funde: [{ typ: 'artikel', id: kubb.id, platz: 'R:A:2', menge: 1, zeit: '2025-11-03 10:05:00' }],
    ergebnis: { zeilen: [zeile('box', d.euroboxen[0], 'Regal A · Ebene 1', 'Regal A · Ebene 1', 'ok'), zeile('artikel', kubb, 'Regal A · Ebene 1', 'Regal A · Ebene 2', 'falsch'), zeile('artikel', ball, 'Regal A · Ebene 1', '', 'fehlt', '1 von 4 Stück verliehen')], zaehler: { ok: 1, falsch: 1, fehlt: 1 }, bereich_text: 'Regal A', start: '2025-11-03 10:00:00', ende: '2025-11-03 11:00:00' } });
  await feld.setInputFiles(datei(await notfallkopie(d)));
  await knopf(laptop, 'Datei ansehen').click();
  await laptop.getByLabel(/Wiederherstellungsschlüssel/).fill(PAPIER.replace('A', 'B'));
  await knopf(laptop, 'Datei ansehen').click();
  await laptop.getByText('passt nicht zu der Kopie').waitFor();
  await seite(laptop, 'einlesen-2-schluessel', false, true);
  await laptop.getByLabel(/Wiederherstellungsschlüssel/).fill(PAPIER);
  await knopf(laptop, 'Datei ansehen').click();
  await laptop.getByText('1, davon 1 noch offen').waitFor();
  await laptop.getByText('Frisbee: BOX-0001').waitFor();
  await seite(laptop, 'einlesen-3-ansehen');
  // Verbindung weg, während übertragen wird: nichts geändert, danach geht es weiter
  await laptop.route('**/v1/uebernahme/*', (r) => r.abort());
  await knopf(laptop, 'Daten ersetzen').click();
  await seite(laptop, 'einlesen-4-rueckfrage');
  await laptop.getByRole('dialog').getByRole('button', { name: 'Daten ersetzen' }).click();
  await laptop.getByText('Es wurde nichts geändert').waitFor({ timeout: 20000 });
  await laptop.unroute('**/v1/uebernahme/*');
  // Der letzte Schritt kommt an, die Antwort nicht
  await laptop.route('**/v1/uebernahme?*', async (r) => { await r.fetch().catch(() => undefined); await r.abort(); });
  await knopf(laptop, 'Daten ersetzen').click();
  await laptop.getByRole('dialog').getByRole('button', { name: 'Daten ersetzen' }).click();
  await laptop.getByText('Es ist noch nicht sicher').waitFor({ timeout: 20000 });
  await laptop.unroute('**/v1/uebernahme?*');
  await knopf(laptop, 'Noch einmal versuchen').click();
  await laptop.getByText('Alles ist übernommen.').waitFor();
  expect(await laptop.locator('body').textContent()).not.toMatch(/Kim|Jugendclub/);
  await seite(laptop, 'einlesen-5-fertig');
  await knopf(laptop, 'Gegenstände ansehen').click();
  await laptop.getByRole('button', { name: /^Fußball/ }).click();
  await laptop.locator('.steckbrief').getByText('Regal A · Ebene 1').waitFor();
  await seite(laptop, 'einlesen-6-gegenstaende');
  await knopf(t1, /Etwas ausleihen/).click();
  await t1.getByText('Bierzeltgarnitur').waitFor(); // das Tablet hat die neuen Daten ohne Neuladen
  await t1.getByText('noch 3 frei', { exact: true }).waitFor();
  await seite(t1, 'einlesen-7-tablet', true);
  // Alle Bereiche der Verwaltung kommen mit den alten Daten zurecht, und die alten Etiketten gelten weiter
  const alt = (await laptop.locator('.steckbrief dd').first().textContent())!;
  for (const [name, reiter] of [['Übersicht'], ['Boxen'], ['Packlisten'], ['Lager und Plätze', 'Raumplan'], ['Anleitungen'], ['Ausgeliehen', 'Verlauf'], ['Schäden und Wünsche', 'Wünsche'], ['Etiketten'], ['Inventur'], ['Auswertung', 'Mittelgeber'], ['Sicherung'], ['Einstellungen', 'Leihvertrag']] as [string, string?][]) {
    await laptop.locator('.menue').getByRole('button', { name }).click(); if (reiter) await laptop.getByRole('tab', { name: reiter }).click();
    const erste = laptop.locator('.liste button.zeile').first(); if (await erste.isVisible()) await erste.click(); // nur ansehen, keine Knöpfe wie „Zurückholen“
    await laptop.waitForTimeout(150); expect(await laptop.locator('.hinweis.gefahr').count(), name).toBe(0); await seite(laptop, `alte-daten-${name.split(' ')[0]!.toLowerCase()}`);
  }
  await laptop.locator('.menue').getByRole('button', { name: 'Inventur' }).click(); await laptop.getByRole('button', { name: /^Regal A, 03\.11\.2025/ }).click(); await laptop.locator('.steckbrief', { hasText: 'Geprüft3 Teile' }).waitFor(); await seite(laptop, 'alte-daten-inventur'); await laptop.evaluate(() => { window.print = () => {}; }); await knopf(laptop, 'Bericht drucken').click(); await laptop.waitForFunction(() => document.body.classList.contains('druckt'));
  const blatt = (await laptop.locator('#druck').textContent())!; for (const t of ['Abgeschlossen03.11.2025', 'Hat gestimmt1', 'Hat gefehlt1', 'Lag woanders1', 'Wikinger-Schach (Kubb)Regal A · Ebene 1', 'lag woanders', 'Regal A · Ebene 2', 'FußballRegal A · Ebene 1', 'nicht gefunden · 1 von 4 Stück verliehen', 'Spielekiste Outdoor', 'Unterschrift']) expect(blatt).toContain(t); expect(await laptop.locator('.hinweis.gefahr').count()).toBe(0);
  if (process.env.BILDER) await laptop.pdf({ path: `${process.env.BILDER}/alte-inventur.pdf`, preferCSSPageSize: true }); await laptop.evaluate(() => { dispatchEvent(new Event('afterprint')); });
  await laptop.locator('h1').click(); await laptop.keyboard.type(`${alt}\n`); await laptop.locator('.steckbrief').getByText(alt, { exact: true }).waitFor(); await laptop.getByRole('heading', { name: 'Fußball' }).waitFor();
  await knopf(laptop, 'Verlauf').click(); await laptop.locator('.zeile', { hasText: 'Schlauch getauscht von Kim' }).getByText('Repariert').waitFor(); await seite(laptop, 'alte-daten-verlauf'); await knopf(laptop, 'Schließen').click();
  await laptop.locator('.menue').getByRole('button', { name: /^Schäden/ }).click(); await laptop.getByRole('tab', { name: 'Schäden' }).click(); await laptop.getByRole('button', { name: /^Fußball: kaputt – Naht offen/ }).click(); await laptop.locator('.karte .zeile', { hasText: 'kaputt gemeldet' }).waitFor(); await seite(laptop, 'alte-daten-schaden');
  await laptop.getByLabel('Was wurde gemacht?').fill('Genäht'); await knopf(laptop, 'Erledigt').click(); await laptop.getByText('Keine offenen Schäden').waitFor();
  await laptop.getByRole('tab', { name: 'Wünsche' }).click(); await laptop.locator('.zeile', { hasText: 'Mehr Türkis' }).getByText('3-mal gewünscht').waitFor(); expect(await laptop.getByText('Eine Hüpfburg').count()).toBe(0); await seite(laptop, 'alte-wuensche');
  await knopf(laptop, 'Geplant 1').click(); await laptop.getByText('Notiz: im Sommer kaufen').waitFor(); await knopf(laptop, 'Erledigt oder abgelehnt 1').click(); await laptop.locator('.zeile', { hasText: 'Eine Hüpfburg' }).getByText('abgelehnt').waitFor();
  await laptop.locator('.menue').getByRole('button', { name: 'Ausgeliehen' }).click(); await laptop.getByRole('button', { name: /^Jugendclub Muster/ }).click(); await laptop.locator('.steckbrief', { hasText: 'Fehlte schon2 × Frisbee' }).waitFor(); await seite(laptop, 'alte-daten-fehlte-schon');
  await laptop.locator('.menue').getByRole('button', { name: 'Auswertung' }).click(); await laptop.getByRole('tab', { name: 'Mittelgeber' }).click(); await laptop.getByRole('button', { name: /^Landkreis Beispiel/ }).click(); await laptop.getByText('Bis 2030 aufheben').waitFor();
  // Die freie Ortsangabe sieht erst nur das Team, übernommen steht sie am Tablet
  await laptop.locator('.menue').getByRole('button', { name: 'Boxen' }).click(); await laptop.getByRole('button', { name: /^Spielekiste Outdoor/ }).first().click(); await laptop.getByText('hinter der Leiter').waitFor(); await knopf(laptop, 'Bearbeiten').click(); await laptop.getByText('Das sieht bisher nur das Team').waitFor(); await seite(laptop, 'alte-ortsangabe'); await knopf(laptop, 'Übernehmen').click(); await knopf(laptop, 'Speichern').click(); await laptop.getByRole('dialog').waitFor({ state: 'detached' }); await laptop.locator('.steckbrief', { hasText: 'Regal A · Ebene 1 (hinter der Leiter)' }).waitFor();
  await laptop.locator('.menue').getByRole('button', { name: 'Gegenstände' }).click(); await laptop.getByRole('button', { name: /^Bierzeltgarnitur/ }).first().click(); await knopf(laptop, 'Bearbeiten').click(); await laptop.getByText('Das sieht bisher nur das Team').waitFor(); await seite(laptop, 'alte-ortsangabe-gegenstand'); await knopf(laptop, 'Abbrechen').click();
  // Am Smartphone passt es auch
  await laptop.setViewportSize({ width: 390, height: 844 });
  await laptop.getByRole('button', { name: /^Menü/ }).click(); await knopf(laptop, 'Daten einlesen').click();
  await laptop.getByLabel(/Welche Sicherung/).setInputFiles(datei(MUSTER));
  await knopf(laptop, 'Datei ansehen').click();
  await laptop.getByText('Nichts aufgefallen.').waitFor();
  await seite(laptop, 'einlesen-8-handy');
});
