/* Rückgabe und Einpacken in allen Fällen: mehrere Ausleihen, Spraydosen, Aufgebrauchtes, Plätze scannen, unvollständige Box, Papier. Auch ohne Internet */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let l: Page; let t: Page; let t2: Page;
const LEITUNG = 'leitung-passwort-1'; const TABLET = 'tablet-passwort-22';
const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
const seite = async (p: Page, name: string, kiosk = true) => { if (bilder) await p.screenshot({ path: path.join(bilder, `r-${name}.png`) }); expect(await p.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk, breit: true }), name).toEqual([]); };
const knopf = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const zeile = (p: Page, text: string | RegExp) => p.locator('.zeile', { hasText: text });
const sagt = (p: Page, text: string | RegExp) => p.locator('.hinweis', { hasText: text }).first().waitFor();
const anmelden = async (p: Page, name: string, passwort: string, geraet: string) => { await p.getByLabel('Benutzername').fill(name); await p.getByLabel('Passwort').fill(passwort); await p.getByLabel(/Wie heißt dieses Gerät/).fill(geraet); await knopf(p, 'Gerät anmelden').click(); };
const scannen = (p: Page, code: string) => p.keyboard.type(`${code}\n`);
const nachHause = async (p: Page) => { await knopf(p, /Fertig – zur Startseite/).click(); await p.getByText('Was möchtest du tun?').waitFor(); };
const unterschreiben = async (p: Page) => { const b = (await p.locator('.unterschrift').boundingBox())!; await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await p.mouse.up(); };
const bisEinpacken = async (p: Page, codes: string[], name: string) => { for (const c of codes) { await scannen(p, c); await sagt(p, 'ist dabei'); } await knopf(p, 'Weiter').click(); await p.getByLabel(/Dein Name/).fill(name); await knopf(p, 'In 1 Woche').click(); await knopf(p, 'Weiter').click(); await p.getByText('Einpacken und abhaken').waitFor(); };
const leihen = async (p: Page, codes: string[], name: string) => { await bisEinpacken(p, codes, name); await unterschreiben(p); await knopf(p, 'Ausleihe abschließen').click(); await knopf(p, 'Ja, vollständig').click(); await p.getByText('Viel Spaß damit!').waitFor(); await nachHause(p); };
const zurueckgeben = async (p: Page) => { await knopf(p, 'Weiter').click(); await knopf(p, 'Rückgabe abschließen').click(); await p.getByText('Danke!').waitFor(); };
const steckbrief = async (name: string, soll: string) => { await l.locator('.menue').getByRole('button', { name: 'Gegenstände' }).click(); await l.getByRole('button', { name: new RegExp(`^${name}`) }).first().click(); await l.locator('.steckbrief', { hasText: soll }).waitFor(); };
const pin = async (p: Page, z: string) => { for (const x of z) await p.locator('.ziffern').getByRole('button', { name: x, exact: true }).click(); };

beforeAll(async () => {
  u = await umgebung(4411, 8814); l = await u.geraet(); t = await u.geraet(); t2 = await u.geraet();
  await t2.addInitScript(() => { window.print = () => {}; });
  await l.goto(u.adresse); await l.getByLabel('Einrichtungscode').fill(readFileSync(path.join(u.php.daten, 'EINRICHTUNGSCODE.txt'), 'utf8').trim()); await knopf(l, 'Weiter').click();
  await l.getByLabel(/^Passwort(?! noch)/).first().fill(LEITUNG); await l.getByLabel('Passwort noch einmal').fill(LEITUNG); await knopf(l, 'Server einrichten').click();
  await l.getByLabel(/letzten vier Zeichen/).fill((await l.locator('.schluessel').textContent())!.slice(-4)); await knopf(l, 'Weiter').click(); await knopf(l, 'Zur Anmeldung').click();
  await anmelden(l, 'leitung', LEITUNG, 'Laptop'); await knopf(l, 'Übungsdaten neu anlegen').click(); await knopf(l, 'Übungsdaten ersetzen').click(); await l.getByText('Knete geht zur Neige').waitFor();
  await knopf(l, 'Zugänge').click(); await knopf(l, 'Neuer Zugang').click(); await l.getByLabel('Neues Passwort').fill(TABLET); await l.getByLabel('Euer eigenes Passwort').fill(LEITUNG); await knopf(l, 'Zugang anlegen').click(); await l.getByRole('dialog').waitFor({ state: 'detached' });
  await l.locator('.menue').getByRole('button', { name: 'Einstellungen' }).click(); await pin(l, '4711'); await knopf(l, 'Weiter').click(); await pin(l, '4711'); await knopf(l, 'PIN speichern').click(); await sagt(l, 'Die neue PIN gilt ab sofort');
  for (const [p, n] of [[t, 'Tablet 1'], [t2, 'Tablet 2']] as const) { await p.goto(u.adresse); await anmelden(p, 'tablet', TABLET, n); await p.getByText('Was möchtest du tun?').waitFor(); }
}, 90000);
afterEach(async (x) => { if (bilder && x.task.result?.state === 'fail') for (const [n, p] of [['l', l], ['t', t], ['t2', t2]] as const) await p.screenshot({ path: path.join(bilder, `fehler-${n}-${x.task.name.slice(0, 12)}.png`) }).catch(() => {}); });
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(p).toEqual([]); });

