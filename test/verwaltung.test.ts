/* Stufe 5 im echten Browser: anlegen, Etiketten drucken und wieder lesen, umräumen, Inventur, Leihvertrag, PIN am Tablet, Kopie und zurück */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { auslesen } from '../geraet/strichcode.ts';
import { druckerNachbauen } from './drucker-nachbau.js';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let l: Page; let t: Page; let papier = '';
const LEITUNG = 'leitung-passwort-1'; const TABLET = 'tablet-passwort-22'; const bilder = process.env.BILDER; const ablage = mkdtempSync(path.join(os.tmpdir(), 'verleih-druck-'));
if (bilder) mkdirSync(bilder, { recursive: true });
const seite = async (p: Page, name: string, kiosk = false) => {
  await p.waitForTimeout(80); if (bilder) await p.screenshot({ path: path.join(bilder, `v-${name}.png`) });
  expect(await p.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk, breit: p.viewportSize()!.width > 900 }), name).toEqual([]);
};
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const reiter = (p: Page, name: string) => p.getByRole('tab', { name, exact: true }).click();
const weg = (p: Page) => p.getByRole('dialog').waitFor({ state: 'detached' });
const menue = async (p: Page, name: string) => { const m = p.locator('.menue').getByRole('button', { name: /^Menü/ }); if (await m.isVisible() && await m.getAttribute('aria-expanded') === 'false') await m.click(); await p.locator('.menue').getByRole('button', { name, exact: true }).click(); };
const gut = (p: Page, text: string | RegExp) => p.locator('.hinweis.gut').getByText(text).waitFor();
const scannen = (p: Page, code: string) => p.keyboard.type(`${code}\n`);
const anmelden = async (p: Page, name: string, passwort: string, geraet: string) => { await p.getByLabel('Benutzername').fill(name); await p.getByLabel('Passwort').fill(passwort); await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet); await knopf(p, 'Gerät anmelden').click(); };
const einrichten = async (v: Umgebung, p: Page) => {
  await p.goto(v.adresse); await p.getByLabel('Einrichtungscode').fill(readFileSync(path.join(v.php.daten, 'EINRICHTUNGSCODE.txt'), 'utf8').trim()); await knopf(p, 'Weiter').click();
  await p.getByLabel(/^Passwort(?! noch)/).first().fill(LEITUNG); await p.getByLabel('Passwort noch einmal').fill(LEITUNG); await knopf(p, 'Server einrichten').click();
  const s = (await p.locator('.schluessel').textContent())!; await p.getByLabel(/letzten vier Zeichen/).fill(s.slice(-4)); await knopf(p, 'Weiter').click(); await knopf(p, 'Zur Anmeldung').click(); await anmelden(p, 'leitung', LEITUNG, 'Laptop'); await p.getByText('Noch keine Gegenstände').waitFor(); return s;
};
/** Druckt und liefert den Text auf dem Papier */
const gedruckt = async (wo: Page | Locator, name: string, datei: string, quer = false): Promise<string> => {
  await wo.getByRole('button', { name, exact: true }).click(); await l.waitForFunction(() => document.body.classList.contains('druckt')); const t = (await l.locator('#druck').textContent())!;
  if (bilder) await l.pdf({ path: path.join(bilder, `v-${datei}.pdf`), preferCSSPageSize: true, landscape: quer }); await l.evaluate(() => { dispatchEvent(new Event('afterprint')); }); return t;
};
/** Liest eine Zeile schwarzer und weißer Punkte wie ein Scanner */
function lesen(zeile: number[]): string | null {
  const b: number[] = []; let i = zeile.indexOf(1); const ende = zeile.lastIndexOf(1);
  while (i >= 0 && i <= ende) { let n = 1; while (zeile[i + n] === zeile[i] && i + n <= ende) n++; b.push(n); i += n; }
  const punkt = Math.min(...b); return b.every((n) => n % punkt === 0) ? auslesen(b.map((n) => n / punkt)) : null;
}
const bildLesen = (p: Page, wo: string) => p.locator(wo).first().evaluate((e) => { const c = document.createElement('canvas'); const q = e as HTMLImageElement & HTMLCanvasElement; c.width = q.naturalWidth || q.width; c.height = q.naturalHeight || q.height; const x = c.getContext('2d')!; x.drawImage(q, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; return Array.from({ length: Math.ceil(c.height / 6) }, (_, y) => Array.from({ length: c.width }, (_, i) => (d[(y * 6 * c.width + i) * 4]! < 128 ? 1 : 0))); });
const codeAus = (zeilen: number[][]) => [...new Set(zeilen.map(lesen).filter((x) => x))];

beforeAll(async () => {
  u = await umgebung(4400, 8802); l = await u.geraet(); t = await u.geraet();
  await l.addInitScript(druckerNachbauen as any); for (const p of [l, t]) await p.addInitScript(() => { window.print = () => { (window as any).gedruckt = ((window as any).gedruckt ?? 0) + 1; }; });
  papier = await einrichten(u, l);
  await knopf(l, 'Übungsdaten neu anlegen').click(); await knopf(l, 'Übungsdaten ersetzen').click(); await l.getByText('Knete geht zur Neige').waitFor();
});
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(p).toEqual([]); });

test('Übersicht zeigt, was zu tun ist', async () => {
  for (const x of ['Kabeltrommel 25 m: Elektro-Prüfung', 'Noch 12, mindestens 20 sollten es sein', 'Auf dem Tablet liegt noch keine Kopie']) await l.getByText(x).waitFor();
  await seite(l, 'uebersicht');
});

