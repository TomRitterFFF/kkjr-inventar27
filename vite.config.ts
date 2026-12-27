import { defineConfig } from 'vitest/config';
import { readFileSync } from 'node:fs';

const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version as string;
// Angaben der Installation kommen beim Bauen von außen (GitHub → Settings → Variables), nie aus dem Programm
const server = process.env.SERVER_ADRESSE ?? '';
if (server && !/^https:\/\/[a-z0-9.-]+$|^http:\/\/localhost:\d+$/.test(server)) throw new Error(`SERVER_ADRESSE stimmt nicht: „${server}“ (mit https://, ohne Schrägstrich am Ende)`);
const thema = process.env.THEMA || 'neutral';

export default defineConfig({
  base: './', // läuft unter jeder Adresse, auch in einem Unterordner
  publicDir: 'oeffentlich',
  define: { __VERSION__: JSON.stringify(version), __SERVER__: JSON.stringify(server), __THEMA__: JSON.stringify(thema) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  optimizeDeps: { noDiscovery: true, include: ['preact', 'preact/hooks', 'preact/jsx-runtime', 'preact/jsx-dev-runtime'] },
  build: { outDir: 'ausgabe', target: 'es2022', sourcemap: false, assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  plugins: [{
    // GitHub Pages kann keine eigenen Kopfzeilen senden, deshalb stehen die Sicherheitsregeln in der Seite. Nur beim Bauen, nicht beim Entwickeln
    name: 'sicherheitsregeln', apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: [
      "default-src 'none'", "script-src 'self'", "style-src 'self'", `img-src 'self' data: blob: ${server}`.trim(), `connect-src 'self' ${server}`.trim(), "manifest-src 'self'", "base-uri 'none'", "form-action 'none'",
    ].join('; ') } }],
  }],
  test: {
    projects: [
      { extends: true, test: { name: 'kern', include: ['kern/**/*.test.ts'] } },
      { extends: true, test: { name: 'server', include: ['server/test/**/*.test.ts'], testTimeout: 30000, hookTimeout: 30000 } },
      { extends: true, test: { name: 'ablauf', include: ['test/**/*.test.ts'], testTimeout: 90000, hookTimeout: 60000 } },
    ],
  },
});
