/* Stöbern und Mitnehmen im echten Browser: Ruhebildschirm, Filter, Boxen, Anleitungen, Wünsche mit Art, Kalender, Vorgemerktes, Packliste, Codes eintippen */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let l: Page; let t: Page;
const LEITUNG = 'leitung-passwort-1'; const TABLET = 'tablet-passwort-22';
const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
const seite = async (p: Page, name: string, kiosk = true) => {
  if (bilder) await p.screenshot({ path: path.join(bilder, `g-${name}.png`) });
  expect(await p.locator('.seite, .verwaltung').first().evaluate(messen as any, { kiosk, breit: true }), name).toEqual([]);
};
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const zeile = (p: Page, text: string | RegExp) => p.locator('.zeile', { hasText: text });
const dialog = (p: Page) => p.getByRole('dialog');
const scannen = (p: Page, code: string) => p.keyboard.type(`${code}\n`);
const start = (p: Page) => p.getByText('Was möchtest du tun?').waitFor();
const anmelden = async (p: Page, name: string, passwort: string, geraet: string) => { await p.getByLabel('Benutzername').fill(name); await p.getByLabel('Passwort').fill(passwort); await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet); await knopf(p, 'Gerät anmelden').click(); };
const nachHause = async (p: Page) => { await knopf(p, /Fertig – zur Startseite/).click(); await start(p); };
const unterschreiben = async (p: Page) => { const b = (await p.locator('.unterschrift').boundingBox())!; await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await p.mouse.up(); };
const tag = (n: number) => t.evaluate((x) => { const d = new Date(); d.setDate(d.getDate() + x); return d.toLocaleDateString('sv-SE'); }, n);
const menue = (n: string) => l.locator('.menue').getByRole('button', { name: n }).click();

beforeAll(async () => {
  u = await umgebung(4413, 8816); l = await u.geraet(); t = await u.geraet(); await l.goto(u.adresse);
  await l.getByLabel('Einrichtungscode').fill(readFileSync(path.join(u.php.daten, 'EINRICHTUNGSCODE.txt'), 'utf8').trim()); await knopf(l, 'Weiter').click();
  await l.getByLabel(/^Passwort(?! noch)/).first().fill(LEITUNG); await l.getByLabel('Passwort noch einmal').fill(LEITUNG); await knopf(l, 'Server einrichten').click();
  await l.getByLabel(/letzten vier Zeichen/).fill((await l.locator('.schluessel').textContent())!.slice(-4)); await knopf(l, 'Weiter').click(); await knopf(l, 'Zur Anmeldung').click();
  await anmelden(l, 'leitung', LEITUNG, 'Laptop'); await knopf(l, 'Übungsdaten neu anlegen').click(); await knopf(l, 'Übungsdaten ersetzen').click(); await l.getByText('Knete geht zur Neige').waitFor();
  await knopf(l, 'Zugänge').click(); await knopf(l, 'Neuer Zugang').click(); await l.getByLabel('Neues Passwort').fill(TABLET); await l.getByLabel('Euer eigenes Passwort').fill(LEITUNG); await knopf(l, 'Zugang anlegen').click(); await l.getByRole('dialog').waitFor({ state: 'detached' });
  await menue('Einstellungen'); for (let i = 0; i < 2; i++) { for (const z of '4711') await knopf(l, z).click(); await knopf(l, i ? 'PIN speichern' : 'Weiter').click(); } await l.getByText('Die neue PIN gilt ab sofort').waitFor();
  await t.goto(u.adresse); await anmelden(t, 'tablet', TABLET, 'Tablet 1'); await start(t);
});
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(p).toEqual([]); });

