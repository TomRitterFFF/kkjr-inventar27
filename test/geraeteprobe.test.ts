/* Die Geräteprobe von vorn bis hinten, mit nachgebildetem Scanner, Etikettendrucker und Kamera. Das echte Gerät ersetzt das nicht */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { code128 } from '../geraet/strichcode.ts';
import { druckerNachbauen } from './drucker-nachbau.js';
import { umgebung, type Umgebung } from './umgebung.ts';

let u: Umgebung; let p: Page;
const bilder = process.env.BILDER;
const knopf = (name: string | RegExp, exact = true) => p.getByRole('button', { name, exact: typeof name === 'string' ? exact : undefined });
const seite = async (name: string) => {
  if (bilder) { mkdirSync(bilder, { recursive: true }); await p.screenshot({ path: path.join(bilder, `probe-${name}.png`) }); }
  expect(await p.locator('.seite').evaluate(messen as any, { kiosk: true, breit: p.viewportSize()!.width > 900 }), name).toEqual([]);
};
const scannen = (code: string) => p.evaluate((c) => { for (const key of [...c, 'Enter']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); }, code);
const probe = () => p.evaluate(() => JSON.parse(localStorage.getItem('geraeteprobe') ?? '{}'));
const klappt = () => knopf('Ja, klappt').click();

beforeAll(async () => { u = await umgebung(4394, 8796); p = await u.geraet(); await p.addInitScript(druckerNachbauen as any); });
afterAll(async () => { const f = [...(u?.probleme ?? []), ...(u?.php.probleme() ?? [])]; await u?.ende(); expect(f).toEqual([]); });

