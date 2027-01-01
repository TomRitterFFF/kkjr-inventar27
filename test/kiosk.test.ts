/* Stufe 4 im echten Browser: ausleihen an Tablet 1, zurückgeben an Tablet 2, Ausfall mitten in der Buchung, Scanner, eigene Tastatur, Katalog, Kalender */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let laptop: Page; let t1: Page; let t2: Page;
const LEITUNG = 'leitung-passwort-1'; const TABLET = 'tablet-passwort-22';
const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
const seite = async (p: Page, name: string, getippt = false) => {
  if (bilder) await p.screenshot({ path: path.join(bilder, `k-${name}.png`) });
  expect(await p.locator('.seite').evaluate(messen as any, { kiosk: true, breit: true }), name).toEqual([]);
  if (!getippt) expect(await p.evaluate(() => ['INPUT', 'TEXTAREA'].includes(document.activeElement!.tagName)), `${name}: kein Feld bekommt von selbst den Fokus`).toBe(false);
};
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const zeile = (p: Page, text: string | RegExp) => p.locator('.zeile', { hasText: text });
const anmelden = async (p: Page, name: string, passwort: string, geraet: string) => { await p.getByLabel('Benutzername').fill(name); await p.getByLabel('Passwort').fill(passwort); await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet); await knopf(p, 'Gerät anmelden').click(); };
const scannen = (p: Page, code: string) => p.keyboard.type(`${code}\n`);
const unterschreiben = async (p: Page) => {
  const b = (await p.locator('.unterschrift').boundingBox())!;
  await p.mouse.move(b.x + 60, b.y + b.height / 2); await p.mouse.down();
  for (let i = 1; i < 12; i++) await p.mouse.move(b.x + 60 + i * 20, b.y + b.height / 2 + (i % 2 ? -25 : 25));
  await p.mouse.up();
};
const angebenUndAbschliessen = async (p: Page, name: string, bis = 'In 1 Woche') => {
  await knopf(p, 'Weiter').click(); await p.getByLabel(/Dein Name/).fill(name); await knopf(p, bis).click(); await knopf(p, 'Weiter').click();
  await unterschreiben(p); await knopf(p, 'Ausleihe abschließen').click(); await knopf(p, 'Ja, vollständig').click(); await p.getByText('Viel Spaß damit!').waitFor();
};
const nachHause = async (p: Page) => { await knopf(p, /Fertig – zur Startseite/).click(); await p.getByText('Was möchtest du tun?').waitFor(); };
const netz = (p: Page, da: boolean) => p.context().setOffline(!da);
const code = async (name: string) => { await laptop.getByRole('button', { name: new RegExp(`^${name}`) }).first().click(); return (await laptop.locator('.steckbrief dd').first().textContent())!; };
const steckbrief = async (name: string, soll: string) => { await laptop.getByRole('button', { name: new RegExp(`^${name}`) }).first().click(); await laptop.locator('.steckbrief', { hasText: soll }).waitFor(); };

beforeAll(async () => {
  u = await umgebung(4398, 8800); laptop = await u.geraet(); t1 = await u.geraet(); t2 = await u.geraet(1280, 800, { hasTouch: true, isMobile: true });
  await laptop.goto(u.adresse);
  await laptop.getByLabel('Einrichtungscode').fill(readFileSync(path.join(u.php.daten, 'EINRICHTUNGSCODE.txt'), 'utf8').trim()); await knopf(laptop, 'Weiter').click();
  await laptop.getByLabel(/^Passwort(?! noch)/).first().fill(LEITUNG); await laptop.getByLabel('Passwort noch einmal').fill(LEITUNG); await knopf(laptop, 'Server einrichten').click();
  await laptop.getByLabel(/letzten vier Zeichen/).fill((await laptop.locator('.schluessel').textContent())!.slice(-4)); await knopf(laptop, 'Weiter').click(); await knopf(laptop, 'Zur Anmeldung').click();
  await anmelden(laptop, 'leitung', LEITUNG, 'Laptop'); await knopf(laptop, 'Übungsdaten neu anlegen').click(); await knopf(laptop, 'Übungsdaten ersetzen').click(); await laptop.getByText('Knete geht zur Neige').waitFor();
  await knopf(laptop, 'Zugänge').click(); await knopf(laptop, 'Neuer Zugang').click(); await laptop.getByLabel('Neues Passwort').fill(TABLET); await laptop.getByLabel('Euer eigenes Passwort').fill(LEITUNG); await knopf(laptop, 'Zugang anlegen').click(); await laptop.getByRole('dialog').waitFor({ state: 'detached' });
  await laptop.getByRole('button', { name: 'Gegenstände' }).click();
  for (const [p, n] of [[t1, 'Tablet 1'], [t2, 'Tablet 2']] as const) { await p.goto(u.adresse); await anmelden(p, 'tablet', TABLET, n); await p.getByText('Was möchtest du tun?').waitFor(); }
});
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(p).toEqual([]); });

