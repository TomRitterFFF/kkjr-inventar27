<?php
/* Spielt die gemeinsamen Prüffälle gegen die Regeln des Servers durch und gibt die Antworten als JSON aus */
declare(strict_types=1);
require __DIR__ . '/../programm/Werkzeug.php';
require __DIR__ . '/../programm/Regeln.php';
$f = json_decode((string) file_get_contents(__DIR__ . '/../../kern/prueffaelle/regeln.json'), true);
function antwort(callable $tun): array { try { return ['ergebnis' => $tun()]; } catch (Nein $e) { return ['absage' => $e->art, 'text' => $e->getMessage(), 'mehr' => (object) $e->mehr]; } }
echo json_encode([
  'ausleihe' => array_map(fn ($x) => antwort(fn () => (object) Regeln::ausleihe($x['positionen'], $x['bestand'])), $f['ausleihe']),
  'rueckgabe' => array_map(fn ($x) => antwort(function () use ($x) { $r = Regeln::rueckgabe($x['positionen'], $x['offen']); return ['mengen' => (object) $r['mengen'], 'status' => (object) $r['status']]; }), $f['rueckgabe']),
  'gesamtzahl' => array_map(fn ($x) => antwort(fn () => Regeln::gesamtzahl($x['neu'], $x['ausgeliehen'])), $f['gesamtzahl']),
  'code' => array_map(fn ($x) => antwort(fn () => ['code' => Regeln::code($x['code']), 'form' => Regeln::codeForm($x['code'])]), $f['code']),
  'gesperrt' => array_map(fn ($x) => antwort(fn () => Regeln::gesperrt($x['pruefungen'], $x['heute'])), $f['gesperrt']),
  'scanFormen' => array_map(fn ($x) => antwort(fn () => Regeln::scanFormen($x['code'])), $f['scanFormen']),
  'platz' => array_map(fn ($x) => antwort(function () use ($x) { $p = Regeln::platzAusCode(Regeln::codeForm($x['code']), $x['lager']); return $p === null ? null : ['platz' => $p, 'text' => Regeln::platzText($p, $x['lager'])]; }), $f['platz']),
  'platzText' => array_map(fn ($x) => antwort(fn () => Regeln::platzText($x['platz'], $x['lager'])), $f['platzText']),
  'naechsterCode' => array_map(fn ($x) => antwort(fn () => Regeln::naechsterCode($x['praefix'], $x['codes'])), $f['naechsterCode']),
], JSON_UNESCAPED_UNICODE);
