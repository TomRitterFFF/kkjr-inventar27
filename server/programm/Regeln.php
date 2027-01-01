<?php
declare(strict_types=1);

/**
 * Regeln der Ausleihe, ohne Datenbank. Dieselben Regeln stehen in kern/regeln.ts für die Geräte.
 * Beide müssen kern/prueffaelle/regeln.json erfüllen. Neue Regel = neuer Prüffall dort.
 */
final class Regeln {
  const HOECHSTMENGE = 100000;

  /** Verfügbar wird immer berechnet, nie gespeichert */
  public static function verfuegbar(array $g): int { return $g['status'] === 'verfuegbar' && empty($g['gesperrt']) ? max(0, $g['gesamtzahl'] - $g['ausgeliehen']) : 0; }

  /** Zu welcher Farbfamilie gehört ein Farbton? Auf den Geräten: kern/farben.ts */
  public static function familie(?string $hex): ?string {
    if (!preg_match('/^#?([0-9a-f]{3}|[0-9a-f]{6})$/iD', $hex ?? '', $t)) return null;
    $s = strlen($t[1]) === 3 ? preg_replace('/./', '$0$0', $t[1]) : $t[1];
    [$r, $g, $b] = array_map(fn ($x) => hexdec($x) / 255, str_split($s, 2));
    $max = max($r, $g, $b); $min = min($r, $g, $b); $d = $max - $min; $l = ($max + $min) / 2;
    $h = 60 * (!$d ? 0 : ($max === $r ? fmod(($g - $b) / $d + 6, 6) : ($max === $g ? ($b - $r) / $d + 2 : ($r - $g) / $d + 4)));
    $s = $d ? $d / (1 - abs(2 * $l - 1)) : 0;
    if ($l < 0.12) return 'grau';
    if ($l > 0.94 || ($l > 0.86 && $s < 0.35)) return 'weiss';
    if ($s < 0.14) return $l > 0.82 ? 'weiss' : 'grau';
    if ($h >= 12 && $h < 50 && ($l < 0.36 || ($s < 0.5 && $l < 0.8))) return 'braun';
    if ($h >= 320 && $l < 0.35) return 'rot';
    if ($h < 12 || $h >= 345) return $l > 0.75 ? 'pink' : 'rot';
    return $h < 40 ? 'orange' : ($h < 67 ? 'gelb' : ($h < 165 ? 'gruen' : ($h < 189 ? 'tuerkis' : ($h < 258 ? 'blau' : ($h < 300 ? 'lila' : 'pink')))));
  }

  private static function noch(int $n): string { return $n === 1 ? 'ist nur noch 1' : "sind nur noch $n"; }

  /** Sperrt eine überfällige Prüfung? $pruefungen: die Termine des Gegenstands und seiner Box */
  public static function gesperrt(array $pruefungen, string $heute): bool {
    foreach ($pruefungen as $p) if (is_array($p) && !empty($p['sperren']) && is_string($p['faellig'] ?? null) && $p['faellig'] !== '' && $p['faellig'] < $heute) return true;
    return false;
  }

  /** Gleiche Gegenstände zusammenzählen. Schlüssel: 'gegenstand' oder 'position' */
  private static function mengen(mixed $positionen, string $schluessel, ?array &$verbraucht = null): array {
    if (!is_array($positionen) || !$positionen) nein(400, 'leer', $schluessel === 'gegenstand' ? 'Du hast noch nichts ausgewählt.' : 'Stell ein, wie viele Stück du zurückgibst.');
    if (count($positionen) > 500) nein(400, 'zu_viele', 'Das sind zu viele auf einmal.');
    $m = [];
    foreach ($positionen as $p) {
      $id = is_array($p) ? zahl($p[$schluessel] ?? null) : null;
      $n = is_array($p) ? zahl($p['menge'] ?? null) : null;
      $v = $verbraucht === null ? 0 : zahl($p['verbraucht'] ?? 0);
      if (!$id || $n === null || $v === null || $n + $v < 1 || $n + $v > self::HOECHSTMENGE) nein(400, 'menge', 'Eine Menge stimmt nicht.');
      $m[$id] = ($m[$id] ?? 0) + $n;
      if ($v) $verbraucht[$id] = ($verbraucht[$id] ?? 0) + $v;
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
      if (!empty($g['gesperrt'])) nein(409, 'nicht_ausleihbar', "„{$g['name']}“ muss erst geprüft werden und bleibt so lange hier.", ['gegenstand' => $id]);
      $frei = self::verfuegbar($g);
      if ($n > $frei) nein(409, 'nicht_frei', $frei ? "Von „{$g['name']}“ " . self::noch($frei) . " Stück frei." : "„{$g['name']}“ ist leider nicht mehr frei.", ['gegenstand' => $id, 'frei' => $frei]);
    }
    return $m;
  }