test('Hilfe auf jeder Seite, auch mitten im Ablauf geht dabei nichts verloren', async () => {
  const hilfe = async (titel: string, bild: string) => { await knopf(t1, 'Hilfe').click(); await t1.getByRole('dialog').getByRole('heading', { name: titel }).waitFor(); await seite(t1, `hilfe-${bild}`, true); await knopf(t1, 'Schließen').click(); };
  await hilfe('So funktioniert’s', 'start'); await knopf(t1, 'Katalog').click(); await hilfe('Hilfe zum Katalog', 'katalog'); await knopf(t1, 'Zurück').click(); await knopf(t1, 'Was ist gerade frei?').click(); await hilfe('Hilfe zum Kalender', 'kalender'); await knopf(t1, 'Zurück').click(); await knopf(t1, /Etwas zurückgeben/).click(); await hilfe('Hilfe zum Zurückgeben', 'zurueck'); await knopf(t1, 'Abbrechen').click();
  await knopf(t1, /Etwas ausleihen/).click(); await hilfe('Hilfe zum Auswählen', 'auswahl'); await scannen(t1, await code('Fußball')); await t1.getByText('„Fußball“ ist dabei.').waitFor(); await knopf(t1, 'Weiter').click(); await t1.getByLabel(/Dein Name/).fill('Kim'); await hilfe('Hilfe zu deinen Angaben', 'angaben'); expect(await t1.getByLabel(/Dein Name/).inputValue()).toBe('Kim'); await knopf(t1, 'In 1 Woche').click(); await knopf(t1, 'Weiter').click(); await hilfe('Hilfe zum Einpacken', 'einpacken'); await knopf(t1, 'Abbrechen').click(); await t1.getByRole('dialog').getByRole('button').last().click(); await t1.getByText('Was möchtest du tun?').waitFor();
}, 60000);
test('Gleich nach der ersten Anmeldung gescannt: Der Code wartet, bis die App den Bestand kennt', async () => {
  const ball = await code('Fußball'); const p = await u.geraet(); let frei = () => {}; const warten = new Promise<void>((r) => { frei = r; });
  await p.route(/\/v1\/bestand(\?|$)/, async (r) => { await warten; await r.continue(); });
  await p.goto(u.adresse); await anmelden(p, 'tablet', TABLET, 'Tablet neu'); await p.getByText('Was möchtest du tun?').waitFor(); await p.getByText('Übung – hier zählt nichts').waitFor();
  await scannen(p, ball); await p.waitForTimeout(300); await p.getByText('Was möchtest du tun?').waitFor(); frei(); await p.getByText('„Fußball“ ist dabei.').waitFor(); await p.close();
});
test('Scannen meldet sich: Ton und Rand, grün oder rot, abschaltbar', async () => {
  const [ball, beamer] = [await code('Fußball'), await code('Beamer')]; await t1.evaluate(() => { const w = window as any; w.toene = []; const f = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function () { const o = f.call(this); const s = o.start.bind(o); o.start = (z?: number) => { w.toene.push(o.frequency.value); s(z); }; return o; }; });
  const melden = async (c: string, art: 'gut' | 'schlecht' | null, toene: number[]) => { await t1.evaluate(() => { (window as any).toene = []; }); await scannen(t1, c); if (art) await t1.locator(`.aufleuchten.${art}`).waitFor(); else { await t1.waitForTimeout(250); expect(await t1.locator('.aufleuchten').count()).toBe(0); } await expect.poll(() => t1.evaluate(() => (window as any).toene.map(Math.round))).toEqual(toene); await t1.locator('.aufleuchten').waitFor({ state: 'detached' }); };
  const GUT = [1046, 1568]; const SCHLECHT = [196];
  await melden('GIBTSNICHT', 'schlecht', SCHLECHT); await melden(ball, 'gut', GUT); await t1.getByText('„Fußball“ ist dabei.').waitFor(); await melden('GIBTSNICHT', 'schlecht', SCHLECHT); await melden('GIBTSNICHT', 'schlecht', SCHLECHT); await melden('PLATZ-A1', 'schlecht', SCHLECHT); await melden(beamer, 'gut', GUT); await melden(beamer, 'schlecht', SCHLECHT); // davon gibt es nur einen
  await knopf(t1, 'Weiter').click(); await melden(ball, null, []); await knopf(t1, 'Abbrechen').click(); await t1.getByRole('dialog').getByRole('button').last().click(); await t1.getByText('Was möchtest du tun?').waitFor(); // beim Namen wird nicht gescannt
  await knopf(t1, 'Team').click(); await seite(t1, 'team'); await knopf(t1, 'Töne ausschalten').click(); await knopf(t1, 'Töne einschalten').waitFor(); await knopf(t1, 'Schließen').click(); await melden('GIBTSNICHT', 'schlecht', []); await t1.reload(); await t1.getByText('Was möchtest du tun?').waitFor();
  await knopf(t1, 'Team').click(); await knopf(t1, 'Töne einschalten').click(); await knopf(t1, 'Schließen').click();
  // Gleich nach dem Start, noch ohne Berührung, darf ein Scan auch keinen Fehler machen
  await t1.reload(); await t1.getByText('Was möchtest du tun?').waitFor(); await scannen(t1, 'GIBTSNICHT'); await t1.locator('.aufleuchten.schlecht').waitFor(); if (bilder) await t1.screenshot({ path: path.join(bilder, 'k-aufleuchten.png') }); await t1.reload(); await t1.getByText('Was möchtest du tun?').waitFor();
}, 60000);
test('Gleich nach dem Start gescannt, oder während das Tablet hakt: Kein Zeichen geht verloren', async () => {
  const p = await t1.context().newPage(); p.setDefaultTimeout(8000);
  await p.addInitScript(() => { const w = new MutationObserver(() => { if (!document.body?.textContent?.includes('Was möchtest du tun?')) return; w.disconnect(); for (const key of [...'ART-0011', 'Enter']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); }); w.observe(document, { childList: true, subtree: true }); });
  await p.goto(u.adresse); await p.getByText('ist dabei.').waitFor(); await knopf(p, 'Abbrechen').click(); await knopf(p, 'Verwerfen').click(); await p.getByText('Was möchtest du tun?').waitFor();
  // Die Tasten kommen im üblichen Takt an, die Seite kommt aber erst eine halbe Sekunde später dazu, sie zu verarbeiten
  await p.evaluate(() => { const tasten = [...'ART-0011', 'Enter'].map((key) => new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); tasten.forEach((t, i) => { if (i === 4) { const bis = performance.now() + 500; while (performance.now() < bis); } document.body.dispatchEvent(t); }); });
  await p.getByText('ist dabei.').waitFor(); await p.close();
});
test('Ausgeliehen an Tablet 1, zurückgegeben an Tablet 2, mit dem Scanner', async () => {
  const beamer = await code('Beamer'); const ball = await code('Fußball');
  await scannen(t1, beamer);
  await t1.getByText('„Beamer“ ist dabei.').waitFor();
  await scannen(t1, ball); await scannen(t1, 'GIBTSNICHT');
  await t1.getByText('Den Code „GIBTSNICHT“ kenne ich nicht.').waitFor();
  // Scannen, während ein Textfeld aktiv ist: Der Code landet nicht im Feld
  await t1.getByLabel('Suchen').click(); await t1.keyboard.type('fuß', { delay: 120 }); await scannen(t1, ball);
  await t1.getByText('„Fußball“ ist dabei.').waitFor(); expect(await t1.getByLabel('Suchen').inputValue()).toBe('fuß');
  await t1.getByLabel('Suchen').fill(''); await t1.getByRole('heading', { name: 'Was nimmst du mit?' }).click();
  await t1.getByText('3 Stück ausgewählt').waitFor();
  await seite(t1, 'gescannt');
  await angebenUndAbschliessen(t1, 'Jugendclub Nord'); await seite(t1, 'fertig'); await nachHause(t1);
  // Tablet 2: Die Liste zeigt keinen Namen, die Suche ab zwei Buchstaben schon
  await knopf(t2, /Etwas zurückgeben/).click(); await zeile(t2, 'Beamer').waitFor();
  expect(await t2.locator('body').textContent()).not.toContain('Jugendclub');
  await seite(t2, 'zurueck-1');
  await t2.getByLabel('Suchen').fill('J'); expect(await t2.getByText('Jugendclub').count()).toBe(0);
  await t2.getByLabel('Suchen').fill('ju'); await zeile(t2, 'Jugendclub Nord').click();
  await knopf(t2, 'Beamer: mehr').click(); await knopf(t2, 'Fußball: mehr').click();
  await knopf(t2, 'Beamer: etwas melden').click(); await knopf(t2, 'Kaputt').click(); await t2.getByLabel('Was ist kaputt?').fill('Der Stecker wackelt'); await knopf(t2, 'Notieren').click(); await t2.getByText('kaputt – ist notiert').waitFor();
  await seite(t2, 'zurueck-2'); await knopf(t2, 'Weiter').click();
  await t2.getByText('1 Stück fehlt noch').waitFor(); await seite(t2, 'zurueck-3');
  await knopf(t2, 'Rückgabe abschließen').click(); await t2.getByText('1 Stück ist noch ausgeliehen').waitFor();
  expect(await t2.locator('body').textContent()).not.toMatch(/Jugendclub|Stecker/); await seite(t2, 'zurueck-4'); await nachHause(t2);
  await steckbrief('Beamer', 'Ausgeliehen0Frei1');
  // Den letzten Ball gleich an der Startseite scannen
  await scannen(t2, ball); await t2.getByText('Einiges davon ist da').waitFor(); await seite(t2, 'beides');
  await t2.getByRole('dialog').getByRole('button', { name: 'Zurückgeben' }).click(); await knopf(t2, 'Weiter').click(); await knopf(t2, 'Rückgabe abschließen').click();
  await t2.getByText('Damit ist alles wieder da.').waitFor(); await nachHause(t2);
  await steckbrief('Fußball', 'Ausgeliehen0');
});

