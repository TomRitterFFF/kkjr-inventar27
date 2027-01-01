/* Stufe 6: Laptop, Smartphone und Tablet arbeiten gleichzeitig, ohne sich etwas zu überschreiben. Dazu Scannen mit der Handykamera und ein Team-Zugang ohne Namen */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { code128 } from '../geraet/strichcode.ts';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let l: Page; let h: Page; let t: Page; // Laptop, Handy, Tablet
const LEITUNG = 'leitung-passwort-1'; const TEAM = 'team-passwort-333'; const TABLET = 'tablet-passwort-22'; const bilder = process.env.BILDER;
if (bilder) mkdirSync(bilder, { recursive: true });
const seite = async (p: Page, name: string, kiosk = false) => {
  await p.waitForTimeout(80); if (bilder) await p.screenshot({ path: path.join(bilder, `h-${name}.png`) });
  expect(await p.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk, breit: p.viewportSize()!.width > 900 }), name).toEqual([]);
};
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const menue = async (p: Page, name: string) => { const m = p.locator('.menue').getByRole('button', { name: /^Menü/ }); if (await m.isVisible() && await m.getAttribute('aria-expanded') === 'false') await m.click(); await p.locator('.menue').getByRole('button', { name, exact: true }).click(); };
const reiter = (p: Page, name: string) => p.getByRole('tab', { name, exact: true }).click();
const weg = (p: Page) => p.getByRole('dialog').waitFor({ state: 'detached' });
const zeile = (p: Page, name: string) => p.locator('.zeile', { hasText: name }).first();
const hinweis = (p: Page, text: string | RegExp) => p.locator('.hinweis').getByText(text).first().waitFor();
const scannen = (p: Page, code: string) => p.keyboard.type(`${code}\n`);
const anmelden = async (p: Page, name: string, passwort: string, geraet: string) => { await p.goto(u.adresse); await p.getByLabel('Benutzername').fill(name); await p.getByLabel('Passwort').fill(passwort); await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet); await knopf(p, 'Gerät anmelden').click(); };
const oeffnen = async (p: Page, name: string) => { await menue(p, 'Gegenstände'); await p.getByRole('button', { name: new RegExp(`^${name}`) }).click(); };

/** Film für die nachgebaute Kamera: Etikett, leerer Tisch, zweites Etikett, leerer Tisch */
function film(codes: string[]): string {
  const B = 640; const H = 480; const N = 10; const teile = [Buffer.from(`YUV4MPEG2 W${B} H${H} F${N}:1 Ip A1:1 C420\n`)];
  const bild = (code: string | null) => {
    const y = Buffer.alloc(B * H, 150); // ein grauer Tisch
    if (code) { for (let q = 140; q < 340; q++) y.fill(225, q * B + 50, q * B + 590); let x = 105; code128(code).forEach((n, i) => { if (i % 2 === 0) for (let q = 170; q < 300; q++) y.fill(40, q * B + Math.round(x), q * B + Math.round(x + n * 3)); x += n * 3; }); }
    return Buffer.concat([Buffer.from('FRAME\n'), y, Buffer.alloc((B * H) / 2, 128)]);
  };
  for (const c of codes) for (const [w, n] of [[c, 20], [null, 16]] as const) { const f = bild(w); for (let i = 0; i < n; i++) teile.push(f); }
  const datei = path.join(mkdtempSync(path.join(os.tmpdir(), 'verleih-film-')), 'kamera.y4m'); writeFileSync(datei, Buffer.concat(teile)); return datei;
}