test('Alles aufgebraucht: am Tablet und in der Verwaltung abschließen', async () => {
  await leihen(t, ['ART-0015'], 'Hort Mitte'); await scannen(t, 'ART-0015'); await t.getByRole('dialog').getByRole('button', { name: 'Zurückgeben' }).click();
  await knopf(t, 'Knete: weniger').click(); expect(await knopf(t, 'Weiter').isDisabled()).toBe(true);
  await knopf(t, 'Alles leer').click(); await knopf(t, 'Weiter').click(); await sagt(t, 'Aufgebraucht: 1 × Knete'); await seite(t, 'aufgebraucht');
  await knopf(t, 'Rückgabe abschließen').click(); await t.getByText('Alles ist aufgebraucht, das ist vermerkt.').waitFor(); await nachHause(t); await steckbrief('Knete', 'Gesamt11Ausgeliehen0');
  await leihen(t, ['ART-0015'], 'Hort Mitte'); await l.locator('.menue').getByRole('button', { name: 'Ausgeliehen' }).click(); await l.getByRole('button', { name: /^Hort Mitte/ }).click(); await knopf(l, 'Zurücknehmen').click();
  await knopf(l, 'Knete: weniger').click(); await knopf(l, 'Alles leer').click(); await seite(l, 'verwaltung-leer', false); await knopf(l, 'Rückgabe abschließen').click(); await l.getByText('Aufgebraucht ist vermerkt.').waitFor(); await knopf(l, 'Schließen').click(); await steckbrief('Knete', 'Gesamt10Ausgeliehen0');
});

test('Einpacken mit dem Scanner: jedes Stück zählt, der Platz wird bestätigt, Offenes wird nachgefragt', async () => {
  await bisEinpacken(t, ['ART-0002', 'ART-0002', 'ART-0014'], 'Jugendclub Nord');
  await scannen(t, 'ART-0002'); await sagt(t, '„Fußball“: 1 von 2 gescannt'); await scannen(t, 'PLATZ-A1'); await sagt(t, 'Hier bist du richtig: Fußball'); await scannen(t, 'PLATZ-B5'); await sagt(t, 'liegt nichts mehr aus deiner Auswahl');
  await scannen(t, 'BOX-0001'); await sagt(t, 'nimmst du nur einzelne Sachen mit'); await scannen(t, 'ART-0001'); await sagt(t, 'ist nicht in deiner Auswahl'); await scannen(t, 'ART-0002'); await sagt(t, '„Fußball“ ist eingepackt'); await seite(t, 'einpacken');
  await unterschreiben(t); await knopf(t, 'Ausleihe abschließen').click(); await t.getByText('Noch nicht abgehakt: Springseil.').waitFor(); await knopf(t, 'Weiter einpacken').click();
  await scannen(t, 'ART-0014'); await sagt(t, '„Springseil“ ist eingepackt'); await knopf(t, 'Ausleihe abschließen').click(); await t.getByText('Viel Spaß damit!').waitFor(); await nachHause(t); // alles abgehakt: keine Rückfrage
});

