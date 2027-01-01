/* Spraydosen: gleiche Farben zusammen, Farbfamilien, ähnliche Farben, Strichcode vom Hersteller, Einpacken und Nachkaufen. Am Tablet, am Handy und in der Verwaltung */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { verschliessen } from '../kern/schluessel.ts';
import { einrichten, LEITUNG, type Geraet } from '../server/test/hilfe.ts';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let leitung: Geraet; let l: Page; let t: Page; let code = ''; let schloss = ''; const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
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
    const e = await einrichten(php); leitung = e.leitung; schloss = e.schloss; await leitung.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' }); return e.schloss;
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
  await t.locator('.stueck', { hasText: 'Baby Blue' }).click(); await t.getByText('6 von 6').waitFor(); await t.getByText('Ähnliche Farben, die frei sind').waitFor(); await seite(t, '3-aehnlich');
  await t.getByRole('dialog').locator('.stueck', { hasText: 'Denim' }).click(); await t.getByRole('heading', { name: /Denim Stonewashed/ }).waitFor(); await knopf(t, 'Schließen').click(); await knopf(t, 'Zurück').click();
});

test('Ausleihen: Strichcode vom Hersteller, eine Zeile je Farbe, beim Einpacken eine Zeile je Box', async () => {
  await scannen(t, BABY_EAN); await sagt(t, `„${BABY}“ ist dabei`); for (let i = 0; i < 4; i++) await scannen(t, BABY_EAN);
  await knopf(t, 'Spraydosen').click(); await zeile(t, BABY).locator('.zaehler b', { hasText: '5' }).waitFor(); await knopf(t, 'Rot').click(); await knopf(t, 'Montana GOLD SHOCK 3020 Kent Blood Red: mehr').click(); await knopf(t, 'Rot').click(); await seite(t, '4-auswahl');
  await t.getByLabel('Suchen').fill('gelb'); await knopf(t, 'Montana GOLD 1000 100% Yellow: mehr').click(); await t.getByLabel('Suchen').fill(''); expect(await knopf(t, `${BABY}: mehr`).isEnabled()).toBe(true); await scannen(t, BABY_EAN); await scannen(t, BABY_EAN); await sagt(t, 'ist gerade nicht frei'); expect(await knopf(t, `${BABY}: mehr`).isEnabled()).toBe(false); await knopf(t, `${BABY}: weniger`).click();
  await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill('Graffiti-Gruppe'); await knopf(t, 'In 1 Woche').click(); await knopf(t, 'Weiter').click(); await t.getByText('Einpacken und abhaken').waitFor();
  await zeile(t, 'Spraydosen aus „Dosenbox“').waitFor(); await seite(t, '5-einpacken'); await scannen(t, 'ART-0021'); await sagt(t, 'Yellow“ ist eingepackt'); await zeile(t, 'Spraydosen aus „Dosenbox“').getByText(/1 von [23] Farben/).waitFor();
  await scannen(t, 'BOX-0004'); await sagt(t, 'Die Dosen aus „Dosenbox“ sind eingepackt'); await scannen(t, BABY_EAN); await sagt(t, /Baby Blue“ ist (eingepackt|schon abgehakt)/); if (await zeile(t, BABY).getAttribute('aria-pressed') === 'false') await zeile(t, BABY).click();
  const b = (await t.locator('.unterschrift').boundingBox())!; await t.mouse.move(b.x + 40, b.y + 40); await t.mouse.down(); await t.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await t.mouse.up(); await t.context().route(/v1\/ausleihen\b/, async (r) => { if (r.request().method() === 'GET') await new Promise((ok) => setTimeout(ok, 3000)); await r.continue().catch(() => undefined); }); // Gleich danach startet das Tablet ohne Internet neu, bevor es den neuen Stand hat. Die eigene Buchung muss es trotzdem kennen
  await knopf(t, 'Ausleihe abschließen').click(); await t.getByText('Viel Spaß damit!').waitFor(); await nachHause(t);
  const g = await bestand(); expect([19, 20, 21, 22].map((id) => g.get(id).ausgeliehen)).toEqual([4, 1, 1, 1]);
});

