import { describe, expect, test } from 'vitest';
import { beantworten, beginnen, schlag, tage, urteil, vonSelbst, wiederDa } from './dauerlauf.ts';
import { entzerren, Sammler } from './scanner.ts';
import { auslesen, code128, laenge } from './strichcode.ts';

const tippen = (s: Sammler, t: string, ab: number, takt = 5, ende = 'Enter') => { let z = ab; for (const k of t) { s.taste(k, z); z += takt; } return s.taste(ende, z); };
describe('Scanner', () => {
  test('sammelt Zeichen bis Enter oder Tab', () => {
    const s = new Sammler();
    expect(tippen(s, 'BOX-0001', 1000)).toEqual({ code: 'BOX-0001', ms: 40, ende: 'Enter' });
    expect(tippen(s, 'TEIL-0002', 2000, 5, 'Tab')).toMatchObject({ code: 'TEIL-0002', ende: 'Tab' });
  });
  test('Umschalttaste stört nicht, ein abgebrochener Code hängt sich nicht an den nächsten', () => {
    const s = new Sammler();
    s.taste('B', 0); s.taste('Shift', 2); s.taste('O', 4);
    expect(tippen(s, 'BOX-0001', 1000)?.code).toBe('BOX-0001');
  });
  test('Enter allein ist kein Scan', () => expect(new Sammler().taste('Enter', 5)).toBeNull());
  test('englische Einstellung am deutschen Tablet', () => expect(entzerren('TESTßZYß0123')).toBe('TEST-YZ-0123'));
});
describe('Strichcode', () => {
  test('Aufbau: Start, Zeichen, Prüfzeichen, Ende', () => {
    // „A“: Start B (104), A (33), Prüfzeichen (104 + 33) mod 103 = 34, Ende
    expect(code128('A').join('')).toBe('211214' + '111323' + '131123' + '2331112');
    expect(laenge(code128('BOX-0001'))).toBe(11 * 9 + 13); // Start, B, O, X, -, Wechsel, 00, 01, Prüfzeichen
  });
  test('Jeder Code lässt sich wieder auslesen', () => {
    for (const t of ['A', '1', '12', '123', '1234', '12345', '9783161484100', '4006381333931', 'BOX-0001', 'ART-12345', 'PLATZ-A12', 'PLATZ-O-o1', '0012ab3456', 'x123456y', 'PAKET-0001 z']) expect(auslesen(code128(t)), t).toBe(t);
  });
  test('Umlaute gehen nicht', () => expect(() => code128('Kübel')).toThrow());
});
describe('Dauerlauf', () => {
  const TAG = 86_400_000; const H = 3_600_000;
  const laufen = (von: number, bis: number, l = beginnen(von)) => { for (let t = von; t <= bis; t += H / 60) l = schlag(l, t); return l; };
  test('eine Woche ohne Ausfall ist gut', () => { const l = laufen(0, 7 * TAG); expect([tage(l), urteil(l), l.pausen]).toEqual([7, 'gut', 0]); });
  test('vor Ablauf der Woche gibt es kein Urteil', () => expect(urteil(laufen(0, 6 * TAG))).toBe('laeuft'));
  test('nach einem Ausfall fragt die App, die Antwort entscheidet', () => {
    let l = wiederDa(laufen(0, 2 * TAG), 2 * TAG + H);
    expect(urteil(l)).toBe('frage');
    expect(l.ausfaelle[0]).toMatchObject({ von: 2 * TAG, bis: 2 * TAG + H });
    l = laufen(2 * TAG + H, 7 * TAG, l);
    expect(urteil(beantworten(l, 2 * TAG, 'wir'))).toBe('gut');
    expect(urteil(beantworten(l, 2 * TAG, 'unklar'))).toBe('schlecht');
    const selbst = beantworten(l, 2 * TAG, 'geraet');
    expect([urteil(selbst), vonSelbst(selbst)]).toEqual(['schlecht', 1]);
  });
  test('lange Stille zählt als Pause, eine zurückgestellte Uhr nicht', () => {
    const l = schlag(schlag(beginnen(0), 10 * 60_000), 60_000);
    expect([l.pausen, l.laengstePause]).toEqual([1, 10 * 60_000]);
  });
});