test('Rückgabetag noch offen: geht auch, und der Vertrag und die Verwaltung wissen es', async () => {
  await knopf(t1, /Etwas ausleihen/).click(); await t1.getByLabel('Suchen').fill('beamer'); await knopf(t1, 'Beamer: mehr').click(); await knopf(t1, 'Weiter').click(); await t1.getByLabel(/Dein Name/).fill('Ohne Tag');
  await knopf(t1, 'Weiter').click(); await t1.getByText('Wähle bitte aus, wann du es zurückbringst.').waitFor(); // gefragt wird trotzdem
  await knopf(t1, 'Weiß ich noch nicht').click(); await seite(t1, 'ohne-tag', true); await knopf(t1, 'Weiter').click(); await t1.locator('.steckbrief', { hasText: 'weißt du noch nicht' }).waitFor();
  await unterschreiben(t1); await knopf(t1, 'Ausleihe abschließen').click(); await knopf(t1, 'Ja, vollständig').click(); await t1.getByText('sobald du es nicht mehr brauchst').waitFor(); expect(await t1.getByLabel('Code für deinen Kalender').count()).toBe(0); await seite(t1, 'ohne-tag-fertig'); await nachHause(t1);
  await knopf(t1, /Etwas zurückgeben/).click(); await t1.getByLabel('Suchen').fill('Ohne Tag'); await zeile(t1, 'Ohne Tag').click(); await knopf(t1, 'Alles dabei').click(); await knopf(t1, 'Weiter').click(); await knopf(t1, 'Rückgabe abschließen').click(); await nachHause(t1);
}, 60000);
test('Internet-Ausfall mitten in der Buchung: Nichts geht verloren, auch nicht bei einem Neustart', async () => {
  await t1.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
  await knopf(t1, /Etwas ausleihen/).click(); await zeile(t1, 'Beamer').getByText('noch 1 frei').waitFor({ timeout: 40000 }); // erst offline gehen, wenn die Rückgabe von Tablet 2 hier angekommen ist
  await knopf(t1, 'Slackline: mehr').click();
  await knopf(t1, 'Weiter').click(); await t1.getByLabel(/Dein Name/).fill('Klettergruppe'); await knopf(t1, 'Morgen').click(); await knopf(t1, 'Weiter').click(); await unterschreiben(t1);
  await netz(t1, false); // genau jetzt
  await knopf(t1, 'Ausleihe abschließen').click(); await knopf(t1, 'Ja, vollständig').click(); await t1.getByText('wird von selbst nachgetragen').waitFor({ timeout: 25000 });
  await seite(t1, 'ausfall-fertig');
  await t1.reload(); // Tablet startet ohne Internet neu
  await t1.getByText('Was möchtest du tun?').waitFor(); await t1.getByText('Gerade kein Internet.').waitFor(); await t1.getByText('1 Buchung ist noch nicht übertragen').waitFor();
  await seite(t1, 'ausfall-start');
  // Ohne Internet zurückbringen, was ohne Internet ausgeliehen wurde, und gleich noch etwas anderes ausleihen
  await knopf(t1, /Etwas zurückgeben/).click(); await zeile(t1, 'Slackline').click(); await knopf(t1, 'Alles dabei').click(); await knopf(t1, 'Weiter').click(); await knopf(t1, 'Rückgabe abschließen').click();
  await t1.getByText('Damit ist alles wieder da.').waitFor(); await nachHause(t1);
  await knopf(t1, /Etwas ausleihen/).click(); await knopf(t1, 'Beamer: mehr').click(); await angebenUndAbschliessen(t1, 'Klettergruppe'); await nachHause(t1);
  await t1.getByText('3 Buchungen sind noch nicht übertragen').waitFor();
  // Inzwischen leiht jemand an Tablet 2 denselben Beamer aus
  await knopf(t2, /Etwas ausleihen/).click(); await knopf(t2, 'Beamer: mehr').click(); await angebenUndAbschliessen(t2, 'Pfadfinder Süd'); await nachHause(t2);
  await knopf(t1, 'Team').click(); expect(await knopf(t1, 'Tablet abmelden').isDisabled()).toBe(true); await knopf(t1, 'Schließen').click();
  await netz(t1, true);
  await t1.getByText('noch nicht übertragen').waitFor({ state: 'detached', timeout: 20000 });
  await steckbrief('Slackline', 'Ausgeliehen0Frei1'); await steckbrief('Beamer', 'Ausgeliehen2Frei0');
  await laptop.getByRole('button', { name: 'Schäden und Wünsche' }).click(); await laptop.getByRole('tab', { name: 'Zu klären' }).click(); await laptop.getByText('Beamer').waitFor(); // was nicht passt, erfährt das Team
  expect(await laptop.locator('main').textContent()).not.toMatch(/Klettergruppe|Pfadfinder/);
  if (bilder) await laptop.screenshot({ path: path.join(bilder, 'k-zu-klaeren.png') });
  await knopf(laptop, 'Erledigt').click(); await laptop.getByText('Alles geklärt').waitFor();
  await laptop.getByRole('button', { name: 'Gegenstände' }).click();
});

