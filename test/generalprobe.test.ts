/* Stufe 8: Gerät gestohlen, Schlüssel wechseln, Ersatzgerät, alten Tagesstand zurückholen, Liste der Generalprobe. Danach die eingeführte App mit Übungsmodus */
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { auftrag, einrichten, LEITUNG, TABLET, type Geraet } from '../server/test/hilfe.ts';
import { umgebung, type Umgebung } from './umgebung.ts';

const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
let u: Umgebung; let leitung: Geraet;
const seite = async (p: Page, name: string, kiosk = false) => {
  await p.waitForTimeout(80); if (bilder) await p.screenshot({ path: path.join(bilder, `g-${name}.png`) });
  expect(await p.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk, breit: p.viewportSize()!.width > 900 }), name).toEqual([]);
};
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const menue = (p: Page, name: string) => p.locator('.menue').getByRole('button', { name, exact: true }).click();
const anmelden = async (p: Page, wer: { name: string; passwort: string }, geraet: string) => { await p.getByLabel('Benutzername').fill(wer.name); await p.getByLabel('Passwort').fill(wer.passwort); await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet); await knopf(p, 'Gerät anmelden').click(); };
const leihen = async (p: Page, ding: string, name: string) => {
  await knopf(p, /Etwas ausleihen/).click(); await knopf(p, `${ding}: mehr`).click(); await knopf(p, 'Weiter').click(); await p.getByLabel(/Dein Name/).fill(name); await knopf(p, 'In 1 Woche').click(); await knopf(p, 'Weiter').click();
  const b = await p.locator('.unterschrift').boundingBox({ timeout: 1500 }).catch(() => null);
  if (b) { await p.mouse.move(b.x + 60, b.y + b.height / 2); await p.mouse.down(); for (let i = 1; i < 12; i++) await p.mouse.move(b.x + 60 + i * 20, b.y + b.height / 2 + (i % 2 ? -25 : 25)); await p.mouse.up(); }
  await knopf(p, 'Ausleihe abschließen').click(); await knopf(p, 'Ja, alles dabei').click(); await knopf(p, /Fertig – zur Startseite/).click();
};
afterEach(() => { expect(u.probleme.splice(0)).toEqual([]); expect(u.php.probleme()).toEqual([]); });

