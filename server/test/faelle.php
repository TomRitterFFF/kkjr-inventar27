<?php
/* Spielt die gemeinsamen Prüffälle gegen die Regeln des Servers durch und gibt die Antworten als JSON aus */
declare(strict_types=1);
require __DIR__ . '/../programm/Werkzeug.php';
require __DIR__ . '/../programm/Regeln.php';
$f = json_decode((string) file_get_contents(__DIR__ . '/../../kern/prueffaelle/regeln.json'), true);
function antwort(callable $tun): array { try { return ['ergebnis' => $tun()]; } catch (Nein $e) { return ['absage' => $e->art, 'text' => $e->getMessage(), 'mehr' => (object) $e->mehr]; } }
function zurueck(array $r): array { return ['mengen' => (object) $r['mengen']] + ($r['verbraucht'] ? ['verbraucht' => (object) $r['verbraucht']] : []) + ['status' => (object) $r['status']]; }
echo json_encode([
  'ausleihe' => array_map(fn ($x) => antwort(fn () => (object) Regeln::ausleihe($x['positionen'], $x['bestand'])), $f['ausleihe']),
  'rueckgabe' => array_map(fn ($x) => antwort(fn () => zurueck(Regeln::rueckgabe($x['positionen'], $x['offen']))), $f['rueckgabe']),
  'ausleiheNachtrag' => array_map(fn ($x) => antwort(function () use ($x) { $r = Regeln::ausleiheNachtrag($x['positionen'], $x['bestand']); return ['mengen' => (object) $r['mengen'], 'klaeren' => $r['klaeren']]; }), $f['ausleiheNachtrag']),
  'rueckgabeNachtrag' => array_map(fn ($x) => antwort(function () use ($x) { $r = Regeln::rueckgabeNachtrag($x['positionen'], $x['offen']); return zurueck($r) + ['klaeren' => $r['klaeren']]; }), $f['rueckgabeNachtrag']),
  'freiImZeitraum' => array_map(fn ($x) => antwort(fn () => Regeln::freiImZeitraum($x['gegenstand'], $x['ausleihen'], $x['vormerkungen'], $x['von'], $x['bis'], $x['heute'])), $f['freiImZeitraum']),
  'reservierung' => array_map(fn ($x) => antwort(fn () => Regeln::reservierung($x['von'], $x['bis'], $x['mengen'], $x['heute'])), $f['reservierung']),
  'nichtDabei' => array_map(fn ($x) => antwort(fn () => Regeln::nichtDabei($x['inhalt'], $x['mengen'])), $f['nichtDabei']),
  'gesamtzahl' => array_map(fn ($x) => antwort(fn () => Regeln::gesamtzahl($x['neu'], $x['ausgeliehen'])), $f['gesamtzahl']),
  'code' => array_map(fn ($x) => antwort(fn () => ['code' => Regeln::code($x['code']), 'form' => Regeln::codeForm($x['code'])]), $f['code']),
  'gesperrt' => array_map(fn ($x) => antwort(fn () => Regeln::gesperrt($x['pruefungen'], $x['heute'])), $f['gesperrt']),
  'scanFormen' => array_map(fn ($x) => antwort(fn () => Regeln::scanFormen($x['code'])), $f['scanFormen']),
  'platz' => array_map(fn ($x) => antwort(function () use ($x) { $p = Regeln::platzAusCode(Regeln::codeForm($x['code']), $x['lager']); return $p === null ? null : ['platz' => $p, 'text' => Regeln::platzText($p, $x['lager'])]; }), $f['platz']),
  'fachVon' => array_map(fn ($x) => antwort(fn () => Regeln::fachVon($x['platz'])), $f['fachVon']),
  'platzText' => array_map(fn ($x) => antwort(fn () => Regeln::platzText($x['platz'], $x['lager'])), $f['platzText']),
  'naechsterCode' => array_map(fn ($x) => antwort(fn () => Regeln::naechsterCode($x['praefix'], $x['codes'])), $f['naechsterCode']),
  'familie' => array_map(fn ($x) => antwort(fn () => Regeln::familie($x['hex'])), $f['familie']),
  'lichtadresse' => array_map(fn ($x) => antwort(fn () => Regeln::lichtadresse($x['adresse'])), $f['lichtadresse']),
  'pin' => array_map(fn ($x) => antwort(fn () => Regeln::pin($x['pin'])), $f['pin']),
  'lager' => array_map(fn ($x) => antwort(fn () => Regeln::lager($x['alt'], $x['neu'], $x['belegt'])), $f['lager']),
], JSON_UNESCAPED_UNICODE);
