import { expect, test } from 'vitest';
import { pruefen } from '../werkzeuge/geheimnisse-suchen.js';

// Zusammengesetzt, damit die Suche nicht über ihren eigenen Test stolpert
const p = (name: string, ...t: string[]) => pruefen(name, Buffer.from(t.join(''))).length;
test('findet, was nie öffentlich werden darf', () => {
  expect(p('a.txt', '-----BEGIN ', 'PRIVATE KEY-----')).toBe(1);
  expect(p('a.yml', 'FTP_', 'PASSWORT: geheim123')).toBe(1);
  expect(p('a.json', '{"euro', 'boxen": [{"id":1}]}')).toBe(1);
  expect(p('a.md', 'jemand', '@', 'anbieter.de')).toBe(1);
  expect(p('a.txt', 'ghp', '_', 'a'.repeat(36))).toBe(1);
  expect(p('daten/bestand-1.sqlite', '')).toBe(1);
  expect(p('.env', '')).toBe(1);
});
test('lässt Harmloses durch', () => {
  expect(p('a.yml', 'FTP_', 'PASSWORT: ${{ secrets.FTP_', 'PASSWORT }}')).toBe(0);
  expect(p('a.md', 'https://verleih.example.org und Version 1.2.3')).toBe(0);
});
