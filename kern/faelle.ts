/* Spielt die gemeinsamen Prüffälle gegen die Regeln der Geräte durch. Das Gegenstück für den Server: server/test/faelle.php */
import { familie } from './farben.ts';
import * as R from './regeln.ts';
import faelle from './prueffaelle/regeln.json' with { type: 'json' };

export type Antwort = { ergebnis: unknown } | { absage: string; text: string; mehr: unknown };
const alsMap = <T>(o: object) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v as T]));
const alsObjekt = <T>(m: Map<number, T>) => Object.fromEntries(m);
const zurueck = (r: R.Zurueck) => ({ mengen: alsObjekt(r.mengen), ...(r.verbraucht.size ? { verbraucht: alsObjekt(r.verbraucht) } : {}), status: alsObjekt(r.status) });
const antwort = (tun: () => unknown): Antwort => {
  try { return { ergebnis: tun() }; } catch (e) { if (e instanceof R.Absage) return { absage: e.art, text: e.message, mehr: e.mehr }; throw e; }
};
export { faelle };
export const antworten = (): Record<string, Antwort[]> => ({
  ausleihe: faelle.ausleihe.map((f) => antwort(() => alsObjekt(R.ausleihe(f.positionen, alsMap(f.bestand))))),
  rueckgabe: faelle.rueckgabe.map((f) => antwort(() => zurueck(R.rueckgabe(f.positionen, alsMap(f.offen))))),
  ausleiheNachtrag: faelle.ausleiheNachtrag.map((f) => antwort(() => { const r = R.ausleiheNachtrag(f.positionen, alsMap(f.bestand)); return { mengen: alsObjekt(r.mengen), klaeren: r.klaeren }; })),
  rueckgabeNachtrag: faelle.rueckgabeNachtrag.map((f) => antwort(() => { const r = R.rueckgabeNachtrag(f.positionen, alsMap(f.offen)); return { ...zurueck(r), klaeren: r.klaeren }; })),
  freiImZeitraum: faelle.freiImZeitraum.map((f) => antwort(() => R.freiImZeitraum(f.gegenstand as R.Bestandszahl, f.ausleihen as R.Belegt[], f.vormerkungen as R.Vorgemerkt[], f.von, f.bis, f.heute))),
  reservierung: faelle.reservierung.map((f) => antwort(() => R.reservierung(f.von, f.bis, f.mengen, f.heute))),
  nichtDabei: faelle.nichtDabei.map((f) => antwort(() => R.nichtDabei(f.inhalt as (R.Bestandszahl & { id: number })[], alsMap(f.mengen)))),
  gesamtzahl: faelle.gesamtzahl.map((f) => antwort(() => R.gesamtzahl(f.neu, f.ausgeliehen))),
  code: faelle.code.map((f) => antwort(() => ({ code: R.code(f.code), form: R.codeForm(f.code) }))),
  gesperrt: faelle.gesperrt.map((f) => antwort(() => R.gesperrt(f.pruefungen, f.heute))),
  scanFormen: faelle.scanFormen.map((f) => antwort(() => R.scanFormen(f.code))),
  platz: faelle.platz.map((f) => antwort(() => { const p = R.platzAusCode(R.codeForm(f.code), f.lager); return p && { platz: p, text: R.platzText(p, f.lager) }; })),
  fachVon: faelle.fachVon.map((f) => antwort(() => R.fachVon(f.platz))),
  platzText: faelle.platzText.map((f) => antwort(() => R.platzText(f.platz, f.lager))),
  familie: faelle.familie.map((f) => antwort(() => familie(f.hex))),
  lichtadresse: faelle.lichtadresse.map((f) => antwort(() => R.lichtadresse(f.adresse))),
  pin: faelle.pin.map((f) => antwort(() => R.pin(f.pin))),
  lager: faelle.lager.map((f) => antwort(() => R.lagerAendern(f.alt, f.neu, f.belegt))),
});
