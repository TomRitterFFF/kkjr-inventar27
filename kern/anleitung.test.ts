import { expect, test } from 'vitest';
import { seiten, zerlegen } from './anleitung.ts';

test('Schritt für Schritt: jeder Schritt eine Seite, Punkte zum Abhaken zusammen, Überschriften beginnen neu', () => {
  const s = seiten(zerlegen('# Aufbauen\n! Nicht bei Wind\n1. Auslegen\n2. Hochheben\nTipp: Zu zweit\n---\n# Danach\n[ ] Trocken\n[ ] Vollständig'));
  expect(s.map((x) => x.map((t) => t.art))).toEqual([['titel', 'achtung', 'schritte'], ['schritte', 'tipp'], ['titel', 'haken']]);
  expect(s[1]![0]).toMatchObject({ ab: 2, punkte: [{ text: 'Hochheben' }] }); expect(seiten(zerlegen(''))).toEqual([]); expect(seiten(zerlegen('Nur ein Satz.'))).toHaveLength(1);
});