  /** Nachtragen nach einem Ausfall: Was jemand mitgenommen hat, geht vor. Es wird gebucht, und was nicht passt, steht unter „Zu klären“ */
  public static function ausleiheNachtrag(mixed $positionen, array $bestand): array {
    $m = self::mengen($positionen, 'gegenstand');
    $klaeren = [];
    foreach ($m as $id => $n) {
      $g = $bestand[$id] ?? null;
      if (!$g) { unset($m[$id]); $klaeren[] = ['art' => 'gibt_es_nicht', 'gegenstand' => $id, 'name' => null, 'menge' => $n]; continue; }
      $frei = self::verfuegbar($g);
      if ($n > $frei) $klaeren[] = ['art' => $g['status'] !== 'verfuegbar' || !empty($g['gesperrt']) ? 'nicht_ausleihbar' : 'nicht_frei', 'gegenstand' => $id, 'name' => $g['name'], 'menge' => $n - $frei];
    }
    return ['mengen' => $m, 'klaeren' => $klaeren];
  }

  /**
   * @param array $offen id => [vorgang, name, menge, menge_zurueck, verbrauch, box]: alle Positionen der betroffenen Ausleihen
   * @return array{mengen: array, verbraucht: array, status: array} zurückgegeben und aufgebraucht je Position, neuer Zustand je Ausleihe
   */
  public static function rueckgabe(mixed $positionen, array $offen): array {
    $verbraucht = [];
    $m = self::mengen($positionen, 'position', $verbraucht);
    foreach ($m as $id => $n) {
      $p = $offen[$id] ?? null;
      if (!$p) nein(404, 'gibt_es_nicht', 'Diese Ausleihe gibt es nicht.', ['position' => $id]);
      if (isset($verbraucht[$id]) && empty($p['verbrauch'])) nein(400, 'kein_verbrauch', "„{$p['name']}“ ist kein Verbrauchsmaterial.", ['position' => $id]);
      $da = $p['menge'] - $p['menge_zurueck'];
      if ($n + ($verbraucht[$id] ?? 0) > $da) nein(409, 'schon_zurueck', $da ? "Von „{$p['name']}“ " . self::noch($da) . " Stück ausgeliehen." : "„{$p['name']}“ ist schon zurückgegeben.", ['position' => $id, 'offen' => $da]);
    }
    return self::abrechnen($m, $verbraucht, $offen);
  }
  /** Nachtragen nach einem Ausfall: Es zählt, was noch offen ist */
  public static function rueckgabeNachtrag(mixed $positionen, array $offen): array {
    $verbraucht = [];
    $m = self::mengen($positionen, 'position', $verbraucht);
    $klaeren = [];
    foreach ($m as $id => $n) {
      $p = $offen[$id] ?? null;
      $v = empty($p['verbrauch']) ? 0 : $verbraucht[$id] ?? 0;
      $da = $p ? $p['menge'] - $p['menge_zurueck'] : 0;
      $zurueck = min($n, $da);
      $weg = min($v, $da - $zurueck);
      if ($n + $v > $zurueck + $weg) $klaeren[] = ['art' => $p ? 'schon_zurueck' : 'gibt_es_nicht', 'position' => $id, 'name' => $p['name'] ?? null, 'menge' => $n + $v - $zurueck - $weg];
      if ($zurueck + $weg) $m[$id] = $zurueck; else unset($m[$id]);
      if ($weg) $verbraucht[$id] = $weg; else unset($verbraucht[$id]);
    }
    return self::abrechnen($m, $verbraucht, $offen) + ['klaeren' => $klaeren];
  }
  /**
   * Verbrauchsmaterial, das nicht zurückkommt, gilt als aufgebraucht, wenn es Teil dieser Rückgabe ist, seine Box gerade zurückkommt
   * oder sonst nichts mehr offen ist. Sonst blieben Ausleihen für immer offen
   */
  private static function abrechnen(array $m, array $verbraucht, array $offen): array {
    $rest = function (int $id) use (&$m, &$verbraucht, $offen): int { return $offen[$id]['menge'] - $offen[$id]['menge_zurueck'] - ($m[$id] ?? 0) - ($verbraucht[$id] ?? 0); };
    $vorgaenge = $boxen = $status = [];
    foreach ($m as $id => $_) { $vorgaenge[$offen[$id]['vorgang']] = true; if (!empty($offen[$id]['box'])) $boxen[$offen[$id]['vorgang'] . ':' . $offen[$id]['box']] = true; }
    foreach ($vorgaenge as $v => $_) {
      $alle = array_keys(array_filter($offen, fn ($p) => $p['vorgang'] === $v));
      $nurVerbrauch = !array_filter($alle, fn ($id) => $rest($id) && empty($offen[$id]['verbrauch']));
      foreach ($alle as $id) if (!empty($offen[$id]['verbrauch']) && $rest($id) && ($nurVerbrauch || isset($m[$id]) || isset($boxen[$v . ':' . ($offen[$id]['box'] ?? 0)]))) { $verbraucht[$id] = ($verbraucht[$id] ?? 0) + $rest($id); $m[$id] ??= 0; }
      $status[$v] = array_filter($alle, $rest) ? 'teilweise' : 'abgeschlossen';
    }
    return ['mengen' => $m, 'verbraucht' => $verbraucht, 'status' => $status];
  }

