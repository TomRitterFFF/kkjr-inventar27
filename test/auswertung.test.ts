/* Paket J im echten Browser: Statistik mit Farben, Gruppen und Zeiten, Bericht, Mails mit Uhrzeit, Ansicht und Protokoll */
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Page } from 'playwright';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { verschliessen } from '../kern/schluessel.ts';
import { anmelden, auftrag, einrichten, LEITUNG, TABLET, TEAM } from '../server/test/hilfe.ts';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let l: Page; const bilder = process.env.BILDER; if (bilder) mkdirSync(bilder, { recursive: true });
const pruefen = async (name: string) => { await l.waitForTimeout(80); if (bilder) await l.screenshot({ path: path.join(bilder, `j-${name}.png`) }); expect(await l.locator('.seite, .verwaltung').evaluate(messen as any, { kiosk: false, breit: l.viewportSize()!.width > 900 }), name).toEqual([]); };
const seite = async (name: string) => { await pruefen(name); await l.setViewportSize({ width: 390, height: 844 }); await pruefen(`${name}-handy`); await l.setViewportSize({ width: 1280, height: 800 }); };
const fenster = () => l.getByRole('dialog').last(); const knopf = (name: string | RegExp) => l.getByRole('button', { name, exact: typeof name === 'string' }); const karte = (titel: string) => l.locator('.karte', { hasText: titel }).last();
const menue = (name: string) => l.locator('.menue').getByRole('button', { name, exact: true }).click(); const reiter = (name: string) => l.getByRole('tab', { name, exact: true }).click(); const weg = () => l.getByRole('dialog').waitFor({ state: 'detached' });
const drucken = async () => { await knopf('Bericht drucken').click(); await l.waitForFunction(() => document.body.classList.contains('druckt')); const t = (await l.locator('#druck').innerText())!.replace(/\s+/g, ' '); if (bilder) { await l.emulateMedia({ media: 'print' }); await l.pdf({ path: path.join(bilder, 'j-bericht.pdf'), preferCSSPageSize: true, printBackground: true }); await l.emulateMedia({ media: 'screen' }); } await l.evaluate(() => dispatchEvent(new Event('afterprint'))); return t; };
const datei = async () => { const d = l.waitForEvent('download'); await knopf('Tabelle speichern').click(); return readFileSync((await (await d).path())!, 'utf8'); };
const tag = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }); };
/** Abholtag vor Tagen, Rückgabe nach Tagen, geplant nach Tagen, wer, womit (Nummer der Übungsdaten: Anzahl) */
const AUSLEIHEN: [number, number | null, number, string, Record<number, number>][] = [
  [400, 5, 7, 'Ole – Pfadfinder', { 1: 1, 6: 1 }], [75, 4, 7, 'Max Muster – Jugendclub Nord', { 2: 2, 19: 2, 23: 1 }], [60, 9, 7, 'Lea Muster – Jugendclub Nord', { 6: 2, 7: 6, 8: 1 }], [44, 2, 3, 'Ina – Pfadfinder', { 19: 3, 23: 2, 21: 1 }],
  [30, 6, 7, 'Kim / Schülerrat Süd', { 9: 1, 12: 3, 6: 1 }], [16, 1, 2, 'Max Muster – Jugendclub Nord', { 21: 2, 26: 1, 1: 1 }], [9, null, 14, 'Noor – Mädchentreff', { 9: 1, 3: 4, 24: 2 }],
];

