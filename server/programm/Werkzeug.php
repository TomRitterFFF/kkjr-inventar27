<?php
declare(strict_types=1);

/** Eine Absage mit Kennwort für das Programm (art) und Text für Menschen */
final class Nein extends Exception {
  public function __construct(public int $status, public string $art, string $text, public array $mehr = []) { parent::__construct($text); }
}
function nein(int $status, string $art, string $text, array $mehr = []): never { throw new Nein($status, $art, $text, $mehr); }

function frage(PDO $db, string $sql, array $werte = []): PDOStatement { $s = $db->prepare($sql); $s->execute($werte); return $s; }
function jetzt(): string { return date('Y-m-d H:i:s'); }
function heute(): string { return date('Y-m-d'); }

/** Inhalt der Anfrage, höchstens $max Bytes. Nur einmal lesbar, deshalb gemerkt: Es gilt die Grenze des ersten Aufrufs */
function rumpf(int $max = 200000): string {
  static $t = null;
  if ($t !== null) return $t;
  $t = (string) file_get_contents('php://input', false, null, 0, $max + 1);
  if (strlen($t) > $max) nein(413, 'zu_gross', 'Das ist zu groß.');
  return $t;
}
/** Angaben als JSON. Unbekannte Felder werden abgelehnt: So kann nie versehentlich ein Name unverschlüsselt ankommen */
function angaben(array $erlaubt, int $max = 200000): array {
  $d = json_decode(rumpf($max), true, 12);
  if (!is_array($d)) nein(400, 'unlesbar', 'Die Anfrage ist nicht lesbar.');
  $fremd = array_diff(array_keys($d), $erlaubt);
  if ($fremd) nein(400, 'unbekanntes_feld', 'Unbekannte Angabe: ' . mb_substr((string) reset($fremd), 0, 40));
  return $d;
}
function text(array $d, string $k, int $max = 255): string { return is_string($d[$k] ?? null) ? mb_substr(trim($d[$k]), 0, $max) : ''; }
/** Ganze Zahl ab 0 oder null */
function zahl(mixed $v): ?int { return is_int($v) && $v >= 0 && $v <= 1000000 ? $v : null; }
function datum(mixed $v): ?string {
  if ($v === null || $v === '') return null;
  if (!is_string($v) || !preg_match('/^(\d{4})-(\d\d)-(\d\d)$/', $v, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) nein(400, 'datum', 'Das Datum stimmt nicht.');
  return $v;
}
/** Kurzer Text ohne Sonderzeichen, für Gerätenamen und Versionen */
function schlicht(mixed $v, int $n): string { return mb_substr((string) preg_replace('/[^\p{L}\p{N}_ .:()+-]/u', '', is_scalar($v) ? (string) $v : ''), 0, $n); }

function json(int $status, array $d): never {
  $t = json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
  http_response_code($status);
  header('Content-Type: application/json; charset=utf-8');
  if (strlen($t) > 2000 && !ini_get('zlib.output_compression') && str_contains($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip')) {
    $t = gzencode($t, 5);
    header('Content-Encoding: gzip');
  }
  header('Vary: Origin, Accept-Encoding');
  header('Content-Length: ' . strlen($t));
  echo $t;
  exit;
}
/** Erst vollständig schreiben, dann umbenennen: nie eine halbe Datei */
function ablegen(string $pfad, string $inhalt): void {
  $neu = $pfad . '.' . bin2hex(random_bytes(4)) . '.neu';
  if (@file_put_contents($neu, $inhalt) !== strlen($inhalt)) { @unlink($neu); nein(507, 'voll', 'Der Speicherplatz auf dem Server ist voll.'); }
  chmod($neu, 0600);
  if (!rename($neu, $pfad)) { @unlink($neu); throw new RuntimeException('Umbenennen fehlgeschlagen.'); }
}
