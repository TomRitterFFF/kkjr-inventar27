<?php
/* Prüft Umbau und Sicherung der Datenbank: ergänzen ohne Verlust, vorher eine Kopie, bei Fehlern bleibt alles beim Alten, Rückweg auf die alte Fassung */
declare(strict_types=1);
date_default_timezone_set('Europe/Berlin');
foreach (['Werkzeug', 'Datenbank', 'Regeln', 'Bestand'] as $t) require __DIR__ . "/../programm/$t.php";
$o = $argv[1];
$pruef = function (bool $gut, string $was) { if (!$gut) { echo "FEHLER: $was\n"; exit(1); } echo "OK $was\n"; };
$eins = ["CREATE TABLE t (a TEXT); INSERT INTO t VALUES ('alt')"];
$db = Datenbank::oeffnen($o, 'x', $eins);
$pruef(!glob("$o/staende/*"), 'neu angelegt: nichts zu sichern');
$db = null;
try { Datenbank::oeffnen($o, 'x', [...$eins, 'ALTER TABLE t ADD COLUMN b TEXT; QUATSCH']); $pruef(false, 'fehlerhafter Umbau muss auffallen'); } catch (PDOException) { }
$db = Datenbank::oeffnen($o, 'x', $eins);
$pruef(count($db->query('PRAGMA table_info(t)')->fetchAll()) === 1, 'fehlerhafter Umbau hinterlässt nichts');
$db = Datenbank::oeffnen($o, 'x', [...$eins, "ALTER TABLE t ADD COLUMN b TEXT NOT NULL DEFAULT 'neu'"]);
$pruef($db->query('SELECT a, b FROM t')->fetch() === ['a' => 'alt', 'b' => 'neu'], 'Umbau ergänzt, Daten bleiben');
$kopien = glob("$o/staende/x-vor-umbau-*.sqlite");
$pruef(count($kopien) >= 1 && (new PDO("sqlite:$kopien[0]"))->query('SELECT a FROM t')->fetchColumn() === 'alt', 'Kopie vor dem Umbau ist lesbar');
$db = Datenbank::oeffnen($o, 'x', $eins);
$pruef($db->query('SELECT a FROM t')->fetchColumn() === 'alt', 'die vorige Programmfassung läuft weiter');
for ($i = 0; $i < 8; $i++) Datenbank::kopie($db, $o, 'viele', 3);
$pruef(count(glob("$o/staende/viele-*.sqlite")) === 3, 'alte Kopien werden aufgeräumt');
Datenbank::tagesstand($db, $o, 'x'); Datenbank::tagesstand($db, $o, 'x');
$pruef(count(glob("$o/staende/x-tag-*.sqlite")) === 1 && str_starts_with((string) Datenbank::letzterStand($o, 'x'), heute()), 'genau ein Tagesstand');
$pruef(!glob("$o/staende/*.neu"), 'keine halben Dateien');
// Jede Tabelle des echten Bestands lässt sich von null an aufbauen
$b = new Bestand($o, 'echt', 'x');
$pruef(count($b->lesen('')['gegenstaende']) === 0, 'leerer Bestand lesbar');
// Ein Bestand aus der ersten Fassung mit Daten, geöffnet von der heutigen
$db = Datenbank::oeffnen($o, 'bestand-probe', array_slice(Bestand::UMBAUTEN, 0, 1));
$db->exec("INSERT INTO boxen (id, code, name, platz, stand) VALUES (1, 'BOX-0001', 'Kiste', 'R:A:1', 1); INSERT INTO gegenstaende (id, code, name, gesamtzahl, box, stand) VALUES (1, 'ART-0001', 'Ball', 3, 1, 1)");
$alt = $db->query('SELECT id, code, name, gesamtzahl, box FROM gegenstaende')->fetchAll();
$db = null;
$b = new Bestand($o, 'probe', 'x');
$pruef($b->db->query('SELECT id, code, name, gesamtzahl, box FROM gegenstaende')->fetchAll() === $alt && $b->lesen('')['gegenstaende'][0]['frei'] === 3, 'Bestand aus Stufe 1 und 2 bleibt beim Umbau erhalten');
