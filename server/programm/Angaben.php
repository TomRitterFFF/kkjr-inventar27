<?php
declare(strict_types=1);

/**
 * Welche offenen Angaben es je Art gibt. Alles, was hier nicht steht, lehnt der Server ab: Ein Name oder eine Notiz kann so nie
 * versehentlich lesbar ankommen. Diese gehören verschlüsselt nach „geheim“.
 * Arten: t<n> Text, zahl, geld, mass (auch negativ), datum, ja, worte (kurze Wörter), [a, b] eine davon, { … } Felder, ['*' => …] Liste davon
 */
final class Angaben {
  const PRUEFUNGEN = ['*' => ['id' => 't40', 'bezeichnung' => 't120', 'art' => 't40', 'faellig' => 'datum', 'intervall_monate' => 'zahl', 'sperren' => 'ja']];
  const VERWEISE = ['*' => ['typ' => ['box', 'artikel'], 'id' => 'zahl', 'menge' => 'zahl']];
  const FORM = [
    'box' => ['foerderer_id' => 'zahl', 'platz_zusatz' => 't120', 'pruefungen' => self::PRUEFUNGEN],
    'gegenstand' => ['foerderer_id' => 'zahl', 'platz_zusatz' => 't120', 'pruefungen' => self::PRUEFUNGEN, 'anschaffung' => 'datum', 'preis' => 'geld', 'verbrauch' => 'ja', 'mindestbestand' => 'zahl', 'art' => ['buch', 'spray', 'film'],
      'farbe' => ['marke' => 't20', 'linie' => 't80', 'code' => 't30', 'name' => 't80', 'hex' => 'farbe', 'deckkraft' => 't30', 'effekt' => 't20'],
      'buch' => ['isbn' => 't20', 'autoren' => 't300', 'verlag' => 't120', 'jahr' => 't4', 'seiten' => 'zahl', 'sprache' => 't40', 'beschreibung' => 't2000'],
      'film' => ['jahr' => 't4', 'fsk' => 'zahl', 'medium' => 't20', 'dauer' => 'zahl', 'regie' => 't200', 'genres' => 't200', 'beschreibung' => 't2000', 'serie' => 'ja', 'wikidata' => 't20']],
    'packliste' => ['name' => 't120', 'beschreibung' => 't2000', 'eintraege' => self::VERWEISE],
    'anleitung' => ['titel' => 't120', 'text' => 't20000', 'zu' => self::VERWEISE, 'stil' => ['farbe' => 't20', 'gross' => 'ja', 'strichcode' => 'ja', 'foto' => 'ja', 'personen' => 't40', 'dauer' => 't40', 'alter' => 't40', 'zeichen' => 'worte', 'layout' => 't20', 'thema' => 't20']],
    'mittelgeber' => ['name' => 't120', 'jahr' => 't20', 'zweckbindung_bis' => 'datum'],
    'inventur' => ['bereich' => 't80', 'status' => ['laeuft', 'abgeschlossen'], 'start' => 't20', 'ende' => 't20', 'gezaehlt' => ['*' => ['id' => 'zahl', 'menge' => 'zahl', 'platz' => 't80']], 'boxen' => ['*' => ['id' => 'zahl', 'platz' => 't80']],
      // So sah es beim Abschließen aus. Der Bericht bleibt damit richtig, auch wenn sich der Bestand später ändert. platz und fund als Text
      'bericht' => ['*' => ['art' => ['box'], 'id' => 'zahl', 'name' => 't120', 'code' => 't40', 'platz' => 't300', 'fund' => 't120', 'soll' => 'zahl', 'ist' => 'zahl', 'weg' => 'zahl']],
      'ergebnis' => ['gezaehlt' => 'zahl', 'richtig' => 'zahl', 'woanders' => 'zahl', 'verliehen' => 'zahl', 'fehlt' => 'zahl', 'offen' => 'zahl']],
    'raumplan' => ['raeume' => ['*' => ['id' => 't20', 'name' => 't60', 'x' => 'mass', 'y' => 'mass', 'b' => 'mass', 't' => 'mass']],
      'dinge' => ['*' => ['id' => 't20', 'art' => ['regal', 'ort', 'tuer', 'fenster', 'moebel', 'tablet'], 'bezug' => 't20', 'name' => 't60', 'x' => 'mass', 'y' => 'mass', 'b' => 'mass', 't' => 'mass', 'raum' => 't20']]],
    'wartezeiten' => ['nachfrage' => 'zahl', 'ruhe' => 'zahl'], // in Minuten
    // Licht am Regal (kern/regallicht.ts): nur Technik, keine Namen von Menschen
    'regallicht' => ['geraete' => ['*' => ['id' => 't20', 'name' => 't60', 'adresse' => 't30']], 'holen' => 'farbe', 'weg' => 'farbe', 'hell' => 'zahl',
      'baender' => ['*' => ['id' => 't20', 'regal' => 't20', 'geraet' => 't20', 'art' => ['regal', 'ebenen'], 'erste' => 'zahl', 'leds' => 'zahl', 'luecke' => 'zahl', 'von' => 'zahl', 'bis' => 'zahl', 'rechts' => 'ja', 'wechsel' => 'ja']]],
    'wunsch' => ['art' => ['farbe', 'buch', 'film', 'sonst', 'anleitung'], 'hex' => 'farbe'],
    'druckauftrag' => ['format' => 't30', 'kopfzeile' => 't80', 'praefix' => 't40', 'name' => 'ja', 'je' => 'zahl', 'stuecke' => ['*' => ['key' => 't80', 'titel' => 't300', 'code' => 't80', 'foerderung' => 't200', 'inhalt' => 't20000']]],
    'niimbot' => ['dichte' => 'zahl', 'richtung' => ['auto', 'top', 'left'], 'verfahren' => 't20', 'art' => 'zahl', 'versatz' => 'mass', 'schwelle' => 'zahl', 'autoFern' => 'ja'], // der Etikettendrucker, Namen wie in der bisherigen App
    'etiketten' => ['format' => 't30', 'kopfzeile' => 't80', 'praefix' => 't40', 'name' => 'ja'],
  ];
  /** Diese Angabe muss da sein */
  const PFLICHT = ['packliste' => 'name', 'anleitung' => 'titel', 'mittelgeber' => 'name', 'inventur' => 'bereich'];

