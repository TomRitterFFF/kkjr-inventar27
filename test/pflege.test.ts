/* Paket H im echten Browser: Bestand pflegen, Verbrauch zählen, Umräumen zurücknehmen, Verlauf durchsuchen, Wünsche planen */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let l: Page; let t: Page; const PASSWORT = 'leitung-passwort-1'; const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
const pruefen = async (p: Page, name: string) => { await p.waitForTimeout(80); if (bilder) await p.screenshot({ path: path.join(bilder, `h-${name}.png`) }); expect(await p.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk: false, breit: p.viewportSize()!.width > 900 }), name).toEqual([]); };
const seite = async (name: string) => { await pruefen(l, name); await l.setViewportSize({ width: 390, height: 844 }); await pruefen(l, `${name}-handy`); await l.setViewportSize({ width: 1280, height: 800 }); };
const knopf = (name: string | RegExp, p = l) => p.getByRole('button', { name, exact: typeof name === 'string' }); const zeile = (name: string | RegExp) => l.locator('.zeile', { hasText: name }).first();
const menue = (name: string) => l.locator('.menue').getByRole('button', { name, exact: true }).click(); const reiter = (name: string) => l.getByRole('tab', { name, exact: true }).click(); const weg = () => l.getByRole('dialog').waitFor({ state: 'detached' });
const gut = (text: string | RegExp) => l.locator('.hinweis.gut').getByText(text).first().waitFor(); const scannen = (code: string) => l.keyboard.type(`${code}\n`);
const gedruckt = async (name: string) => { await knopf(name).click(); await l.waitForFunction(() => document.body.classList.contains('druckt')); const x = (await l.locator('#druck').textContent())!; if (bilder) await l.pdf({ path: path.join(bilder, `h-${name}.pdf`), preferCSSPageSize: true }); await l.evaluate(() => { dispatchEvent(new Event('afterprint')); }); return x; };
const bereit = (p: Page) => p.addInitScript(() => { window.print = () => {}; });

beforeAll(async () => {
  u = await umgebung(4414, 8818); l = await u.geraet(); t = await u.geraet(); await bereit(l); await bereit(t);
  await l.goto(u.adresse); await l.getByLabel('Einrichtungscode').fill(readFileSync(path.join(u.php.daten, 'EINRICHTUNGSCODE.txt'), 'utf8').trim()); await knopf('Weiter').click();
  await l.getByLabel(/^Passwort(?! noch)/).first().fill(PASSWORT); await l.getByLabel('Passwort noch einmal').fill(PASSWORT); await knopf('Server einrichten').click(); const s = (await l.locator('.schluessel').textContent())!; await l.getByLabel(/letzten vier Zeichen/).fill(s.slice(-4)); await knopf('Weiter').click(); await knopf('Zur Anmeldung').click();
  await l.getByLabel('Benutzername').fill('leitung'); await l.getByLabel('Passwort').fill(PASSWORT); await l.getByLabel(/Wie heißt dieses Gerät/).fill('Laptop'); await knopf('Gerät anmelden').click(); await knopf('Übungsdaten neu anlegen').click(); await knopf('Übungsdaten ersetzen').click(); await l.getByText('Knete geht zur Neige').waitFor();
});
beforeEach(async () => { await l.reload(); await l.getByText('Was ist zu tun?').waitFor(); });
/** Geht etwas schief, steht im Protokoll, was gerade auf dem Bildschirm war. Hier gibt es nur erfundene Daten */
afterEach(async (x) => { if (x.task.result?.state === 'fail') for (const [n, p] of [['Laptop', l], ['Tablet', t]] as const) console.log(`${n} zeigte: ${(await p.locator('body').innerText().catch(() => '?')).replace(/\s+/g, ' ').slice(0, 700)}`); });
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(p).toEqual([]); });