beforeAll(async () => {
  u = await umgebung(4416, 8820, 'kkjr', undefined, async (php) => {
    const { leitung, schloss } = await einrichten(php); await leitung.ruf('POST v1/probe?bereich=probe', { umfang: 'klein' }); const [tablet, team] = await Promise.all([anmelden(php.adresse, TABLET, 'Tablet'), anmelden(php.adresse, TEAM, 'Laptop')]);
    const db = () => new DatabaseSync(path.join(php.daten, readdirSync(php.daten).find((x) => /^bestand-probe-.*\.sqlite$/.test(x))!));
    for (const [vor, dauer, geplant, name, was] of AUSLEIHEN) {
      const nr = auftrag(); const a = await tablet.ruf('POST v1/ausleihen?bereich=probe', { auftrag: nr, positionen: Object.entries(was).map(([g, menge]) => ({ gegenstand: Number(g), menge })), geheim: await verschliessen({ name }, schloss, nr), rueckgabeGeplant: tag(geplant), ...(was[2] ? { boxen: [1] } : {}), ...(was[7] ? { packlisten: [1] } : {}) }); if (a.s !== 201) throw new Error(JSON.stringify(a.o));
      let z: number | null = null;
      if (dauer !== null) { const p = (await team.ruf('GET v1/verwaltung?bereich=probe')).o.ausleihen.find((x: any) => x.id === a.o.vorgang).positionen; const r = await tablet.ruf('POST v1/rueckgaben?bereich=probe', { auftrag: auftrag(), positionen: p.map((x: any) => (x.gegenstand >= 19 ? { position: x.id, menge: x.menge - 1, verbraucht: 1 } : { position: x.id, menge: x.menge })) }); if (r.s !== 201) throw new Error(JSON.stringify(r.o)); z = r.o.vorgang; }
      const d = db(); d.exec(`UPDATE vorgaenge SET datum = '${tag(-vor)} 15:00:00', rueckgabe_geplant = '${tag(geplant - vor)}' WHERE id = ${a.o.vorgang}; ${z ? `UPDATE vorgaenge SET datum = '${tag(dauer! - vor)} 16:00:00' WHERE id = ${z};` : ''}`); d.close();
    }
    const d = db(); d.exec(`INSERT INTO einstellungen (name, inhalt, stand) VALUES ('statistik:${tag(-60).slice(0, 7)}', '{"zeit":"x","je":{},"familien":{"blau":14,"gelb":6,"rot":5,"orange":3}}', 1)`); d.close();
    return schloss;
  });
  l = await u.geraet(); await l.addInitScript(() => { window.print = () => {}; }); await l.goto(u.adresse); await l.getByLabel('Benutzername').fill(LEITUNG.name); await l.getByLabel('Passwort').fill(LEITUNG.passwort); await l.getByLabel(/Wie heißt dieses Gerät/).fill('Laptop'); await knopf('Gerät anmelden').click(); await l.getByText('Was ist zu tun?').waitFor();
});
beforeEach(async () => { await l.setViewportSize({ width: 1280, height: 800 }); await l.reload(); await l.getByText('Was ist zu tun?').waitFor(); });
afterAll(async () => { const p = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(p).toEqual([]); });
const statistik = async () => { await menue('Auswertung'); await knopf('Alles').click(); await l.locator('.zahl', { hasText: 'Ausleihen' }).getByText('7', { exact: true }).waitFor(); };