test('Eigene Tastatur: geht nur nach dem Antippen auf und verdeckt das Feld nie', async () => {
  await knopf(t2, /Etwas ausleihen/).tap(); await knopf(t2, 'Springseil: mehr').tap(); await knopf(t2, 'Weiter').tap();
  expect(await t2.locator('.tastatur').count()).toBe(0); await t2.getByLabel(/Dein Name/).tap(); await t2.locator('.tastatur').waitFor();
  const taste = (z: string) => t2.locator('.tastatur').getByRole('button', { name: z, exact: true }).tap();
  for (const z of ['P', 'f', 'a', 'd', 'x', 'Löschen', 'Leerzeichen', 'Ö', 'ß']) await taste(z);
  expect(await t2.getByLabel(/Dein Name/).inputValue()).toBe('Pfad Öß');
  for (let i = 0; i < 3; i++) await taste('Löschen'); // „pfad“ schlägt frühere Namen vor
  await knopf(t2, /^Pfadfinder Süd/).waitFor(); if (bilder) await t2.screenshot({ path: path.join(bilder, 'k-tastatur.png') }); // bei offener Tastatur darf die Seite rollen, wichtig ist nur das Feld
  const lage = await t2.evaluate(() => { const f = document.activeElement!.getBoundingClientRect(); const t = document.querySelector('.tastatur')!; return { feldUnten: f.bottom, feldOben: f.top, tastatur: t.getBoundingClientRect().top, klein: [...t.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 48 || b.getBoundingClientRect().width < 48).length }; });
  expect(lage.feldUnten).toBeLessThanOrEqual(lage.tastatur); expect(lage.feldOben).toBeGreaterThan(0); expect(lage.klein).toBe(0);
  await knopf(t2, /^Pfadfinder Süd/).tap(); expect(await t2.getByLabel(/Dein Name/).inputValue()).toBe('Pfadfinder Süd');
  await t2.getByLabel(/Dein Name/).tap(); await taste('Fertig'); await t2.locator('.tastatur').waitFor({ state: 'detached' });
  await knopf(t2, 'Abbrechen').tap(); await knopf(t2, 'Verwerfen').tap();
});

