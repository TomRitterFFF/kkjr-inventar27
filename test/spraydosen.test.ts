/* Spraydosen: gleiche Farben zusammen, Farbfamilien, ähnliche Farben, Strichcode vom Hersteller, Einpacken und Nachkaufen. Am Tablet, am Handy und in der Verwaltung */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { einrichten, LEITUNG, type Geraet } from '../server/test/hilfe.ts';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let leitung: Geraet; let l: Page; let t: Page; let code = ''; const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
const TABLET = 'tablet-passwort-22'; const BABY = 'Montana GOLD G5020 Baby Blue'; const BABY_EAN = '4048500284823'; // so steht er auf jeder Dose dieser Farbe
const tag = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
const seite = async (p: Page, name: string, kiosk = true) => { await p.waitForTimeout(80); if (bilder) await p.screenshot({ path: path.join(bilder, `s-${name}.png`) }); expect(await p.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk, breit: p.viewportSize()!.width > 900 }), name).toEqual([]); expect(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), `${name} lässt sich seitlich schieben`).toBe(false); };
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const zeile = (p: Page, text: string | RegExp) => p.locator('.zeile', { hasText: text });
const sagt = (p: Page, text: string | RegExp) => p.locator('.hinweis', { hasText: text }).first().waitFor();
const scannen = (p: Page, c: string) => p.keyboard.type(`${c}\n`);
const menue = (p: Page, name: string) => p.locator('.menue').getByRole('button', { name, exact: true }).click();
const anmelden = async (p: Page, name: string, passwort: string, geraet: string) => { await p.goto(u.adresse); await p.getByLabel('Benutzername').fill(name); await p.getByLabel('Passwort').fill(passwort); await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet); await knopf(p, 'Gerät anmelden').click(); };
const nachHause = async (p: Page) => { await knopf(p, /Fertig – zur Startseite/).click(); await p.getByText('Was möchtest du tun?').waitFor(); };
const bestand = async () => new Map<number, any>((await leitung.ruf('GET v1/bestand?bereich=probe')).o.gegenstaende.map((g: { id: number }) => [g.id, g]));

beforeAll(async () => {
  u = await umgebung(4412, 8815, 'kkjr', undefined, async (php) => {
    const e = await einrichten(php); leitung = e.leitung; await leitung.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' }); return e.schloss;
  });
  l = await u.geraet(); await anmelden(l, LEITUNG.name, LEITUNG.passwort, 'Laptop'); await l.locator('.menue').waitFor();
  await menue(l, 'Zugänge'); await knopf(l, 'Neuer Zugang').click(); await l.getByLabel('Neues Passwort').fill(TABLET); await l.getByLabel('Euer eigenes Passwort').fill(LEITUNG.passwort); await l.getByLabel(/Benutzername|Name/).first().fill('wand'); await knopf(l, 'Zugang anlegen').click(); await l.getByRole('dialog').waitFor({ state: 'detached' });
  t = await u.geraet(); await anmelden(t, 'wand', TABLET, 'Tablet'); await t.getByText('Was möchtest du tun?').waitFor();
}, 90000);
afterEach(async (x) => { if (bilder && x.task.result?.state === 'fail') for (const [n, p] of [['l', l], ['t', t]] as const) await p?.screenshot({ path: path.join(bilder, `fehler-${n}.png`) }).catch(() => {}); expect(u.probleme.splice(0)).toEqual([]); expect(u.php.probleme()).toEqual([]); });
afterAll(async () => { await u?.ende(); });

test('Katalog: eine Kachel je Farbe, Farbfamilien, deutsche Farbwörter und ähnliche Farben', async () => {
  await knopf(t, 'Katalog').click(); await t.locator('.stueck').first().waitFor(); expect(await t.locator('.stueck', { hasText: 'Baby Blue' }).count()).toBe(1); await t.locator('.stueck', { hasText: 'Baby Blue' }).getByText('6 frei').waitFor();
  await t.getByLabel('Im Katalog suchen').fill('hellblau'); await expect.poll(() => t.locator('.stueck').allInnerTexts()).toHaveLength(1); await t.getByLabel('Im Katalog suchen').fill('');
  await knopf(t, 'Spraydosen').click(); await seite(t, '1-katalog'); expect(await t.locator('.stueck').count()).toBe(10); expect(await t.locator('.stueck b').first().innerText()).toMatch(/Rot|Blood/); // nach Farben sortiert, Rot zuerst
  await knopf(t, 'Blau').click(); expect(await t.locator('.stueck').count()).toBe(3); await seite(t, '2-blau');
  await t.locator('.stueck', { hasText: 'Baby Blue' }).click(); await t.getByText('6 von 6').waitFor(); await t.getByText('Ähnliche Farben, die da sind').waitFor(); await seite(t, '3-aehnlich');
  await t.getByRole('dialog').locator('.stueck', { hasText: 'Denim' }).click(); await t.getByRole('heading', { name: /Denim Stonewashed/ }).waitFor(); await knopf(t, 'Schließen').click(); await knopf(t, 'Zurück').click();
});