test('Box und Gegenstand anlegen, mit Foto, Prüftermin und verschlüsselter Notiz', async () => {
  await menue(l, 'Boxen'); await knopf(l, 'Neue Box').click(); await l.getByLabel('Name').fill('Campingkiste'); await l.getByLabel('Wo liegt es?').selectOption({ label: 'Regal A · Ebene 5' }); await knopf(l, 'Speichern').click(); await weg(l);
  await l.locator('.steckbrief').getByText('BOX-0005').waitFor(); await seite(l, 'boxen');
  await menue(l, 'Gegenstände'); await knopf(l, 'Neuer Gegenstand').click(); await l.getByLabel('Name').fill('Gaskocher'); await l.getByLabel(/Wie viele habt ihr/).fill('3'); await l.getByLabel('Wo liegt es?').selectOption({ label: 'Campingkiste' });
  const foto = await l.evaluate(async () => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const x = c.getContext('2d')!; x.fillStyle = '#2a7'; x.fillRect(0, 0, 3000, 2000); return c.toDataURL('image/png').split(',')[1]!; });
  await l.getByLabel('Foto').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(foto, 'base64') }); await gut(l, 'Das Foto ist da'); await seite(l, 'bearbeiten-allgemein');
  await reiter(l, 'Prüftermine'); await knopf(l, 'Prüftermin dazu').click(); await l.getByLabel('Was wird geprüft?').fill('Dichtheit'); await l.getByLabel('Nächster Termin').fill('2020-01-31'); await l.locator('.reihe', { hasText: 'Nach dem Termin nicht mehr ausleihen?' }).getByRole('button', { name: 'Ja' }).click(); await seite(l, 'bearbeiten-pruefung');
  await reiter(l, 'Mehr'); await l.getByLabel('Preis je Stück in Euro').fill('1.234,50'); await l.getByLabel('Bezahlt von').selectOption({ label: 'Beispiel-Stiftung, 2023' }); await l.getByLabel('Notiz fürs Team').fill('Schlüssel hat Kim Geheim'); await seite(l, 'bearbeiten-mehr');
  await knopf(l, 'Speichern').click(); await weg(l); await l.getByText('Schlüssel hat Kim Geheim').waitFor(); await l.locator('.steckbrief', { hasText: 'war fällig am 31.01.2020' }).waitFor(); await l.locator('.steckbrief').getByText('1.234,50').waitFor(); await seite(l, 'gegenstand');
}, 60000);

test('Ein neues und ein altes Etikett lassen sich drucken und wieder scannen', async () => {
  // Niimbot: Das nachgebaute Gerät sammelt die Punkte, die auf der Rolle landen würden
  await menue(l, 'Etiketten'); await l.getByRole('button', { name: /^Campingkiste/ }).click(); await l.getByRole('button', { name: /^Spielekiste Outdoor/ }).click(); await seite(l, 'etiketten');
  await expect.poll(async () => codeAus(await bildLesen(l, '.vorschau canvas')), { timeout: 8000 }).toEqual(['BOX-0005']);
  const gedruckt = l.evaluate(() => new Promise<number[][][]>((ok) => { const d = (window as any).drucker; const alle: number[][][] = []; let n = 0; const s = setInterval(() => { if (d.fertig > n) { n = d.fertig; alle.push(Array.from(d.zeilen, (z: number[] | undefined) => (z ? [...z] : []))); if (n === 2) { clearInterval(s); ok(alle); } } }, 5); }));
  await knopf(l, '2 Etiketten drucken').click(); const bilderNiimbot = await gedruckt; await l.getByText('Etiketten sind fertig').waitFor(); await seite(l, 'etiketten-fertig'); await knopf(l, 'Schließen').click();
  expect(bilderNiimbot.map((z) => codeAus(z))).toEqual([['BOX-0005'], ['BOX-0001']]);
  await knopf(l, 'Noch ohne Etikett').click(); expect(await l.getByRole('button', { name: /^Campingkiste/ }).count()).toBe(0); // gedruckt ist gemerkt
  // A4-Bogen als echte PDF-Datei
  await knopf(l, 'Gegenstände').last().click(); await knopf(l, /^Alle \d+$/).click(); await l.getByLabel('Womit druckt ihr?').selectOption({ label: 'A4-Bogen, 24 Stück (70 × 37 mm)' }); await l.getByLabel('Ab welchem Feld?').fill('4');
  await knopf(l, '29 Etiketten drucken').click(); await l.getByText('Hat das Drucken geklappt?').waitFor();
  expect(codeAus(await bildLesen(l, '#druck img'))).toEqual(['ART-0017']); writeFileSync(path.join(ablage, 'bogen.pdf'), await l.pdf({ preferCSSPageSize: true, printBackground: true }));
  await l.evaluate(() => { dispatchEvent(new Event('afterprint')); }); await knopf(l, 'Ja, Etikett passt').click(); await knopf(l, 'Schließen').click();
  // Plätze
  await knopf(l, 'Plätze').click(); await l.getByRole('button', { name: /^Regal A · Ebene 3/ }).click();  await seite(l, 'etiketten-plaetze'); await expect.poll(async () => codeAus(await bildLesen(l, '.vorschau canvas')), { timeout: 8000 }).toEqual(['PLATZ-A3']);
  if (bilder) writeFileSync(path.join(bilder, 'v-bogen.pdf'), readFileSync(path.join(ablage, 'bogen.pdf')));
  // Scannen öffnet, was darauf klebt
  await menue(l, 'Übersicht'); await scannen(l, 'BOX-0005'); await l.locator('.steckbrief').getByText('BOX-0005').waitFor(); await scannen(l, 'art-0002'); await l.locator('.steckbrief').getByText('ART-0002').waitFor();
}, 90000);