test('Katalog: Alter, Aufbrauchen, ganze Boxen, und wann etwas zurückkommt', async () => {
  await knopf(t, 'Katalog').click(); await t.locator('.stueck').first().waitFor(); await seite(t, '1-katalog');
  await knopf(t, 'Filme').click(); await knopf(t, 'Bis 12').click(); expect(await t.locator('.stueck').count()).toBe(1); await seite(t, '2-filme'); await knopf(t, 'Bis 6').click(); await t.getByText('Dazu passt nichts').waitFor(); await knopf(t, 'Jedes Alter').click();
  await knopf(t, 'Zum Aufbrauchen').click(); await t.locator('.stueck', { hasText: 'Knete' }).waitFor(); expect(await t.locator('.stueck', { hasText: 'Montana' }).count()).toBe(0);
  await knopf(t, 'Ganze Boxen').click(); await t.locator('.stueck', { hasText: 'Spielekiste' }).getByText('komplett verfügbar').waitFor(); await seite(t, '3-boxen'); await scannen(t, 'BOX-0001'); await dialog(t).getByRole('heading', { name: 'Spielekiste Outdoor' }).waitFor(); await seite(t, '4-box');
  await dialog(t).locator('.stueck', { hasText: 'Fußball' }).click(); await dialog(t).getByRole('heading', { name: 'Fußball' }).waitFor(); await knopf(t, 'Zurück zur Box').click(); await knopf(t, 'Ganze Box ausleihen').click(); await t.getByText('„Spielekiste Outdoor“ ist dabei.').waitFor();
  await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill('Hort Mitte'); await knopf(t, 'In 1 Woche').click(); await knopf(t, 'Weiter').click(); await unterschreiben(t); await knopf(t, 'Ausleihe abschließen').click(); await knopf(t, 'Ja, vollständig').click(); await t.getByText('Viel Spaß damit!').waitFor(); await nachHause(t);
  await knopf(t, 'Katalog').click(); await t.locator('.stueck', { hasText: 'Fußball' }).getByText('ausgeliehen bis etwa').click(); await dialog(t).locator('.steckbrief', { hasText: 'Zurücketwa am' }).waitFor(); await seite(t, '5-wieder-frei'); await knopf(t, 'Schließen').click();
}, 60000);

test('Anleitung: Schritt für Schritt, drucken und einen Fehler melden', async () => {
  await t.locator('.stueck', { hasText: 'Pavillon' }).click(); await knopf(t, 'Pavillon aufbauen: Schritt für Schritt').click(); await t.getByText('Seite 1 von 5').waitFor(); await seite(t, '6-schritt');
  const breit = t.locator('.fenster.breit'); for (let i = 0; i < 4; i++) await breit.getByRole('button', { name: 'Weiter' }).click(); await t.getByText('Seite 5 von 5').waitFor(); await breit.getByRole('button', { name: /Heringe sind im Beutel/ }).click(); expect(await breit.getByRole('button', { name: /Heringe sind im Beutel/ }).getAttribute('aria-pressed')).toBe('true'); await seite(t, '7-abhaken'); await breit.getByRole('button', { name: 'Fertig' }).click();
  await t.evaluate(() => { window.print = () => {}; }); await knopf(t, 'Pavillon aufbauen: Anleitung drucken').click(); await t.locator('#druck').getByText('Gehört zu: Pavillon 3×3 m').waitFor({ state: 'attached' });
  await knopf(t, 'Pavillon aufbauen: Hier stimmt was nicht').click(); await knopf(t, 'Dem Team melden').click(); await t.getByText('Tippe bitte an, was nicht stimmt').waitFor(); await knopf(t, 'Es fehlt etwas').click(); await seite(t, '8-melden'); await knopf(t, 'Dem Team melden').click(); await t.getByText('Danke fürs Melden!').waitFor(); await dialog(t).last().getByRole('button').last().click(); await knopf(t, 'Schließen').click();
}, 60000);

test('Wünsche: mit Art und Farbe, Hinweis auf Vorhandenes, Gleiches zählt zusammen', async () => {
  const wunsch = async (art: string, text: string) => { await knopf(t, 'Etwas wünschen').click(); await dialog(t).getByRole('button', { name: art, exact: true }).click(); await t.getByLabel('Dein Wunsch').fill(text); };
  const ab = async () => { await knopf(t, 'Wunsch abschicken').click(); await t.getByText('beim Team angekommen').waitFor(); await dialog(t).getByRole('button').last().click(); };
  await wunsch('Ausstattung', 'Noch ein Fußball bitte'); await t.getByText('Das haben wir vielleicht schon: Fußball').waitFor(); await seite(t, '9-wunsch'); await ab();
  await wunsch('Ausstattung', 'noch ein fußball, bitte!'); await ab(); await wunsch('Spraydose', ''); await dialog(t).getByRole('button', { name: 'Türkis' }).click(); await seite(t, '10-wunsch-farbe'); await ab(); await knopf(t, 'Zurück').click(); await start(t);
  await menue('Schäden und Wünsche'); await l.getByRole('tab', { name: 'Wünsche' }).click(); await l.getByText('2-mal gewünscht').waitFor(); await zeile(l, 'Türkis').getByText('Farbe').waitFor(); await zeile(l, '„Pavillon aufbauen“: Es fehlt etwas').getByText('Anleitung').waitFor(); await seite(l, '11-wuensche', false);
  await zeile(l, '2-mal gewünscht').getByRole('button', { name: 'Erledigt' }).click(); await l.getByText('Abgehakt.').waitFor(); expect(await zeile(l, /fußball/i).count()).toBe(0); await knopf(l, 'Erledigt oder abgelehnt 2').click(); await l.getByText('2-mal gewünscht').waitFor();
}, 60000);

