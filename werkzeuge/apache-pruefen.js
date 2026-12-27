/*
 * Prüft den gepackten Server in einem echten Apache, wie auf dem Webspace: Sind Daten und Programm von außen gesperrt? Kommt die Anmeldung an?
 * Danach auf Wunsch der Lasttest:  node werkzeuge/apache-pruefen.js [--last Sekunden] [--plaetze Anzahl gleichzeitiger Anfragen]
 * Braucht Linux mit apache2 und dem PHP-Modul (libapache2-mod-php).
 */
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serverBauen } from './server-bauen.js';

const wert = (n, sonst) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : sonst; };
const last = wert('--last', ''); const plaetze = wert('--plaetze', '8');
const module = '/usr/lib/apache2/modules';
const php = existsSync(module) && readdirSync(module).find((x) => /^libphp.*\.so$/.test(x));
if (!php) { console.error('Apache mit PHP-Modul fehlt (apt-get install apache2 libapache2-mod-php).'); process.exit(2); }
const port = 8795; const adresse = `http://localhost:${port}`;
const o = mkdtempSync(path.join(os.tmpdir(), 'verleih-apache-')); const seite = path.join(o, 'seite'); const web = path.join(seite, 'verleih-server'); // im Ordner der Internetseite, wie bei Hetzner
chmodSync(o, 0o755);
mkdirSync(seite);
// Wie WordPress: Alles Unbekannte geht an die Internetseite
writeFileSync(path.join(seite, '.htaccess'), 'RewriteEngine On\nRewriteBase /\nRewriteRule ^index\\.php$ - [L]\nRewriteCond %{REQUEST_FILENAME} !-f\nRewriteCond %{REQUEST_FILENAME} !-d\nRewriteRule . /index.php [L]\n');
writeFileSync(path.join(seite, 'index.php'), '<?php echo "Internetseite";');
serverBauen(web, 'localhost', ['http://localhost:5173'], 'test');
if (process.getuid?.() === 0) spawnSync('chown', ['-R', 'www-data:www-data', o]);
writeFileSync(path.join(o, 'apache.conf'), `ServerRoot ${o}
ServerName localhost
Listen 127.0.0.1:${port}
Listen 127.0.0.1:${port + 1}
PidFile ${o}/pid
ErrorLog ${o}/fehler.log
${process.getuid?.() === 0 ? 'User www-data\nGroup www-data' : ''}
${['mpm_prefork', 'authz_core', 'dir', 'mime', 'rewrite', 'env', 'headers'].map((m) => `LoadModule ${m}_module ${module}/mod_${m}.so`).join('\n')}
LoadModule php_module ${module}/${php}
StartServers 2
MaxRequestWorkers ${plaetze}
KeepAlive Off
TypesConfig /etc/mime.types
DocumentRoot ${web}
DirectoryIndex index.php
<VirtualHost 127.0.0.1:${port + 1}>
  DocumentRoot ${seite}
</VirtualHost>
<Directory ${seite}>
  AllowOverride All
  Require all granted
  <FilesMatch "\\.php$">
    SetHandler application/x-httpd-php
  </FilesMatch>
</Directory>
`);
const apache = spawn('/usr/sbin/apache2', ['-f', path.join(o, 'apache.conf'), '-DFOREGROUND'], { stdio: 'inherit', detached: true }); // eigene Gruppe: Apache beendet beim Aufhören alles in seiner Gruppe
let schlecht = 0;
const pruef = (gut, was) => { console.log(`${gut ? 'OK    ' : 'FEHLER'} ${was}`); if (!gut) schlecht++; };
const X = { 'X-Forwarded-Proto': 'https' };
try {
  let r;
  for (let i = 0; i < 60 && !r?.ok; i++) { await new Promise((x) => setTimeout(x, 100)); r = await fetch(`${adresse}/v1`, { headers: X }).catch(() => null); }
  pruef(r?.ok, 'Server antwortet');
  const { salz } = await r.json();
  const ohne = await fetch(`${adresse}/v1`, { redirect: 'manual' });
  pruef(ohne.status === 301 && ohne.headers.get('location')?.startsWith('https://'), 'ohne https wird umgeleitet');
  const dateien = readdirSync(path.join(web, 'daten'));
  pruef(dateien.some((d) => d.startsWith('zugang-')) && dateien.includes('EINRICHTUNGSCODE.txt'), 'Daten sind angelegt');
  for (const d of [...dateien.map((x) => `daten/${x}`), 'daten/', 'daten', 'programm/test/Zugang.php', 'programm/test/einstellungen.php', 'programm/', 'aktuell.txt', '.htaccess', 'daten/../daten/EINRICHTUNGSCODE.txt', 'daten%2FEINRICHTUNGSCODE.txt', 'index.php/daten/EINRICHTUNGSCODE.txt']) {
    const a = await fetch(`${adresse}/${d}`, { headers: X }); const t = await a.text();
    pruef([400, 403, 404, 503].includes(a.status) && !/SQLite|<\?php|^[0-9A-F]{4}-/.test(t), `von außen gesperrt: ${d.replace(/[a-f0-9]{24}/, '…')} (${a.status})`);
  }
  // Derselbe Ordner über die Adresse der Internetseite
  const umweg = `http://127.0.0.1:${port + 1}`;
  pruef((await (await fetch(`${umweg}/`)).text()) === 'Internetseite', 'die Internetseite daneben läuft weiter');
  for (const p of ['', 'v1', 'index.php', 'aktuell.txt', 'programm/test/einstellungen.php', ...dateien.map((x) => `daten/${x}`)]) {
    const a = await fetch(`${umweg}/verleih-server/${p}`, { headers: X }); const t = await a.text();
    pruef([400, 403, 404].includes(a.status) && !/SQLite|<\?php|^[0-9A-F]{4}-|"dienst"/.test(t), `über die Internetseite gesperrt: ${p.replace(/[a-f0-9]{24}/, '…') || '/'} (${a.status})`);
  }
  // Einrichten und mit der Anmeldung etwas lesen: Manche Webserver reichen die Kopfzeile nicht an PHP weiter
  const S = await import('../kern/schluessel.ts'); const { readFileSync } = await import('node:fs');
  const passwort = 'last-passwort-fuer-test'; const [a, paar] = await Promise.all([S.ausPasswort('leitung', passwort, salz), S.paarNeu()]);
  const tresor = await S.tresorPacken(paar.privat, paar.schloss, a.tresorSchluessel);
  const post = (p, d, k = {}) => fetch(`${adresse}/v1/${p}`, { method: 'POST', headers: { ...X, ...k }, body: JSON.stringify(d) });
  pruef((await post('einrichten', { code: readFileSync(path.join(web, 'daten/EINRICHTUNGSCODE.txt'), 'utf8'), name: 'leitung', beweis: a.beweis, schloss: paar.schloss, tresor, notTresor: tresor })).status === 201, 'einrichten');
  const { zugang } = await (await post('anmelden', { name: 'leitung', beweis: a.beweis, geraet: 'Prüfung', version: 'test' })).json();
  pruef((await fetch(`${adresse}/v1/bestand`, { headers: { ...X, Authorization: `Bearer ${zugang}` } })).status === 200, 'Anmeldung kommt an');
  const frei = await fetch(`${adresse}/v1/bestand`, { method: 'OPTIONS', headers: { ...X, Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'GET' } });
  pruef(frei.status === 204 && frei.headers.get('access-control-allow-origin') === 'http://localhost:5173', 'Browser der App dürfen fragen');
  if (last && !schlecht) {
    console.log(`\nLasttest mit höchstens ${plaetze} gleichzeitigen Anfragen …`);
    const l = spawn(process.execPath, ['--import', 'data:text/javascript,const f=globalThis.fetch;globalThis.fetch=(u,o={})=>f(u,{...o,headers:{...o.headers,"X-Forwarded-Proto":"https"}})', '--experimental-strip-types', '--no-warnings', path.join(import.meta.dirname, 'lasttest.js'), adresse, last], { env: { ...process.env, LASTTEST_NAME: 'leitung', LASTTEST_PASSWORT: passwort }, stdio: 'inherit' });
    if (await new Promise((ok) => { l.on('exit', ok); })) schlecht++;
  }
  const log = readFileSync(path.join(o, 'fehler.log'), 'utf8').split('\n').filter((z) => /PHP|Verleih:/.test(z) && !/configured -- resuming/.test(z));
  pruef(!log.length, `keine Fehler im Protokoll${log.length ? `:\n${log.slice(0, 5).join('\n')}` : ''}`);
} finally { apache.kill('SIGTERM'); await new Promise((x) => { apache.on('exit', x); }); rmSync(o, { recursive: true, force: true }); }
process.exit(schlecht ? 1 : 0);