test('Umräumen mit dem Scanner, neues Regal, Raumplan zeichnen', async () => {
  await menue(l, 'Lager und Plätze'); await seite(l, 'lager'); await knopf(l, 'Neues Regal').click(); await l.getByLabel('Wie viele Ebenen?').fill('2'); await seite(l, 'regal-neu'); await knopf(l, 'Speichern').click(); await weg(l); await l.getByRole('heading', { name: 'Regal C' }).waitFor();
  // Wo genau: sehen alle, und nach dem Umräumen gilt es nicht mehr
  const genau = async (text: string) => { await menue(l, 'Boxen'); await l.getByRole('button', { name: /^Spielekiste/ }).first().click(); await l.locator('.steckbrief', { hasText: text }).waitFor(); };
  await genau('PlatzRegal A'); await knopf(l, 'Bearbeiten').click(); await l.getByLabel(/^Wo genau/).fill('links hinten'); await seite(l, 'wo-genau'); await knopf(l, 'Speichern').click(); await weg(l); await genau('(links hinten)'); await menue(l, 'Lager und Plätze');
  await reiter(l, 'Umräumen'); await scannen(l, 'ART-0001'); await scannen(l, 'BOX-0003'); await scannen(l, 'PLATZ-C2'); await seite(l, 'umraeumen'); await knopf(l, 'Nach „Regal C · Ebene 2“ räumen').click(); await gut(l, '2 Teile liegen jetzt hier: Regal C · Ebene 2');
  await reiter(l, 'Raumplan'); await knopf(l, '+ Regal C').click(); const r = (await l.locator('.plan .an').boundingBox())!; await l.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await l.mouse.down(); await l.mouse.move(r.x + r.width / 2 + 80, r.y + r.height / 2 + 120, { steps: 4 }); await l.mouse.up();
  const n = (await l.locator('.plan .an').boundingBox())!; expect(n.y - r.y).toBeGreaterThan(80); await seite(l, 'raumplan'); await knopf(l, 'Raumplan speichern').click(); await gut(l, 'Der Raumplan ist gespeichert');
}, 60000);

test('Packliste und Anleitung', async () => {
  await menue(l, 'Packlisten'); await knopf(l, 'Neue Packliste').click(); await l.getByLabel('Name', { exact: true }).fill('Zeltlager'); await l.getByLabel('Dazunehmen').fill('Pavillon'); await l.getByRole('dialog').getByRole('button', { name: /^Pavillon/ }).click(); await seite(l, 'packliste-neu'); await knopf(l, 'Speichern').click(); await weg(l); await l.locator('.steckbrief').getByText('PAKET-0002').waitFor();
  await menue(l, 'Anleitungen'); await l.getByRole('button', { name: /^Pavillon aufbauen/ }).click(); await l.locator('.anleitung').getByText('Bei starkem Wind').waitFor(); await seite(l, 'anleitung'); await knopf(l, 'Bearbeiten').click(); await reiter(l, 'Als Text'); await l.getByLabel(/^Text/).fill('# Los geht’s\n1. Auspacken\n2. **Aufstellen**'); await reiter(l, 'Vorschau'); await l.getByRole('dialog').getByRole('heading', { name: 'Los geht’s' }).waitFor(); await seite(l, 'anleitung-bearbeiten'); await knopf(l, 'Speichern').click(); await weg(l); await l.locator('.anleitung').getByText('Aufstellen').waitFor();
}, 60000);

test('Verleih: Tablet leiht aus, Schaden melden, Vertrag drucken, verlängern, zurücknehmen', async () => {
  await menue(l, 'Einstellungen'); await seite(l, 'pin-festlegen');
  const tippen = async (p: Page, pin: string) => { for (const z of pin) await knopf(p, z).click(); };
  await tippen(l, '1234'); await knopf(l, 'Weiter').click(); await l.getByText('1234 errät jeder sofort').waitFor(); await tippen(l, '4711'); await knopf(l, 'Weiter').click(); await tippen(l, '4711'); await knopf(l, 'PIN speichern').click(); await gut(l, 'Die neue PIN gilt ab sofort');
  await reiter(l, 'Benachrichtigungen'); await seite(l, 'benachrichtigungen'); await reiter(l, 'Leihvertrag'); await l.getByLabel('Anschrift').fill('Beispielweg 1\n12345 Musterstadt'); await seite(l, 'leihvertrag'); await knopf(l, 'Speichern').click(); await gut(l, 'Der Leihvertrag gilt ab der nächsten Ausleihe');
  await menue(l, 'Zugänge'); await knopf(l, 'Neuer Zugang').click(); await l.getByLabel('Neues Passwort').fill(TABLET); await l.getByLabel('Euer eigenes Passwort').fill(LEITUNG); await knopf(l, 'Zugang anlegen').click(); await weg(l);
  await t.goto(u.adresse); await anmelden(t, 'tablet', TABLET, 'Tablet im Lager'); await t.getByText('Was möchtest du tun?').waitFor();
  const leihen = async (code: string, name: string) => { await scannen(t, code); await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill(name); await knopf(t, 'In 1 Woche').click(); await knopf(t, 'Weiter').click(); };
  const fertig = async () => { const b = (await t.locator('.unterschrift').boundingBox())!; await t.mouse.move(b.x + 40, b.y + 40); await t.mouse.down(); await t.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await t.mouse.up(); await knopf(t, 'Ausleihe abschließen').click(); await knopf(t, 'Ja, vollständig').click(); await t.getByText('Viel Spaß damit!').waitFor(); await knopf(t, /Fertig – zur Startseite/).click(); };
  await leihen('ART-0001', 'Jugendclub Nord'); await knopf(t, 'Wo ist das?').click(); expect(await t.locator('.plan .ziel').count()).toBe(1); await seite(t, 'wegweiser', true); await knopf(t, 'Schließen').click(); await fertig(); await leihen('ART-0003', 'Kim Muster'); await fertig();
  await knopf(t, /Etwas zurückgeben/).click(); await scannen(t, 'ART-0003'); await t.getByText('Was ist dabei?').waitFor(); await knopf(t, 'Frisbee: etwas melden').click(); await knopf(t, 'Kaputt').click(); await t.getByLabel('Was ist kaputt?').fill('Rand ist gebrochen'); await knopf(t, 'Notieren').click(); await knopf(t, 'Weiter').click(); await knopf(t, 'Rückgabe abschließen').click(); await t.getByText('Danke!').waitFor(); await knopf(t, /Fertig – zur Startseite/).click();
  await menue(l, 'Ausgeliehen'); await l.getByRole('button', { name: /^Jugendclub Nord/ }).click(); await seite(l, 'ausgeliehen'); await knopf(l, 'Vertrag drucken').click(); await l.locator('#druck').getByText('Beispielweg 1').waitFor({ state: 'attached' }); expect(await l.locator('#druck').textContent()).toMatch(/Leihvertrag Nr\. \d+.*Jugendclub Nord.*Beamer/); expect(await l.locator('#druck polyline').count()).toBe(1);
  await l.waitForFunction(() => document.body.classList.contains('druckt')); if (bilder) await l.pdf({ path: path.join(bilder, 'v-vertrag.pdf'), preferCSSPageSize: true }); await l.evaluate(() => { dispatchEvent(new Event('afterprint')); });
  await knopf(l, 'Verlängern').click(); await l.getByRole('dialog').getByRole('button', { name: 'Vier Wochen' }).click(); await l.getByRole('dialog').getByRole('button', { name: 'Verlängern' }).click(); await gut(l, 'Verlängert bis'); await knopf(l, 'Zurücknehmen').click(); await seite(l, 'zuruecknehmen'); await knopf(l, 'Rückgabe abschließen').click(); await l.getByText('1 Stück ist wieder da.').waitFor(); await knopf(l, 'Schließen').click();
  await reiter(l, 'Vormerkungen'); await l.locator('button.zeile').first().click(); await knopf(l, 'Absagen').click(); await knopf(l, 'Vormerkung absagen').click(); await l.getByText('Die Vormerkung ist abgesagt').waitFor(); await knopf(l, 'Schließen').click(); await reiter(l, 'Verlauf'); await l.getByRole('button', { name: /^Jugendclub Nord: zurückgegeben/ }).waitFor(); await l.getByRole('button', { name: /^Kim Muster: ausgeliehen/ }).click(); await seite(l, 'verlauf');
  await l.locator('.menue').getByRole('button', { name: 'Schäden und Wünsche' }).click(); await l.getByRole('button', { name: /^Frisbee: kaputt – Rand ist gebrochen/ }).click(); await l.getByLabel('Was wurde gemacht?').fill('Rand geklebt, hält wieder'); await seite(l, 'schaeden'); await knopf(l, 'Erledigt').click(); await l.getByText('Keine offenen Schäden').waitFor();
}, 120000);

