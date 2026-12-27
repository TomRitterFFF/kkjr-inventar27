import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';

test('Umbau der Datenbank und Sicherung', () => {
  const o = mkdtempSync(path.join(os.tmpdir(), 'verleih-umbau-'));
  try {
    const aus = execFileSync(process.env.PHP || 'php', [path.join(import.meta.dirname, 'umbau.php'), o]).toString();
    expect(aus).not.toContain('FEHLER');
    expect(aus.match(/^OK/gm)).toHaveLength(10);
  } finally { rmSync(o, { recursive: true, force: true }); }
});
