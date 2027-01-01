<?php
/*
 * Server des Verleihs: Schnittstelle für Tablets, Laptops, Smartphones und den Katalog. Beschreibung: docs/schnittstelle.md
 * Läuft auf normalem Webspace mit PHP ab 8.1 und SQLite. Namen und Freitexte kommen nur verschlüsselt an (siehe Geheim in Regeln.php).
 */
declare(strict_types=1);
// Fehlt dem Webspace etwas, lieber gleich klar sagen als mitten in einer Buchung scheitern
$fehlt = array_values(array_filter(['mbstring', 'pdo_sqlite', 'json', 'hash'], fn (string $e): bool => !extension_loaded($e)));
if ($fehlt) {
  http_response_code(503);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode(['art' => 'server', 'fehler' => 'Dem Webspace fehlt die PHP-Erweiterung ' . implode(', ', $fehlt) . '.']);
  exit;
}
date_default_timezone_set('Europe/Berlin');
foreach (['Werkzeug', 'Datenbank', 'Regeln', 'Zugang', 'Schluesselwechsel', 'Bestand', 'Angaben', 'Verwaltung', 'Unterwegs', 'Uebernahme', 'Sicherung', 'Post', 'Mitglieder', 'Probe', 'Generalprobe', 'Schnittstelle'] as $teil) require_once __DIR__ . "/$teil.php";

$einstellungen = array_merge(['app_adressen' => [], 'adresse' => ''], is_file(__DIR__ . '/einstellungen.php') ? (array) require __DIR__ . '/einstellungen.php' : []);
$ordner = getenv('VERLEIH_ORDNER') ?: dirname(__DIR__, 2) . '/daten';
Schnittstelle::antworten($ordner, $einstellungen);