describe('Vor der Einführung', () => {
  let l: Page; let t: Page; const NEU = { name: 'tablet', passwort: 'neues tablet passwort' };
  beforeAll(async () => {
    delete process.env.BEREICH;
    u = await umgebung(4408, 8812, 'kkjr', undefined, async (php) => { const e = await einrichten(php); leitung = e.leitung; await leitung.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' }); return e.schloss; });
    [l, t] = await Promise.all([u.geraet(), u.geraet()]); await Promise.all([l.goto(u.adresse), t.goto(u.adresse)]);
    await anmelden(l, LEITUNG, 'Laptop'); await l.locator('.menue').waitFor(); await anmelden(t, TABLET, 'Tablet'); await t.getByText('Was möchtest du tun?').waitFor();
  });
  afterAll(async () => { await u?.ende(); });

  test('Generalprobe abhaken, alle Listen passen auf den Bildschirm', async () => {
    await menue(l, 'Generalprobe'); await l.getByText(/0 von \d+ klappen/).waitFor(); await seite(l, '1-generalprobe');
    await l.locator('.zeile').first().getByRole('button', { name: 'Klappt', exact: true }).click(); await l.getByText(/1 von \d+ klappen/).waitFor(); expect(await l.locator('body').innerText()).toContain('Tag 0 von 14');
    for (const r of ['Team', 'Notfälle', 'Rundgang im Lager']) { await l.getByRole('tab', { name: r }).click(); await seite(l, `2-${r.split(' ')[0]!.toLowerCase()}`); }
    await l.locator('.zeile').last().getByRole('button', { name: 'Klappt nicht' }).click(); await l.getByText(/Klappt nicht: Die ältesten Etiketten/).waitFor(); await seite(l, '3-klappt-nicht');
  });

  test('Nach einem Diebstahl: Schlüssel wechseln, während am Tablet noch eine Buchung wartet', async () => {
    await leihen(t, 'Frisbee', 'Kim Vorher'); const staende = path.join(u.php.daten, 'staende'); for (const f of readdirSync(staende).filter((x) => x.startsWith('bestand-probe-tag'))) rmSync(path.join(staende, f)); // der nächste Tagesstand enthält Kim
    await leihen(t, 'Springseil', 'Robin Vorher');
    await t.context().setOffline(true); await leihen(t, 'Kabeltrommel 25 m', 'Sam Ohne Netz'); await t.getByText(/1 Buchung ist noch nicht übertragen/).waitFor();
    await menue(l, 'Zugänge'); await knopf(l, 'Schlüssel wechseln').click(); await l.getByText('Wann ist das nötig?').waitFor(); await seite(l, '4-wechsel');
    await l.getByLabel('Euer eigenes Passwort').fill('falsches passwort'); await knopf(l, 'Weiter').click(); await l.getByText('Benutzername oder Passwort stimmt nicht.').waitFor();
    await l.getByLabel('Euer eigenes Passwort').fill(LEITUNG.passwort); await knopf(l, 'Weiter').click(); const zettel = (await l.locator('.schluessel').textContent())!; expect(zettel).toMatch(/^([A-Z2-9]{4}-){7}[A-Z2-9]{4}$/); if (!bilder) await seite(l, '5-zettel');
    await l.getByLabel(/letzten vier Zeichen/).fill('0000'); await knopf(l, 'Weiter').click(); await l.getByText(/nicht die letzten vier Zeichen/).waitFor(); await l.getByLabel(/letzten vier Zeichen/).fill(zettel.slice(-4)); await knopf(l, 'Weiter').click(); await seite(l, '6-pruefen');
    await l.route('**/v1/schluesselwechsel', (r) => r.abort(), { times: 1 }); // die Anfrage kommt nie an
    await knopf(l, 'Schlüssel wechseln').click(); await l.getByText(/Der Wechsel kam nicht beim Server an/).waitFor(); await seite(l, '7-abgebrochen');
    await l.route('**/v1/schluesselwechsel', async (r) => { await r.fetch(); await r.abort(); }, { times: 1 }); // diesmal geht nur die Antwort verloren
    await knopf(l, 'Schlüssel wechseln').click(); await l.getByText('Der Schlüssel ist gewechselt').waitFor(); await seite(l, '8-gewechselt');
    await knopf(l, 'Zur Übersicht').click(); await l.locator('.menue').waitFor(); await menue(l, 'Zugänge'); await l.getByText('„tablet“ braucht ein neues Passwort', { exact: false }).waitFor(); await seite(l, '9-zugaenge');
    await l.locator('.zeile').filter({ hasText: 'tablet' }).getByRole('button', { name: 'Passwort ändern' }).click(); await l.getByLabel('Neues Passwort').fill(NEU.passwort); await l.getByLabel('Euer eigenes Passwort').fill(LEITUNG.passwort); await l.getByRole('dialog').getByRole('button', { name: 'Passwort ändern' }).click(); await l.getByText('braucht neues Passwort').waitFor({ state: 'detached' });
  });

  test('Das Tablet meldet sich neu an, die wartende Buchung kommt mit lesbarem Namen an. Ein Ersatzgerät hat sofort alles', async () => {
    await t.context().setOffline(false); await t.getByText(/Der Schlüssel für Namen wurde gewechselt/).waitFor({ timeout: 40000 }); await seite(t, '10-abgemeldet');
    await anmelden(t, NEU, 'Tablet'); await t.getByText('Was möchtest du tun?').waitFor(); await expect.poll(() => t.getByText(/noch nicht übertragen/).count(), { timeout: 20000 }).toBe(0);
    await menue(l, 'Ausgeliehen'); for (const n of ['Kim Vorher', 'Robin Vorher', 'Sam Ohne Netz']) await l.getByText(n).first().waitFor({ timeout: 20000 });
    const e = await u.geraet(); await e.goto(u.adresse); await anmelden(e, NEU, 'Ersatzgerät'); await leihen(e, 'Frisbee', 'Alex Ersatz'); await l.getByText('Alex Ersatz').first().waitFor({ timeout: 20000 });
  });

  test('Ein Tagesstand von vor dem Wechsel: zurückholen, die Namen sind gleich wieder lesbar', async () => {
    await menue(l, 'Sicherung'); await knopf(l, 'Zurückholen').first().click(); await knopf(l, 'Daten ersetzen').click(); await l.getByText(/Es gilt wieder der Stand/).waitFor({ timeout: 20000 }); expect(await l.getByText(/früheren Schlüssel verschlossen/).count()).toBe(0);
    await menue(l, 'Ausgeliehen'); await l.getByText('Kim Vorher').first().waitFor(); expect(await l.getByText('Sam Ohne Netz').count()).toBe(0);
  });
});

describe('Nach der Einführung', () => {
  let t: Page; let l: Page;
  beforeAll(async () => {
    process.env.BEREICH = 'echt';
    try {
      u = await umgebung(4409, 8813, 'kkjr', undefined, async (php) => { const e = await einrichten(php); leitung = e.leitung; await leitung.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' }); await leitung.ruf('POST v1/gegenstaende?bereich=echt', { auftrag: auftrag(), name: 'Echter Ball', gesamtzahl: 2 }); await leitung.ruf('POST v1/pin', { pin: '4711' }); return e.schloss; });
    } finally { delete process.env.BEREICH; }
    [t, l] = [await u.geraet(), await u.geraet()]; await t.clock.install(); await t.goto(u.adresse); await anmelden(t, TABLET, 'Tablet'); await t.getByText('Was möchtest du tun?').waitFor(); await l.goto(u.adresse); await anmelden(l, LEITUNG, 'Laptop'); await l.locator('.menue').waitFor();
  });
  afterAll(async () => { await u?.ende(); });
  const pin = async () => { await knopf(t, 'Team').click(); await knopf(t, 'Verwaltung öffnen').click(); for (const z of '4711') await knopf(t, z).click(); await t.getByRole('heading', { name: 'Übersicht' }).waitFor(); };

  test('Es gilt der echte Bestand, die Generalprobe ist weg', async () => {
    await expect.poll(() => t.locator('body').innerText()).not.toContain('hier zählt nichts'); await seite(t, '20-echt', true); expect(await l.locator('.menue').innerText()).not.toContain('Generalprobe');
    await leihen(t, 'Echter Ball', 'Kim Echt'); await menue(l, 'Ausgeliehen'); await l.getByText('Kim Echt').first().waitFor({ timeout: 20000 });
  });

  test('Üben: auf jeder Seite steht, dass nichts zählt, und echte Ausleihen bleiben unberührt', async () => {
    await pin(); await knopf(t, 'Üben').click(); await t.getByText('Nur zum Üben.').waitFor(); await seite(t, '21-ueben', true); await knopf(t, /Etwas ausleihen/).click(); await t.getByText('Beamer', { exact: true }).waitFor(); expect(await t.getByText('Echter Ball').count()).toBe(0); await seite(t, '22-ueben-ausleihen', true); await knopf(t, 'Abbrechen').click();
    await leihen(t, 'Frisbee', 'Robin Übt'); await knopf(t, /Etwas zurückgeben/).click(); await seite(t, '23-ueben-zurueck', true); await knopf(t, 'Abbrechen').click();
    expect((await leitung.ruf('GET v1/ausleihen?bereich=echt')).o.ausleihen).toHaveLength(1);
    await knopf(t, 'Üben beenden').click(); await t.getByText('Nur zum Üben.').waitFor({ state: 'detached' }); await knopf(t, /Etwas ausleihen/).click(); await t.getByText('Echter Ball').waitFor(); await knopf(t, 'Abbrechen').click();
  });

  test('Vergisst jemand, das Üben zu beenden, hört es nach 15 Minuten von selbst auf', async () => {
    await pin(); await knopf(t, 'Üben').click(); await t.getByText('Nur zum Üben.').waitFor(); await t.clock.runFor(14 * 60000); expect(await t.getByText('Nur zum Üben.').count()).toBe(1);
    await t.clock.runFor(2 * 60000); await t.getByText('Nur zum Üben.').waitFor({ state: 'detached' }); await t.getByText('Was möchtest du tun?').waitFor();
  });
});
