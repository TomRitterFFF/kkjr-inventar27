/* Jedes Muster in beiden Themen, am Tablet und am Handy, gegen die Gestaltungsregeln */
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { messen } from '../bausteine/messen.js';
import { umgebung, type Umgebung } from './umgebung.ts';

const MUSTER = ['start', 'waehlen', 'angeben', 'pruefen', 'abhaken', 'holen', 'katalog', 'farben', 'kurz', 'kalenderblatt', 'fertig', 'handgriff', 'verwaltung', 'mehrere', 'datei', 'auswertung', 'uebersicht', 'formular', 'bausteine', 'pin', 'hilfe', 'wegweiser', 'regal', 'ruhe', 'uebung', 'rueckfrage', 'kamera', 'leer', ''];
const VERWALTUNG = ['verwaltung', 'mehrere', 'datei', 'auswertung', 'uebersicht', 'formular', 'bausteine', 'kamera', 'leer', ''];
let u: Umgebung;
beforeAll(async () => { u = await umgebung(4392, 8794, 'neutral'); });
afterAll(async () => { await u?.ende(); });

for (const [art, b, h] of [['tablet', 1280, 800], ['handy', 390, 844]] as const) test(`Muster ${art}`, async () => {
  const p = await u.geraet(b, h);
  await p.goto(`${u.adresse}/#/baukasten`);
  const fehler: string[] = [];
  for (const thema of ['kkjr', 'neutral']) for (const m of MUSTER) {
    await p.evaluate(([t, x]) => { location.hash = `#/baukasten/${x}`; document.documentElement.dataset.thema = t; }, [thema, m]);
    await p.waitForTimeout(60);
    if (process.env.BILDER) { mkdirSync(process.env.BILDER, { recursive: true }); await p.screenshot({ path: path.join(process.env.BILDER, `muster-${art}-${thema}-${m || 'liste'}.png`) }); }
    const f = (await p.locator(".seite, .verwaltung").evaluate(messen as any, { kiosk: !VERWALTUNG.includes(m), breit: art === 'tablet' })) as string[];
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) f.push('Seite lässt sich seitlich schieben');
    fehler.push(...f.map((x: string) => `${thema} ${m || 'liste'}: ${x}`));
  }
  expect(fehler).toEqual([]);
  expect(u.probleme).toEqual([]);
});