test('Rückgabe: Der Strichcode der leeren Dose zählt, ohne Internet, egal aus welcher Box sie kam', async () => {
  await t.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated'); await t.reload(); await t.getByText('Was möchtest du tun?').waitFor(); await t.context().setOffline(true); await t.context().unroute(/v1\/ausleihen\b/);
  await scannen(t, BABY_EAN); await t.getByRole('dialog').getByRole('button', { name: 'Zurückgeben' }).click(); await t.getByText('Was ist dabei?').waitFor(); await zeile(t, '0 leer, 7 kommen zurück').waitFor();
  for (let i = 0; i < 5; i++) await scannen(t, BABY_EAN); await zeile(t, '5 leer, 2 kommen zurück').waitFor(); await scannen(t, BABY_EAN); await sagt(t, 'gehören nicht zu dieser Rückgabe'); await seite(t, '6-rueckgabe');
  await knopf(t, 'Weiter').click(); await knopf(t, 'Rückgabe abschließen').click(); await t.getByText('Danke!').waitFor(); await nachHause(t); await t.context().setOffline(false); await t.getByText('noch nicht übertragen').waitFor({ state: 'detached', timeout: 30000 });
  const g = await bestand(); expect([19, 20, 21, 22].map((id) => [g.get(id).gesamtzahl, g.get(id).ausgeliehen])).toEqual([[0, 0], [1, 0], [5, 0], [1, 0]]);
});

test('Nachkaufen: Liste mit Farb- und Artikelnummern, drucken und als Tabelle, Hinweis auf der Übersicht', async () => {
  await menue(l, 'Übersicht'); await zeile(l, '3 Farben Spraydosen gehen zur Neige').waitFor({ timeout: 20000 }); await seite(l, '7-uebersicht', false); await zeile(l, '3 Farben Spraydosen gehen zur Neige').click();
  await l.getByText('22 Stück nachkaufen').waitFor(); await zeile(l, 'G5020 Baby Blue').getByText(/^noch 1 da · zuletzt [1-9]\d* verbraucht · Artikelnummer 284823$/).waitFor(); await zeile(l, 'G5020 Baby Blue').getByText('7 ×').waitFor(); await zeile(l, 'Knete').getByText('8 ×').waitFor(); await seite(l, '8-nachkaufen', false);
  const [d] = await Promise.all([l.waitForEvent('download'), knopf(l, 'Tabelle speichern').click()]); expect(readFileSync(await d.path(), 'utf8')).toMatch(/Baby Blue;Montana;GOLD;G5020;284823;4048500284823;[1-9]\d*;1;7/);
  await l.evaluate(() => { window.print = () => {}; }); await knopf(l, 'Liste drucken').click(); await l.locator('#druck td', { hasText: '284823' }).first().waitFor({ state: 'attached' });
}, 60000);

