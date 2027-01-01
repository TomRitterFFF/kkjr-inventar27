/* Startet die fertig gebaute App und einen echten Server, dazu Browser mit getrenntem Speicher (= eigene Geräte) */
import { createReadStream, existsSync, mkdtempSync, statSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright';
import { build } from 'vite';
import { phpStarten } from '../werkzeuge/php-starten.js';
import { APP } from '../server/test/hilfe.ts';

const ARTEN: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
/**
 * Ein Code mit Enter am Ende kommt wie vom echten Scanner am Stück. Playwright wartet sonst nach jedem Zeichen auf die Seite:
 * Hakt sie kurz, entsteht eine Pause, die kein Scanner macht, und der Code zerfällt.
 */
function amStueck(p: Page): void {
  const tippen = p.keyboard.type.bind(p.keyboard); let leitung: ReturnType<ReturnType<Page['context']>['newCDPSession']> | undefined;
  p.keyboard.type = async (text, wie) => {
    if (!/^.{3,}\n$/.test(text)) return tippen(text, wie);
    const c = await (leitung ??= p.context().newCDPSession(p)); const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' };
    await Promise.all([...[...text.slice(0, -1)].map((x) => ({ key: x, text: x })), enter].flatMap((t) => [c.send('Input.dispatchKeyEvent', { type: 'keyDown', ...t }), c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: t.key })]));
  };
}
export async function umgebung(portApp: number, portServer: number, thema = 'kkjr', film?: string, vorher?: (php: Awaited<ReturnType<typeof phpStarten>>) => Promise<string>) {
  const adresse = `http://localhost:${portApp}`;
  const php = await phpStarten({ port: portServer, app: vorher ? [adresse, APP] : adresse, version: 'test' });
  process.env.SCHLOSS = vorher ? await vorher(php) : ''; // richtet den Server ein und liefert den öffentlichen Schlüssel, der in die App kommt
  const aus = mkdtempSync(path.join(os.tmpdir(), 'verleih-app-'));
  process.env.SERVER_ADRESSE = `http://localhost:${portServer}`;
  process.env.THEMA = thema;
  process.env.NODE_ENV = 'production'; // Vitest setzt „test“, dann fehlte der Start ohne Internet
  await build({ root: path.resolve(import.meta.dirname, '..'), logLevel: 'error', mode: 'production', build: { outDir: aus, emptyOutDir: true } });
  const app = http.createServer((q, r) => {
    const p = path.join(aus, path.normalize(new URL(q.url!, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!p.startsWith(aus) || !existsSync(p) || !statSync(p).isFile()) return void r.writeHead(404).end();
    r.writeHead(200, { 'Content-Type': ARTEN[path.extname(p)] ?? 'application/octet-stream' });
    createReadStream(p).pipe(r);
  });
  await new Promise<void>((ok) => { app.listen(portApp, 'localhost', ok); });
  const browser: Browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(film ? [`--use-file-for-fake-video-capture=${film}`] : [])] }); // nachgebildete Kamera
  const probleme: string[] = [];
  const geraet = async (breite = 1280, hoehe = 800, mehr: BrowserContextOptions = {}): Promise<Page> => {
    const k = await browser.newContext({ viewport: { width: breite, height: hoehe }, deviceScaleFactor: process.env.BILDER ? 2 : 1, reducedMotion: 'reduce', locale: 'de-DE', timezoneId: 'Europe/Berlin', ...mehr });
    const p = await k.newPage();
    p.setDefaultTimeout(8000); amStueck(p);
    p.on('pageerror', (e) => probleme.push(`Programmfehler: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error' && !/status of (4\d\d|503)|ERR_(INTERNET_DISCONNECTED|FAILED)/.test(m.text())) probleme.push(`Konsole: ${m.text()}`); });
    return p;
  };
  return { adresse, php, geraet, probleme, ende: async () => { await browser.close(); app.close(); php.ende(); } };
}
export type Umgebung = Awaited<ReturnType<typeof umgebung>>;
