/* Licht am Regal im echten Browser: Lichtgeräte einrichten, ausprobieren, und am Kiosk leuchtet, was gerade dran ist. WLED ist nachgebaut (wled-nachbau.ts) */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { umgebung, type Umgebung } from './umgebung.ts';
import { Wled } from './wled-nachbau.ts';

let u: Umgebung; let l: Page; let t: Page;
const LEITUNG = 'leitung-passwort-1'; const TABLET = 'tablet-passwort-22';
const eins = new Wled('WLED-Flur', 200); const zwei = new Wled('WLED-Graffiti', 300, [0, 100, 300]); // das zweite Band ist in WLED in zwei Abschnitte geteilt
const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
const seite = async (p: Page, name: string, kiosk = true) => {
  if (bilder) await p.screenshot({ path: path.join(bilder, `r-${name}.png`) });
  expect(await p.locator('.seite, .verwaltung').first().evaluate(messen as any, { kiosk, breit: true }), name).toEqual([]);
};
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const zeile = (p: Page, text: string | RegExp) => p.locator('.zeile', { hasText: text });
const dialog = (p: Page) => p.getByRole('dialog');
const scannen = (p: Page, code: string) => p.keyboard.type(`${code}\n`);
const start = (p: Page) => p.getByText('Was möchtest du tun?').waitFor();
const anmelden = async (p: Page, name: string, passwort: string, geraet: string) => { await p.getByLabel('Benutzername').fill(name); await p.getByLabel('Passwort').fill(passwort); await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet); await knopf(p, 'Gerät anmelden').click(); };
const unterschreiben = async (p: Page) => { const b = (await p.locator('.unterschrift').boundingBox())!; await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await p.mouse.up(); };
const menue = (n: string) => l.locator('.menue').getByRole('button', { name: n }).click();
const hell = (w: Wled) => expect.poll(() => w.hell, { timeout: 5000 });
const erlauben = (p: Page) => p.context().grantPermissions(['local-network-access'], { origin: u.adresse });
const bisPruefen = async (code: string) => { await scannen(t, code); await t.getByText(/ist dabei/).first().waitFor(); await knopf(t, 'Weiter').click(); await t.getByLabel('Dein Name oder deine Gruppe').fill('Testgruppe'); await knopf(t, 'Morgen').click(); await knopf(t, 'Weiter').click(); await t.getByText('Stimmt das so?').waitFor(); };

beforeAll(async () => {
  u = await umgebung(4419, 8826); l = await u.geraet(); t = await u.geraet(); await l.goto(u.adresse);
  for (const p of [l, t]) { await eins.anschliessen(p, '192.168.77.5'); await zwei.anschliessen(p, '192.168.77.6'); }
  await l.getByLabel('Einrichtungscode').fill(readFileSync(path.join(u.php.daten, 'EINRICHTUNGSCODE.txt'), 'utf8').trim()); await knopf(l, 'Weiter').click();
  await l.getByLabel(/^Passwort(?! noch)/).first().fill(LEITUNG); await l.getByLabel('Passwort noch einmal').fill(LEITUNG); await knopf(l, 'Server einrichten').click();
  await l.getByLabel(/letzten vier Zeichen/).fill((await l.locator('.schluessel').textContent())!.slice(-4)); await knopf(l, 'Weiter').click(); await knopf(l, 'Zur Anmeldung').click();
  await anmelden(l, 'leitung', LEITUNG, 'Laptop'); await knopf(l, 'Übungsdaten neu anlegen').click(); await knopf(l, 'Übungsdaten ersetzen').click(); await l.getByText('Knete geht zur Neige').waitFor();
  await knopf(l, 'Zugänge').click(); await knopf(l, 'Neuer Zugang').click(); await l.getByLabel('Neues Passwort').fill(TABLET); await l.getByLabel('Euer eigenes Passwort').fill(LEITUNG); await knopf(l, 'Zugang anlegen').click(); await dialog(l).waitFor({ state: 'detached' });
  await t.goto(u.adresse); await anmelden(t, 'tablet', TABLET, 'Tablet 1'); await start(t);
});
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])].filter((x) => !/ERR_ADDRESS_UNREACHABLE/.test(x)); await u?.ende(); expect(p).toEqual([]); });