test('Unvollständige Box: Grund beim Ausleihen, im Vertrag auf Papier und bei der Rückgabe. Bemerkung nur fürs Team', async () => {
  await knopf(t2, /Etwas zurückgeben/).click(); await zeile(t2, 'Fußball').waitFor({ timeout: 30000 }); await knopf(t2, 'Abbrechen').click(); // bis hier angekommen ist, was am anderen Tablet weg ist
  await scannen(t2, 'BOX-0001'); await t2.getByRole('dialog').getByRole('button', { name: 'Ausleihen' }).click(); await sagt(t2, /nicht ganz vollständig. Nicht dabei: 2 × Fußball \(gerade ausgeliehen, zurück etwa am/); await seite(t2, 'box-unvollstaendig');
  await knopf(t2, 'Weiter').click(); await t2.getByLabel(/Dein Name/).fill('Pfadfinder Süd'); await knopf(t2, 'Morgen').click(); await knopf(t2, 'Bemerkung dazuschreiben').click(); await t2.getByLabel('Bemerkung fürs Team').fill('Für das Zeltlager am See'); await seite(t2, 'bemerkung'); await knopf(t2, 'Weiter').click();
  await sagt(t2, 'Nicht mit dabei: 2 × Fußball'); await scannen(t2, 'ART-0003'); await sagt(t2, 'Scanne einfach die Box'); await scannen(t2, 'BOX-0001'); await sagt(t2, '„Spielekiste Outdoor“ ist eingepackt'); await seite(t2, 'einpacken-box');
  await knopf(t2, 'Lieber auf Papier').click(); await seite(t2, 'papier'); await knopf(t2, 'Ausleihe abschließen').click(); await t2.getByText('Unterschreib bitte noch den Leihvertrag').waitFor(); expect(await t2.locator('#druck').textContent()).toMatch(/Pfadfinder Süd.*Nicht mit ausgegeben2 × Fußball/); await nachHause(t2);
  await l.locator('.menue').getByRole('button', { name: 'Ausgeliehen' }).click(); await l.getByRole('button', { name: /^Pfadfinder Süd/ }).click(); await l.getByText('Für das Zeltlager am See').waitFor(); await l.locator('.steckbrief', { hasText: 'Fehlte schon2 × Fußball' }).waitFor(); await seite(l, 'verwaltung-bemerkung', false);
});

test('Zwei Ausleihen auf einmal: melden je Gegenstand, Box und Platz scannen, falscher Platz braucht die PIN', async () => {
  await knopf(t, /Etwas zurückgeben/).click(); await zeile(t, 'Frisbee').waitFor({ timeout: 30000 });
  await scannen(t, 'BOX-0001'); await t.getByText('Was ist dabei?').waitFor(); await sagt(t, 'Darf in der Box fehlen, das musst du nicht suchen: 2 × Fußball'); // nur die Ausleihe der ganzen Box
  await scannen(t, 'ART-0014'); await t.getByText('Auch „Springseil“ zurückgeben?').waitFor(); await seite(t, 'andere-ausleihe'); await zeile(t.locator('.fenster') as any, 'Jugendclub Nord').click();
  expect(await t.getByText(/^Ausgeliehen am/).count()).toBe(2); await knopf(t, 'Alles dabei').click();
  await knopf(t, 'Frisbee: etwas melden').click(); await knopf(t, 'Kaputt').click(); await knopf(t, 'Etwas fehlt').click(); await knopf(t, 'Notieren').click(); await t.getByText('Schreib bitte kurz dazu, was kaputt ist.').waitFor(); await t.getByLabel('Was ist kaputt?').fill('Zwei sind gerissen'); await t.getByLabel('Was fehlt?').fill('Der Beutel'); await seite(t, 'melden'); await knopf(t, 'Notieren').click();
  await knopf(t, 'Bitte reinigen').click(); await knopf(t, 'Etwas anderes').click(); await knopf(t, 'Weiter').click(); await sagt(t, 'was das Team wissen soll'); await t.getByLabel('Was soll das Team wissen?').fill('Der Deckel klemmt'); await t.getByRole('heading', { name: 'Was ist dabei?' }).click(); await seite(t, 'zwei-ausleihen'); await knopf(t, 'Weiter').click();
  await scannen(t, 'BOX-0001'); await sagt(t, 'den Code am Platz scannen'); await scannen(t, 'PLATZ-B5'); await sagt(t, '„Spielekiste Outdoor“ gehört auf „Regal A · Ebene 1“'); await seite(t, 'falscher-platz');
  await knopf(t, 'Neuen Platz merken').click(); await pin(t, '9999'); await t.getByText('Die PIN stimmt nicht').waitFor(); await pin(t, '4711'); await sagt(t, 'Gemerkt: „Spielekiste Outdoor“ liegt ab jetzt auf „Regal B · Ebene 5“');
  await scannen(t, 'ART-0014'); await scannen(t, 'PLATZ-A2'); await sagt(t, 'Richtig! „Springseil“'); await t.locator('.platzkarte').getByText('In die Box „Spielekiste Outdoor“ · Regal B · Ebene 5').waitFor(); await t.getByRole('img', { name: 'Regalbild: Regal B · Ebene 5', exact: true }).waitFor(); await seite(t, 'wegraeumen');
  await knopf(t, 'Rückgabe abschließen').click(); await t.getByText('Damit ist alles wieder da.').waitFor(); expect(await t.locator('body').textContent()).not.toMatch(/Pfadfinder|Jugendclub|gerissen/); await nachHause(t);
  await steckbrief('Fußball', 'Ausgeliehen0Frei4'); await l.locator('.menue').getByRole('button', { name: 'Schäden und Wünsche' }).click(); await l.getByRole('button', { name: /^Frisbee: kaputt – Zwei sind gerissen/ }).click(); await l.getByText('kaputt gemeldet · etwas fehlt').waitFor(); await l.getByText('Der Deckel klemmt').first().waitFor(); await seite(l, 'schaden', false);
});

test('Spraydosen: nur die leeren scannen, auch ohne Internet', async () => {
  await leihen(t, ['BOX-0003'], 'Graffiti-Gruppe'); await t.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated'); await t.context().setOffline(true);
  await scannen(t, 'BOX-0003'); await t.getByText('Was ist dabei?').waitFor(); await sagt2(t, '0 leer, 6 kommen zurück'); await scannen(t, 'ART-0016'); await scannen(t, 'ART-0016'); await sagt(t, '„Sprühdose Rot“ ist leer'); await sagt2(t, '2 leer, 4 kommen zurück');
  await knopf(t, 'Leere zählen').click(); await knopf(t, 'Sprühdose Rot leer: mehr').click(); await seite(t, 'dosen-zaehlen'); await knopf(t, 'Fertig gezählt').click(); await seite(t, 'dosen');
  await zurueckgeben(t); await t.getByText('wird von selbst nachgetragen').waitFor(); await nachHause(t); await t.context().setOffline(false); await t.getByText('noch nicht übertragen').waitFor({ state: 'detached', timeout: 30000 });
  await steckbrief('Sprühdose Rot', 'Gesamt3Ausgeliehen0'); await steckbrief('Knete', 'Ausgeliehen0');
}, 90000);
const sagt2 = (p: Page, text: string) => zeile(p, text).waitFor();

test('Die Box ist verliehen, ein Einzelteil kommt zurück: Es geht in die Kiste für Rückläufer statt in die leere Lücke', async () => {
  await leihen(t, ['ART-0004'], 'Kim Muster'); await leihen(t2, ['ART-0005'], 'Kim Muster'); await leihen(t2, ['ART-0008'], 'Hort Mitte');
  await scannen(t2, 'BOX-0002'); await t2.getByRole('dialog').getByRole('button', { name: 'Ausleihen' }).click(); await knopf(t2, 'Weiter').click(); await t2.getByLabel(/Dein Name/).fill('Ferienlager'); await knopf(t2, 'Morgen').click(); await knopf(t2, 'Weiter').click(); await unterschreiben(t2); await knopf(t2, 'Ausleihe abschließen').click(); await knopf(t2, 'Ja, vollständig').click(); await nachHause(t2);
  await knopf(t, /Etwas zurückgeben/).click(); await t.getByLabel('Suchen').fill('hort'); await zeile(t, 'Hort Mitte').click(); await knopf(t, 'Alles dabei').click(); await knopf(t, 'Weiter').click(); for (const wo of ['.zeile', '.platzkarte']) await t.locator(wo).getByText('Die Box „Technik & Musik“ ist gerade verliehen. Leg es bitte hierhin: Kiste „Rückläufer“ neben dem Tablet').waitFor(); await seite(t, 'box-verliehen');
  await knopf(t, 'Rückgabe abschließen').click(); await t.getByText('Danke!').waitFor(); await nachHause(t);
});