test('Verlauf: Schaden, Reparatur und eigener Eintrag stehen zusammen', async () => {
  const z = (t: string) => l.getByRole('dialog').locator('.zeile', { hasText: t }); await scannen(l, 'ART-0003'); await knopf(l, 'Verlauf').click();
  await z('Rand ist gebrochen').getByText('Schaden', { exact: true }).waitFor(); await z('Rand geklebt, hält wieder').getByText('Repariert').waitFor();
  await knopf(l, 'Eintrag dazu').click(); await knopf(l, 'Schaden').click(); await knopf(l, 'Eintragen').click(); await l.getByText('Schreibt bitte kurz auf').waitFor(); await l.getByLabel('Was ist kaputt?').fill('Neuer Riss am Rand'); await knopf(l, 'Nicht mehr ausleihen').click(); await seite(l, 'verlauf-eintrag');
  await scannen(l, 'ART-0001'); expect(await l.getByLabel('Was ist kaputt?').inputValue()).toContain('Neuer Riss'); await knopf(l, 'Eintragen').click(); await z('Neuer Riss am Rand').waitFor(); await z('defekt').waitFor(); await knopf(l, /^Schäden und Reparaturen 3/).click(); await seite(l, 'verlauf-fenster'); expect(await z('defekt').count()).toBe(0);
  await z('Neuer Riss am Rand').getByRole('button', { name: 'Löschen' }).click(); await knopf(l, 'Eintrag löschen').click(); await gut(l, 'Der Eintrag ist gelöscht'); expect(await z('Neuer Riss am Rand').count()).toBe(0);
  await knopf(l, 'Eintrag dazu').click(); await knopf(l, 'Wieder ausleihbar machen').waitFor(); await l.getByLabel('Was wurde gemacht?').fill('Ausgetauscht'); await knopf(l, 'Eintragen').click(); await z('Ausgetauscht').waitFor(); await knopf(l, 'Schließen').click(); await l.locator('.karte .steckbrief').waitFor(); expect(await l.locator('button.zeile.aktiv').getByText('defekt').count()).toBe(0);
}, 60000);

test('Unbekannter Code: gleich neu anlegen, noch einen Gegenstand', async () => {
  await menue(l, 'Übersicht'); await scannen(l, '4006381333931'); await l.getByRole('dialog').getByText('4006381333931').waitFor(); await seite(l, 'code-unbekannt'); await knopf(l, 'Neuer Gegenstand').last().click();
  await expect.poll(() => l.getByLabel('Barcode').inputValue()).toBe('4006381333931'); await l.getByLabel('Name').fill('Textmarker'); await l.getByLabel('Wo liegt es?').selectOption({ label: 'Regal A · Ebene 4' }); await seite(l, 'neu-mit-code'); await knopf(l, 'Speichern und noch einen').click();
  await gut(l, '„Textmarker“ ist gespeichert'); expect(await l.getByLabel('Name').inputValue()).toBe(''); expect(await l.getByLabel('Barcode').inputValue()).toBe(''); expect(await l.getByLabel('Wo liegt es?').inputValue()).toBe('R:A:4'); await seite(l, 'noch-einen');
  await l.getByLabel('Name').fill('Bleistifte'); await knopf(l, 'Speichern').click(); await weg(l); await l.locator('.steckbrief').getByText('Regal A · Ebene 4').waitFor(); await scannen(l, '4006381333931'); await l.getByRole('heading', { name: 'Textmarker' }).waitFor();
  await scannen(l, 'PLATZ-Z9'); expect(await l.getByRole('dialog').count()).toBe(0); await scannen(l, 'KISTE-77'); await knopf(l, 'Neue Box').last().click(); await expect.poll(() => l.getByLabel('Barcode').inputValue()).toBe('KISTE-77'); await knopf(l, 'Abbrechen').click(); await weg(l);
}, 60000);