beforeAll(async () => {
  u = await umgebung(4402, 8806, 'kkjr', film(['ART-0014', 'ART-0001'])); [l, h, t] = [await u.geraet(), await u.geraet(390, 844), await u.geraet()];
  await l.goto(u.adresse); await l.getByLabel('Einrichtungscode').fill(readFileSync(path.join(u.php.daten, 'EINRICHTUNGSCODE.txt'), 'utf8').trim()); await knopf(l, 'Weiter').click();
  await l.getByLabel(/^Passwort(?! noch)/).first().fill(LEITUNG); await l.getByLabel('Passwort noch einmal').fill(LEITUNG); await knopf(l, 'Server einrichten').click();
  await l.getByLabel(/letzten vier Zeichen/).fill((await l.locator('.schluessel').textContent())!.slice(-4)); await knopf(l, 'Weiter').click(); await anmelden(l, 'leitung', LEITUNG, 'Laptop'); await l.getByText('Noch keine Gegenstände').waitFor();
  await knopf(l, 'Übungsdaten neu anlegen').click(); await knopf(l, 'Übungsdaten ersetzen').click(); await l.getByText('Knete geht zur Neige').waitFor();
});
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(p).toEqual([]); });

afterEach(async (x) => { if (bilder && x.task.result?.state === 'fail') for (const [n, p] of [['laptop', l], ['handy', h], ['tablet', t]] as const) await p.screenshot({ path: path.join(bilder, `h-fehler-${x.task.name.slice(0, 12)}-${n}.png`) }); });

test('Zugang für Handy (ohne Namen) und Tablet anlegen', async () => {
  await menue(l, 'Zugänge'); await l.getByText('So kommt ihr am Laptop oder Handy hinein').waitFor();
  await knopf(l, 'Neuer Zugang').click(); await knopf(l, 'Team').click(); await l.locator('.reihe', { hasText: 'Darf die Namen von Ausleihenden sehen?' }).getByRole('button', { name: 'Nein' }).click(); await l.getByLabel('Neues Passwort').fill(TEAM); await l.getByLabel('Euer eigenes Passwort').fill(LEITUNG); await knopf(l, 'Zugang anlegen').click(); await weg(l);
  await knopf(l, 'Neuer Zugang').click(); await l.getByLabel('Neues Passwort').fill(TABLET); await l.getByLabel('Euer eigenes Passwort').fill(LEITUNG); await knopf(l, 'Zugang anlegen').click(); await weg(l); await l.getByText('sieht keine Namen').waitFor(); await seite(l, 'zugaenge');
  await anmelden(h, 'team', TEAM, 'Handy'); await h.getByText('Was ist zu tun?').waitFor(); await knopf(h, /^Menü/).click(); await seite(h, 'menue'); expect(await h.locator('.punkte').textContent()).not.toMatch(/Zugänge|Sicherung|Einstellungen/); await knopf(h, /^Menü/).click();
  await anmelden(t, 'tablet', TABLET, 'Tablet'); await t.getByText('Was möchtest du tun?').waitFor();
}, 60000);

test('Zu zweit zählen: Handy mit Kamera, Laptop mit Scanner, nichts geht verloren', async () => {
  await menue(l, 'Inventur'); await knopf(l, 'Inventur beginnen').click(); await l.getByRole('heading', { name: 'Inventur: Alles' }).waitFor(); await menue(h, 'Inventur'); await h.getByRole('heading', { name: 'Inventur: Alles' }).waitFor();
  await knopf(h, 'Scannen').click(); await h.locator('.kamera').getByText('Gelesen: Springseil').waitFor(); await hinweis(h, 'Springseil: 1 gezählt'); await seite(h, 'kamera'); await h.locator('.kamera').getByText('Gelesen: Beamer').waitFor(); await knopf(h, 'Kamera schließen').click(); expect(await h.locator('video').count()).toBe(0);
  await scannen(l, 'ART-0003'); await scannen(l, 'ART-0003'); await hinweis(l, /: 2 gezählt/); // gleichzeitig am Laptop etwas anderes
  for (const p of [l, h]) { await p.getByText('Alles gespeichert.').waitFor(); await knopf(p, /^Alle \d+$/).click(); }
  // Jeder sieht nach kurzer Zeit auch, was die anderen gezählt haben
  await expect.poll(() => zeile(l, 'Beamer').textContent(), { timeout: 12000 }).toMatch(/stimmt|erwartet/); await expect.poll(async () => (await h.locator('.zeile .marke-klein').filter({ hasText: /^stimmt$|erwartet/ }).count()), { timeout: 12000 }).toBe(3);
}, 60000);