test('Ausleihen: Strichcode vom Hersteller, eine Zeile je Farbe, beim Einpacken eine Zeile je Box', async () => {
  await scannen(t, BABY_EAN); await sagt(t, `„${BABY}“ ist dabei`); for (let i = 0; i < 4; i++) await scannen(t, BABY_EAN);
  await knopf(t, 'Spraydosen').click(); await zeile(t, BABY).locator('.zaehler b', { hasText: '5' }).waitFor(); await knopf(t, 'Rot').click(); await knopf(t, 'Montana GOLD SHOCK 3020 Kent Blood Red: mehr').click(); await knopf(t, 'Rot').click(); await seite(t, '4-auswahl');
  await t.getByLabel('Suchen').fill('gelb'); await knopf(t, 'Montana GOLD 1000 100% Yellow: mehr').click(); await t.getByLabel('Suchen').fill(''); expect(await knopf(t, `${BABY}: mehr`).isEnabled()).toBe(true); await scannen(t, BABY_EAN); await scannen(t, BABY_EAN); await sagt(t, 'ist gerade nicht frei'); expect(await knopf(t, `${BABY}: mehr`).isEnabled()).toBe(false); await knopf(t, `${BABY}: weniger`).click();
  await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill('Graffiti-Gruppe'); await knopf(t, 'In einer Woche').click(); await knopf(t, 'Weiter').click(); await t.getByText('Einpacken und abhaken').waitFor();
  await zeile(t, 'Spraydosen aus „Dosenbox“').waitFor(); await seite(t, '5-einpacken'); await scannen(t, 'ART-0021'); await sagt(t, 'Yellow“ ist eingepackt'); await zeile(t, 'Spraydosen aus „Dosenbox“').getByText(/1 von [23] Farben/).waitFor();
  await scannen(t, 'BOX-0004'); await sagt(t, 'Die Dosen aus „Dosenbox“ sind eingepackt'); await scannen(t, BABY_EAN); await sagt(t, /Baby Blue“ ist (eingepackt|schon abgehakt)/); if (await zeile(t, BABY).getAttribute('aria-pressed') === 'false') await zeile(t, BABY).click();
  const b = (await t.locator('.unterschrift').boundingBox())!; await t.mouse.move(b.x + 40, b.y + 40); await t.mouse.down(); await t.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await t.mouse.up(); await knopf(t, 'Ausleihe abschließen').click(); await t.getByText('Viel Spaß damit!').waitFor(); await nachHause(t);
  const g = await bestand(); expect([19, 20, 21, 22].map((id) => g.get(id).ausgeliehen)).toEqual([4, 1, 1, 1]);
});

test('Rückgabe: Der Strichcode der leeren Dose zählt, ohne Internet, egal aus welcher Box sie kam', async () => {
  await t.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated'); await t.reload(); await t.getByText('Was möchtest du tun?').waitFor(); await t.context().setOffline(true);
  await scannen(t, BABY_EAN); await t.getByRole('dialog').getByRole('button', { name: 'Zurückgeben' }).click(); await t.getByText('Was ist dabei?').waitFor(); await zeile(t, '0 leer, 7 kommen zurück').waitFor();
  for (let i = 0; i < 5; i++) await scannen(t, BABY_EAN); await zeile(t, '5 leer, 2 kommen zurück').waitFor(); await scannen(t, BABY_EAN); await sagt(t, 'gehören nicht zu dieser Rückgabe'); await seite(t, '6-rueckgabe');
  await knopf(t, 'Weiter').click(); await knopf(t, 'Rückgabe abschließen').click(); await t.getByText('Danke!').waitFor(); await nachHause(t); await t.context().setOffline(false); await t.getByText('noch nicht übertragen').waitFor({ state: 'detached', timeout: 30000 });
  const g = await bestand(); expect([19, 20, 21, 22].map((id) => [g.get(id).gesamtzahl, g.get(id).ausgeliehen])).toEqual([[0, 0], [1, 0], [5, 0], [1, 0]]);
});

test('Nachkaufen: Liste mit Farb- und Artikelnummern, drucken und als Tabelle, Hinweis auf der Übersicht', async () => {
  await menue(l, 'Übersicht'); await zeile(l, '3 Farben Spraydosen gehen zur Neige').waitFor({ timeout: 20000 }); await seite(l, '7-uebersicht', false); await zeile(l, '3 Farben Spraydosen gehen zur Neige').click();
  await l.getByText('22 Stück nachkaufen').waitFor(); await zeile(l, 'G5020 Baby Blue').getByText('noch 1 da · Artikelnummer 284823').waitFor(); await zeile(l, 'G5020 Baby Blue').getByText('7 ×').waitFor(); await zeile(l, 'Knete').getByText('8 ×').waitFor(); await seite(l, '8-nachkaufen', false);
  const [d] = await Promise.all([l.waitForEvent('download'), knopf(l, 'Tabelle speichern').click()]); expect(readFileSync(await d.path(), 'utf8')).toContain('Baby Blue;Montana;GOLD Colors;G5020;284823;4048500284823;1;7'.replace('GOLD Colors', 'GOLD'));
  await l.evaluate(() => { window.print = () => {}; }); await knopf(l, 'Liste drucken').click(); await l.locator('#druck td', { hasText: '284823' }).first().waitFor({ state: 'attached' });
}, 60000);