test('Filter: Art, was noch fehlt, Boxen', async () => {
  await menue(l, 'Gegenstände'); const nur = l.getByLabel('Nur bestimmte zeigen'); const n = () => l.locator('.spalten > .liste button.zeile').count(); await nur.selectOption('box'); const ohne = await n(); expect(ohne).toBeGreaterThan(0); expect(await nur.locator('option:checked').textContent()).toBe(`Ohne Box (${ohne})`); await seite(l, 'filter');
  await nur.selectOption('verbrauch'); await l.locator('button.zeile', { hasText: 'Knete' }).waitFor(); await nur.selectOption(''); await menue(l, 'Boxen'); await knopf(l, /^Alle \d/).click(); await seite(l, 'filter-boxen');
});

test('Inventur: zählen, Abweichung übernehmen, abschließen', async () => {
  await menue(l, 'Inventur'); await l.getByLabel('Was wollt ihr zählen?').selectOption({ label: 'Regal A' }); await knopf(l, 'Inventur beginnen').click(); await l.getByRole('heading', { name: 'Inventur: Regal A' }).waitFor();
  await scannen(l, 'ART-0014'); await gut(l, 'Springseil: 1 gezählt, 10 sollten es sein'); await knopf(l, /^Alle \d+$/).click(); for (let i = 0; i < 7; i++) await knopf(l, 'Springseil: mehr').click(); await seite(l, 'inventur'); await l.getByText('Alles gespeichert.').waitFor();
  await knopf(l, 'Weiter').click(); await l.getByText('8 gezählt, 10 erwartet').waitFor(); await knopf(l, 'Anzahl anpassen').click(); await seite(l, 'inventur-pruefen'); await knopf(l, 'Inventur abschließen').click(); await l.getByText('Inventur abgeschlossen').waitFor(); await knopf(l, 'Schließen').click();
  await l.getByRole('button', { name: /^Regal A, / }).click(); await seite(l, 'inventur-fertig'); const t1 = await gedruckt(l, 'Bericht drucken', 'inventurbericht'); expect(t1).toMatch(/Inventurbericht.*Gezählt wurdeRegal A.*Hat gefehlt1Nicht gezählt[1-9]\d*Lag.*Was nicht gestimmt hat oder nicht gezählt wurde.*ART-0014SpringseilRegal A · Ebene 2108es fehlen 2.*Ort, DatumUnterschrift/); expect(t1).toContain('Beispielweg 1');
  await scannen(l, 'ART-0014'); await l.locator('.steckbrief', { hasText: 'Gesamt8' }).waitFor();
}, 60000);

test('Inventur mit Platz: eine Ebene, was woanders lag, wird auf Wunsch umgeräumt', async () => {
  await menue(l, 'Inventur'); await l.getByLabel('Was wollt ihr zählen?').selectOption({ label: 'Regal A · Ebene 3' }); await knopf(l, 'Inventur beginnen').click(); await l.getByRole('heading', { name: 'Inventur: Regal A · Ebene 3' }).waitFor();
  await scannen(l, 'ART-0004'); await l.getByText('gehört eigentlich woandershin: Regal A · Ebene 2. Soll die App sich merken').waitFor(); await scannen(l, 'PLATZ-B1'); await l.getByText('gehört nicht zu dieser Inventur').waitFor();
  await scannen(l, 'PLATZ-A3'); await gut(l, 'Ihr zählt jetzt hier: Regal A · Ebene 3'); expect(await l.getByLabel('Wo zählt ihr gerade?').inputValue()).toBe('R:A:3'); await knopf(l, 'Alle hier Gezeigten stimmen').click();
  await scannen(l, 'ART-0004'); await gut(l, /liegt hier, eingetragen ist: Regal A · Ebene 2/); await scannen(l, 'BOX-0003'); await gut(l, 'Box „Bastelkiste“ steht hier, eingetragen ist: Regal C · Ebene 2'); await knopf(l, 'Alle hier Gezeigten stimmen').click(); await seite(l, 'inventur-box'); await l.getByLabel('Suchen').fill(''); await knopf(l, /^Alle \d+$/).click(); await l.getByText('lag woanders').first().waitFor(); await seite(l, 'inventur-platz'); await l.getByText('Alles gespeichert.').waitFor();
  await knopf(l, 'Weiter').click(); const z = (t: string) => l.locator('.zeile', { hasText: t }); await z('Box „Bastelkiste“').getByText('gefunden: Regal A · Ebene 3 · eingetragen: Regal C · Ebene 2').waitFor(); expect(await knopf(l, 'Platz übernehmen').count()).toBe(2); // der Inhalt der Box zählt nicht extra
  await z('Box „Bastelkiste“').getByRole('button').click(); await seite(l, 'inventur-woanders'); await knopf(l, 'Inventur abschließen').click(); await l.getByText('1 Teil bekommt den Platz').waitFor(); await seite(l, 'inventur-uebernehmen'); await knopf(l, 'Übernehmen und abschließen').click(); await l.getByText('Inventur abgeschlossen').waitFor(); await knopf(l, 'Schließen').click();
  await l.getByRole('button', { name: /^Regal A · Ebene 3, / }).click(); await l.locator('.steckbrief', { hasText: 'Lag woanders2' }).waitFor(); expect(await gedruckt(l, 'Bericht drucken', 'inventurbericht-platz')).toMatch(/BOX-0003Box „Bastelkiste“Regal C · Ebene 2stand woanders: Regal A · Ebene 3/);
  await scannen(l, 'BOX-0003'); await l.locator('.steckbrief', { hasText: 'Regal A · Ebene 3' }).waitFor(); await scannen(l, 'ART-0004'); await l.locator('.steckbrief', { hasText: 'Regal A · Ebene 2' }).waitFor(); // nicht angetippt, also nicht geändert
}, 60000);