test('Kalender: blättern, nach Box filtern, Tag antippen und ab dort vormerken', async () => {
  await knopf(t, 'Was ist gerade frei?').click(); await t.locator('.tage').waitFor(); await seite(t, '12-kalender'); expect(await knopf(t, 'Eine Woche früher').isDisabled()).toBe(true);
  await t.getByLabel('Box').selectOption({ label: 'Ohne Box' }); await t.locator('.tage tbody th', { hasText: 'Pavillon' }).waitFor(); expect(await t.locator('.tage tbody th', { hasText: 'Fußball' }).count()).toBe(0); await t.getByLabel('Box').selectOption({ label: 'Spielekiste Outdoor' }); await t.locator('.tage tbody th', { hasText: 'Fußball' }).waitFor(); await t.getByLabel('Box').selectOption('');
  await t.locator('.tage tr', { hasText: 'Fußball' }).locator('td button').first().click(); await dialog(t).getByText('Kommt zurück').waitFor(); expect(await t.locator('body').textContent()).not.toContain('Hort'); await seite(t, '13-tag'); expect(await dialog(t).locator('.steckbrief').evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + 20, r.y + 8)); }), 'nichts liegt über dem Fenster').toBe(true); expect(await knopf(t, 'Ab diesem Tag vormerken').isDisabled()).toBe(true); await knopf(t, 'Schließen').click();
  await knopf(t, 'Eine Woche später').click(); await t.locator('.tage tr', { hasText: 'Fußball' }).locator('td button').nth(5).click(); await knopf(t, 'Ab diesem Tag vormerken').click(); await t.getByText('„Fußball“ ist dabei.').waitFor(); await knopf(t, 'Weiter').click();
  expect(await t.getByLabel('Erster Tag').inputValue()).toBe(await tag(12)); await knopf(t, 'Abbrechen').click(); await knopf(t, 'Verwerfen').click(); await start(t);
}, 60000);

test('Vorgemerktes beim Ausleihen übernehmen: über die Liste oder den eigenen Namen, ohne fremde Namen', async () => {
  await knopf(t, 'Was ist gerade frei?').click(); await knopf(t, 'Etwas vormerken').click(); await knopf(t, 'Pavillon 3×3 m: mehr').click(); await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill('Kita Sonne'); await t.getByLabel('Erster Tag').fill(await tag(0)); await t.getByLabel('Letzter Tag').fill(await tag(2)); await knopf(t, 'Weiter').click(); await knopf(t, 'Jetzt vormerken').click(); await t.getByText('Ist vorgemerkt!').waitFor(); await nachHause(t);
  await knopf(t, /Etwas ausleihen/).click(); await knopf(t, 'Vorgemerktes').click(); await seite(t, '14-vorgemerktes'); expect(await t.locator('body').textContent()).not.toContain('Kita'); await knopf(t, 'Das bin ich').click(); await t.getByText('1 Stück ausgewählt').waitFor(); await knopf(t, 'Doch nicht').click(); await t.getByText('wieder aus deiner Auswahl heraus').waitFor();
  await knopf(t, 'Gegenstände').click(); await knopf(t, 'Springseil: mehr').click(); await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill('Kita'); expect(await t.getByText('ist etwas vorgemerkt').count()).toBe(0); await t.getByLabel(/Dein Name/).fill('kita sonne'); await t.getByText('Auf diesen Namen ist etwas vorgemerkt: Pavillon').waitFor(); await seite2('15-name'); await knopf(t, 'Das bin ich').click(); expect(await t.getByLabel('Tag', { exact: true }).inputValue()).toBe(await tag(2));
  await t.getByLabel(/Dein Name/).fill('Ho'); await zeile(t, 'Hort Mitte').getByText('zuletzt heute · hat gerade etwas').waitFor(); await seite2('16-vorschlag'); await zeile(t, 'Hort Mitte').click(); await knopf(t, 'Weiter').click();
  await knopf(t, 'Anleitung').click(); await dialog(t).getByText('Heringe einschlagen').waitFor(); await seite(t, '17-anleitung-dazu'); await knopf(t, 'Schließen').click(); await unterschreiben(t); await knopf(t, 'Ausleihe abschließen').click(); await knopf(t, 'Ja, vollständig').click(); await t.getByText('Viel Spaß damit!').waitFor(); await nachHause(t);
  await knopf(t, /Etwas ausleihen/).click(); await knopf(t, 'Weiter').waitFor(); expect(await knopf(t, 'Vorgemerktes').count()).toBe(0); await knopf(t, 'Abbrechen').click(); await start(t); // abgeholt
}, 60000);
/** Hier steht der Schreibstrich noch im Feld */
const seite2 = async (name: string) => { await t.evaluate(() => (document.activeElement as HTMLElement).blur()); await seite(t, name); };

