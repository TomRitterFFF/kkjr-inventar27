/* App und Server dieses Standes für das nachgebildete Android-Tablet. Ein frischer Server mit erfundenen Daten, nichts davon ist echt */
import { spawnSync } from 'node:child_process';
import { einrichten } from '../server/test/hilfe.ts';
import { phpStarten } from './php-starten.js';

const APP = 'http://localhost:5173'; const PORT = 8787;
const env = { ...process.env, SERVER_ADRESSE: `http://localhost:${PORT}`, THEMA: 'kkjr' };
const { status } = spawnSync('npx', ['vite', 'build', '--logLevel', 'error'], { stdio: 'inherit', env });
if (status) process.exit(1);
const php = await phpStarten({ port: PORT, app: APP, version: 'android' });
await einrichten(php);
const { preview } = await import('vite');
await preview({ preview: { port: 5173, strictPort: true, host: 'localhost' }, logLevel: 'error' });
console.log('bereit');