test('Hinter dem „?“ steht auf jeder Seite eine Hilfe', async () => {
  const namen = await l.locator('.menue .punkte button').evaluateAll((x) => x.map((b) => [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim())); const titel = new Set<string>(); expect(namen.length).toBeGreaterThan(16);
  for (const n of namen.filter((x) => !['Abmelden', 'Baukasten', 'Zur Ausleihe'].includes(x))) { await menue(l, n); await knopf(l, 'Hilfe').click(); const f = l.getByRole('dialog'); titel.add((await f.locator('h2').textContent())!); expect(await f.locator('dt').count(), n).toBeGreaterThan(1); if (n !== 'Von unterwegs') await seite(l, `hilfe-${n.toLowerCase().replace(/[^a-z]/g, '')}`); /* dort fehlt hier der Schlüssel, die Karte zum Einrichten braucht dann Platz; geprüft wird die Seite in unterwegs.test.ts */ await f.getByRole('button', { name: 'Schließen' }).click(); await f.waitFor({ state: 'detached' }); }
  expect(titel.size).toBe(namen.length - 3); await menue(l, 'Einstellungen'); await reiter(l, 'Töne'); await seite(l, 'toene'); await knopf(l, 'Aus').click(); expect(await l.evaluate(() => localStorage.getItem('toene'))).toBe('aus'); await knopf(l, 'An').click();
}, 60000);

test('Mittelgeber vielen auf einmal zuordnen', async () => {
  await menue(l, 'Gegenstände'); await knopf(l, 'Mehrere auswählen').click(); await l.getByText('Noch nichts ausgewählt').waitFor(); for (const n of ['Beamer', 'Fußball']) await l.getByRole('button', { name: new RegExp(`^${n}`) }).click(); await l.getByLabel('Gegenstand suchen').fill('Frisbee'); await knopf(l, 'Alle 1 anhaken').click(); await l.getByText('3 Gegenstände ausgewählt').waitFor(); await l.getByLabel('Gegenstand suchen').fill(''); await seite(l, 'mehrere');
  await knopf(l, 'Mittelgeber zuordnen').click(); await l.getByLabel('Wer hat das bezahlt?').selectOption('keiner'); await l.getByText('Bei einem davon steht ein Mittelgeber. Der Eintrag wird entfernt.').waitFor(); await seite(l, 'zuordnen'); await l.getByLabel('Wer hat das bezahlt?').selectOption({ label: 'Beispiel-Stiftung, 2023' }); await knopf(l, 'Zuordnen').click(); await gut(l, '3 Gegenstände zugeordnet: Beispiel-Stiftung.');
  await l.getByRole('button', { name: /^Fußball/ }).click(); await l.locator('.steckbrief', { hasText: 'MittelgeberBeispiel-Stiftung' }).waitFor(); await menue(l, 'Boxen'); await knopf(l, 'Mehrere auswählen').click(); await l.getByRole('button', { name: /^Dosenbox/ }).click(); await l.getByText('1 Box ausgewählt').waitFor(); await seite(l, 'mehrere-boxen'); await knopf(l, 'Abbrechen').click();
}, 60000);

test('Auswertung und Tabelle', async () => {
  await menue(l, 'Auswertung'); await l.getByText('Ausleihen im Monat').waitFor(); await seite(l, 'statistik'); await knopf(l, 'Gegenstände').last().click(); await l.getByText('Am beliebtesten').waitFor(); await reiter(l, 'Listen'); await seite(l, 'listen'); const d = l.waitForEvent('download'); await l.locator('.zeile', { hasText: 'Inventarliste' }).getByRole('button', { name: 'Tabelle speichern' }).click(); const t2 = readFileSync((await (await d).path())!, 'utf8'); expect(t2).toContain('Gaskocher;ART-0029;3;Campingkiste;Regal A · Ebene 5;in Ordnung;;1234,5;Beispiel-Stiftung');
  await reiter(l, 'Mittelgeber'); await l.getByRole('button', { name: /^Beispiel-Stiftung/ }).click(); await knopf(l, 'Bearbeiten').click(); await l.getByLabel(/^Anmerkungen/).fill('Logo muss auf jedes Teil'); await seite(l, 'mittelgeber-bearbeiten'); await knopf(l, 'Speichern').click(); await weg(l); await l.getByText('Logo muss auf jedes Teil').waitFor(); await seite(l, 'mittelgeber');
  expect(await gedruckt(l, 'Liste drucken', 'inventarliste', true)).toMatch(/Inventarliste: Beispiel-Stiftung, 2023.*Fußball.*Summe \(\d+ Einträge ohne Preis\).*Ort, DatumUnterschrift/); await reiter(l, 'Listen');
  expect(await gedruckt(l.locator('.zeile', { hasText: 'Inventarliste' }), 'Drucken', 'inventarliste-alles', true)).toMatch(/Übersicht.*Beispiel-Stiftung, 2023.*Ohne Mittelgeber.*Alles zusammen/);
});

test('Am Tablet: PIN, Verwaltung ohne Leitungs-Bereiche, schließt sich', async () => {
  await knopf(t, 'Team').click(); await seite(t, 'team', true); await knopf(t, 'Verwaltung öffnen').click(); for (const z of '9999') await knopf(t, z).click(); await t.locator('.hinweis.gefahr').waitFor(); await seite(t, 'pin', true); for (const z of '4711') await knopf(t, z).click();
  await t.getByRole('heading', { name: 'Übersicht' }).waitFor(); await seite(t, 'tablet-verwaltung'); expect(await t.locator('.menue').textContent()).not.toMatch(/Zugänge|Sicherung|Einstellungen|Einlesen/); expect(await knopf(t, 'Übungsdaten neu anlegen').count()).toBe(0);
  await scannen(t, 'ART-0002'); await knopf(t, 'Bearbeiten').click(); await t.getByLabel(/Wie viele habt ihr/).fill('5'); await knopf(t, 'Speichern').click(); await weg(t); await t.locator('.steckbrief', { hasText: 'Gesamt5' }).waitFor();
  await menue(t, 'Verwaltung schließen'); await t.getByText('Was möchtest du tun?').waitFor();
  // Ist lange niemand da, schließt sie sich von selbst, und die PIN ist wieder nötig
  await knopf(t, 'Team').click(); await knopf(t, 'Verwaltung öffnen').click(); for (const z of '4711') await knopf(t, z).click(); await t.getByRole('heading', { name: 'Übersicht' }).waitFor();
  await t.evaluate(() => { const echt = Date.now; Date.now = () => echt() + 5 * 60000 + 30000; setTimeout(() => { Date.now = echt; }, 1500); }); await t.getByText('Was möchtest du tun?').waitFor();
  await knopf(t, 'Team').click(); await knopf(t, 'Verwaltung öffnen').click(); await t.getByText('PIN fürs Team').waitFor(); await knopf(t, 'Abbrechen').click();
}, 60000);

test('Im Verleih-Starter: Kiosk verlassen nur mit PIN, die Zurück-Taste wirft nichts weg', async () => {
  const k = await t.context().newPage(); k.setDefaultTimeout(8000); await k.addInitScript(() => { Object.defineProperty(document, 'referrer', { get: () => 'android-app://de.verleih.starter/' }); const w = window as any; w.ziele = []; HTMLAnchorElement.prototype.click = function () { w.ziele.push(this.href); }; });
  await k.goto(u.adresse); await k.getByText('Was möchtest du tun?').waitFor(); expect(await k.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY)).toBe('none'); // Ziehen lädt nicht neu
  const uebersetzen = (p: Page) => p.evaluate(() => document.documentElement.translate && !document.querySelector('meta[name=google][content=notranslate]')); expect([await uebersetzen(k), await uebersetzen(t)]).toEqual([false, true]); // keine Übersetzungsleiste über den Knöpfen, im gewöhnlichen Browser schon
  await knopf(k, 'Team').click(); await seite(k, 'team-starter', true); await knopf(k, 'Kiosk verlassen').click(); for (const z of '9999') await knopf(k, z).click(); await k.locator('.hinweis.gefahr').waitFor();
  expect(await k.evaluate(() => (window as any).ziele)).toEqual([]); for (const z of '4711') await knopf(k, z).click(); await k.getByText('Kiosk verlassen?').waitFor(); await seite(k, 'kiosk-verlassen', true);
  await knopf(k, 'Kiosk verlassen').click(); expect(await k.evaluate(() => (window as any).ziele)).toEqual(['intent://ausgang#Intent;scheme=verleih-starter;package=de.verleih.starter;end']);
  await knopf(k, /Etwas ausleihen/).click(); await scannen(k, 'ART-0011'); await k.getByText('ist dabei.').waitFor(); const n = await k.evaluate(() => performance.timeOrigin); await k.goBack(); await k.waitForTimeout(300); await k.getByText('ist dabei.').waitFor(); expect(await k.evaluate(() => performance.timeOrigin)).toBe(n); await k.close();
  const o = await t.context().newPage(); await o.goto(`${u.adresse}/?starter`.replace('//?', '/?')); await o.getByText('Was möchtest du tun?').waitFor(); expect(await o.evaluate(() => document.referrer)).toBe(''); await o.reload(); await knopf(o, 'Team').click(); await knopf(o, 'Kiosk verlassen').waitFor(); await o.close(); // nach einem Neustart nennt Chrome den Starter manchmal nicht, dann zählt die Adresse
  await knopf(t, 'Team').click(); expect(await knopf(t, 'Kiosk verlassen').count()).toBe(0); await knopf(t, 'Schließen').click(); // in Chrome selbst gibt es nichts zu verlassen
});