test('Zurückgeben: Nummer vom zerkratzten Etikett eintippen und vor dem Wegräumen kurz prüfen', async () => {
  await knopf(t, /Etwas zurückgeben/).click(); await t.getByLabel('Suchen').fill('art-0006'); await expect.poll(() => t.locator('.liste .zeile').count()).toBe(1); await t.getByLabel('Suchen').fill('BOX-0001'); await zeile(t, 'Fußball').waitFor(); await t.getByLabel('Suchen').fill('art-0006'); await zeile(t, 'Pavillon').click();
  await knopf(t, 'Alles dabei').click(); await knopf(t, 'Weiter').click(); await t.getByText('Kurz prüfen').waitFor(); await knopf(t, 'Alle Heringe sind im Beutel').click(); await seite(t, '18-kurz-pruefen'); await knopf(t, 'Rückgabe abschließen').click(); await t.getByText('Danke!').waitFor(); await nachHause(t);
}, 60000);

test('Auswahl als Packliste merken: nur mit PIN, jeder Name nur einmal', async () => {
  await knopf(t, /Etwas ausleihen/).click(); await scannen(t, 'BOX-0003'); await t.getByText('„Bastelkiste“ ist dabei').waitFor(); await knopf(t, 'Bierzeltgarnitur: mehr').click(); await knopf(t, 'Als Packliste merken').click(); for (const z of '4711') await knopf(t, z).click();
  await t.getByLabel('Name der Packliste').fill('sommerfest'); await knopf(t, 'Packliste speichern').click(); await t.getByText('gibt es schon').waitFor(); await t.getByLabel('Name der Packliste').fill('Bastelnachmittag'); await seite2('19-packliste'); await knopf(t, 'Packliste speichern').click(); await t.getByText('Die Packliste „Bastelnachmittag“ ist gemerkt.').waitFor(); await seite(t, '20-gemerkt');
  await knopf(t, 'Packlisten').click(); await zeile(t, 'Bastelnachmittag').waitFor(); await knopf(t, 'Abbrechen').click(); await knopf(t, 'Verwerfen').click(); await start(t);
  await menue('Packlisten'); await l.getByRole('button', { name: /^Bastelnachmittag/ }).click(); await l.getByText('Bierzeltgarnitur').waitFor(); await l.getByText('Bastelkiste').first().waitFor();
}, 60000);

test('Wartezeiten einstellen, Ruhebildschirm antippen oder wachscannen, zuletzt gescannt', async () => {
  const p = await u.geraet(); await p.clock.install(); await p.goto(u.adresse); await anmelden(p, 'tablet', TABLET, 'Tablet 2'); await start(p);
  await menue('Einstellungen'); await l.getByRole('tab', { name: 'Wartezeiten' }).click(); await knopf(l, '3 Minuten').click(); await knopf(l, '10 Minuten').last().click(); await seite(l, '21-wartezeiten', false); await knopf(l, 'Speichern').click(); await l.getByText('Es gilt gleich an allen Tablets').waitFor();
  const geholt = p.waitForResponse(async (r) => /v1\/bestand/.test(r.url()) && !!(await r.json().catch(() => ({}))).wartezeiten); await p.clock.runFor(5000); await geholt; await p.waitForTimeout(500); const ruhe = p.locator('.ruhe');
  await p.clock.fastForward(9 * 60 * 1000); expect(await ruhe.count()).toBe(0); await p.clock.fastForward(70 * 1000); await ruhe.waitFor(); await p.emulateMedia({ reducedMotion: 'no-preference' }); expect(await p.locator('.b-scanner').evaluate((e) => getComputedStyle(e).animationName)).toBe('none'); /* darunter steht alles still */ if (bilder) await p.screenshot({ path: path.join(bilder, 'g-22-ruhe.png') });
  const b = (await knopf(p, /Etwas ausleihen/).boundingBox())!; await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await ruhe.waitFor({ state: 'detached' }); await start(p); expect(await p.locator('.b-scanner').evaluate((e) => getComputedStyle(e).animationName)).toBe('b-scanner'); await p.emulateMedia({ reducedMotion: 'reduce' }); // das Antippen löst dahinter nichts aus
  await p.clock.fastForward(11 * 60 * 1000); await ruhe.waitFor(); await scannen(p, 'ART-0011'); await ruhe.waitFor({ state: 'detached' }); await p.getByText('ist dabei.').waitFor();
  await p.clock.fastForward(3 * 60 * 1000 + 2000); await p.getByText('Bist du noch da?').waitFor(); await p.clock.fastForward(30 * 1000); await start(p);
  await knopf(p, 'Team').click(); await p.getByText(/Zuletzt gescannt: ART-0011 \(.+\)/).waitFor(); await seite(p, '23-team');
}, 60000);