test('Ganze Box, Packliste und Film ab 12', async () => {
  await knopf(t1, /Etwas ausleihen/).click(); await knopf(t1, 'Ganze Boxen').click(); await seite(t1, 'boxen');
  await zeile(t1, 'Bastelkiste').getByRole('button').click(); await t1.getByText('„Bastelkiste“ ist dabei.').waitFor();
  await knopf(t1, 'Packlisten').click(); await zeile(t1, 'Sommerfest').getByRole('button').click(); await knopf(t1, 'Gegenstände').click(); await knopf(t1, 'Der lange Weg nach Hause: mehr').click();
  await knopf(t1, 'Weiter').click(); await t1.getByLabel(/Dein Name/).fill('Ferienlager'); await knopf(t1, 'In 2 Wochen').click(); await t1.getByText('schon für andere vorgemerkt').waitFor();
  await knopf(t1, 'Weiter').click(); await t1.getByText('mindestens 12 Jahre alt').waitFor(); await seite(t1, 'fsk', true);
  await knopf(t1, 'Ja, alle sind mindestens 12').click(); await knopf(t1, 'Weiter').click(); await unterschreiben(t1); await seite(t1, 'einpacken'); await knopf(t1, 'Ausleihe abschließen').click(); await knopf(t1, 'Ja, vollständig').click(); await t1.getByText('Viel Spaß damit!').waitFor(); await nachHause(t1);
  // Bastelkiste zurück, von der Knete ist die Hälfte verbraucht
  await knopf(t1, /Etwas zurückgeben/).click(); await zeile(t1, /und \d+ mehr/).click();
  await knopf(t1, 'Alles dabei').click(); for (let i = 0; i < 6; i++) await knopf(t1, 'Knete: weniger').click(); await seite(t1, 'verbrauch');
  await knopf(t1, 'Weiter').click(); await seite(t1, 'plaetze'); await knopf(t1, 'Rückgabe abschließen').click(); await t1.getByText('Damit ist alles wieder da.').waitFor(); await nachHause(t1);
  await steckbrief('Knete', 'Gesamt6Ausgeliehen0Frei6');
});

