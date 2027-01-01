/* Paket K im echten Browser: Etiketten vom Laptop ans Tablet, Einstellungen des Druckers, andere Rollen, Etikett als Bild, Leihvertrag auf Papier */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { LEITUNG, TABLET } from '../server/test/hilfe.ts';
import { einrichten } from '../server/test/hilfe.ts';
import { druckerNachbauen } from './drucker-nachbau.js';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let l: Page; let t: Page; const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
const pruefen = async (p: Page, name: string, kiosk = false) => { await p.waitForTimeout(80); if (bilder) await p.screenshot({ path: path.join(bilder, `k-${name}.png`) }); expect(await p.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk, breit: p.viewportSize()!.width > 900 }), name).toEqual([]); };
const seite = async (p: Page, name: string) => { await pruefen(p, name); await p.setViewportSize({ width: 390, height: 844 }); await pruefen(p, `${name}-handy`); await p.setViewportSize({ width: 1280, height: 800 }); };
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' }); const menue = (p: Page, name: string) => p.locator('.menue').getByRole('button', { name, exact: true }).click(); const weg = (p: Page) => p.getByRole('dialog').waitFor({ state: 'detached' });
const gedruckt = (p: Page) => p.evaluate(() => (window as any).drucker.fertig as number);
const an = async (p: Page, wer: { name: string; passwort: string }, geraet: string) => { await p.goto(u.adresse); await p.getByLabel('Benutzername').fill(wer.name); await p.getByLabel('Passwort').fill(wer.passwort); await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet); await knopf(p, 'Gerät anmelden').click(); };
const schicken = async (...namen: string[]) => { await menue(l, 'Etiketten'); for (const n of namen) await l.getByRole('button', { name: new RegExp(`^${n}`) }).click(); await knopf(l, `${namen.length} ${namen.length === 1 ? 'Etikett' : 'Etiketten'} ans Tablet schicken`).click(); await l.getByRole('heading', { name: 'Ist am Tablet' }).waitFor(); };

beforeAll(async () => {
  u = await umgebung(4417, 8822, 'kkjr', undefined, async (php) => { const { leitung, schloss } = await einrichten(php); await leitung.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' }); await leitung.ruf('POST v1/pin', { pin: '4711' }); return schloss; });
  [l, t] = await Promise.all([u.geraet(), u.geraet()]); await l.addInitScript(() => { window.print = () => {}; delete (Navigator.prototype as any).bluetooth; }); await t.addInitScript(() => { window.print = () => {}; }); await t.addInitScript(druckerNachbauen as any);
  await an(l, LEITUNG, 'Laptop'); await l.getByText('Was ist zu tun?').waitFor(); await an(t, TABLET, 'Tablet'); await t.getByText('Was möchtest du tun?').waitFor();
});
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(p).toEqual([]); });

