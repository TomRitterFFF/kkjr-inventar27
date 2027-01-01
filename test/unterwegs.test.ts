/* Stufe 7: Zwei Handys wollen gleichzeitig das letzte Stück. Dazu Katalog, eigener Link, Gruppen-Codes und was das Team ändert */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { einrichten, LEITUNG, type Geraet } from '../server/test/hilfe.ts';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let leitung: Geraet; let l: Page; let a: Page; let b: Page; const bilder = process.env.BILDER; let link = ''; let sieger: Page; let verlierer: Page;
if (bilder) mkdirSync(bilder, { recursive: true });
const tag = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
const seite = async (p: Page, name: string, kiosk = true) => {
  await p.waitForTimeout(80); if (bilder) await p.screenshot({ path: path.join(bilder, `u-${name}.png`) });
  expect(await p.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk, breit: p.viewportSize()!.width > 900 }), name).toEqual([]);
  expect(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), `${name} lässt sich seitlich schieben`).toBe(false);
};
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const menue = async (p: Page, name: string) => { await p.locator('.menue').getByRole('button', { name, exact: true }).click(); };
const reiter = (p: Page, name: string) => p.getByRole('tab', { name, exact: true }).click();
const handy = () => u.geraet(390, 844, { hasTouch: true, isMobile: true, permissions: ['clipboard-read', 'clipboard-write'] });
const waehlen = async (p: Page, name: string) => { await p.getByRole('button', { name: new RegExp(`^${name}`) }).click(); await p.getByRole('button', { name: `${name}: mehr` }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Fertig' }).click(); };
const angeben = async (p: Page, name: string, von: string, bis: string) => { await knopf(p, 'Weiter').click(); await p.getByLabel('Erster Tag').fill(von); await p.getByLabel('Letzter Tag').fill(bis); await p.getByLabel('Dein Name').fill(name); };

beforeAll(async () => {
  u = await umgebung(4406, 8810, 'kkjr', undefined, async (php) => { const e = await einrichten(php); leitung = e.leitung; await leitung.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' }); return e.schloss; });
  l = await u.geraet(); await l.goto(u.adresse); await l.getByLabel('Benutzername').fill(LEITUNG.name); await l.getByLabel('Passwort').fill(LEITUNG.passwort); await l.getByLabel(/Wie heißt dieses Gerät/).fill('Laptop'); await knopf(l, 'Gerät anmelden').click(); await l.locator('.menue').waitFor();
  [a, b] = await Promise.all([handy(), handy()]);
});
afterAll(async () => { await u?.ende(); });
afterEach(() => { expect(u.probleme.splice(0)).toEqual([]); expect(u.php.probleme()).toEqual([]); });

test('Die Leitung legt eine Gruppe an und bekommt einen Link mit Code', async () => {
  await menue(l, 'Von unterwegs'); await l.getByText('frei für alle mit dem Link').waitFor(); await seite(l, '1-freigabe', false); expect(await l.getByText('Zum Reservieren fehlt noch ein Schritt').count()).toBe(0);
  await reiter(l, 'Gruppen-Codes'); await knopf(l, 'Neue Gruppe').click(); await l.getByLabel('Name der Gruppe').fill('Jugendclub Nord'); await knopf(l, 'Gruppe anlegen').click(); await l.getByText(/Der Code für „Jugendclub Nord“ ist/).waitFor(); await knopf(l, 'Schließen').click();
  const code = (await l.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/).first().textContent())!; link = `${u.adresse}/#/katalog/${code}`; await seite(l, '2-gruppe', false);
});

test('Der Katalog zeigt ohne Anmeldung, was wann frei ist, und nichts Vertrauliches', async () => {
  await a.goto(link); await a.getByRole('heading', { name: 'Katalog' }).waitFor(); await expect.poll(() => a.url()).toBe(`${u.adresse}/#/katalog`); await seite(a, '3-katalog'); // der Code steht nicht mehr in der Adresse
  await a.getByLabel('Im Katalog suchen').fill('fußb'); await a.getByRole('button', { name: /^Fußball/ }).click(); await a.locator('.monat').first().waitFor(); await seite(a, '4-kalender'); expect(await a.locator('body').innerText()).not.toMatch(/Regal|BOX-|ART-|€/); await knopf(a, 'Schließen').click(); await a.getByLabel('Im Katalog suchen').fill('');
  await a.getByRole('button', { name: 'Boxen', exact: true }).click(); await seite(a, '5-boxen'); await a.locator('.liste.raster button').first().click(); await a.getByText('Das ist drin').waitFor(); await seite(a, '6-box'); await knopf(a, 'Schließen').click(); await a.getByRole('button', { name: 'Alles', exact: true }).click();
  await knopf(a, 'Datenschutz').click(); await a.getByText(/30 Tage nach dem letzten Tag/).waitFor(); await seite(a, '7-datenschutz'); await knopf(a, 'Schließen').click();
  expect(await a.evaluate(async () => (await navigator.serviceWorker?.getRegistrations())?.length ?? 0)).toBe(0); // Besucher laden nicht die ganze App herunter
});

test('Zwei Leute wollen gleichzeitig das letzte Stück: Genau einer bekommt es, der andere erfährt es', async () => {
  await b.goto(link); for (const p of [a, b]) await waehlen(p, 'Beamer'); await seite(a, '8-gewaehlt');
  await angeben(a, 'Kim Zuerst', tag(12), tag(13)); await angeben(b, 'Robin Zugleich', tag(13), tag(14)); await seite(a, '9-angeben');
  for (const p of [a, b]) { await knopf(p, 'Weiter').click(); await p.getByText('Stimmt das so?').waitFor(); } await seite(a, '10-pruefen');
  await Promise.all([a, b].map((p) => knopf(p, 'Jetzt reservieren').click()));
  const [ja, nein] = [a, b].map((p) => ({ p, gut: p.getByText('Ist reserviert!').waitFor().then(() => true, () => false), schlecht: p.getByText(/Leider nicht mehr frei, jemand war schneller/).waitFor().then(() => true, () => false) }));
  const e = await Promise.all([ja!.gut, ja!.schlecht, nein!.gut, nein!.schlecht]); expect(e.filter(Boolean)).toHaveLength(2); expect(e[0]).not.toBe(e[2]); expect(e[1]).toBe(e[2]);
  [sieger, verlierer] = e[0] ? [a, b] : [b, a]; await seite(sieger, '11-reserviert'); await seite(verlierer, '12-zu-spaet');
});

test('Der andere nimmt andere Tage, und ohne Netz zählt es trotzdem nur einmal', async () => {
  const p = verlierer; await p.getByText('nicht frei', { exact: true }).waitFor(); await p.getByLabel('Erster Tag').fill(tag(20)); await p.getByLabel('Letzter Tag').fill(''); await p.getByLabel('Dein Name').fill('Robin Später'); await knopf(p, 'Weiter').click();
  await p.route('**/v1/reservierungen**', async (r) => { await r.fetch(); await r.abort(); }, { times: 4 }); // der Server hat es bekommen, die Antworten gehen verloren
  await knopf(p, 'Jetzt reservieren').click(); await p.getByText(/Es kam keine Antwort/).waitFor(); await knopf(p, 'Jetzt reservieren').click(); await p.getByText('Ist reserviert!').waitFor();
  const { o } = await leitung.ruf('GET v1/bestand?bereich=probe'); expect(o.eintraege.filter((x: any) => x.art === 'vormerkung' && JSON.parse(x.inhalt).von === tag(20))).toHaveLength(1);
});

test('Das Team sieht Namen und Gruppe, ändert etwas, und es steht unter dem eigenen Link', async () => {
  await knopf(sieger, 'Reservierung ansehen').click(); await sieger.getByText('Ist für dich reserviert').waitFor(); expect(sieger.url()).toMatch(/#\/reservierung\/[0-9a-f]{40}$/); await seite(sieger, '13-meine');
  for (const breite of [360, 320]) { await sieger.setViewportSize({ width: breite, height: 740 }); await seite(sieger, `13-schmal-${breite}`); } await sieger.setViewportSize({ width: 390, height: 844 }); // schmale Handys: Die Kopfzeile passt trotzdem
  await menue(l, 'Ausgeliehen'); await reiter(l, 'Vormerkungen'); const z = l.getByRole('button', { name: /Kim Zuerst|Robin Zugleich/ }); await z.waitFor({ timeout: 40000 }); await z.click(); await l.getByText('von unterwegs, Jugendclub Nord').waitFor(); await seite(l, '14-vormerkungen', false);
  await knopf(l, 'Ändern').click(); await l.getByLabel('Letzter Tag').fill(tag(15)); await seite(l, '15-aendern', false); await knopf(l, 'Speichern').click(); await l.getByText(/Die Vormerkung ist geändert/).waitFor(); await knopf(l, 'Schließen').click();
  await sieger.reload(); await sieger.getByText(/Das Team hat etwas geändert/).waitFor(); await seite(sieger, '16-geaendert');
  await knopf(l, 'Absagen').click(); await knopf(l, 'Vormerkung absagen').click(); await l.getByText('Sagt bitte noch, warum.').waitFor(); await l.getByRole('button', { name: 'Wir brauchen es selbst' }).click(); await seite(l, '17-absagen', false); await knopf(l, 'Vormerkung absagen').click(); await l.getByText(/Die Vormerkung ist abgesagt/).waitFor(); await knopf(l, 'Schließen').click();
  await sieger.reload(); await sieger.getByText('Leider abgesagt').waitFor(); await sieger.getByText(/Wir brauchen es an diesen Tagen selbst/).waitFor(); await seite(sieger, '18-abgesagt');
});

test('Selbst absagen macht den Gegenstand wieder frei', async () => {
  const p = verlierer; await knopf(p, 'Zum Katalog').click(); await knopf(p, 'Meine').click(); await seite(p, '19-meine-liste'); await p.getByRole('dialog').locator('button.zeile').first().click(); await knopf(p, 'Reservierung absagen').click(); await seite(p, '20-frage'); await p.getByRole('dialog').getByRole('button', { name: 'Reservierung absagen' }).click(); await p.getByText('Du hast abgesagt').waitFor(); await seite(p, '21-selbst');
  const { o } = await leitung.ruf('GET v1/katalog?bereich=probe'); expect(o.gegenstaende.find((g: any) => g.name === 'Beamer').vor).toEqual([]);
  await p.goto(`${u.adresse}/#/reservierung/${'0'.repeat(40)}`); await p.getByText('Diese Reservierung gibt es nicht').waitFor(); await seite(p, '22-gibt-es-nicht');
});

test('Gesperrter Code, ausgeblendeter Gegenstand, geschlossener Katalog', async () => {
  await menue(l, 'Von unterwegs'); await reiter(l, 'Was öffentlich ist'); await l.getByText('Der Katalog ist freigegeben').waitFor(); await l.getByLabel('Suchen').fill('beamer'); await l.getByRole('button', { name: /^Beamer/ }).click(); await l.getByText('„Beamer“ ist nicht mehr öffentlich.').waitFor(); expect(await l.getByRole('button', { name: /^Beamer/ }).getAttribute('aria-pressed')).toBe('false');
  await l.getByLabel('Suchen').fill('spielekiste'); await knopf(l, 'Spielekiste Outdoor: Haken entfernen').click(); await l.getByText('Der Inhalt von „Spielekiste Outdoor“ ist nicht mehr öffentlich.').waitFor(); await knopf(l, 'Alle anhaken').click(); await seite(l, '23-rueckfrage', false); await knopf(l, 'Öffentlich zeigen').click(); await l.getByText(/Gegenstände sind jetzt öffentlich/).waitFor(); await l.getByLabel('Suchen').fill(''); await knopf(l, 'Nicht öffentlich 1').waitFor(); await seite(l, '23-sichtbar', false);
  await reiter(l, 'Gruppen-Codes'); await l.getByRole('button', { name: /^Jugendclub Nord/ }).click(); await knopf(l, 'Code sperren').click(); await l.getByRole('dialog').getByRole('button', { name: 'Code sperren' }).click(); await l.getByText('Der Code ist gesperrt.').waitFor();
  const p = await handy(); await p.goto(link); await p.getByRole('heading', { name: 'Katalog' }).waitFor(); expect(await p.getByText('Beamer').count()).toBe(0); await waehlen(p, 'Fußball'); await angeben(p, 'Kim', tag(5), tag(5)); await knopf(p, 'Weiter').click(); await knopf(p, 'Jetzt reservieren').click(); await p.getByText(/Diesen Gruppen-Code gibt es nicht/).waitFor();
  await reiter(l, 'Freigabe'); await knopf(l, 'Katalog schließen').click(); await l.getByText('geschlossen', { exact: true }).waitFor(); await p.reload(); await p.getByText('Der Katalog ist gerade geschlossen').waitFor(); await seite(p, '24-zu');
});