test('Auffüllen nach dem Einkauf und Vorschlag für den Mindestbestand', async () => {
  const id = [...(await bestand()).values()].find((g) => g.name.startsWith('Knete')).id; const los = async (weg: string, d: (nr: string) => object) => { const nr = crypto.randomUUID(); const a = await leitung.ruf(`POST v1/${weg}?bereich=probe`, { auftrag: nr, ...(d(nr)) }); expect(a.s).toBe(201); return a.o; };
  for (const n of [2, 3]) { const nr = crypto.randomUUID(); const geheim = await verschliessen({ name: 'Kim' }, schloss, nr); const a = await leitung.ruf('POST v1/ausleihen?bereich=probe', { auftrag: nr, positionen: [{ gegenstand: id, menge: n }], geheim }); expect(a.s).toBe(201); await los('rueckgaben', () => ({ positionen: [{ ausleihe: nr, gegenstand: id, menge: 0, verbraucht: n }] })); }
  await menue(l, 'Übersicht'); await menue(l, 'Auswertung'); await l.getByRole('tab', { name: 'Nachkaufen' }).click(); const kaufen = zeile(l, 'Knete').first(); await kaufen.getByText('noch 7 da · zuletzt 5 verbraucht').waitFor({ timeout: 20000 }); await kaufen.getByRole('button', { name: 'Auffüllen' }).click();
  const feld = l.getByLabel('Wie viele kommen dazu?'); expect(await feld.inputValue()).toBe('13'); await feld.fill(''); await knopf(l, 'Aufgefüllt').click(); await l.getByText('Tragt bitte ein, wie viele dazugekommen sind.').waitFor(); await feld.fill('15'); await seite(l, '8b-auffuellen', false); await knopf(l, 'Aufgefüllt').click(); await sagt(l, '15 Stück dazu, jetzt 22.'); expect((await bestand()).get(id).gesamtzahl).toBe(22);
  await knopf(l, /^Vorschläge für den Mindestbestand/).click(); await zeile(l, 'bisher mindestens 20').getByText('5', { exact: true }).waitFor(); await knopf(l, '2 Monate').click(); await zeile(l, 'bisher mindestens 20').getByText('10', { exact: true }).waitFor(); await seite(l, '8c-vorschlaege', false); await knopf(l, 'Übernehmen').click(); await sagt(l, 'sollen jetzt mindestens 10 da sein'); await l.getByText('Gerade gibt es keinen Vorschlag.').waitFor();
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

test('Graffitiregal: Jedes Fach ist ein Platz. Zeigen, einpacken, wegräumen, falsches Fach', async () => {
  await leitung.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' }); await t.reload(); await t.getByText('Was möchtest du tun?').waitFor(); await knopf(t, 'Katalog').click();
  await t.locator('.stueck', { hasText: 'Aqua' }).click(); await t.getByText('Graffitiregal · Ebene 5, Fach 3').waitFor(); await knopf(t, 'Wo ist das?').click(); await t.getByRole('img', { name: 'Ebene 5, Fach 3: Montana GOLD G6260 Aqua' }).waitFor(); expect(await t.locator('.regalbild .fach').count()).toBe(56); expect(await t.locator('.regalbild .ziel').count()).toBe(1); await seite(t, '15-wo-ist-das');
  await t.getByRole('dialog').last().getByRole('button', { name: 'Schließen' }).click(); await knopf(t, 'Schließen').click(); await knopf(t, 'Zurück').click();
  await scannen(t, 'ART-0028'); await t.getByRole('dialog').getByRole('button', { name: 'Ausleihen' }).click().catch(() => {}); for (const c of ['ART-0025', 'ART-0024', 'ART-0023', 'ART-0027', 'ART-0026']) await scannen(t, c); await sagt(t, 'Stealth“ ist dabei');
  await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill('Graffiti-Gruppe'); await knopf(t, 'In 1 Woche').click(); await knopf(t, 'Weiter').click(); await zeile(t, 'Graffitiregal · Ebene 1, Fach 7 oder').waitFor(); expect(await t.locator('.zeile small').allInnerTexts()).toEqual(['Graffitiregal · Ebene 1, Fach 7 oder Ebene 1, Fach 8', 'Graffitiregal · Ebene 4, Fach 3', 'Graffitiregal · Ebene 5, Fach 2', 'Graffitiregal · Ebene 5, Fach 3', 'Graffitiregal · Ebene 5, Fach 3', 'Graffitiregal · Ebene 7, Fach 5']); await seite(t, '16-einpacken');
  // Beim Holen zeigt das Bild ein Teil nach dem anderen und markiert seine Fächer
  const regalbild = (wo: string) => t.getByRole('img', { name: `Regalbild: ${wo}`, exact: true }); await regalbild('Graffitiregal · Ebene 1, Fach 7 oder Graffitiregal · Ebene 1, Fach 8').waitFor(); expect(await t.locator('.gestell .platz.ziel').count()).toBe(2);
  await zeile(t, 'Stealth').click(); await regalbild('Graffitiregal · Ebene 4, Fach 3').waitFor(); expect(await t.locator('.gestell .platz.ziel').count()).toBe(1); await zeile(t, 'Stealth').click(); await regalbild('Graffitiregal · Ebene 1, Fach 7 oder Graffitiregal · Ebene 1, Fach 8').waitFor();
  await knopf(t, 'Wo ist das?').click(); expect(await t.locator('.regalbild .ziel').count()).toBe(6); await seite(t, '17-alle-faecher'); await knopf(t, 'Schließen').click();
  for (const p of ['PLATZ-G1-7', 'PLATZ-G1-8']) { await scannen(t, p); await sagt(t, 'Hier bist du richtig: Montana GOLD G7070 Stealth'); }
  await scannen(t, 'PLATZ-G5-3'); await t.locator('.hinweis').filter({ hasText: /Hier bist du richtig: (?=.*Montana GOLD G6260 Aqua)(?=.*LOOP LP-181 Kalmar)/ }).waitFor(); for (const c of ['ART-0025', 'ART-0028', 'ART-0024', 'ART-0023', 'ART-0027', 'ART-0026']) await scannen(t, c);
  const b = (await t.locator('.unterschrift').boundingBox())!; await t.mouse.move(b.x + 40, b.y + 40); await t.mouse.down(); await t.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await t.mouse.up(); await knopf(t, 'Ausleihe abschließen').click(); await t.getByText('Viel Spaß damit!').waitFor(); await nachHause(t);
  await knopf(t, /zurückgeben/i).first().click(); await zeile(t, '6 Spraydosen').click(); await knopf(t, 'Alles dabei').click(); await scannen(t, 'ART-0027'); await sagt(t, 'ist leer'); await knopf(t, 'Weiter').click(); await t.getByText('Bring alles an seinen Platz').waitFor(); expect(await t.locator('.zeile').count()).toBe(5); await seite(t, '18-wegraeumen');
  await scannen(t, 'ART-0028'); await sagt(t, 'Aqua“ wegräumen'); await t.locator('.platzkarte h2', { hasText: 'Aqua' }).waitFor(); await regalbild('Graffitiregal · Ebene 5, Fach 3').waitFor(); // gescannt geht vor await scannen(t, 'PLATZ-G5-2'); await sagt(t, 'gehört auf „Graffitiregal · Ebene 5, Fach 3“'); await scannen(t, 'ART-0025'); await sagt(t, 'Kalmar“ wegräumen'); await scannen(t, 'PLATZ-G5-3'); await sagt(t, 'Hier stehen jetzt: Montana GOLD G6260 Aqua, LOOP LP-181 Kalmar'); await seite(t, '18b-gemischtes-fach');
  await scannen(t, 'ART-0026'); await scannen(t, 'PLATZ-G2-1'); await sagt(t, 'gehört auf „Graffitiregal · Ebene 1, Fach 7 oder Ebene 1, Fach 8“'); await scannen(t, 'PLATZ-G1-7'); await sagt(t, 'Stealth“ liegt an seinem Platz'); // jedes seiner Fächer ist richtig
  await knopf(t, 'Rückgabe abschließen').click(); await t.getByText('Danke!').waitFor(); await nachHause(t);
}, 60000);

test('Verwaltung: Fächer einrichten, Dosen hineinscannen, Etiketten je Fach, belegte Fächer bleiben', async () => {
  await menue(l, 'Lager und Plätze'); await knopf(l, 'Neues Regal').click(); await l.getByLabel('Wie viele Ebenen?').fill('3'); await l.getByLabel('Wie viele Fächer nebeneinander?').fill('31'); await knopf(l, 'Speichern').click(); await sagt(l, '1 bis 30 Fächer'); await l.getByLabel('Wie viele Fächer nebeneinander?').fill('4'); await seite(l, '19-regal-neu', false); await knopf(l, 'Speichern').click(); await l.getByRole('dialog').waitFor({ state: 'detached' }); await l.getByRole('button', { name: /^Regal C.*3 Ebenen mit je 4 Fächern/ }).waitFor();
  await l.getByRole('button', { name: /^Graffitiregal/ }).click(); await l.locator('.regalbild').waitFor(); await seite(l, '20-graffitiregal', false); await knopf(l, 'Ebene 5, Fach 1: Montana GOLD G5020 Baby Blue').click(); await zeile(l, BABY).waitFor(); await seite(l, '21-fach', false);
  await scannen(l, 'PLATZ-G2-6'); await sagt(l, 'Ebene 2, Fach 6: Scannt jetzt'); await scannen(l, BABY_EAN); await sagt(l, 'Baby Blue“ steht jetzt hier: Graffitiregal · Ebene 2, Fach 6'); // die aus der Dosenbox, die andere hat schon ihr Fach
  await scannen(l, 'PLATZ-G2-7'); await scannen(l, 'ART-0021'); await scannen(l, 'ART-0022'); await sagt(l, 'Blood Red“ steht jetzt hier'); await knopf(l, /^Ebene 2, Fach 7: .*Yellow, .*Blood Red/).waitFor();
  for (const c of ['ART-0023', 'ART-0024', 'ART-0025']) await scannen(l, c); await sagt(l, 'Kalmar“ steht jetzt auch hier'); await expect.poll(() => l.locator('.regalbild .mehrere b').allInnerTexts()).toEqual(['+2']); await l.setViewportSize({ width: 390, height: 844 }); expect(await l.locator('.regalbild button').evaluateAll((k) => { const r = k.map((x) => x.getBoundingClientRect()); return r.length > 50 ? r.filter((x, i) => i && r[i - 1]!.top === x.top && r[i - 1]!.right > x.left).length : 'zu wenige'; }), 'Fächer überdecken sich am Handy').toBe(0); await l.setViewportSize({ width: 1280, height: 800 }); await expect.poll(() => l.locator('.zeile', { hasText: 'da' }).filter({ hasText: /GOLD|LOOP/ }).count()).toBe(5); await seite(l, '21c-fuenf-farben', false);
  const g = await bestand(); expect([19, 20, 21, 22].map((id) => [g.get(id).platz, g.get(id).box])).toEqual([['R:G:5:1', null], ['R:G:2:6', null], ['R:G:2:7', null], ['R:G:2:7', null]]);
  await scannen(l, 'PLATZ-G3-1'); await sagt(l, 'Ebene 3, Fach 1: Scannt jetzt'); await scannen(l, BABY_EAN); await sagt(l, 'Baby Blue“ steht jetzt auch hier: Graffitiregal · Ebene 3, Fach 1'); await scannen(l, BABY_EAN); await sagt(l, 'ist hier schon eingetragen'); // derselbe Code, noch ein Fach
  await scannen(l, 'PLATZ-G3-2'); await sagt(l, 'Ebene 3, Fach 2: Scannt jetzt'); await scannen(l, 'ART-0019'); await sagt(l, 'auch hier: Graffitiregal · Ebene 3, Fach 2'); await l.getByText('auch hier: Graffitiregal · Ebene 3, Fach 1 und Ebene 5, Fach 1').waitFor(); await seite(l, '21d-mehrere-faecher', false);
  expect([(await bestand()).get(19)].map((x) => [x.platz, x.auch, x.gesamtzahl])).toEqual([['R:G:5:1', ['R:G:3:1', 'R:G:3:2'], 4]]); await knopf(l, /Baby Blue: aus diesem Fach nehmen/).click(); await sagt(l, 'steht nicht mehr in diesem Fach'); expect((await bestand()).get(19).auch).toEqual(['R:G:3:1']);
  await menue(l, 'Gegenstände'); await l.getByLabel('Gegenstand suchen').fill('ART-0019'); await l.locator('.zeile', { hasText: 'ART-0019' }).click(); await l.getByText('Graffitiregal · Ebene 3, Fach 1 und Ebene 5, Fach 1').first().waitFor(); await knopf(l, 'Bearbeiten').click(); await l.getByText('Steht auch hier: Graffitiregal · Ebene 3, Fach 1.').waitFor(); await seite(l, '21e-bearbeiten', false); await knopf(l, 'Abbrechen').click();
  await menue(l, 'Lager und Plätze'); await l.getByRole('button', { name: /^Graffitiregal/ }).click();
  await knopf(l, 'Bearbeiten').click(); await l.getByLabel('Wie viele Fächer nebeneinander?').fill('7'); await knopf(l, 'Speichern').click(); await sagt(l, 'Auf „Graffitiregal · Ebene 1, Fach 8“ liegt noch etwas'); await knopf(l, 'Abbrechen').click();
  await knopf(l, 'Etiketten drucken').click(); await knopf(l, '56 Etiketten ans Tablet schicken').waitFor(); await seite(l, '22-etiketten', false);
  await menue(l, 'Lager und Plätze'); await l.getByRole('button', { name: /^Graffitiregal/ }).click(); await knopf(l, 'Ebene 3, Fach 3: leer').click(); await l.getByText('Das Fach ist leer').waitFor(); await seite(l, '21b-leeres-fach', false); await knopf(l, 'Etwas hineinräumen').click(); await scannen(l, 'ART-0016'); await knopf(l, 'Nach „Graffitiregal · Ebene 3, Fach 3“ räumen').click(); await sagt(l, '1 Teil liegt jetzt hier: Graffitiregal · Ebene 3, Fach 3');
  // Ebene 1 oben: Nur das Bild dreht sich, die Plätze bleiben
  const oberste = () => l.locator('.regalbild .leise').first().textContent(); await menue(l, 'Lager und Plätze'); await l.getByRole('button', { name: /^Graffitiregal/ }).click(); expect(await oberste()).toBe('Ebene 7'); await knopf(l, 'Bearbeiten').click(); await knopf(l, 'Oben').click(); await seite(l, '22b-ebene-1-oben', false); await knopf(l, 'Speichern').click(); await expect.poll(oberste).toBe('Ebene 1'); await knopf(l, /^Ebene 5, Fach 1: .*Baby Blue/).waitFor(); await seite(l, '22c-regal-ebene-1-oben', false);
  await menue(l, 'Inventur'); await l.getByLabel('Was wollt ihr zählen?').selectOption({ label: 'Graffitiregal' }); await knopf(l, 'Inventur beginnen').click(); await knopf(l, 'Alle 11').waitFor(); await seite(l, '23-inventur', false);
}, 60000);