test('Katalog, Wunsch, Kalender und Vormerken', async () => {
  await knopf(t1, 'Katalog').click(); await t1.locator('.stueck').first().waitFor(); await seite(t1, 'katalog');
  await knopf(t1, 'Filme').click(); expect(await t1.locator('.stueck').count()).toBe(1); await knopf(t1, 'Alles').click();
  await t1.locator('.stueck', { hasText: 'Pavillon' }).click(); await t1.getByText('Heringe einschlagen').waitFor(); for (const x of ['Nicht bei Wind', '2 Personen', '10 Minuten']) await t1.getByRole('dialog').getByText(x, { exact: true }).waitFor(); await seite(t1, 'katalog-detail'); await knopf(t1, 'Schließen').click();
  await knopf(t1, 'Etwas wünschen').click(); await t1.getByLabel('Dein Wunsch').fill('Ein zweites Schwungtuch'); await knopf(t1, 'Wunsch abschicken').click(); await t1.getByText('beim Team angekommen').waitFor(); await seite(t1, 'wunsch'); await knopf(t1, 'Schließen').click(); await knopf(t1, 'Zurück').click();
  await knopf(t1, 'Was ist gerade frei?').click(); await t1.locator('.tage').waitFor(); await seite(t1, 'kalender');
  await knopf(t1, 'Etwas vormerken').click(); await knopf(t1, 'Pavillon 3×3 m: mehr').click(); await knopf(t1, 'Pavillon 3×3 m: mehr').click(); await knopf(t1, 'Weiter').click();
  const tag = (n: number) => t1.evaluate((x) => { const d = new Date(); d.setDate(d.getDate() + x); return d.toLocaleDateString('sv-SE'); }, n);
  await t1.getByLabel(/Dein Name/).fill('Kita Sonne'); await t1.getByLabel('Erster Tag').fill(await tag(5)); await t1.getByLabel('Letzter Tag').fill(await tag(6)); await knopf(t1, 'Weiter').click();
  await t1.getByText('In dieser Zeit ist nicht genug frei').waitFor(); await seite(t1, 'vormerken-voll', true);
  await t1.getByLabel('Erster Tag').fill(await tag(0)); await t1.getByLabel('Letzter Tag').fill(await tag(1)); await knopf(t1, 'Bemerkung dazuschreiben').click(); await t1.getByLabel('Bemerkung fürs Team').fill('Bitte mit Heringen'); await seite(t1, 'vormerken-bemerkung', true); await knopf(t1, 'Weiter').click(); await seite(t1, 'vormerken-3'); await knopf(t1, 'Jetzt vormerken').click(); await t1.getByText('Ist vorgemerkt!').waitFor(); await nachHause(t1);
  const menue = (n: string) => laptop.locator('.menue').getByRole('button', { name: n }).click(); // Die Bemerkung liest nur das Team
  await menue('Ausgeliehen'); await laptop.getByRole('tab', { name: 'Vormerkungen' }).click(); await laptop.getByRole('button', { name: /^Kita Sonne/ }).click(); await laptop.locator('.steckbrief', { hasText: 'BemerkungBitte mit Heringen' }).waitFor(); await menue('Gegenstände');
  // An Tablet 2 abholen: Es ist ausgewählt, ein Name steht nirgends
  await knopf(t2, 'Was ist gerade frei?').click(); await knopf(t2, 'Jetzt abholen').click(); await t2.getByText('2 Stück ausgewählt').waitFor(); expect(await t2.locator('body').textContent()).not.toMatch(/Kita|Heringen/);
  await knopf(t2, 'Weiter').click(); await t2.getByLabel(/Dein Name/).fill('Kita Sonne'); await knopf(t2, 'Weiter').click(); await unterschreiben(t2); await knopf(t2, 'Ausleihe abschließen').click(); await knopf(t2, 'Ja, vollständig').click(); await t2.getByText('Viel Spaß damit!').waitFor(); await nachHause(t2);
  await knopf(t2, 'Was ist gerade frei?').click(); await t2.locator('.tage').waitFor(); expect(await knopf(t2, 'Jetzt abholen').count()).toBe(0);
  await netz(t2, false); await t2.getByText('Vormerken geht wieder').waitFor({ timeout: 20000 }); expect(await knopf(t2, 'Etwas vormerken').isDisabled()).toBe(true); await seite(t2, 'kalender-ausfall'); await netz(t2, true);
});