test('Kopie auf dem Tablet, Datei speichern und auf einem neuen Server einlesen', async () => {
  await menue(l, 'Übersicht'); await menue(l, 'Sicherung'); expect(await l.locator('.menue [aria-current]').evaluate((e) => { const a = e.getBoundingClientRect(); const b = e.closest('.menue')!.getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom; }), 'gewählter Punkt im Bild').toBe(true); await l.getByText('Das Tablet macht jeden Tag eine Kopie').waitFor({ timeout: 70000 }); await seite(l, 'sicherung');
  await knopf(t, 'Team').click(); const d = t.waitForEvent('download'); await knopf(t, 'Kopie als Datei speichern').click(); const vomTablet = readFileSync((await (await d).path())!, 'utf8'); await knopf(t, 'Schließen').click(); expect(JSON.parse(vomTablet).art).toBe('Verleih-Sicherung');
  const d2 = l.waitForEvent('download'); await knopf(l, 'Datei speichern').click(); const text = readFileSync((await (await d2).path())!, 'utf8'); expect(text).not.toMatch(/Jugendclub|gebrochen|Beispielweg/);
  const lesbar = text.replace(/G1\.[a-f0-9]{16}\.[A-Za-z0-9_-]+/g, 'G1'); expect(lesbar).toContain('"G1"'); expect(text).not.toMatch(/Kim Muster|(?<![A-Za-z0-9+/_=-])Kim(?![A-Za-z0-9+/_=-])/); // als eigenes Wort: Im verschlüsselten Zufallstext kommen die drei Buchstaben ab und zu von selbst vor
  expect(Object.keys(JSON.parse(text).bilder)).toHaveLength(1);
  const neu = await umgebung(4401, 8805); try {
    const p = await neu.geraet(); await einrichten(neu, p); await menue(p, 'Daten einlesen'); await p.getByLabel('Welche Sicherung?').setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await knopf(p, 'Datei ansehen').click(); await p.getByText('Dafür braucht ihr den Wiederherstellungsschlüssel').waitFor(); await p.getByLabel('Wiederherstellungsschlüssel').fill(papier); await knopf(p, 'Datei ansehen').click(); await p.getByText('Das ist in der Sicherung').waitFor(); await seite(p, 'kopie-einlesen');
    await knopf(p, 'Daten ersetzen').click(); await p.getByRole('dialog').getByRole('button', { name: 'Daten ersetzen' }).click(); await p.getByText('Alles ist übernommen.').waitFor({ timeout: 30000 }); await knopf(p, 'Gegenstände ansehen').click(); await p.getByRole('button', { name: /^Gaskocher/ }).click(); await p.getByText('Schlüssel hat Kim Geheim').waitFor(); await menue(p, 'Ausgeliehen'); await reiter(p, 'Verlauf'); await p.getByRole('button', { name: /^Kim Muster: ausgeliehen/ }).waitFor(); expect(neu.probleme).toEqual([]);
  } finally { await neu.ende(); }
}, 150000);

