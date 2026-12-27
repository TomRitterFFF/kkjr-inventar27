<?php
declare(strict_types=1);

/**
 * Regeln der Ausleihe, ohne Datenbank. Dieselben Regeln stehen in kern/regeln.ts für die Geräte.
 * Beide müssen kern/prueffaelle/regeln.json erfüllen. Neue Regel = neuer Prüffall dort.
 */
final class Regeln {
  const HOECHSTMENGE = 100000;

  /** Verfügbar wird immer berechnet, nie gespeichert */
  public static function verfuegbar(array $g): int { return $g['status'] === 'verfuegbar' ? max(0, $g['gesamtzahl'] - $g['ausgeliehen']) : 0; }

  private static function noch(int $n): string { return $n === 1 ? 'ist nur noch 1' : "sind nur noch $n"; }

  /** Gleiche Gegenstände zusammenzählen. Schlüssel: 'gegenstand' oder 'position' */
  private static function mengen(mixed $positionen, string $schluessel): array {
    if (!is_array($positionen) || !$positionen) nein(400, 'leer', $schluessel === 'gegenstand' ? 'Du hast noch nichts ausgewählt.' : 'Stell ein, wie viele Stück du zurückgibst.');
    if (count($positionen) > 500) nein(400, 'zu_viele', 'Das sind zu viele auf einmal.');
    $m = [];
    foreach ($positionen as $p) {
      $id = is_array($p) ? zahl($p[$schluessel] ?? null) : null;
      $n = is_array($p) ? zahl($p['menge'] ?? null) : null;
      if (!$id || !$n || $n > self::HOECHSTMENGE) nein(400, 'menge', 'Eine Menge stimmt nicht.');
      $m[$id] = ($m[$id] ?? 0) + $n;
    }
    return $m;
  }

  /** @param array $bestand id => [name, gesamtzahl, ausgeliehen, status]   @return array id => Menge */
  public static function ausleihe(mixed $positionen, array $bestand): array {
    $m = self::mengen($positionen, 'gegenstand');
    foreach ($m as $id => $n) {
      $g = $bestand[$id] ?? null;
      if (!$g) nein(404, 'gibt_es_nicht', 'Einen Gegenstand gibt es nicht mehr. Fang bitte noch einmal an.', ['gegenstand' => $id]);
      if ($g['status'] !== 'verfuegbar') nein(409, 'nicht_ausleihbar', "„{$g['name']}“ ist " . ($g['status'] === 'defekt' ? 'gerade kaputt' : 'nicht mehr im Verleih') . '.', ['gegenstand' => $id]);
      $frei = self::verfuegbar($g);
      if ($n > $frei) nein(409, 'nicht_frei', $frei ? "Von „{$g['name']}“ " . self::noch($frei) . " Stück frei." : "„{$g['name']}“ ist leider nicht mehr frei.", ['gegenstand' => $id, 'frei' => $frei]);
    }
    return $m;
  }

  /**
   * @param array $offen id => [vorgang, name, menge, menge_zurueck]: alle Positionen der betroffenen Ausleihen
   * @return array{mengen: array, status: array} zurückgegebene Menge je Position, neuer Zustand je Ausleihe
   */
  public static function rueckgabe(mixed $positionen, array $offen): array {
    $m = self::mengen($positionen, 'position');
    $rest = [];
    foreach ($m as $id => $n) {
      $p = $offen[$id] ?? null;
      if (!$p) nein(404, 'gibt_es_nicht', 'Diese Ausleihe gibt es nicht.', ['position' => $id]);
      $da = $p['menge'] - $p['menge_zurueck'];
      if ($n > $da) nein(409, 'schon_zurueck', $da ? "Von „{$p['name']}“ " . self::noch($da) . " Stück ausgeliehen." : "„{$p['name']}“ ist schon zurückgegeben.", ['position' => $id, 'offen' => $da]);
      $rest[$p['vorgang']] = 0;
    }
    foreach ($offen as $id => $p) if (isset($rest[$p['vorgang']])) $rest[$p['vorgang']] += $p['menge'] - $p['menge_zurueck'] - ($m[$id] ?? 0);
    return ['mengen' => $m, 'status' => array_map(fn ($r) => $r > 0 ? 'teilweise' : 'abgeschlossen', $rest)];
  }

  /** Die Gesamtzahl darf nicht unter die ausgeliehene Menge fallen */
  public static function gesamtzahl(mixed $neu, int $ausgeliehen): int {
    $n = zahl($neu);
    if ($n === null || $n > self::HOECHSTMENGE) nein(400, 'menge', 'Die Anzahl stimmt nicht.');
    if ($n < $ausgeliehen) nein(409, 'noch_ausgeliehen', "Es sind gerade $ausgeliehen Stück ausgeliehen. Weniger geht nicht.", ['ausgeliehen' => $ausgeliehen]);
    return $n;
  }

  /** Vergleichsform eines Codes: Groß- und Kleinschreibung ist egal */
  public static function codeForm(string $code): string { return mb_strtoupper(trim($code)); }
  /** PLATZ- gehört den Regalen */
  public static function code(string $code): string {
    $c = trim($code);
    if ($c === '' || mb_strlen($c) > 128 || preg_match('/[\x00-\x1f\x7f]/', $c)) nein(400, 'code', 'Dieser Barcode geht nicht.');
    if (str_starts_with(self::codeForm($c), 'PLATZ-')) nein(400, 'code_platz', 'Codes mit „PLATZ-“ gehören zu den Regalen. Nehmt bitte einen anderen.');
    return $c;
  }
  /** Zählt von der höchsten vergebenen Nummer weiter, mindestens vier Ziffern */
  public static function naechsterCode(string $praefix, array $codes): string {
    $max = 0;
    foreach ($codes as $c) if (preg_match('/^' . $praefix . '-(\d{1,12})$/', self::codeForm((string) $c), $t)) $max = max($max, (int) $t[1]);
    return $praefix . '-' . str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
  }
}
