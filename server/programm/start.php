<?php
/*
 * Server des Verleihs: Schnittstelle für Tablets, Laptops, Smartphones und den Katalog. Beschreibung: docs/schnittstelle.md
 * Läuft auf normalem Webspace mit PHP ab 8.1 und SQLite. Namen und Freitexte kommen nur verschlüsselt an (siehe Geheim in Regeln.php).
 */
declare(strict_types=1);
date_default_timezone_set('Europe/Berlin');
foreach (['Werkzeug', 'Datenbank', 'Regeln', 'Zugang', 'Bestand', 'Probe', 'Schnittstelle'] as $teil) require_once __DIR__ . "/$teil.php";

$einstellungen = array_merge(['app_adressen' => [], 'adresse' => ''], is_file(__DIR__ . '/einstellungen.php') ? (array) require __DIR__ . '/einstellungen.php' : []);
$ordner = getenv('VERLEIH_ORDNER') ?: dirname(__DIR__, 2) . '/daten';
Schnittstelle::antworten($ordner, $einstellungen);