test('Lichtgerät eintragen: falsche Adresse, kein WLED, koppeln, doppelt', async () => {
  await menue('Lager und Plätze'); await l.getByRole('tab', { name: 'Licht am Regal' }).click(); await l.getByText('Noch kein Licht am Regal').waitFor(); await seite(l, '1-leer', false);
  await knopf(l, 'Neues Lichtgerät').click(); const d = dialog(l); await d.getByLabel('Adresse im WLAN').fill('8.8.8.8'); await knopf(l, 'Verbindung testen').click(); await d.getByText('gehört nicht zu eurem WLAN').waitFor();
  eins.da = false; await d.getByLabel('Adresse im WLAN').fill('http://192.168.77.5/'); await knopf(l, 'Verbindung testen').click(); await d.getByText('Unter 192.168.77.5 antwortet nichts.').waitFor(); eins.da = true;
  await knopf(l, 'Verbindung testen').click(); await d.getByText('Gefunden: „WLED-Flur“ mit 200 LEDs.').waitFor(); expect(await d.getByLabel('Name').inputValue()).toBe('WLED-Flur'); await seite(l, '2-geraet', false); await knopf(l, 'Speichern').click(); await d.waitFor({ state: 'detached' });
  await l.getByText('In WLED heißt es „WLED-Flur“').waitFor(); await l.getByText('darf die Lichter noch nicht schalten').waitFor(); await erlauben(l); await knopf(l, 'Jetzt koppeln').click(); await l.getByText('Dieses Gerät ist gekoppelt.').waitFor(); expect(await l.getByText('darf die Lichter noch nicht schalten').count()).toBe(0);
  await knopf(l, 'Neues Lichtgerät').click(); await d.getByLabel('Adresse im WLAN').fill('192.168.77.5'); await d.getByLabel('Name').fill('Zweites'); await knopf(l, 'Speichern').click(); await d.getByText('Diese Adresse hat schon „WLED-Flur“.').waitFor(); await d.getByLabel('Adresse im WLAN').fill('192.168.77.6'); await knopf(l, 'Speichern').click(); await d.waitFor({ state: 'detached' });
}, 60000);

test('Lichtband zuordnen und ausprobieren: Ebene, Fach, ganzes Regal, wieder aus', async () => {
  await zeile(l, 'Regal A').click(); await knopf(l, 'Lichtband eintragen').click(); const d = dialog(l); await knopf(l, 'Speichern').click(); await d.getByText('Wählt bitte ein Lichtgerät.').waitFor();
  await d.getByLabel('Lichtgerät').selectOption({ label: 'WLED-Flur' }); await d.getByLabel('LEDs je Ebene').fill('30'); await knopf(l, 'Ende zeigen').click(); await hell(eins).toBe('120–149 00C8B4'); await seite(l, '3-band', false); await knopf(l, 'Speichern').click(); await d.waitFor({ state: 'detached' }); await hell(eins).toBe('aus');
  await l.locator('.regalbild').getByRole('button', { name: /^Ebene 4/ }).click(); await l.getByText('Es leuchtet: Ebene 4').waitFor(); await hell(eins).toBe('90–119 00C8B4'); await seite(l, '4-ebene', false);
  await l.locator('.regalbild').getByRole('button', { name: /^Ebene 4/ }).click(); await hell(eins).toBe('aus'); await knopf(l, 'Ganzes Regal').click(); await hell(eins).toBe('0–149 00C8B4'); await knopf(l, 'Licht aus').click(); await hell(eins).toBe('aus');
  await zeile(l, 'Graffitiregal').click(); await knopf(l, 'Lichtband eintragen').click(); await d.getByLabel('Lichtgerät').selectOption({ label: 'Zweites' }); await d.getByLabel('LEDs je Ebene').fill('40'); await knopf(l, 'Speichern').click(); await d.waitFor({ state: 'detached' });
  await l.locator('.regalbild').getByRole('button', { name: /^Ebene 1, Fach 3/ }).click(); await hell(zwei).toBe('10–14 00C8B4'); await l.locator('.regalbild').getByRole('button', { name: /^Ebene 2, Fach 1/ }).click(); await hell(zwei).toBe('75–79 00C8B4'); await l.locator('.regalbild').getByRole('button', { name: /^Ebene 3, Fach 5/ }).click(); await hell(zwei).toBe('100–104 00C8B4'); await seite(l, '5-fach', false); await l.setViewportSize({ width: 390, height: 844 }); if (bilder) await l.screenshot({ path: path.join(bilder, 'r-9-handy.png') }); expect(await l.locator('.verwaltung').evaluate(messen as any, { kiosk: false, breit: false })).toEqual([]); expect(await l.locator('.regalbild button').evaluateAll((k) => k.filter((x, i) => i && k[i - 1]!.getBoundingClientRect().top === x.getBoundingClientRect().top && k[i - 1]!.getBoundingClientRect().right > x.getBoundingClientRect().left).length), 'Fächer überdecken sich').toBe(0); await l.setViewportSize({ width: 1280, height: 800 }); // hin und her, und im zweiten Abschnitt
  await zeile(l, 'Farbe und Helligkeit').click(); await hell(zwei).toBe('aus'); await l.getByRole('button', { name: 'Blau' }).first().click(); await knopf(l, 'Hell').click(); await seite(l, '6-farbe', false); await knopf(l, 'Speichern').click(); await l.getByText('Es gilt gleich an allen Tablets').waitFor();
}, 60000);