  /** Eine ganze Box geht mit: Was ist nicht dabei, und warum? Danach muss bei der Rückgabe niemand suchen. $mengen: was mitgeht */
  public static function nichtDabei(array $inhalt, array $mengen): array {
    $da = array_filter($inhalt, fn ($g) => $g['status'] !== 'ausgemustert' && $g['gesamtzahl'] > ($mengen[$g['id']] ?? 0));
    return array_values(array_map(fn ($g) => ['gegenstand' => $g['id'], 'name' => $g['name'], 'menge' => $g['gesamtzahl'] - ($mengen[$g['id']] ?? 0),
      'grund' => $g['status'] !== 'verfuegbar' || !empty($g['gesperrt']) ? 'defekt' : ($g['ausgeliehen'] ? 'verliehen' : 'weggelassen')], $da));
  }

  /**
   * Wie viele Stück sind an jedem Tag von … bis frei? Wer überfällig ist oder keinen Rückgabetag hat, kommt vielleicht gar nicht: gilt als weg
   * @param array $ausleihen [{ menge, bis }]   @param array $vormerkungen [{ menge, von, bis }]
   */
  public static function freiImZeitraum(array $g, array $ausleihen, array $vormerkungen, string $von, string $bis, string $heute): int {
    if ($g['status'] !== 'verfuegbar' || !empty($g['gesperrt'])) return 0;
    $weg = 0;
    foreach ($ausleihen as $a) if (!$a['bis'] || $a['bis'] < $heute || $a['bis'] >= $von) $weg += $a['menge'];
    foreach ($vormerkungen as $v) if ($v['von'] <= $bis && $v['bis'] >= $von) $weg += $v['menge'];
    return max(0, $g['gesamtzahl'] - $weg);
  }

