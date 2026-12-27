<?php
/*
 * Einstieg. Jede Version liegt in ihrem eigenen Ordner unter programm/, aktuell.txt nennt die gültige.
 * So wechselt der Server beim Veröffentlichen in einem einzigen Schritt, nie mit halb hochgeladenen Dateien.
 */
declare(strict_types=1);
ini_set('display_errors', '0');
$version = trim((string) @file_get_contents(__DIR__ . '/aktuell.txt'));
$start = __DIR__ . "/programm/$version/start.php";
if (PHP_VERSION_ID < 80100 || !preg_match('/^[a-z0-9][a-z0-9.-]{0,60}$/i', $version) || !is_file($start)) {
  http_response_code(503);
  header('Content-Type: application/json; charset=utf-8');
  echo '{"art":"server","fehler":"Der Server ist noch nicht fertig eingerichtet."}';
  exit;
}
require $start;