test('Code gibt es schon: ein Stück dazu statt doppelt anlegen', async () => {
  await menue('Gegenstände'); await knopf('Neuer Gegenstand').click(); await scannen('ART-0006'); await l.getByText('„Pavillon 3×3 m“ gibt es schon').waitFor(); await seite('schon-da'); const n = Number(/(?:ist|sind) (\d+)/.exec((await l.locator('.hinweis.achtung', { hasText: 'gibt es schon' }).textContent())!)![1]);
  await knopf('1 Stück dazu').click(); await gut(`habt ihr jetzt ${n + 1}.`); await knopf('Abbrechen').click(); await weg(); await zeile('Pavillon 3×3 m').click(); await l.locator('.steckbrief', { hasText: `Gesamt${n + 1}` }).waitFor();
  await l.locator('.steckbrief', { hasText: 'Beispiel-Stiftung, 2023' }).waitFor();
});
test('Prüftermin: Ablaufdatum, eigener Abstand, Bemerkung im Verlauf', async () => {
  await scannen('ART-0005'); await l.locator('.steckbrief').getByText('ART-0005').waitFor(); await knopf('Bearbeiten').click(); await reiter('Prüftermine'); await l.getByLabel('Alle wie viele Monate?').fill('18'); await knopf('Heute geprüft').click(); await l.getByLabel('Bemerkung dazu').fill('bestanden, Stecker neu');
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 18); expect((await l.getByLabel('Nächster Termin').inputValue()).slice(0, 7)).toBe(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); await seite('prueftermin');
  await knopf('Prüftermin dazu').click(); await knopf('Ablaufdatum').last().click(); await l.getByLabel('Was läuft ab?').fill('Sicherung'); await l.getByLabel('Läuft ab am').fill('2020-01-31'); await knopf('Speichern').click(); await weg(); await l.locator('.steckbrief').getByText('abgelaufen am 31.01.2020').waitFor();
  await knopf('Verlauf').click(); await l.getByText('Elektro-Prüfung erledigt: bestanden, Stecker neu').waitFor(); await knopf('Schließen').click(); await menue('Übersicht'); await l.getByText('abgelaufen am 31.01.2020').waitFor();
});
test('Schon Erfasstes erkennen: Buch, Film und Dose auf einmal, ohne Internet', async () => {
  for (const [name, code] of [['Momo', '9783522202558'], ['Shrek (DVD)', ''], ['DVD-Player', '']] as const) { await menue('Gegenstände'); await knopf('Neuer Gegenstand').click(); await l.getByLabel('Name', { exact: true }).fill(name); if (code) await l.getByLabel('Barcode').fill(code); await knopf('Speichern').click(); await weg(); }
  await knopf('2 erkennen').click(); await l.getByText('Buch, ISBN 9783522202558').waitFor(); await l.getByText('Film auf DVD: Shrek').waitFor(); await seite('erkennen'); await l.getByRole('dialog').getByRole('button', { name: 'Nein', exact: true }).click(); await knopf('2 eintragen').click(); await l.getByText('1 Buch, 1 Film eingetragen.').waitFor(); await seite('erkannt'); await knopf('Schließen').click();
  await knopf(/erkennen$/).waitFor({ state: 'detached' }); await l.getByLabel('Nur bestimmte zeigen').selectOption({ label: 'Filme (2)' }).catch(async () => l.getByLabel('Nur bestimmte zeigen').selectOption('film')); await zeile('Shrek').click(); await l.locator('.steckbrief', { hasText: 'FilmDVD' }).waitFor();
});
test('Box: Mittelgeber im Steckbrief. Übersicht: Defektes und Unvollständiges führen zur passenden Liste', async () => {
  await menue('Boxen'); await zeile('Technik & Musik').click(); await knopf('Bearbeiten').click(); await reiter('Prüftermine'); await l.getByLabel('Bezahlt von').selectOption({ label: 'Beispiel-Stiftung, 2023' }); await knopf('Speichern').click(); await weg(); await l.locator('.steckbrief', { hasText: 'MittelgeberBeispiel-Stiftung, 2023' }).waitFor();
  const drin = l.locator('.karte .zeile').first(); const name = (await drin.locator('b').first().textContent())!; await drin.click(); await l.getByRole('heading', { name }).waitFor(); await knopf('Bearbeiten').click(); await l.getByRole('dialog').getByRole('button', { name: 'defekt', exact: true }).click(); await knopf('Speichern').click(); await weg();
  await menue('Übersicht'); await l.getByText('1 Gegenstand ist defekt').waitFor(); await seite('uebersicht'); await l.getByText('1 Box ist nicht vollständig').click(); await l.locator('.chip[aria-pressed="true"]', { hasText: 'Unvollständig 1' }).waitFor(); await menue('Übersicht'); await l.getByText('1 Gegenstand ist defekt').click(); await l.locator('.chip[aria-pressed="true"]', { hasText: 'Nicht ausleihbar' }).waitFor(); await zeile(name).waitFor();
});
test('Zweckbindung endet bald', async () => {
  await menue('Auswertung'); await reiter('Mittelgeber'); await zeile('Beispiel-Stiftung').click(); await knopf('Bearbeiten').click(); const d = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10); await l.getByLabel('Zweckbindung bis').fill(d); await knopf('Speichern').click(); await weg(); await l.getByText('endet bald').waitFor(); await l.getByText('Bis dahin darf nichts davon').waitFor(); await seite('zweckbindung');
  await menue('Übersicht'); await l.getByText(/^Zweckbindung endet am/).click(); await zeile('Beispiel-Stiftung').waitFor();
});
test('Packliste: Ist alles da? Und auf Papier mit Inhalt', async () => {
  await menue('Packlisten'); await zeile('Sommerfest').click(); await l.getByText('Gerade vollständig verfügbar.').waitFor(); await seite('packliste'); const x = await gedruckt('Packliste drucken'); expect(x).toContain('Packliste: Sommerfest'); expect(x).toContain('Spielekiste Outdoor'); expect(x).toContain('in der Box'); expect(x).toContain('PAKET-0001');
  await scannen('ART-0007'); await l.locator('.steckbrief').getByText('ART-0007').waitFor(); await knopf('Bearbeiten').click(); await l.getByRole('dialog').getByRole('button', { name: 'defekt', exact: true }).click(); await knopf('Speichern').click(); await weg(); await scannen('PAKET-0001'); await l.getByText('Gerade nicht vollständig: Bei 1 Teil fehlt etwas.').waitFor(); await seite('packliste-fehlt');
});
test('Regal ohne Fächer als Bild, Umräumen rückgängig', async () => {
  await menue('Lager und Plätze'); await zeile('Regal A').click(); const bild = l.getByRole('group', { name: 'Regal A' }); await bild.getByRole('button', { name: /^Ebene 1: .*Spielekiste Outdoor/ }).click(); await seite('ebenen'); expect(await l.locator('.karte .zeile', { hasText: 'Bastelkiste' }).count()).toBe(0);
  await reiter('Umräumen'); await scannen('BOX-0001'); await scannen('PLATZ-B1'); await knopf('Nach „Regal B · Ebene 1“ räumen').click(); await gut('1 Teil liegt jetzt hier: Regal B · Ebene 1'); await seite('rueckgaengig'); await knopf('Rückgängig').click(); await gut('Zurückgenommen.'); await scannen('ART-0001'); await menue('Boxen'); await zeile('Spielekiste').click(); await l.locator('.steckbrief', { hasText: 'Regal A · Ebene 1' }).waitFor();
  await menue('Lager und Plätze'); await scannen('PLATZ-G2-1'); await gut('Scannt jetzt, was hineingehört'); await scannen('ART-0010'); await gut(/steht jetzt hier: Graffitiregal/); await seite('fach-rueckgaengig'); await knopf('Rückgängig').click(); await gut('Zurückgenommen.'); await l.getByText('Das Fach ist leer').waitFor();
});
test('Verbrauch zählen: scannen, prüfen, übernehmen', async () => {
  await menue('Inventur'); await knopf('Verbrauch zählen').click(); await zeile('Knete').waitFor(); expect(await l.locator('.zeile', { hasText: 'Pavillon' }).count()).toBe(0); await scannen('ART-0015'); await scannen('ART-0015'); await gut('Knete: 2 gezählt.'); await scannen('ART-0006'); await l.getByText('wird nicht aufgebraucht').waitFor(); await seite('verbrauch');
  await knopf('Weiter').click(); await l.getByText('2 gezählt, 12 erwartet').waitFor(); await l.getByText('10 verbraucht').waitFor(); await seite('verbrauch-pruefen'); await knopf('Zahlen übernehmen').click(); await l.getByText('1 Sorte gezählt, bei 1 ist die Anzahl angepasst').waitFor(); await seite('verbrauch-fertig'); await knopf('Schließen').click(); await l.getByRole('heading', { name: 'Neue Inventur' }).waitFor();
  await scannen('ART-0015'); await l.locator('.steckbrief', { hasText: 'Gesamt2' }).waitFor(); await knopf('Verlauf').click(); await l.getByText('12 → 2').waitFor(); await knopf('Schließen').click();
});
const tk = (name: string | RegExp) => knopf(name, t);
test('Verlauf: Meldung und Verbrauch bei der Rückgabe, filtern und in allen Einträgen suchen', async () => {
  await menue('Zugänge'); await knopf('Neuer Zugang').click(); await l.getByLabel('Neues Passwort').fill('tablet-passwort-22'); await l.getByLabel('Euer eigenes Passwort').fill(PASSWORT); await knopf('Zugang anlegen').click(); await weg();
  await t.goto(u.adresse); await t.getByLabel('Benutzername').fill('tablet'); await t.getByLabel('Passwort').fill('tablet-passwort-22'); await t.getByLabel(/Wie heißt dieses Gerät/).fill('Tablet'); await tk('Gerät anmelden').click(); await t.getByText('Was möchtest du tun?').waitFor();
  await t.keyboard.type('ART-0003\n'); await t.keyboard.type('ART-0017\n'); await tk('Weiter').click(); await t.getByLabel(/Dein Name/).fill('Kim Muster'); await tk('In 1 Woche').click(); await tk('Weiter').click(); const b = (await t.locator('.unterschrift').boundingBox())!; await t.mouse.move(b.x + 40, b.y + 40); await t.mouse.down(); await t.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await t.mouse.up(); await tk('Ausleihe abschließen').click(); await tk('Ja, vollständig').click(); await tk(/Fertig – zur Startseite/).click();
  await tk(/Etwas zurückgeben/).click(); await t.keyboard.type('ART-0003\n'); await t.getByText('Was ist dabei?').waitFor(); await tk('Frisbee: etwas melden').click(); await tk('Kaputt').click(); await t.getByLabel('Was ist kaputt?').fill('Rand ist gebrochen'); await tk('Notieren').click(); await tk('Weiter').click(); await tk('Rückgabe abschließen').click(); await t.getByText('Danke!').waitFor(); await tk(/Fertig – zur Startseite/).click();
  const id = (await u.php.db('bestand', "SELECT p.id FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang WHERE v.art = 'rueckgabe'"))[0]!.id; await u.php.db('bestand', `UPDATE positionen SET mehr = '{"verbraucht":2}' WHERE id = ${id}`); // wie bei Material, das aufgebraucht zurückkommt
  await u.php.db('bestand', "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 230) INSERT INTO vorgaenge (art, auftrag, datum, status, stand) SELECT 'ausleihe', 'fuell-' || i, '2026-06-01 12:00:00', 'abgeschlossen', 1 FROM n");
  await menue('Ausgeliehen'); await reiter('Verlauf'); await knopf('Ältere laden').waitFor(); expect(await l.locator('.zeile', { hasText: 'Kim Muster' }).count()).toBe(0); await seite('verlauf');
  await l.getByLabel('Suchen', { exact: true }).fill('Kim'); await l.getByText('Unter den neuesten Einträgen passt nichts dazu.').waitFor(); await knopf('Auch in allen älteren suchen').click(); await zeile('Kim Muster: ausgeliehen').waitFor(); await zeile('Kim Muster: zurückgegeben').waitFor(); await knopf('Auch in allen älteren suchen').waitFor({ state: 'detached' });
  await l.getByLabel('Suchen', { exact: true }).fill(''); await knopf('Mit Meldung').click(); await expect.poll(() => l.locator('.spalten .liste').first().locator('.zeile').count()).toBe(1); await zeile('Kim Muster: zurückgegeben').click(); await l.locator('.karte').getByText('Rand ist gebrochen').waitFor(); await l.locator('.karte').getByText('2 Stück aufgebraucht').waitFor(); await seite('verlauf-meldung');
  await knopf('Aufgebraucht').click(); await zeile('Kim Muster: zurückgegeben').waitFor(); await knopf('Rückgaben').click(); await zeile('Kim Muster: zurückgegeben').waitFor();
});
test('Wunsch planen, mit Notiz, drucken', async () => {
  await tk('Katalog').click(); await tk('Etwas wünschen').click(); await t.getByLabel('Dein Wunsch').fill('Mehr Comics'); await tk('Wunsch abschicken').click(); await t.getByText('beim Team angekommen').waitFor();
  await menue('Übersicht'); await l.getByText('1 offener Wunsch').click(); await zeile('Mehr Comics').getByRole('button', { name: 'Planen' }).click(); await l.getByRole('dialog').getByRole('button', { name: 'Geplant' }).click(); await l.getByLabel('Notiz').fill('kommt im März'); await seite('wunsch'); await knopf('Speichern').click(); await weg(); await gut('steht jetzt unter „Geplant“');
  await knopf('Geplant 1').click(); await zeile('Mehr Comics').getByText('Notiz: kommt im März').waitFor(); await seite('wuensche'); const x = await gedruckt('Liste drucken'); expect(x).toContain('Wünsche: geplant'); expect(x).toContain('kommt im März'); await menue('Übersicht'); await l.getByText('Was ist zu tun?').waitFor(); expect(await l.getByText('offener Wunsch').count()).toBe(0);
  expect(JSON.stringify(await u.php.db('bestand', "SELECT inhalt, geheim FROM eintraege WHERE art = 'wunsch'"))).not.toMatch(/März|Comics/);
});