test('Kiosk: ohne Kopplung still, danach leuchtet beim Holen und Wegbringen der Platz, und WLED steht hinterher wie vorher', async () => {
  await t.reload(); await start(t); // sonst holt das Tablet die neue Farbe erst beim nächsten Abgleich
  const ohne = eins.rufe.length; await knopf(t, /Etwas ausleihen/).click(); await bisPruefen('BOX-0003'); await t.locator('.platzkarte').getByText('Regal A · Ebene 4').waitFor(); await t.waitForTimeout(600); expect(eins.rufe.length).toBe(ohne); expect(await t.getByText('Folge dem Licht').count()).toBe(0);
  await knopf(t, 'Abbrechen').click(); await knopf(t, 'Verwerfen').click(); await start(t); await erlauben(t); eins.on = true; eins.bri = 90; // jemand nutzt das Band als Deko
  await knopf(t, /Etwas ausleihen/).click(); await scannen(t, 'BOX-0001'); await t.getByText(/ist dabei/).first().waitFor(); await bisPruefen('BOX-0003'); await t.getByText('Folge dem Licht').waitFor(); const ersteEbene = eins.hell; expect(['0–29 0046FF', '90–119 0046FF']).toContain(ersteEbene); expect(eins.bri).toBe(255); await seite(t, '7-holen');
  await knopf(t, 'Eingepackt').click(); await hell(eins).toBe(ersteEbene.startsWith('0') ? '90–119 0046FF' : '0–29 0046FF'); await knopf(t, 'Eingepackt').click(); await hell(eins).toBe('Effekt'); expect(eins.bri).toBe(90); expect(eins.nl.on).toBe(false);
  await unterschreiben(t); await knopf(t, 'Ausleihe abschließen').click(); await knopf(t, /Fertig – zur Startseite/).click(); await start(t);
  await knopf(t, /Etwas zurückgeben/).click(); await scannen(t, 'BOX-0003'); await t.getByText(/Was ist wieder da|Alles dabei/).first().waitFor(); await knopf(t, 'Alles dabei').click(); await knopf(t, 'Weiter').click(); await t.getByText('Bring alles an seinen Platz').waitFor(); await hell(eins).toMatch(/FF3C28$/); await seite(t, '8-wegbringen');
  await knopf(t, 'Zurück').click(); await hell(eins).toBe('Effekt'); eins.on = false;
}, 60000);

test('Antwortet das Licht nicht, geht die Rückgabe trotzdem weiter', async () => {
  eins.da = false; await knopf(t, 'Weiter').click(); await t.getByText('Bring alles an seinen Platz').waitFor(); await knopf(t, 'Weggeräumt').click(); expect(await t.getByText('Folge dem Licht').count()).toBe(0); await knopf(t, 'Rückgabe abschließen').click(); await t.getByText('Danke!').waitFor();
  await zeile(l, 'Regal A').click(); await l.locator('.regalbild').getByRole('button', { name: /^Ebene 4/ }).click(); await l.getByText('„WLED-Flur“ antwortet nicht.').waitFor(); eins.da = true;
}, 60000);

test('Gerät entfernen nimmt seine Bänder mit', async () => {
  await zeile(l, '192.168.77.5').click(); await knopf(l, 'Entfernen').click(); await dialog(l).getByText('werden auch aus den Regalen genommen').waitFor(); await dialog(l).getByRole('button', { name: 'Entfernen' }).click(); await l.getByText('„WLED-Flur“ ist entfernt.').waitFor(); await zeile(l, 'Regal A').getByText('noch ohne Licht').waitFor(); await zeile(l, 'Graffitiregal').getByText('Ebenen 1 bis 7 · Zweites').waitFor();
}, 30000);
