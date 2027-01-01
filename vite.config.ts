import { defineConfig } from 'vitest/config';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { THEMEN } from './bausteine/themenliste.ts';

process.env.TZ = 'Europe/Berlin'; // wie Server und Tablet. Sonst rechnen die Tests kurz nach Mitternacht mit dem falschen Tag
const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version as string;
// Angaben der Installation kommen beim Bauen von außen (GitHub → Settings → Variables), nie aus dem Programm
const server = process.env.SERVER_ADRESSE ?? '';
if (server && !/^https:\/\/[a-z0-9.-]+$|^http:\/\/localhost:\d+$/.test(server)) throw new Error(`SERVER_ADRESSE stimmt nicht: „${server}“ (mit https://, ohne Schrägstrich am Ende)`);
/** Buch- und Filmsuche in der Verwaltung. Dorthin geht nur eine ISBN oder ein Filmtitel, und nur auf Knopfdruck (kern/medien.ts) */
const NACHSCHLAGEN = 'https://services.dnb.de https://openlibrary.org https://covers.openlibrary.org https://archive.org https://*.archive.org https://www.googleapis.com https://query.wikidata.org https://de.wikipedia.org';
/** Öffentlicher Schlüssel, mit dem Namen von unterwegs verschlüsselt werden. Er steht fest in der App, damit ihn niemand auf dem Webspace austauschen kann. Ohne ihn geht nur Ansehen */
const schloss = (process.env.SCHLOSS ?? '').trim();
if (schloss && !/^[A-Za-z0-9+/]{87}=$/.test(schloss)) throw new Error('SCHLOSS stimmt nicht. Den richtigen Wert zeigt die App unter „Von unterwegs“.');
/** Erst „echt“ führt die 1.0 ein (docs/einfuehrung.md). Fehlt die Angabe, bleibt es beim Üben */
const bereich = process.env.BEREICH || 'probe';
if (!['echt', 'probe'].includes(bereich)) throw new Error(`BEREICH stimmt nicht: „${bereich}“ (echt oder probe)`);
const thema = process.env.THEMA || 'neutral';
/** Steht direkt in der Seite. Erlaubt ist genau dieser Text, sonst kein Programm in der Seite */
const waechter = readFileSync(new URL('./start/waechter.js', import.meta.url), 'utf8');

/*
 * „http:“ in connect-src braucht nur das Licht am Regal (geraet/regallicht.ts): WLED-Geräte im WLAN können kein https, und Adressbereiche lassen sich
 * hier nicht angeben. Ins Internet führt das nicht: Aus einer https-Seite sperrt der Browser http überall, außer zu Adressen im eigenen WLAN, und dort erst nach Erlaubnis.
 */
export default defineConfig({
  base: './', // läuft unter jeder Adresse, auch in einem Unterordner
  publicDir: 'oeffentlich',
  define: { __VERSION__: JSON.stringify(version), __SERVER__: JSON.stringify(server), __THEMA__: JSON.stringify(thema), __SCHLOSS__: JSON.stringify(schloss), __BEREICH__: JSON.stringify(bereich) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  optimizeDeps: { noDiscovery: true, include: ['@mmote/niimbluelib', 'qrcode-generator', 'preact', 'preact/hooks', 'preact/jsx-runtime', 'preact/jsx-dev-runtime'] },
  build: { outDir: 'ausgabe', target: 'es2022', sourcemap: false, assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  plugins: [{
    // GitHub Pages kann keine eigenen Kopfzeilen senden, deshalb stehen die Sicherheitsregeln in der Seite. Nur beim Bauen, nicht beim Entwickeln
    name: 'sicherheitsregeln', apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: [
      "default-src 'none'", `script-src 'self' 'sha256-${createHash('sha256').update(waechter).digest('base64')}'`, "style-src 'self'", `img-src 'self' data: blob: ${server}`.trim(), `connect-src 'self' ${NACHSCHLAGEN} http: ${server}`.trim(), "manifest-src 'self'", "worker-src 'self' blob:", "base-uri 'none'", "form-action 'none'",
    ].join('; ') } }, { tag: 'script', injectTo: 'head-prepend', children: waechter }, { tag: 'link', attrs: { rel: 'manifest', href: './app.webmanifest' } }],
    // Damit Chrome die App auf den Startbildschirm legen und ohne Adresszeile öffnen kann
    generateBundle() {
      const t = THEMEN[thema] ?? THEMEN.neutral!;
      this.emitFile({ type: 'asset', fileName: 'app.webmanifest', source: JSON.stringify({ id: './', name: t.app, short_name: t.zusatz, lang: 'de', start_url: './', scope: './', display: 'fullscreen', orientation: 'any', background_color: '#eef2f7', theme_color: '#131200',
        icons: [192, 512].map((n) => ({ src: `./icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })) }) });
    },
    // Welche Dateien die App ohne Internet braucht, steht erst nach dem Bauen fest
    writeBundle({ dir }) {
      const alle = readdirSync(dir!, { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && d.name !== 'sw.js').map((d) => path.relative(dir!, path.join(d.parentPath, d.name)).split(path.sep).join('/')).sort();
      const summe = createHash('sha256'); for (const d of alle) summe.update(d).update(readFileSync(path.join(dir!, d)));
      writeFileSync(path.join(dir!, 'sw.js'), readFileSync(new URL('./start/sw.js', import.meta.url), 'utf8').replace('__FASSUNG__', summe.digest('hex').slice(0, 12)).replace("['__DATEIEN__']", JSON.stringify(alle.map((d) => (d === 'index.html' ? './' : `./${d}`)))));
    },
  }],
  test: {
    projects: [
      { extends: true, test: { name: 'kern', include: ['kern/**/*.test.ts', 'abgleich/**/*.test.ts', 'geraet/**/*.test.ts', 'importieren/**/*.test.ts'] } },
      { extends: true, test: { name: 'server', include: ['server/test/**/*.test.ts'], testTimeout: 30000, hookTimeout: 30000 } },
      { extends: true, test: { name: 'ablauf', include: ['test/**/*.test.ts'], testTimeout: 90000, hookTimeout: 60000 } },
    ],
  },
});