test('Beide zählen dasselbe verschieden: gemeldet statt überschrieben, abschließen am Laptop', async () => {
  await l.route('**/v1/zaehlen*', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); }); // der Laptop hat gerade schlechtes Netz
  await knopf(l, 'Slackline: mehr').click(); await knopf(h, 'Slackline: mehr').click(); await knopf(h, 'Slackline: mehr').click(); await h.getByText('Alles gespeichert.').waitFor();
  await hinweis(l, /Ihr habt 1 gezählt, jemand anderes 2/); await expect.poll(() => l.getByText('Alles gespeichert.').count(), { timeout: 8000 }).toBe(1); await seite(l, 'zaehlen-verschieden'); await l.unroute('**/v1/zaehlen*');
  await knopf(l, 'Slackline: mehr').click(); await expect.poll(() => l.locator('.hinweis', { hasText: 'jemand anderes' }).count()).toBe(0); // noch einmal nachgezählt: gilt
  await knopf(l, 'Weiter').click(); await knopf(l, 'Inventur abschließen').waitFor(); await knopf(l, 'Inventur abschließen').click(); await l.getByText('4 Gegenstände gezählt').waitFor(); await knopf(l, 'Schließen').click();
  await hinweis(h, 'Jemand anderes hat die Inventur gerade abgeschlossen'); await seite(h, 'inventur-beendet');
}, 60000);

test('Derselbe Gegenstand auf zwei Geräten: verschiedene Angaben bleiben beide, bei derselben wird gefragt', async () => {
  for (const p of [l, h]) { await oeffnen(p, 'Frisbee'); await knopf(p, 'Bearbeiten').click(); }
  await l.getByLabel('Name').fill('Frisbee rot'); await l.getByLabel(/Wie viele/).fill('7'); await reiter(l, 'Details'); await l.getByLabel('Beschreibung im Katalog').fill('Fliegt weit'); await knopf(l, 'Speichern').click(); await weg(l);
  await h.getByLabel(/Wie viele/).fill('9'); await h.getByLabel('Wo liegt es?').selectOption({ label: 'Regal B · Ebene 5' }); await knopf(h, 'Speichern').click(); await hinweis(h, 'Jemand anderes hat das gerade geändert'); await hinweis(h, 'Bei euch stand: 9'); await seite(h, 'beide-geaendert');
  expect(await h.getByLabel('Name').inputValue()).toBe('Frisbee rot'); expect(await h.getByLabel(/Wie viele/).inputValue()).toBe('7'); await knopf(h, 'Meins nehmen').click(); expect(await h.getByLabel(/Wie viele/).inputValue()).toBe('9');
  await knopf(h, 'Speichern').click(); await weg(h); await l.locator('.steckbrief', { hasText: 'Gesamt9' }).waitFor({ timeout: 12000 }); await l.getByText('Fliegt weit').waitFor(); await l.locator('.steckbrief').getByText('Regal B · Ebene 5').waitFor();
}, 60000);

test('Umräumen und Löschen, während jemand anderes bearbeitet', async () => {
  await oeffnen(l, 'Frisbee rot'); await knopf(l, 'Bearbeiten').click(); await l.getByLabel('Name').fill('Frisbee');
  await menue(h, 'Lager und Plätze'); await reiter(h, 'Umräumen'); await scannen(h, 'PLATZ-A2'); await h.getByLabel('Suchen').fill('Frisbee'); await zeile(h, 'Frisbee rot').click(); await knopf(h, 'Nach „Regal A · Ebene 2“ räumen').click(); await hinweis(h, '1 Teil liegt jetzt hier');
  await knopf(l, 'Speichern').click(); await hinweis(l, 'Jemand anderes hat das gerade geändert'); await knopf(l, 'Speichern').click(); await weg(l); await l.locator('.steckbrief').getByText('Regal A · Ebene 2').waitFor(); await l.getByRole('heading', { name: 'Frisbee', exact: true }).waitFor();
  await oeffnen(h, 'Knete'); await knopf(h, 'Bearbeiten').click(); await h.getByLabel(/Wie viele/).fill('40'); await oeffnen(l, 'Knete'); await knopf(l, 'Löschen').click(); await l.getByRole('dialog').getByRole('button', { name: /löschen/i }).click(); await weg(l);
  await knopf(h, 'Speichern').click(); await h.locator('.hinweis.gefahr').waitFor(); expect(await h.locator('.hinweis.gefahr').textContent()).toMatch(/gibt es nicht mehr/); await knopf(h, 'Abbrechen').click();
}, 60000);