test('Gleich nach dem Ausleihen zurückgeben: Die App sieht erst nach, bevor sie „gar nicht ausgeliehen“ sagt', async () => {
  const seil = await code('Springseil'); await scannen(t1, seil); await t1.getByText('„Springseil“ ist dabei.').waitFor(); await angebenUndAbschliessen(t1, 'Hort Mitte');
  await knopf(t2, 'Zurück').click(); await t2.route('**/v1/bestand*', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); }); // das andere Tablet hängt hinterher
  await knopf(t2, /Etwas zurückgeben/).click(); await scannen(t2, seil); await t2.getByText('Was ist dabei?').waitFor(); await knopf(t2, 'Weiter').click(); await knopf(t2, 'Rückgabe abschließen').click(); await t2.getByText('Danke!').waitFor(); await nachHause(t2);
  await knopf(t2, /Etwas zurückgeben/).click(); await scannen(t2, 'ART-0011'); await t2.getByText('ist laut Liste gar nicht ausgeliehen').waitFor(); await knopf(t2, 'Abbrechen').click(); await t2.unroute('**/v1/bestand*'); await nachHause(t1);
}, 60000);

test('Niemand mehr da: fragt nach, verwirft und geht zur Startseite', async () => {
  const p = await u.geraet(); await p.clock.install(); await p.goto(u.adresse); await anmelden(p, 'tablet', TABLET, 'Tablet 3');
  await knopf(p, /Etwas ausleihen/).click(); await knopf(p, 'Weiter').waitFor();
  await p.clock.fastForward(5 * 60 * 1000 + 3000); await p.getByText('Bist du noch da?').waitFor(); await knopf(p, 'Ja, weitermachen').click(); await p.getByRole('dialog').waitFor({ state: 'detached' });
  await p.clock.fastForward(5 * 60 * 1000 + 3000); await p.getByText('Bist du noch da?').waitFor(); await p.clock.fastForward(30 * 1000); await p.getByText('Was möchtest du tun?').waitFor();
  // Die Karte der Packliste gilt auch für die Rückgabe: alles auf einmal
  await scannen(p, 'PAKET-0001'); await p.getByText('Was möchtest du mit „Sommerfest“ tun?').waitFor(); await p.getByRole('dialog').getByRole('button', { name: 'Ausleihen' }).click(); await p.getByText('Was nimmst du mit?').waitFor(); await angebenUndAbschliessen(p, 'Straßenfest'); await nachHause(p);
  await scannen(p, 'PAKET-0001'); await p.getByRole('dialog').getByRole('button', { name: 'Zurückgeben' }).click(); await zeile(p, 'Straßenfest').waitFor(); await seite(p, 'packliste-welche'); await zeile(p, 'Straßenfest').click(); // auch bei der Kita ist etwas davon
  await p.getByText('Was ist dabei?').waitFor(); await seite(p, 'packliste-zurueck'); await knopf(p, 'Weiter').click(); await knopf(p, 'Rückgabe abschließen').waitFor();
  // Beim Wegräumen gegangen: Die Rückgabe wird gespeichert, nicht verworfen
  await p.clock.fastForward(5 * 60 * 1000 + 3000); await p.getByText('Sonst speichert die App deine Rückgabe').waitFor(); await seite(p, 'noch-da-rueckgabe', true); await p.clock.fastForward(30 * 1000); await p.getByText('Danke!').waitFor(); await p.getByText('Damit ist alles wieder da.').waitFor();
  await p.clock.runFor(60 * 1000); await p.getByText('Was möchtest du tun?').waitFor(); await steckbrief('Pavillon', 'Ausgeliehen2'); // die zwei der Kita von vorhin
});
test('Der Bildschirm bleibt tagsüber an, nachts nicht', async () => {
  const p = await u.geraet(); await p.addInitScript(() => { const w = window as any; w.an = 0; Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { w.an++; return { released: false, release: async () => { w.an--; } }; } } }); });
  await p.clock.install({ time: '2027-01-05T21:58:00+01:00' }); await p.goto(u.adresse); await anmelden(p, 'tablet', TABLET, 'Tablet 4'); await p.getByText('Was möchtest du tun?').waitFor();
  const an = (n: number) => p.waitForFunction((x) => (window as any).an === x, n); await an(1); await p.clock.fastForward(3 * 60 * 1000); await an(0); await p.clock.fastForward(8 * 60 * 60 * 1000); await an(1);
});
test('Kommt das Programm nicht hoch, bleibt der Bildschirm nicht weiß: Der Wächter lädt neu und repariert', async () => {
  // Das Programm bleibt hängen, wie beim Einschalten: nach einer halben Minute ein neuer Versuch
  const p = await u.geraet(); let haengt = true; let versuche = 0; await p.clock.install();
  await p.route('**/assets/index-*.js', async (r) => { versuche++; if (haengt) { haengt = false; return; } await r.continue(); });
  await p.goto(u.adresse, { waitUntil: 'commit' }); await p.locator('#app').waitFor({ state: 'attached' }); await p.clock.fastForward(3500); await p.getByText('Einen Moment …').waitFor(); expect(await p.getByLabel('Benutzername').count()).toBe(0);
  await p.clock.fastForward(30 * 1000); await p.getByLabel('Benutzername').waitFor(); expect(versuche).toBeGreaterThan(1);
  expect(await p.evaluate(() => sessionStorage.getItem('startversuch'))).toBe(null); await p.clock.fastForward(10 * 60 * 1000); await p.getByLabel('Benutzername').waitFor();
  // Die gespeicherte Datei ist beschädigt: Sie wird frisch geholt, alles andere auf dem Gerät bleibt
  const q = await u.geraet(); await q.goto(u.adresse); await q.getByLabel('Benutzername').waitFor(); await q.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
  await q.evaluate(async () => { localStorage.setItem('bleibt', 'ja'); const c = await caches.open((await caches.keys()).find((k) => k.startsWith('verleih-app-'))!); await c.put(document.querySelector<HTMLScriptElement>('script[src]')!.src, new Response('', { status: 404 })); });
  await q.reload({ waitUntil: 'commit' }); await q.getByText('Einen Moment …').waitFor(); await q.getByLabel('Benutzername').waitFor({ timeout: 20000 }); expect(await q.evaluate(() => localStorage.getItem('bleibt'))).toBe('ja');
  await netz(q, false); await q.reload(); await q.getByLabel('Benutzername').or(q.getByText(/Internet/)).first().waitFor(); // repariert auch für den Start ohne Internet
}, 60000);
