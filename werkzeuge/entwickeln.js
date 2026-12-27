/* App und Server auf dem eigenen Rechner starten. Braucht Node.js ab 22 und PHP ab 8.1 mit SQLite. Beenden mit Strg+C. */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { phpStarten } from './php-starten.js';

const wurzel = path.resolve(import.meta.dirname, '..');
const daten = path.join(wurzel, 'daten'); // steht in .gitignore und bleibt zwischen den Starts erhalten
mkdirSync(daten, { recursive: true });
const app = 'http://localhost:5173';
const php = await phpStarten({ port: 8080, app, daten, version: 'entwicklung' });
process.env.SERVER_ADRESSE = php.adresse;
const vite = await createServer({ root: wurzel, server: { port: 5173, strictPort: true, host: 'localhost' } });
await vite.listen();
let code = ''; try { code = readFileSync(path.join(daten, 'EINRICHTUNGSCODE.txt'), 'utf8').trim(); } catch { /* schon eingerichtet */ }
console.log(`App:    ${app}\nServer: ${php.adresse} (Änderungen in server/ gelten nach einem Neustart)\n${code ? `Einrichtungscode: ${code}` : 'Der Server ist schon eingerichtet. Von vorn: Ordner daten/ löschen.'}`);
const ende = async () => { php.ende(); await vite.close(); process.exit(0); };
process.on('SIGINT', ende); process.on('SIGTERM', ende);