test('Das Tablet leiht aus, während am Laptop die Anzahl geändert wird', async () => {
  await oeffnen(l, 'Fußball'); await knopf(l, 'Bearbeiten').click(); await l.getByLabel(/Wie viele/).fill('0');
  await t.getByText('Was möchtest du tun?').waitFor(); await expect.poll(async () => { await scannen(t, 'ART-0002'); await t.waitForTimeout(200); return knopf(t, 'Weiter').count(); }).toBe(1); await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill('Kim Geheim'); await knopf(t, 'In 1 Woche').click(); await knopf(t, 'Weiter').click(); const b = (await t.locator('.unterschrift').boundingBox())!; await t.mouse.move(b.x + 40, b.y + 40); await t.mouse.down(); await t.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await t.mouse.up(); await knopf(t, 'Ausleihe abschließen').click(); await knopf(t, 'Ja, vollständig').click(); await t.getByText('Viel Spaß damit!').waitFor(); await knopf(t, /Fertig – zur Startseite/).click();
  await knopf(l, 'Speichern').click(); await l.locator('.hinweis.achtung, .hinweis.gefahr').first().waitFor(); if (await l.getByText('Jemand anderes hat das').count()) { await knopf(l, 'Speichern').click(); await l.locator('.hinweis.gefahr').waitFor(); }
  expect(await l.locator('.hinweis.gefahr').textContent()).toMatch(/ausgeliehen/); await seite(l, 'anzahl-zu-klein'); await knopf(l, 'Abbrechen').click(); await l.locator('.steckbrief', { hasText: 'Ausgeliehen1' }).waitFor();
}, 60000);