test('Von unterwegs, solange zum Reservieren noch der Schlüssel fehlt: nichts wird abgeschnitten', async () => {
  await menue(l, 'Von unterwegs'); await l.getByText('Zum Reservieren fehlt noch ein Schritt').waitFor(); await knopf(l, /^Katalog (freigeben|schließen)/).waitFor(); await seite(l, 'unterwegs-ohne-schluessel');
  await knopf(l, 'So geht es').click(); await l.getByRole('dialog').getByText('Er ist nicht geheim').waitFor(); await seite(l, 'unterwegs-so-geht-es'); await knopf(l, 'Schließen').click(); await weg(l);
});
test('Beim Wechseln der Reiter bleibt alles auf derselben Höhe, am Handy und am Laptop', async () => {
  const fehler: string[] = []; const hoehe = async (p: Page, was: string) => (await p.locator(was).first().boundingBox())?.y;
  for (const [b, h] of [[390, 844], [1280, 800]] as const) {
    await l.setViewportSize({ width: b, height: h });
    for (const seite of ['Ausgeliehen', 'Schäden und Wünsche', 'Lager und Plätze', 'Auswertung', 'Von unterwegs', 'Einstellungen']) {
      await menue(l, seite); const namen = await l.locator('.reiter').first().getByRole('tab').allTextContents(); const soll = [await hoehe(l, '.reiter'), await l.locator('.inhalt .leise').first().evaluate((e) => (e as HTMLElement).offsetHeight)];
      for (const n of namen) {
        await reiter(l, n); await l.waitForTimeout(150); const ist = [await hoehe(l, '.reiter'), await l.locator('.inhalt .leise').first().evaluate((e) => (e as HTMLElement).offsetHeight)]; if (String(ist) !== String(soll)) fehler.push(`${b} ${seite}, ${n}: ${ist} statt ${soll}`);
        if (bilder && /Schäden/.test(seite)) await l.screenshot({ path: path.join(bilder, `v-reiter-${b}-${n.replace(/\W/g, '')}.png`) });
        for (const f of await l.locator('.filter').all()) { const x = await f.boundingBox(); if (x && x.height > 120) fehler.push(`${b} ${seite}, ${n}: Filter ${x.height} hoch`); }
      }
    }
  }
  expect(fehler).toEqual([]);
}, 60000);
test('Am Handy lässt sich alles bedienen', async () => {
  const h = await u.geraet(390, 844); await h.goto(u.adresse); await anmelden(h, 'leitung', LEITUNG, 'Handy'); await h.getByText('Was ist zu tun?').waitFor(); for (const m of ['Übersicht', 'Boxen', 'Gegenstände', 'Lager und Plätze', 'Ausgeliehen', 'Etiketten', 'Inventur', 'Auswertung', 'Sicherung', 'Einstellungen']) { await menue(h, m); await h.waitForTimeout(150); await seite(h, `handy-${m.toLowerCase().replace(/\W+/g, '-')}`); }
  // Oben antippen reicht: Die Einzelheiten stehen sofort da, samt Knöpfen, und zurück geht es an dieselbe Stelle der Liste
  const zuSehen = async (name: string | RegExp) => { const b = await knopf(h, name).boundingBox(); expect(b && b.y > 50 && b.y + b.height <= 844, `${name} ist im Bild`).toBe(true); }; const stelle = () => h.locator('.inhalt').evaluate((e) => Math.round(e.scrollTop));
  await menue(h, 'Gegenstände'); await h.locator('.inhalt').evaluate((e) => e.scrollTo(0, 400)); await h.waitForTimeout(100); const vorher = await stelle(); expect(vorher).toBe(400);
  const sichtbar = await h.locator('.zeile').evaluateAll((l) => l.findIndex((e) => e.getBoundingClientRect().top > 150)); await h.locator('.zeile').nth(sichtbar).click(); await h.locator('.detail').waitFor(); expect(await stelle()).toBe(0);
  for (const n of ['Zurück zur Liste', 'Bearbeiten', 'Löschen']) await zuSehen(n); await seite(h, 'handy-gegenstand-offen'); await knopf(h, 'Zurück zur Liste').click(); await expect.poll(stelle).toBe(vorher);
  // Mehrere auswählen: Anzahl und Knöpfe bleiben unten stehen
  await h.locator('.inhalt').evaluate((e) => e.scrollTo(0, 0)); await knopf(h, 'Mehrere auswählen').click(); await h.locator('.spalten .zeile').first().click(); await h.getByText('1 Gegenstand ausgewählt').waitFor(); for (const n of [/^Alle \d+ anhaken/, 'Auswahl leeren', 'Mittelgeber zuordnen', 'Abbrechen']) await zuSehen(n); await seite(h, 'handy-mehrere'); await knopf(h, 'Abbrechen').click();
  await menue(h, 'Etiketten'); await h.locator('.zeile').first().click(); await zuSehen(/weiter zum Drucken/); await seite(h, 'handy-etiketten-gewaehlt'); await knopf(h, /weiter zum Drucken/).click(); await h.waitForTimeout(200); await zuSehen('Aussehen');
}, 60000);
