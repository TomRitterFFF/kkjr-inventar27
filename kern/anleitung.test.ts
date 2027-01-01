import { expect, test } from 'vitest';
import { ausBausteinen, inBausteine, kiAuftrag, kiLesen, papierfotos, seiten, themaVorschlag, VORLAGEN, zerlegen } from './anleitung.ts';

test('Schritt für Schritt: jeder Schritt eine Seite, Punkte zum Abhaken zusammen, Überschriften beginnen neu', () => {
  const s = seiten(zerlegen('# Aufbauen\n! Nicht bei Wind\n1. Auslegen\n2. Hochheben\nTipp: Zu zweit\n---\n# Danach\n[ ] Trocken\n[ ] Vollständig'));
  expect(s.map((x) => x.map((t) => t.art))).toEqual([['titel', 'achtung', 'schritte'], ['schritte', 'tipp'], ['titel', 'haken']]);
  expect(s[1]![0]).toMatchObject({ ab: 2, punkte: [{ text: 'Hochheben' }] }); expect(seiten(zerlegen(''))).toEqual([]); expect(seiten(zerlegen('Nur ein Satz.'))).toHaveLength(1);
});
test('Bausteine und zurück: derselbe Text, Schritte neu gezählt, Leeres fällt weg', () => {
  const t = '# Aufbauen\n! Nicht bei Wind\n1. Auslegen\n[Bild:ab12cd]\n2. Hochheben\nTipp: Zu zweit\n\nEin Absatz\nmit zwei Zeilen\n\n- Hammer\n---\n\n[Verkabelung]\nMikrofon → Mischpult: XLR\n[/Verkabelung]\n\n# Danach\n1. Abbauen\n[ ] Trocken';
  expect(ausBausteinen(inBausteine(t))).toBe(t);
  expect(ausBausteinen([{ art: 'schritt', text: ' Eins\nzwei ' }, { art: 'schritt', text: '' }, { art: 'titel', text: 'Neu' }, { art: 'schritt', text: 'Drei' }])).toBe('1. Eins zwei\n# Neu\n1. Drei');
  for (const v of VORLAGEN) expect(zerlegen(ausBausteinen(v.bausteine)).length, v.name).toBeGreaterThanOrEqual(v.name === 'Liste zum Abhaken' ? 0 : 3);
});
test('Aufzählung unter „Aufbauen“ sind Schritte, unter „Packliste“ nicht', () => {
  expect(zerlegen('# Packliste\n- **Gestell**: eins aus Metall, schwarz').map((t) => t.art)).toEqual(['titel', 'punkte']);
  expect(zerlegen('# Aufbauen\n- Auslegen\n- Hochheben').map((t) => t.art)).toEqual(['titel', 'schritte']); expect(zerlegen('# Aufbauen\n1. Auslegen\n- Hammer').map((t) => t.art)).toEqual(['titel', 'schritte', 'punkte']);
  expect(zerlegen('- **Aufklappen**: Zieh die Beine auseinander\n- **Spannen**: Drück die Mitte nach oben')).toMatchObject([{ art: 'schritte', ab: 1, punkte: [{}, {}] }]);
});
test('Antwort einer Schreib-KI wird zur Schreibweise der App', () => {
  expect(kiLesen('```markdown\n## **Aufbauen:**\n**Schritt 1:** Nimm das *Gestell*.\n- **Achtung:** Nicht bei Wind.\n⚠️ Zu zweit heben.\n2) Aufstellen\n💡 Tipp: Erst die Ecken.\n- [ ] Alles da?\n☐ Trocken?\n\n| a | b |\n- Mikrofon -> Mischpult (Kanal 1): XLR\n- Steckdose -> Mischpult: Strom\n```'))
    .toBe('# Aufbauen\n1. Nimm das Gestell.\n! Nicht bei Wind.\n! Zu zweit heben.\n2. Aufstellen\nTipp: Erst die Ecken.\n[ ] Alles da?\n[ ] Trocken?\n\n[Verkabelung]\nMikrofon → Mischpult (Kanal 1): XLR\nSteckdose → Mischpult: Strom\n[/Verkabelung]');
  expect(kiAuftrag({ titel: 'Beamer', dinge: ['„Beamer“'], thema: 'technik' })).toContain('Bereich: Ton, Licht & Technik'); expect(themaVorschlag('Pavillon aufbauen')).toBe('aufbau'); expect(themaVorschlag('Irgendwas')).toBeUndefined();
});
test('Fotos der Papier-Anleitung in der Reihenfolge der Seiten', () => { expect(papierfotos({ 'anleitung:1:10': 'c', 'anleitung:1:2': 'b', 'anleitung:1:0': 'a', 'anleitung:11:0': 'x' }, 1)).toEqual(['a', 'b', 'c']); });
