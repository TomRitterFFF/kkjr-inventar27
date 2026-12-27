import { expect, test } from 'vitest';
import * as S from './schluessel.ts';

test('Passwort: Beweis und Tresor-Schlüssel sind fest, verschieden und hängen an Name und Salz', async () => {
  const a = await S.ausPasswort('Tablet', 'ein langes Passwort', 'salz');
  const b = await S.ausPasswort(' tablet ', 'ein langes Passwort', 'salz');
  expect(b).toEqual(a);
  expect(a.beweis).toMatch(/^[a-f0-9]{64}$/);
  expect(Buffer.from(a.tresorSchluessel).toString('hex')).not.toBe(a.beweis);
  expect((await S.ausPasswort('tablet2', 'ein langes Passwort', 'salz')).beweis).not.toBe(a.beweis);
  expect((await S.ausPasswort('tablet', 'ein langes Passwort', 'anders')).beweis).not.toBe(a.beweis);
});

test('Name verschlüsseln, auf einem anderen Gerät öffnen', async () => {
  const paar = await S.paarNeu();
  const papier = S.wiederherstellungNeu();
  expect(papier).toMatch(/^([A-HJ-NP-Z2-9]{4}-){7}[A-HJ-NP-Z2-9]{4}$/);
  const tresor = await S.tresorPacken(paar.privat, paar.schloss, await S.ausWiederherstellung(papier));
  // abgetippt mit kleinen Buchstaben und Leerzeichen
  const geoeffnet = await S.tresorOeffnen(tresor, await S.ausWiederherstellung(papier.toLowerCase().replaceAll('-', ' ')));
  expect(geoeffnet.schloss).toBe(paar.schloss);
  const schluessel = await S.schluesselLaden(geoeffnet);
  const geheim = await S.verschliessen({ name: 'Jugendclub Müßig' }, paar.schloss, 'auftrag-1');
  expect(geheim).not.toContain('Jugend');
  expect(await S.oeffnen(geheim, schluessel, 'auftrag-1')).toEqual({ name: 'Jugendclub Müßig' });
  await expect(S.oeffnen(geheim, schluessel, 'auftrag-2')).rejects.toThrow(); // an eine andere Ausleihe gehängt
  await expect(S.tresorOeffnen(tresor, await S.ausWiederherstellung(S.wiederherstellungNeu()))).rejects.toThrow();
  await expect(crypto.subtle.exportKey('pkcs8', schluessel.oeffnen)).rejects.toThrow(); // nicht auslesbar
});

test('Die Länge verrät den Namen nicht', async () => {
  const { schloss } = await S.paarNeu();
  const kurz = await S.verschliessen({ name: 'Al' }, schloss, 'x');
  const lang = await S.verschliessen({ name: 'Aleksandra Wiśniewska-Kowalczyk, Jugendfeuerwehr' }, schloss, 'x');
  expect(kurz.length).toBe(lang.length);
});