test('Überblick, Gegenstände und Zeiten', async () => {
  await statistik(); await l.locator('.zahl', { hasText: 'pünktlich zurück, von 6' }).getByText('83 %').waitFor(); await seite('ueberblick'); expect(await datei()).toMatch(/Pünktlich zurück;83 % von 6[\s\S]*Monat;Ausleihen;Stück/);
  await knopf('Gegenstände').last().click(); await karte('Am meisten unterwegs').getByText('Bluetooth-Lautsprecher').waitFor(); expect(await karte('Am meisten unterwegs').textContent()).not.toContain('Baby Blue'); await seite('gegenstaende'); expect(await datei()).toContain('Gegenstand;Ausleihen;Stück;Ausleihtage;Tage im Schnitt;Auslastung in %');
  await knopf('Zeiten').click(); await l.getByText('Am meisten wird am').waitFor(); await seite('zeiten');
});
test('Farben: ausgeliehen, verbraucht und im Bestand', async () => {
  await statistik(); await knopf('Farben').click(); const t = l.locator('.farbtafel'); await t.getByRole('row', { name: /^Blau/ }).waitFor(); await karte('Oft zusammen ausgeliehen').getByText('2-mal zusammen').waitFor(); await seite('farben');
  await knopf('Verbraucht').click(); await t.getByRole('row', { name: /^Blau/ }).waitFor(); await knopf('Im Bestand').click(); await t.getByRole('cell', { name: '14', exact: true }).waitFor(); await pruefen('farben-bestand'); expect(await datei()).toContain('Farbe;Ausgeliehen;Verbraucht');
});
test('Gruppen: aus den Namen gelesen, im Bericht ohne Namen, außer man will es', async () => {
  await statistik(); await knopf('Gruppen und Boxen').click(); await karte('Gruppen: 4').getByText('Jugendclub Nord').waitFor(); expect(await l.locator('.inhalt, .liste').first().textContent()).not.toContain('Muster'); await knopf('30 Tage').click(); await l.getByText(/Zum ersten Mal da:.*Mädchentreff/).waitFor(); await knopf('Alles').click(); await karte('Gruppen: 4').waitFor(); await seite('gruppen');
  const ohne = await drucken(); expect(ohne).toMatch(/GruppenGruppeAusleihenStückVerschiedene NamenGruppe 13/); expect(ohne).not.toMatch(/Jugendclub|Muster/); for (const x of ['Ausleihen im Monat', 'Auslastung in %', 'Spielekiste Outdoor', 'Sommerfest', 'Beispiel-Stiftung', 'Abholtage']) expect(ohne).toContain(x);
  await knopf('Gruppen mit Namen').click(); const mit = await drucken(); expect(mit).toContain('Jugendclub Nord3'); expect(mit).not.toContain('Muster');
});
test('Startseite am Handy: eine lange Aufgabenliste bleibt in ihrem Kasten', async () => {
  await l.route('**/v1/verwaltung*', async (r) => { const a = await r.fetch(); const o = await a.json(); for (const g of o.gegenstaende.slice(0, 14)) Object.assign(g, { meldebestand: 999, verbrauch: 1 }); await r.fulfill({ response: a, json: o }); });
  try { await l.reload(); await l.getByText('Was ist zu tun?').waitFor(); await l.setViewportSize({ width: 390, height: 844 }); await pruefen('start-handy'); await l.locator('.liste .zeile').last().scrollIntoViewIfNeeded(); await pruefen('start-handy-unten'); const [k, z] = await l.evaluate(() => [document.querySelector('.karte:has(.liste)')!.getBoundingClientRect().bottom, [...document.querySelectorAll('.liste .zeile')].at(-1)!.getBoundingClientRect().bottom]); expect(k).toBeGreaterThan(z!); } finally { await l.unroute('**/v1/verwaltung*'); }
});
test('Ohne Schlüssel keine Gruppen', async () => {
  const t = await u.geraet(); const vorher = l; await t.goto(u.adresse); await t.getByLabel('Benutzername').fill(TEAM.name); await t.getByLabel('Passwort').fill(TEAM.passwort); await t.getByLabel(/Wie heißt dieses Gerät/).fill('Zweiter Laptop'); await t.getByRole('button', { name: 'Gerät anmelden' }).click(); l = t;
  try { await t.getByText('Was ist zu tun?').waitFor(); await statistik(); await knopf('Gruppen und Boxen').click(); await t.getByText('sieht nur, wer einen Zugang mit Namen hat').waitFor(); await t.getByText('Spielekiste Outdoor').first().waitFor(); } finally { l = vorher; }
});
test('Mails: Uhrzeit, neue Arten, Ansicht ohne Versand, Protokoll', async () => {
  await menue('Einstellungen'); await reiter('Benachrichtigungen'); await l.getByText('Noch keine Mail.').waitFor(); await l.getByLabel(/^An welche Adressen/).fill('team@example.org'); expect(await knopf('Jede Ausleihe').getAttribute('aria-pressed')).toBe('false'); await knopf('Jede Ausleihe').click(); await knopf('Jede Rückgabe').click(); await l.getByLabel(/^Ab wann/).selectOption({ label: '17 Uhr' }); await knopf('Speichern').click(); await l.getByText('Gespeichert. Schickt am besten').waitFor(); await seite('mails');
  await knopf('Mails ansehen').click(); await fenster().waitFor(); await fenster().getByRole('button', { name: 'Rückgabe', exact: true }).click(); await fenster().getByText('Damit ist alles zurück.').waitFor(); await fenster().getByRole('button', { name: 'Ausleihe', exact: true }).click(); await fenster().getByText('4 × Frisbee').waitFor(); await seite('mail-ausleihe'); await fenster().getByRole('button', { name: 'Wochenbericht' }).click(); await fenster().getByText('Die Woche vom').waitFor(); await seite('mail-woche'); expect(await fenster().textContent()).not.toMatch(/Noor|Mädchentreff/); await knopf('Schließen').click(); await weg();
  await knopf('Probe-Mail schicken').click(); await l.locator('.zeile', { hasText: 'Probe-Mail' }).waitFor(); await seite('protokoll'); await l.reload(); await menue('Einstellungen'); await reiter('Benachrichtigungen'); await l.locator('.zeile', { hasText: 'Probe-Mail' }).waitFor(); expect(await l.getByLabel(/^Ab wann/).inputValue()).toBe('17'); expect(await knopf('Jede Rückgabe').getAttribute('aria-pressed')).toBe('true');
});
