/* Startet den gepackten Server mit dem in PHP eingebauten Webserver, für Entwicklung und Tests. */
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serverBauen } from './server-bauen.js';

/** @param {{ port: number, app: string | string[], daten?: string, arbeiter?: number, version?: string, mails?: string, frisch?: boolean }} angaben   mails: Datei, in der verschickte Mails landen statt im Netz. frisch: ohne Zwischenspeicher für Programme, für Tests, die ihre Server-Kopie mitten im Lauf ändern */
export async function phpStarten({ port, app, daten, arbeiter = 6, version, mails = '/dev/null', frisch = false }) {
  const ordner = mkdtempSync(path.join(os.tmpdir(), 'verleih-server-'));
  serverBauen(ordner, 'localhost', [app].flat(), version);
  // Nur dieser Starter lässt den Test den Anschluss vorgeben, sonst wäre die Bremse nicht prüfbar
  const starter = path.join(ordner, 'starter.php');
  writeFileSync(starter, "<?php if (isset($_SERVER['HTTP_X_TEST_ANSCHLUSS'])) $_SERVER['REMOTE_ADDR'] = $_SERVER['HTTP_X_TEST_ANSCHLUSS']; require __DIR__ . '/index.php';");
  const kind = spawn(process.env.PHP || 'php', ['-d', `sendmail_path=cat >> ${mails}`, ...(frisch ? ['-d', 'opcache.enable=0'] : []), '-S', `localhost:${port}`, '-t', ordner, starter], { env: { ...process.env, VERLEIH_ORDNER: daten ?? path.join(ordner, 'daten'), PHP_CLI_SERVER_WORKERS: String(arbeiter) }, stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  let protokoll = '';
  kind.stderr.on('data', (d) => { protokoll = (protokoll + d).slice(-20000); });
  const adresse = `http://localhost:${port}`;
  let da = false;
  for (let i = 0; i < 80 && !da; i++) { await new Promise((r) => setTimeout(r, 50)); da = await fetch(`${adresse}/v1`).then((r) => r.ok, () => false); }
  if (!da) { try { process.kill(-kind.pid, 'SIGTERM'); } catch { /* schon weg */ } } // sonst belegt er beim nächsten Lauf den Anschluss
  if (!da) throw new Error(`PHP startet nicht:\n${protokoll}`);
  return {
    adresse, ordner, daten: daten ?? path.join(ordner, 'daten'),
    /** Nur für Tests: direkt in die Datenbank sehen oder die Zeit vorstellen. art: Anfang des Dateinamens */
    db: async (art, sql) => {
      const { DatabaseSync } = await import('node:sqlite'); const o = daten ?? path.join(ordner, 'daten');
      const db = new DatabaseSync(path.join(o, readdirSync(o).find((d) => d.startsWith(`${art}-`) && d.endsWith('.sqlite')))); db.exec('PRAGMA busy_timeout = 5000');
      try { return db.prepare(sql).all().map((z) => ({ ...z })); } finally { db.close(); }
    },
    probleme: () => protokoll.split('\n').filter((z) => /Verleih:|PHP (Warning|Fatal|Notice|Deprecated)/.test(z)),
    ende: () => { try { process.kill(-kind.pid, 'SIGTERM'); } catch { /* schon weg */ } rmSync(ordner, { recursive: true, force: true }); },
  };
}