test('Ein Laptop ohne Bluetooth schickt Etiketten, das Team druckt sie am Tablet', async () => {
  await schicken('Spielekiste Outdoor', 'Dosenbox'); await pruefen(l, 'geschickt'); await knopf(l, 'Schließen').click(); await l.getByText('Wartet am Tablet: 2 Etiketten').waitFor(); await seite(l, 'laptop-wartet');
  await knopf(t, 'Team').click(); await knopf(t, 'Verwaltung öffnen').click(); for (const z of '4711') await knopf(t, z).click(); await t.getByRole('button', { name: /^Vom Laptop: 2 Etiketten warten/ }).click();
  await t.getByText('Vom Laptop: 2 Etiketten').waitFor(); await pruefen(t, 'tablet-wartet'); await knopf(t, 'Jetzt drucken').click(); await t.getByText('Etiketten sind fertig').waitFor(); expect(await gedruckt(t)).toBe(2); await knopf(t, 'Schließen').click(); await t.getByText('Vom Laptop').waitFor({ state: 'detached' });
  await t.getByText('Drucker ist verbunden').waitFor(); await pruefen(t, 'tablet-drucker'); await l.getByText('Wartet am Tablet').waitFor({ state: 'detached', timeout: 15000 }); await expect.poll(() => l.getByRole('button', { name: /^Dosenbox.*gedruckt/ }).count(), { timeout: 70000 }).toBe(1);
}, 90000);
test('Einstellungen des Druckers gelten überall, und danach druckt das Tablet von selbst', async () => {
  await l.getByRole('button', { name: /^Drucker/ }).click(); await knopf(l, 'Kräftig').click(); await knopf(l, 'Nach links').click(); await knopf(l, 'Nach links').click(); await l.getByText('1 mm nach links').waitFor(); await knopf(l, 'Von selbst drucken').click(); await seite(l, 'drucker'); await knopf(l, 'Speichern').click(); await l.getByText('Gespeichert. Es gilt ab dem nächsten Etikett.').waitFor(); await knopf(l, 'Schließen').click(); await weg(l);
  await menue(t, 'Verwaltung schließen'); await t.getByText('Was möchtest du tun?').waitFor(); const vorher = await gedruckt(t);
  await schicken('Technik & Musik'); await l.getByText('Ist der Drucker an, druckt es das Tablet von selbst.').waitFor(); await knopf(l, 'Schließen').click(); await expect.poll(() => gedruckt(t), { timeout: 15000 }).toBe(vorher + 1); expect(await t.evaluate(() => (window as any).drucker.dichte)).toBe(4);
  await l.getByText('Wartet am Tablet').waitFor({ state: 'detached', timeout: 15000 });
});
test('Nach einem Neustart findet das Tablet den bekannten Drucker selbst. Ist er aus, wartet der Auftrag und lässt sich zurückziehen', async () => {
  await t.reload(); await t.getByText('Was möchtest du tun?').waitFor(); await schicken('Dosenbox'); await knopf(l, 'Schließen').click(); await t.waitForTimeout(6000); expect(await gedruckt(t)).toBe(0);
  await knopf(l, 'Zurückziehen').click(); await l.getByText('1 Etikett wird dann nicht gedruckt.').waitFor(); await pruefen(l, 'zurueckziehen'); await l.getByRole('dialog').getByRole('button', { name: 'Zurückziehen' }).click(); await l.getByText('Die Etiketten sind zurückgezogen.').waitFor();
  await t.evaluate(() => { (window as any).druckerBekannt = true; }); await t.waitForTimeout(4500); await schicken('Spielekiste Outdoor'); await knopf(l, 'Schließen').click(); await expect.poll(() => gedruckt(t), { timeout: 15000 }).toBe(1);
}, 60000);
test('Andere Etikettendrucker: ein Etikett je Seite in der Größe der Rolle. Und ein Etikett als Bild', async () => {
  await menue(l, 'Etiketten'); await l.getByRole('button', { name: /^Spielekiste Outdoor/ }).click(); await l.getByRole('button', { name: /^Dosenbox/ }).click();
  for (const [name, b, h] of [['Rolle, 57 × 32 mm', 57, 32], ['Rolle, 62 × 29 mm (Brother DK-11209)', 62, 29], ['Rolle, 102 × 51 mm', 102, 51]] as const) {
    await l.getByLabel('Womit druckt ihr?').selectOption({ label: name }); await knopf(l, '2 Etiketten drucken').click(); await l.getByText('Hat das Drucken geklappt?').waitFor(); const pdf = (await l.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
    const seiten = [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]); expect(seiten.length, name).toBe(2); for (const [x, y] of seiten) { expect(Math.abs(x! / 72 * 25.4 - b), name).toBeLessThan(1); expect(Math.abs(y! / 72 * 25.4 - h), name).toBeLessThan(1); }
    await l.evaluate(() => { dispatchEvent(new Event('afterprint')); }); await knopf(l, 'Nein, noch einmal').click();
  }
  await seite(l, 'rolle'); const d = l.waitForEvent('download'); await knopf(l, 'Als Bild').click(); const f = await d; expect(f.suggestedFilename()).toMatch(/^Etikett_BOX-0004_.*\.png$/); expect(readFileSync((await f.path())!).subarray(1, 4).toString()).toBe('PNG');
});
test('Leihvertrag auf Papier: Wohin damit, zweites Unterschriftsfeld, Druckfenster erst nach dem Antippen', async () => {
  await menue(l, 'Einstellungen'); await l.getByRole('tab', { name: 'Leihvertrag' }).click(); await knopf(l, 'Auf Papier').click(); await knopf(l, 'Ja, zweites Feld').click(); await knopf(l, 'Erst nach dem Antippen').click(); await l.getByLabel(/^Wohin mit dem Vertrag/).fill('roter Ordner am Eingang'); await seite(l, 'vertrag'); await knopf(l, 'Speichern').click(); await l.getByText('Der Leihvertrag gilt ab der nächsten Ausleihe.').waitFor(); await t.waitForTimeout(5000);
  await knopf(t, /Etwas ausleihen/).click(); await t.getByLabel('Suchen').fill('beamer'); await knopf(t, 'Beamer: mehr').click(); await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill('Kim Muster'); await knopf(t, 'Morgen').click(); await knopf(t, 'Weiter').click(); await knopf(t, 'Ausleihe abschließen').click(); await knopf(t, 'Ja, alles dabei').click();
  await t.getByText('roter Ordner am Eingang').waitFor(); expect(await t.locator('#druck').count()).toBe(0); await pruefen(t, 'papier-fertig', true); await knopf(t, 'Leihvertrag drucken').click(); const blatt = (await t.locator('#druck').innerText()).replace(/\s+/g, ' '); expect(blatt).toMatch(/Kim Muster.*Beamer.*Unterschrift.*Unterschrift KKJR.*Rückgabe, füllt KKJR aus.*roter Ordner am Eingang/);
  if (bilder) { await t.emulateMedia({ media: 'print' }); await t.pdf({ path: path.join(bilder, 'k-vertrag.pdf'), preferCSSPageSize: true }); }
}, 60000);
