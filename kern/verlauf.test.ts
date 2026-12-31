import { expect, test } from 'vitest';
import { alteZiele, ausFrueher, ausMeldung, ausServer, meldetext, sortiert } from './verlauf.ts';
import { mindestVorschlag } from './vorrat.ts';

const ball = { art: 'gegenstand' as const, id: 1, name: 'Fußball', box: { id: 5, name: 'Spielekiste' } }; const kiste = { art: 'box' as const, id: 5, name: 'Spielekiste', inhalt: [{ id: 1, name: 'Fußball' }] };
const alt = { meldung_details: [{ typ: 'artikel', id: 1, name: 'Fußball', kaputt: 'Naht offen', fehlt: [] }, { typ: 'box', id: 5, name: 'Spielekiste', kaputt: 'Deckel lose', fehlt: [{ artikel_id: 1, menge: 2, name: 'Fußball' }] }, { typ: 'artikel', id: 9, name: 'Seil', kaputt: 'gerissen' }] };
test('Meldungen der früheren App sind eine Liste und lassen sich trotzdem lesen', () => {
  expect(meldetext(alt)).toBe('Fußball: kaputt – Naht offen\nSpielekiste: kaputt – Deckel lose\nSpielekiste: fehlt – 2 × Fußball\nSeil: kaputt – gerissen');
  expect(meldetext({ meldung_details: [], zustand_rueckgabe: 'Seil: nass' })).toBe('Seil: nass'); expect(meldetext({ meldung_details: 'neu' })).toBe('neu'); expect(meldetext(undefined)).toBe('');
  expect(alteZiele(alt).map((x) => `${x.art}${x.id}`)).toEqual(['gegenstand1', 'box5', 'gegenstand9']);
  const m = { datum: '2025-01-02', offen: false };
  expect(ausMeldung(ball, { ...m, text: alt }).map((p) => [p.art, p.text])).toEqual([['schaden', 'Naht offen'], ['schaden', 'Box „Spielekiste“: Deckel lose'], ['fehlt', '2 × Fußball']]);
  expect(ausMeldung(kiste, { ...m, text: alt }).map((p) => [p.art, p.text])).toEqual([['schaden', 'Deckel lose'], ['fehlt', '2 × Fußball']]);
  expect(ausMeldung(ball, { ...m, text: { zustand_rueckgabe: 'Fußball: platt\nSeil: nass' } }).map((p) => p.text)).toEqual(['Fußball: platt']);
});
test('Meldungen der neuen App: nur, was das Teil betrifft', () => {
  const m = { datum: '2026-01-02', offen: true, gemeldet: [{ gegenstand: 1, kaputt: true, fehlt: true }, { gegenstand: 9, kaputt: true }], text: { meldung_details: 'Fußball: kaputt – Naht offen\nFußball: fehlt – Pumpe\nSeil: kaputt – gerissen' } };
  expect(ausMeldung(ball, m).map((p) => [p.art, p.text, p.offen])).toEqual([['schaden', 'Naht offen', true], ['fehlt', 'Pumpe', true]]);
  expect(ausMeldung(kiste, m).map((p) => p.text)).toEqual(['Fußball: Naht offen', 'Fußball: Pumpe']);
  expect(ausMeldung(ball, { ...m, text: undefined })[0]!.text).toBe('Der Text ist nicht sichtbar'); // ohne Schlüssel
});
test('Einträge der früheren App und des Servers, das Neueste zuerst', () => {
  const l = sortiert([...ausServer([{ zeit: '2026-05-01 10:00:00', was: 'Aufgefüllt: 4 → 10' }, { zeit: '2026-05-03 10:00:00', was: 'Angelegt' }, { zeit: '2026-05-02 09:00:00', was: 'Zustand: defekt' }]), ...ausFrueher([{ id: 'x', datum: '2026-05-02T08:00:00', typ: 'repariert', text: 'geflickt' }, { datum: '2020-01-01', typ: 'neuartig', text: 'x' }]), ...ausFrueher(undefined)]);
  expect(l.map((p) => [p.art, p.text])).toEqual([['aenderung', 'Angelegt'], ['status', 'defekt'], ['repariert', 'geflickt'], ['aufgefuellt', '4 → 10'], ['notiz', 'x']]);
});
test('Vorschlag für den Mindestbestand', () => {
  const v = { id: 1, menge: 12, mal: 4, seit: '2026-09-01' };
  expect(mindestVorschlag(v, 1, '2026-11-30')).toBe(4); expect(mindestVorschlag(v, 3, '2026-11-30')).toBe(12);
  expect(mindestVorschlag({ ...v, seit: '2026-11-28' }, 1, '2026-11-30')).toBe(12); // junge Zahlen nicht hochrechnen
  expect(mindestVorschlag({ ...v, mal: 1 }, 1, '2026-11-30')).toBe(null); expect(mindestVorschlag(undefined, 1, '2026-11-30')).toBe(null);
});
