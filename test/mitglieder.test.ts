/* Paket L im echten Browser: Die Leitung schaltet es ein, am Tablet bestellt jemand eine Erinnerung und den Katalog */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { einrichten, LEITUNG, TABLET } from '../server/test/hilfe.ts';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let l: Page; let t: Page; const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
const pruefen = async (p: Page, name: string, kiosk = false) => { await p.waitForTimeout(80); if (bilder) await p.screenshot({ path: path.join(bilder, `l-${name}.png`) }); expect(await p.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk, breit: p.viewportSize()!.width > 900 }), name).toEqual([]); };
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const an = async (p: Page, wer: { name: string; passwort: string }, geraet: string) => { await p.goto(u.adresse); await p.getByLabel('Benutzername').fill(wer.name); await p.getByLabel('Passwort').fill(wer.passwort); await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet); await knopf(p, 'Gerät anmelden').click(); };
const unterschreiben = async (p: Page) => { const b = (await p.locator('.unterschrift').boundingBox())!; await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await p.mouse.up(); };
const leihen = async (tag: string) => { await knopf(t, /Etwas ausleihen/).click(); await t.getByLabel('Suchen').fill('fußball'); await knopf(t, 'Fußball: mehr').click(); await knopf(t, 'Weiter').click(); await t.getByLabel(/Dein Name/).fill('Kim Muster'); await knopf(t, tag).click(); await knopf(t, 'Weiter').click(); await unterschreiben(t); await knopf(t, 'Ausleihe abschließen').click(); await knopf(t, 'Ja, vollständig').click(); await t.getByText('Viel Spaß damit!').waitFor(); };

beforeAll(async () => {
  u = await umgebung(4418, 8825, 'kkjr', undefined, async (php) => { const { leitung, schloss } = await einrichten(php); await leitung.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' }); return schloss; });
  [l, t] = await Promise.all([u.geraet(), u.geraet()]); await an(l, LEITUNG, 'Laptop'); await l.getByText('Was ist zu tun?').waitFor(); await an(t, TABLET, 'Tablet'); await t.getByText('Was möchtest du tun?').waitFor();
});
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(p).toEqual([]); });

test('Ohne Einschalten fragt das Tablet nach keiner Adresse. Die Leitung schaltet es ein', async () => {
  await leihen('In 1 Woche'); expect(await knopf(t, 'Per Mail erinnern').count()).toBe(0); await knopf(t, /Fertig – zur Startseite/).click(); await knopf(t, 'Katalog').click(); await t.locator('.stueck').first().waitFor(); expect(await knopf(t, 'Katalog per Mail').count()).toBe(0); await knopf(t, 'Zurück').click();
  await l.locator('.menue').getByRole('button', { name: 'Einstellungen' }).click(); await l.getByRole('tab', { name: 'Benachrichtigungen' }).click(); await knopf(l, 'Erinnerung').click(); await knopf(l, 'Katalog').click(); await knopf(l, 'Erinnerung').scrollIntoViewIfNeeded(); await pruefen(l, 'einschalten'); await l.setViewportSize({ width: 390, height: 844 }); await pruefen(l, 'einschalten-handy'); await l.setViewportSize({ width: 1280, height: 800 });
  await knopf(l, 'Speichern').click(); await l.getByText('Gespeichert. Das Team bekommt keine Mails.').waitFor(); await knopf(l, 'Mails ansehen').click(); await l.getByRole('dialog').getByRole('button', { name: 'Katalog' }).click(); await l.getByText('Das kannst du bei uns ausleihen').waitFor(); await pruefen(l, 'vorschau'); await knopf(l, 'Schließen').click();
}, 60000);
test('Erinnerung nach der Ausleihe, aber nicht, wenn es morgen schon zurück muss', async () => {
  await knopf(t, 'Katalog').click(); await knopf(t, 'Katalog per Mail').waitFor({ timeout: 30000 }); await knopf(t, 'Zurück').click(); // jetzt weiß das Tablet, dass es eingeschaltet ist
  await leihen('In 1 Woche'); await pruefen(t, 'fertig', true); await knopf(t, 'Per Mail erinnern').click(); await t.getByLabel('Deine E-Mail-Adresse').waitFor(); expect(await t.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT'); await pruefen(t, 'erinnerung', true);
  await t.getByLabel('Deine E-Mail-Adresse').fill('kim@beispiel'); await knopf(t, 'Erinnere mich').click(); await t.getByText('Diese Adresse stimmt noch nicht ganz').waitFor(); await t.getByLabel('Deine E-Mail-Adresse').fill('kim@example.org'); await knopf(t, 'Erinnere mich').click(); await t.getByText('Alles klar!').waitFor(); await pruefen(t, 'erinnerung-fertig', true);
  await t.getByRole('dialog').getByRole('button').last().click(); await t.getByText('Wir erinnern dich per Mail.').waitFor(); expect(await t.content()).not.toContain('kim@example.org'); expect(await t.evaluate(() => JSON.stringify(localStorage))).not.toContain('kim@'); await knopf(t, /Fertig – zur Startseite/).click();
  await leihen('Morgen'); expect(await knopf(t, 'Per Mail erinnern').count()).toBe(0); await knopf(t, /Fertig – zur Startseite/).click();
}, 60000);
test('Katalog per Mail', async () => {
  await knopf(t, 'Katalog').click(); await pruefen(t, 'katalog', true); await knopf(t, 'Katalog per Mail').click(); await t.getByLabel('Deine E-Mail-Adresse').fill('kim@example.org'); await pruefen(t, 'katalog-mail', true); await knopf(t, 'Katalog schicken').click(); await t.getByText('Der Katalog ist unterwegs!').waitFor();
});