  /** Nur was geschickt wurde. null heißt: Angabe entfernen */
  public static function pruefen(string $art, mixed $d): array {
    $r = self::felder(self::FORM[$art] ?? nein(400, 'art', 'Das lässt sich hier nicht speichern.'), $d);
    $p = self::PFLICHT[$art] ?? null;
    if ($p !== null && array_key_exists($p, $r) && ($r[$p] ?? '') === '') nein(400, 'name', $p === 'titel' ? 'Die Überschrift fehlt.' : 'Der Name fehlt.');
    return $r;
  }
  private static function felder(array $form, mixed $d): array {
    if (!is_array($d) || ($d && array_is_list($d))) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
    $r = [];
    foreach ($d as $k => $v) $r[$k] = $v === null ? null : self::wert($form[$k] ?? nein(400, 'unbekanntes_feld', 'Unbekannte Angabe: ' . mb_substr((string) $k, 0, 40)), $v, (string) $k);
    return $r;
  }
  private static function wert(string|array $form, mixed $v, string $k): mixed {
    $falsch = fn (string $t = 'Eine Angabe stimmt nicht') => nein(400, 'angabe', "$t: " . ucfirst(str_replace('_', ' ', $k)));
    if (is_array($form)) {
      if (isset($form['*'])) {
        if (!is_array($v) || !array_is_list($v)) $falsch();
        if (count($v) > 2000) $falsch('Das sind zu viele');
        return array_map(fn ($x) => array_filter(self::felder($form['*'], $x), fn ($y) => $y !== null), $v) ?: null;
      }
      if (array_is_list($form)) return in_array($v, $form, true) ? $v : $falsch();
      return array_filter(self::felder($form, $v), fn ($y) => $y !== null && $y !== '') ?: null;
    }
    if ($form[0] === 't' && ctype_digit(substr($form, 1))) {
      if (!is_string($v)) $falsch();
      if (mb_strlen(trim($v)) > (int) substr($form, 1)) $falsch('Das ist zu lang');
      return trim($v);
    }
    return match ($form) {
      'zahl' => zahl($v) ?? $falsch(),
      'geld' => (is_int($v) || is_float($v)) && $v >= 0 && $v <= 1000000 ? round((float) $v, 2) : $falsch(),
      'mass' => is_int($v) && abs($v) <= 100000 ? $v : $falsch(),
      'datum' => datum($v),
      'worte' => is_array($v) && array_is_list($v) && count($v) <= 20 && !array_filter($v, fn ($x) => !is_string($x) || mb_strlen($x) > 20) ? $v : $falsch(),
      'ja' => is_bool($v) ? $v : $falsch(),
      'farbe' => $v === '' ? null : (is_string($v) && preg_match('/^#[0-9a-f]{6}$/D', $v) ? $v : $falsch()),
    };
  }
}