  /** Grenzen für Reservierungen von unterwegs, damit niemand das ganze Lager auf Monate belegt */
  const UNTERWEGS = ['tage' => 28, 'voraus' => 180, 'stueck' => 100, 'verschiedene' => 20];
  /** Liefert die Zahl der Tage. Ob etwas frei ist, prüft freiImZeitraum */
  public static function reservierung(string $von, string $bis, array $mengen, string $heute): int {
    $tag = fn (string $d): int => intdiv((int) (new DateTimeImmutable("$d 00:00:00", new DateTimeZone('UTC')))->getTimestamp(), 86400);
    $u = self::UNTERWEGS;
    if ($bis < $von) nein(400, 'datum', 'Der letzte Tag liegt vor dem ersten. Schau bitte noch einmal nach.');
    if ($von < $heute) nein(400, 'datum_vorbei', 'Dieser Tag ist schon vorbei. Nimm bitte einen späteren.');
    if ($tag($von) - $tag($heute) > $u['voraus']) nein(400, 'zu_frueh', 'So weit im Voraus geht es noch nicht. Möglich ist ein halbes Jahr.');
    $tage = $tag($bis) - $tag($von) + 1;
    if ($tage > $u['tage']) nein(400, 'zu_lang', 'Das ist zu lang. Von unterwegs gehen höchstens vier Wochen, für länger frag bitte das Team.');
    if (count($mengen) > $u['verschiedene'] || array_sum($mengen) > $u['stueck']) nein(400, 'zu_viele', "Das ist zu viel auf einmal. Von unterwegs gehen höchstens $u[verschiedene] verschiedene Gegenstände und $u[stueck] Stück.");
    return $tage;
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

  /**
   * In welchen Schreibweisen ein gescannter Code gesucht wird, in dieser Reihenfolge. Steht der Scanner auf Englisch und das Tablet auf Deutsch,
   * wird aus „-“ ein „ß“, und Y und Z sind vertauscht
   */
  public static function scanFormen(string $code): array {
    $strich = str_replace('ß', '-', $code);
    return array_values(array_unique(array_map([self::class, 'codeForm'], [$code, $strich, strtr($code, 'yzYZ', 'zyZY'), strtr($strich, 'yzYZ', 'zyZY')])));
  }
  /**
   * Etikett eines Regalfachs oder Ortes → Platz. $form ist eine Vergleichsform aus codeForm.
   * „PLATZ-A12“ kann Regal A, Ebene 12 oder Regal A1, Ebene 2 sein: Es gilt das erste passende Regal der Liste, deshalb nie umsortieren
   * @param array $lager regale: [{ id, name, ebenen, faecher? }] (Fächer nebeneinander auf jeder Ebene), orte: [{ id, name }]
   */
  public static function platzAusCode(string $form, array $lager): ?string {
    if (!str_starts_with($form, 'PLATZ-')) return null;
    foreach ($lager['regale'] ?? [] as $r) for ($e = 1; $e <= $r['ebenen']; $e++) {
      $ebene = self::codeForm("PLATZ-{$r['id']}$e");
      if ($form === $ebene) return "R:{$r['id']}:$e";
      if (str_starts_with($form, "$ebene-")) for ($f = 1; $f <= ($r['faecher'] ?? 0); $f++) if ($form === "$ebene-$f") return "R:{$r['id']}:$e:$f";
    }
    foreach ($lager['orte'] ?? [] as $o) if ($form === self::codeForm("PLATZ-O-{$o['id']}")) return "O:{$o['id']}";
    return null;
  }
  public static function fachVon(?string $platz): ?array {
    return preg_match('/^R:([^:]+):(\d{1,3}):(\d{1,3})$/D', $platz ?? '', $m) ? ['regal' => $m[1], 'ebene' => (int) $m[2], 'fach' => (int) $m[3]] : null;
  }
  /** „Regal A · Ebene 3“, „Graffitiregal · Ebene 3, Fach 5“ oder null, wenn es den Platz nicht gibt */
  public static function platzText(string $platz, array $lager): ?string {
    if (preg_match('/^R:([^:]+):(\d{1,3})(?::(\d{1,3}))?$/D', $platz, $m)) {
      foreach ($lager['regale'] ?? [] as $r) if ((string) $r['id'] === $m[1]) {
        if ($m[2] < 1 || $m[2] > $r['ebenen'] || (isset($m[3]) && ($m[3] < 1 || $m[3] > ($r['faecher'] ?? 0)))) return null;
        return "{$r['name']} · Ebene " . (int) $m[2] . (isset($m[3]) ? ', Fach ' . (int) $m[3] : '');
      }
    }
    elseif (str_starts_with($platz, 'O:')) foreach ($lager['orte'] ?? [] as $o) if ("O:{$o['id']}" === $platz) return (string) $o['name'];
    return null;
  }

  /** Adresse eines Lichtgeräts am Regal. Nur Adressen im eigenen WLAN, damit die App nie etwas ins Internet schickt */
  public static function lichtadresse(mixed $a): string {
    $t = is_string($a) ? preg_replace(['#^http://#iD', '#/$#D'], '', trim($a)) : '';
    if (!preg_match('/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{1,5}))?$/D', $t, $m)) $m = null;
    [$e, $z, $d, $v] = $m ? array_map('intval', array_slice($m, 1, 4)) : [256, 0, 0, 0]; $tor = (int) ($m[5] ?? 80);
    if (max($e, $z, $d, $v) > 255 || $tor < 1 || $tor > 65535) nein(400, 'adresse', 'Die Adresse stimmt nicht. Sie sieht so aus: 192.168.1.50');
    if (!($e === 10 || ($e === 172 && $z >= 16 && $z <= 31) || ($e === 192 && $z === 168))) nein(400, 'adresse', 'Diese Adresse gehört nicht zu eurem WLAN. Sie fängt meistens mit 192.168 an.');
    return "$e.$z.$d.$v" . ($tor === 80 ? '' : ":$tor");
  }
  /** PIN fürs Team am Tablet */
  public static function pin(mixed $p): string {
    if (!is_string($p) || !preg_match('/^\d{4}$/D', $p)) nein(400, 'pin', 'Die PIN braucht genau 4 Ziffern.');
    if ($p === '1234') nein(400, 'pin', '1234 errät jeder sofort. Nehmt bitte eine andere PIN.');
    return $p;
  }
  /** Alle Plätze mit dem Code auf ihrem Etikett. Auch die ganze Ebene bleibt ein Platz, wenn sie Fächer hat */
  private static function plaetze(array $lager): array {
    $m = [];
    foreach ($lager['regale'] as $r) for ($e = 1; $e <= $r['ebenen']; $e++) {
      $m["R:{$r['id']}:$e"] = self::codeForm("PLATZ-{$r['id']}$e");
      for ($f = 1; $f <= ($r['faecher'] ?? 0); $f++) $m["R:{$r['id']}:$e:$f"] = self::codeForm("PLATZ-{$r['id']}$e-$f");
    }
    foreach ($lager['orte'] as $o) $m["O:{$o['id']}"] = self::codeForm("PLATZ-O-{$o['id']}");
    return $m;
  }
  /**
   * Regale und Orte ändern. Kennungen kleben auf Etiketten: Sie bleiben, wie sie sind, und kein neuer Platz darf wie ein anderer heißen.
   * $belegt: Plätze, an denen etwas liegt
   */
  public static function lager(array $alt, array $neu, array $belegt): array {
    $sauber = ['regale' => [], 'orte' => []];
    foreach (['regale', 'orte'] as $was) {
      $vorher = array_map('strval', array_column($alt[$was], 'id'));
      $da = []; $letzte = -1;
      foreach (is_array($neu[$was] ?? null) ? array_values($neu[$was]) : [] as $x) {
        $id = is_array($x) && is_string($x['id'] ?? null) ? $x['id'] : '';
        $bekannt = in_array($id, $vorher, true);
        if (in_array($id, $da, true) || (!$bekannt && !preg_match($was === 'regale' ? '/^[A-Z][A-Z0-9]{0,2}$/D' : '/^[a-z0-9]{1,12}$/D', $id))) nein(400, 'kennung', $was === 'regale' ? 'Die Kennung braucht 1 bis 3 Zeichen, beginnt mit einem Buchstaben und darf nur einmal vorkommen, z. B. „C“.' : 'Die Kennung des Ortes stimmt nicht.');
        $stelle = $bekannt ? array_search($id, $vorher, true) : count($vorher);
        if ($stelle < $letzte) nein(400, 'reihenfolge', 'Neue Regale und Orte kommen immer ans Ende der Liste.'); // sonst meint ein altes Etikett plötzlich ein anderes Fach
        $letzte = $stelle;
        $da[] = $id;
        $name = text($x, 'name', 60);
        if ($name === '') nein(400, 'name', 'Der Name fehlt.');
        $e = ['id' => $id, 'name' => $name];
        if ($was === 'regale') {
          $e['ebenen'] = zahl($x['ebenen'] ?? null) ?? 0;
          if ($e['ebenen'] < 1 || $e['ebenen'] > 50) nein(400, 'ebenen', 'Ein Regal hat 1 bis 50 Ebenen.');
          $f = array_key_exists('faecher', $x) ? zahl($x['faecher']) ?? 0 : 1;
          if ($f < 1 || $f > 30) nein(400, 'faecher', 'Eine Ebene hat 1 bis 30 Fächer nebeneinander.');
          if ($f > 1) $e['faecher'] = $f;
        }
        $sauber[$was][] = $e;
      }
    }
    $plaetze = self::plaetze($sauber); $vorher = self::plaetze($alt);
    foreach ($belegt as $p) if (isset($vorher[$p]) && !isset($plaetze[$p])) nein(409, 'noch_belegt', 'Auf „' . self::platzText($p, $alt) . '“ liegt noch etwas. Räumt es zuerst um.', ['platz' => $p]);
    foreach ($plaetze as $p => $form) if (!isset($vorher[$p])) foreach ($plaetze as $q => $andere) if ($p !== $q && $form === $andere) nein(409, 'verwechselbar', 'Das Etikett von „' . self::platzText($p, $sauber) . '“ wäre dasselbe wie von „' . self::platzText($q, $sauber) . '“. Nehmt bitte eine andere Kennung.');
    return $sauber;
  }
}