test('Die Leitung leiht am Laptop aus und gibt zurück, wie am Tablet', async () => {
  const wartend = () => l.evaluate(async () => { let n = 0; for (const d of await indexedDB.databases()) { const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open(d.name!); r.onsuccess = () => ok(r.result); }); if (db.objectStoreNames.contains('warte')) n += await new Promise<number>((ok) => { const r = db.transaction('warte').objectStore('warte').count(); r.onsuccess = () => ok(r.result); }); db.close(); } return n; });
  await menue(l, 'Zur Ausleihe'); await l.getByText('Was möchtest du tun?').waitFor(); await seite(l, 'laptop-ausleihe', true); expect(await knopf(l, 'Team').count()).toBe(0);
  // Was am Tablet ausgeliehen wurde, steht hier auch, wie dort ohne fremde Namen
  await knopf(l, /Etwas zurückgeben/).click(); await zeile(l, 'Fußball').waitFor(); expect(await l.content()).not.toContain('Kim Geheim'); await knopf(l, 'Abbrechen').click();
  await l.setViewportSize({ width: 390, height: 844 }); await seite(l, 'handy-ausleihe', true); await knopf(l, 'Mit Kamera scannen').click(); await l.locator('.kamera').waitFor(); await l.getByText('Was nimmst du mit?').waitFor({ timeout: 20000 }); await knopf(l, 'Weiter').waitFor(); await seite(l, 'handy-kamera', true); await knopf(l, 'Kamera schließen').click(); await knopf(l, 'Abbrechen').click(); await l.getByRole('dialog').getByRole('button').last().click(); // ein Code vor der Kamera beginnt gleich die Ausleihe
  await knopf(l, /Etwas ausleihen/).click(); await l.getByLabel('Suchen').fill('beamer'); await knopf(l, 'Beamer: mehr').click(); await seite(l, 'handy-auswahl', true); await knopf(l, 'Weiter').click(); await l.getByLabel(/Dein Name/).fill('Alex Leitung'); await knopf(l, 'In 1 Woche').click(); await seite(l, 'handy-angaben', true); await knopf(l, 'Weiter').click();
  // Auch beim Einpacken: Die Kamera hakt ab, was dazugehört, sagt es beim Falschen und geht zu, wenn alles eingepackt ist
  await seite(l, 'handy-einpacken', true); await knopf(l, 'Mit Kamera scannen').click(); await l.locator('.kamera').getByText('Springseil. Das passt hier nicht, schau nach oben.').waitFor({ timeout: 20000 }); await l.getByText('„Springseil“ ist nicht in deiner Auswahl').waitFor(); await seite(l, 'handy-einpacken-kamera', true); await hinweis(l, '„Beamer“ ist eingepackt'); await l.locator('.kamera').waitFor({ state: 'detached' }); await seite(l, 'handy-eingepackt', true);
  await l.locator('.unterschrift').scrollIntoViewIfNeeded(); const b = (await l.locator('.unterschrift').boundingBox())!; await l.mouse.move(b.x + 30, b.y + 30); await l.mouse.down(); await l.mouse.move(b.x + 150, b.y + 70, { steps: 5 }); await l.mouse.up(); await seite(l, 'handy-unterschrift', true); await knopf(l, 'Ausleihe abschließen').click(); await l.getByText('Viel Spaß damit!').waitFor(); await knopf(l, /Fertig – zur Startseite/).click(); await expect.poll(wartend).toBe(0); // nichts bleibt auf dem Gerät liegen
  await l.setViewportSize({ width: 1280, height: 800 }); await knopf(l, 'Verwaltung').click(); await menue(l, 'Ausgeliehen'); await l.getByText('Alex Leitung').first().waitFor();
  // Ein zweites Mal geöffnet: sofort der neueste Stand, auch wenn sich dazwischen nichts am Bestand geändert hat
  await menue(l, 'Zur Ausleihe'); await knopf(l, /Etwas zurückgeben/).click(); await zeile(l, 'Beamer').waitFor(); await seite(l, 'laptop-rueckgabe', true); expect(await knopf(l, 'Mit Kamera scannen').count()).toBe(1); expect(await knopf(t, 'Mit Kamera scannen').count()).toBe(0); await knopf(l, 'Abbrechen').click(); await knopf(l, 'Verwaltung').click(); await menue(l, 'Gegenstände');
  await knopf(h, /^Menü/).click(); expect(await h.locator('.punkte').getByRole('button', { name: 'Zur Ausleihe' }).count()).toBe(0); await knopf(h, /^Menü/).click(); // ohne Schlüssel kein Name, also auch keine Ausleihe
}, 90000);
test('Raumplan, Packliste, Regal und Leihvertrag gleichzeitig ändern', async () => {
  const n = await u.geraet(); await anmelden(n, 'leitung', LEITUNG, 'Zweiter Laptop'); await n.getByText('Was ist zu tun?').waitFor();
  for (const p of [l, n]) { await menue(p, 'Lager und Plätze'); await reiter(p, 'Raumplan'); await p.locator('.plan').waitFor(); }
  await knopf(l, '+ Möbel').click(); await l.getByLabel('Name').fill('Sofa'); await knopf(n, '+ Möbel').click(); await n.getByLabel('Name').fill('Tisch'); await knopf(l, 'Raumplan speichern').click(); await hinweis(l, 'Der Raumplan ist gespeichert');
  await knopf(n, 'Raumplan speichern').click(); await hinweis(n, 'Jemand anderes hat das gerade geändert'); await n.locator('.plan').getByText('Sofa').waitFor(); await seite(n, 'raumplan-beide'); await knopf(n, 'Raumplan speichern').click(); await hinweis(n, 'Der Raumplan ist gespeichert'); await l.locator('.plan').getByText('Tisch').waitFor({ timeout: 12000 });
  for (const p of [l, n]) { await menue(p, 'Packlisten'); await p.getByRole('button', { name: /^Sommerfest/ }).click(); await knopf(p, 'Bearbeiten').click(); }
  await l.getByLabel('Dazunehmen').fill('Beamer'); await l.getByRole('dialog').getByRole('button', { name: /^Beamer/ }).click(); await knopf(l, 'Speichern').click(); await weg(l); await n.getByLabel('Wofür ist sie?').fill('Im Park'); await knopf(n, 'Speichern').click(); await hinweis(n, 'Jemand anderes hat das'); await n.getByRole('dialog').getByText('Beamer').waitFor(); await knopf(n, 'Speichern').click(); await weg(n); await n.getByText('Im Park').first().waitFor(); await n.locator('.karte').getByText('Beamer').waitFor();
  for (const p of [l, n]) { await menue(p, 'Lager und Plätze'); await p.getByRole('button', { name: /^Regal B/ }).click(); await knopf(p, 'Bearbeiten').click(); }
  await l.getByLabel('Name').fill('Technikregal'); await knopf(l, 'Speichern').click(); await weg(l); await n.getByLabel('Wie viele Ebenen?').fill('6'); await knopf(n, 'Speichern').click(); await hinweis(n, 'Jemand anderes hat das'); await knopf(n, 'Speichern').click(); await weg(n); await n.getByRole('button', { name: /^Technikregal.*6 Ebenen/ }).waitFor();
  for (const p of [l, n]) { await menue(p, 'Einstellungen'); await reiter(p, 'Leihvertrag'); await p.getByLabel('Anschrift').waitFor(); }
  await l.getByLabel('Anschrift').fill('Beispielweg 1'); await n.getByLabel('Bedingungen').fill('Bitte heil zurückbringen.'); await knopf(l, 'Speichern').click(); await hinweis(l, 'Der Leihvertrag gilt'); await n.waitForTimeout(5000); expect(await n.getByLabel('Bedingungen').inputValue()).toBe('Bitte heil zurückbringen.'); // Angefangenes bleibt stehen
  await knopf(n, 'Speichern').click(); await hinweis(n, 'Jemand anderes hat das'); expect(await n.getByLabel('Anschrift').inputValue()).toBe('Beispielweg 1'); await knopf(n, 'Speichern').click(); await hinweis(n, 'Der Leihvertrag gilt'); await expect.poll(() => l.getByLabel('Bedingungen').inputValue(), { timeout: 12000 }).toBe('Bitte heil zurückbringen.');
}, 90000);

test('Zugang ohne Namen: auf keiner Seite steht ein Name', async () => {
  for (const m of ['Übersicht', 'Boxen', 'Gegenstände', 'Packlisten', 'Lager und Plätze', 'Anleitungen', 'Ausgeliehen', 'Schäden und Wünsche', 'Etiketten', 'Inventur', 'Auswertung']) {
    await menue(h, m); await h.waitForTimeout(150); const erste = h.locator('.liste button.zeile, .liste .zeile > button').first(); if (await erste.isVisible()) await erste.click(); await h.waitForTimeout(100);
    expect(await h.locator('body').textContent(), m).not.toContain('Geheim'); expect(await h.locator('.hinweis.gefahr').count(), m).toBe(0); await seite(h, `ohne-namen-${m.split(' ')[0]!.toLowerCase()}`);
  }
  await menue(h, 'Ausgeliehen'); await h.getByText('Name nicht sichtbar').first().waitFor(); await reiter(h, 'Verlauf'); await h.getByText('Name nicht sichtbar').first().waitFor(); await menue(l, 'Ausgeliehen'); await l.getByText('Kim Geheim').first().waitFor();
}, 60000);