test('App lässt sich auf den Startbildschirm legen', async () => {
  await p.goto(`${u.adresse}/#/geraeteprobe`);
  const m = await p.evaluate(async () => { const l = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href; const x = await (await fetch(l)).json(); return { ...x, da: await Promise.all(x.icons.map(async (i: any) => (await fetch(new URL(i.src, l))).ok)) }; });
  expect(m).toMatchObject({ name: 'KKJR Inventar', display: 'fullscreen', da: [true, true] });
  await p.getByText('Geöffnet als', { exact: true }).waitFor();
  await seite('1-tablet');
  await p.setViewportSize({ width: 1280, height: 648 }); // so viel bleibt am Tablet mit der Adresszeile von Chrome
  const ja = knopf('Ja, klappt'); await ja.scrollIntoViewIfNeeded();
  const [k, f] = [(await ja.boundingBox())!, (await p.locator('.fuss').boundingBox())!];
  expect(k.y + k.height).toBeLessThanOrEqual(f.y);
  if (bilder) await p.screenshot({ path: path.join(bilder, 'probe-1-klein.png') });
  await ja.click(); await p.setViewportSize({ width: 1280, height: 800 });
});
test('Scanner, auch mit englischer Einstellung', async () => {
  expect(await knopf('Ja, klappt').isDisabled()).toBe(true);
  await scannen('BOX-0001');
  await p.getByText('BOX-0001').waitFor();
  await scannen('BOXß0002');
  await p.getByText('BOX-0002').waitFor();
  await p.getByText('auf Englisch eingestellt').waitFor();
  await seite('2-scanner'); await klappt();
});
test('Bildschirmtastatur: Tippen im Feld ist kein Scan', async () => {
  await p.getByLabel('Testfeld').click(); await p.keyboard.type('Hallo');
  expect(await p.getByLabel('Testfeld').inputValue()).toBe('Hallo');
  await seite('3-tastatur'); await knopf('Nein').click();
  expect((await probe()).teile.tastatur).toBe('schlecht');
});
test('Etikett drucken: Auf dem Papier steht der richtige Code', async () => {
  await knopf('Nächste Prüfung').click();
  await p.evaluate(() => { (window as any).keinDrucker = true; });
  await knopf('Drucker verbinden').click();
  await p.getByText('Es wurde kein Drucker gewählt').waitFor();
  await p.evaluate(() => { (window as any).keinDrucker = false; });
  await knopf('Drucker verbinden').click();
  await knopf('Etikett drucken').click();
  await p.waitForFunction(() => (window as any).drucker.fertig === 1);
  await knopf('Etikett drucken').waitFor();
  const d = await p.evaluate(() => (window as any).drucker) as { breite: number; hoehe: number; zeilen: number[][] };
  expect([d.breite, d.hoehe]).toEqual([384, 240]);
  const z = d.zeilen[120]!.join('').replace(/^0+|0+$/g, '');
  const laeufe = (z.match(/0+|1+/g) ?? []).map((x) => x.length);
  const punkt = Math.min(...laeufe);
  expect(punkt).toBeGreaterThanOrEqual(2); // feiner kann der Scanner es nicht sicher lesen
  expect(laeufe.map((x) => x / punkt)).toEqual(code128('TEST-YZ-0123'));
  if (bilder) writeFileSync(path.join(bilder, 'etikett.pbm'), `P1\n${d.breite} ${d.hoehe}\n${Array.from({ length: d.hoehe }, (_, i) => (d.zeilen[i] ?? Array(d.breite).fill(0)).join(' ')).join('\n')}\n`);
  await scannen('TESTßZYß0123');
  await p.getByText('Der Scanner liest das Etikett richtig.').waitFor();
  await seite('4-etiketten'); await klappt();
});
test('Papier: nur das Testblatt wird gedruckt', async () => {
  await p.evaluate(() => { (window as any).print = () => { (window as any).gedruckt = true; }; });
  await knopf('Testblatt drucken').click();
  expect(await p.evaluate(() => (window as any).gedruckt)).toBe(true);
  await p.emulateMedia({ media: 'print' });
  expect(await p.getByText('Umlaute: ä ö ü').isVisible()).toBe(true);
  expect(await knopf('Von vorn beginnen').isVisible()).toBe(false);
  const pdf = await p.pdf({ format: 'A4' });
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  if (bilder) writeFileSync(path.join(bilder, 'testblatt.pdf'), pdf);
  await p.emulateMedia({ media: 'screen' });
  await seite('5-papier'); await klappt();
});
test('Kamera', async () => {
  await knopf('Kamera öffnen').click();
  await knopf('Foto machen').waitFor();
  await p.waitForFunction(() => (document.querySelector('video')?.videoWidth ?? 0) > 0);
  await knopf('Foto machen').click();
  await p.getByAltText('Dein Testfoto').waitFor();
  await seite('6-kamera'); await klappt();
});
test('Neustart: danach geht es an derselben Stelle weiter', async () => {
  await knopf('Neustart ausprobieren').click();
  await seite('7-neustart');
  await knopf(/^Scanner/).click(); await knopf(/^Neustart/).click();
  await p.getByText('Jetzt neu starten').waitFor(); // nur umgeschaut, kein Neustart
  await p.waitForTimeout(500);
  await p.evaluate(() => localStorage.clear()); // so sieht es aus, wenn das Tablet neu startet, bevor Chrome alles geschrieben hat
  await p.goto('about:blank'); await p.goto(u.adresse);
  await p.getByText('Willkommen zurück').waitFor();
  await seite('8-wieder-da');
  await knopf('Ich habe sie angetippt').click();
  expect(await probe()).toMatchObject({ neustart: 'getippt', teile: { neustart: 'gut' } });
});
test('Dauerlauf: Lebenszeichen, Ausfall, Ende der Woche', async () => {
  await knopf('Dauerlauf starten').click();
  await p.waitForFunction(() => JSON.parse(localStorage.geraeteprobe).lauf?.proben === 1);
  expect((await probe()).lauf).toMatchObject({ fehler: 0, ausfaelle: [], programmfehler: 0 });
  await seite('9-dauerlauf');
  await p.evaluate(() => { const x = JSON.parse(localStorage.geraeteprobe); x.lauf.seit -= 3 * 86400000; x.lauf.letzter -= 3600000; localStorage.geraeteprobe = JSON.stringify(x); });
  await p.goto('about:blank'); await p.goto(u.adresse);
  await p.getByText('Was ist passiert?').waitFor();
  await seite('10-ausfall');
  await knopf(/Das Tablet ging von selbst aus/).click();
  await p.getByText('Schon 1-mal von selbst ausgegangen').waitFor();
  await p.getByText('3 von 7 Tagen').first().waitFor();
  await p.evaluate(() => { const x = JSON.parse(localStorage.geraeteprobe); x.lauf.seit -= 5 * 86400000; x.lauf.ausfaelle = []; localStorage.geraeteprobe = JSON.stringify(x); });
  await p.goto('about:blank'); await p.goto(u.adresse);
  await knopf(/Das waren wir/).click();
  await p.getByText('Die Woche ist geschafft').waitFor();
  await seite('11-geschafft');
});
test('am Handy bedienbar, verwerfen fragt nach', async () => {
  await p.setViewportSize({ width: 390, height: 844 }); await seite('handy');
  await p.setViewportSize({ width: 1280, height: 800 });
  await knopf('Von vorn beginnen').click(); await seite('12-verwerfen');
  await knopf('Probe verwerfen').click();
  expect(await probe()).toMatchObject({ teile: {} });
});