test('Verwaltung: nach Farben suchen und filtern, dieselbe und ähnliche Farben', async () => {
  await menue(l, 'Gegenstände'); await l.getByLabel('Gegenstand suchen').fill('dunkelgrün'); await zeile(l, 'Green Dark').waitFor(); expect(await l.locator('button.zeile').count()).toBe(1); await l.getByLabel('Gegenstand suchen').fill('');
  await knopf(l, /^Spraydosen 11/).click(); await knopf(l, 'Blau').click(); await l.getByRole('button', { name: new RegExp(`^${BABY}`) }).first().click(); await zeile(l, 'ART-0019').getByText('aufgebraucht').waitFor(); await l.getByText('Dieselbe Farbe liegt auch hier').waitFor(); await l.getByText('Ähnliche Farben').waitFor(); await seite(l, '9-verwaltung', false);
  await menue(l, 'Boxen'); await zeile(l, 'Dosenbox').click(); await seite(l, '10-dosenbox', false);
});

test('Vormerken und vom Handy reservieren: zusammen gezählt, verteilt auf das, was frei ist', async () => {
  await leitung.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' }); await t.reload(); await t.getByText('Was möchtest du tun?').waitFor(); await knopf(t, 'Was ist gerade frei?').click(); await t.getByLabel('Gegenstand suchen').fill('hellblau'); await t.locator('.tage tbody tr td').first().getByText('6').waitFor(); await seite(t, '11-kalender');
  await knopf(t, 'Etwas vormerken').click(); await t.getByLabel('Suchen').fill('baby'); await scannen(t, 'ART-0020'); await knopf(t, `${BABY}: mehr`).click(); await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill('Kim'); await t.getByLabel('Erster Tag').fill(tag(3)); await knopf(t, 'Weiter').click(); await zeile(t, BABY).getByText('2 Stück').waitFor(); await knopf(t, 'Jetzt vormerken').click(); await t.getByText('Ist vorgemerkt!').waitFor(); await nachHause(t);
  await menue(l, 'Von unterwegs'); await l.getByRole('tab', { name: 'Gruppen-Codes' }).click(); await knopf(l, 'Neue Gruppe').click(); await l.getByLabel('Name der Gruppe').fill('Nord'); await knopf(l, 'Gruppe anlegen').click(); await knopf(l, 'Schließen').click(); code = (await l.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/).first().textContent())!;
  const h = await u.geraet(390, 844, { hasTouch: true, isMobile: true }); await h.goto(`${u.adresse}/#/katalog/${code}`); await h.getByRole('heading', { name: 'Katalog' }).waitFor(); await knopf(h, 'Spraydosen').click(); await knopf(h, 'Blau').click(); await seite(h, '12-handy'); expect(await h.locator('.stueck', { hasText: 'Baby Blue' }).count()).toBe(1);
  await h.locator('.stueck', { hasText: 'Baby Blue' }).click(); await h.getByText('Wie viele brauchst du?').waitFor(); await seite(h, '13-handy-dose'); for (let i = 0; i < 5; i++) await knopf(h, `${BABY}: mehr`).click(); await h.getByRole('dialog').getByRole('button', { name: 'Fertig' }).click();
  await knopf(h, 'Weiter').click(); await h.getByLabel('Erster Tag').fill(tag(3)); await h.getByLabel('Dein Name').fill('Alex'); await h.getByText('4 frei').waitFor(); await knopf(h, 'Weiter').click(); await h.getByText('nicht genug frei').waitFor(); await knopf(h, `${BABY}: weniger`).click(); await knopf(h, 'Weiter').click(); await h.getByText('Stimmt das so?').waitFor(); await seite(h, '14-handy-pruefen'); await knopf(h, 'Jetzt reservieren').click(); await h.getByText('Ist reserviert!').waitFor();
  const k = (await leitung.ruf('GET v1/katalog?bereich=probe')).o.gegenstaende.filter((g: { id: number }) => [19, 20].includes(g.id)); expect(k.map((g: any) => g.vor.reduce((n: number, v: any) => n + v.menge, 0) <= g.gesamtzahl)).toEqual([true, true]); expect(k.flatMap((g: any) => g.vor).reduce((n: number, v: any) => n + v.menge, 0)).toBe(6);
});
