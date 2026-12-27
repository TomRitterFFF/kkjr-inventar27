<?php
declare(strict_types=1);

/**
 * Öffnet eine SQLite-Datei, baut sie bei Bedarf um und sichert sie.
 * Umbauten sind immer nur ergänzend und stehen in einer Liste: Eintrag n hebt von Fassung n auf n+1. Alte Einträge nie ändern.
 */
final class Datenbank {
  const TAGESSTAENDE = 14;
  const VOR_UMBAU = 5;

  public static function ordner(string $o): string {
    if (!is_dir($o) && !@mkdir($o, 0700, true) && !is_dir($o)) throw new RuntimeException('Der Ordner für die Daten lässt sich nicht anlegen.');
    return $o;
  }

  public static function oeffnen(string $ordner, string $name, array $umbauten): PDO {
    self::ordner($ordner);
    if (!is_file("$ordner/.htaccess")) file_put_contents("$ordner/.htaccess", "Require all denied\n");
    $db = self::verbinden(self::datei($ordner, $name));
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() < count($umbauten)) self::umbauen($db, $ordner, $name, $umbauten);
    return $db;
  }

  /** Der Name hat einen zufälligen Teil: Selbst wenn die Sperre des Ordners fehlt, lässt sich die Datei nicht erraten */
  private static function datei(string $ordner, string $name): string {
    $da = glob("$ordner/$name-*.sqlite") ?: [];
    if ($da) return $da[0];
    $sperre = fopen("$ordner/anlegen.lock", 'c');
    flock($sperre, LOCK_EX);
    $da = glob("$ordner/$name-*.sqlite") ?: [];
    if (!$da) { $da = ["$ordner/$name-" . bin2hex(random_bytes(12)) . '.sqlite']; touch($da[0]); chmod($da[0], 0600); }
    flock($sperre, LOCK_UN);
    return $da[0];
  }

  private static function verbinden(string $datei): PDO {
    $db = new PDO("sqlite:$datei", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_TIMEOUT => 8]);
    // Kein WAL: Das verträgt sich nicht mit Netzlaufwerken, und ob der Webspace eines benutzt, wissen wir nicht. FULL: bestätigt heißt gespeichert
    $db->exec('PRAGMA busy_timeout = 8000; PRAGMA foreign_keys = ON; PRAGMA synchronous = FULL');
    return $db;
  }

  private static function umbauen(PDO $db, string $ordner, string $name, array $umbauten): void {
    $sperre = fopen("$ordner/umbau.lock", 'c');
    flock($sperre, LOCK_EX);
    try {
      $ist = (int) $db->query('PRAGMA user_version')->fetchColumn();
      if ($ist >= count($umbauten)) return;
      if ($ist > 0) self::kopie($db, $ordner, "$name-vor-umbau", self::VOR_UMBAU);
      schreibend($db, function () use ($db, $umbauten, $ist) {
        for ($i = $ist; $i < count($umbauten); $i++) $db->exec($umbauten[$i]);
        $db->exec('PRAGMA user_version = ' . count($umbauten));
      });
    } finally { flock($sperre, LOCK_UN); }
  }

  /** Vollständige Kopie. Sie zählt erst, wenn sie sich öffnen und prüfen lässt */
  public static function kopie(PDO $db, string $ordner, string $art, int $behalten): string {
    $ziel = self::ordner("$ordner/staende");
    $datei = "$ziel/$art-" . date('Y-m-d_H-i-s') . '-' . bin2hex(random_bytes(8)) . '.sqlite';
    $db->exec('VACUUM INTO ' . $db->quote("$datei.neu"));
    $probe = self::verbinden("$datei.neu");
    $gut = $probe->query('PRAGMA quick_check')->fetchColumn() === 'ok';
    $probe = null;
    if (!$gut) { @unlink("$datei.neu"); throw new RuntimeException('Die Sicherung lässt sich nicht lesen.'); }
    chmod("$datei.neu", 0600);
    rename("$datei.neu", $datei);
    $alle = glob("$ziel/$art-*.sqlite") ?: [];
    sort($alle);
    foreach (array_slice($alle, 0, -$behalten) as $alt) @unlink($alt);
    return $datei;
  }

  /** Einmal am Tag, vor der ersten Änderung. Klappt es nicht, wird trotzdem gebucht; die Statusseite zeigt es rot */
  public static function tagesstand(PDO $db, string $ordner, string $name): void {
    if (glob("$ordner/staende/$name-tag-" . heute() . '_*.sqlite')) return;
    $sperre = fopen("$ordner/tagesstand.lock", 'c');
    if (!flock($sperre, LOCK_EX | LOCK_NB)) return;
    try {
      if (!glob("$ordner/staende/$name-tag-" . heute() . '_*.sqlite')) self::kopie($db, $ordner, "$name-tag", self::TAGESSTAENDE);
    } catch (Throwable $e) { error_log('Verleih: Tagesstand fehlgeschlagen: ' . $e->getMessage()); }
    flock($sperre, LOCK_UN);
  }
  public static function letzterStand(string $ordner, string $name): ?string {
    $alle = glob("$ordner/staende/$name-tag-*.sqlite") ?: [];
    sort($alle);
    return $alle && preg_match('/-tag-(\d{4}-\d\d-\d\d)_(\d\d)-(\d\d)-(\d\d)-/', (string) end($alle), $m) ? "$m[1] $m[2]:$m[3]:$m[4]" : null;
  }
}

/** Alles oder nichts. IMMEDIATE: Wer ändert, steht an. Deshalb bekommt das letzte Stück immer genau einer */
function schreibend(PDO $db, callable $tun): mixed {
  $db->exec('BEGIN IMMEDIATE');
  try { $r = $tun(); $db->exec('COMMIT'); return $r; } catch (Throwable $e) { try { $db->exec('ROLLBACK'); } catch (Throwable) { /* schon zurückgerollt */ } throw $e; }
}
/** Mehrere Abfragen aus demselben Augenblick */
function lesend(PDO $db, callable $tun): mixed {
  $db->exec('BEGIN');
  try { return $tun(); } finally { $db->exec('COMMIT'); }
}
function merker(PDO $db, string $name): ?string { $v = frage($db, 'SELECT wert FROM merker WHERE name = ?', [$name])->fetchColumn(); return $v === false ? null : (string) $v; }
function merken(PDO $db, string $name, string $wert): void { frage($db, 'INSERT INTO merker VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET wert = excluded.wert', [$name, $wert]); }
