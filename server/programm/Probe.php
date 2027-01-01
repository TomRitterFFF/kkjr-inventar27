<?php
declare(strict_types=1);

/** Erfundene Daten zum Üben und für den Lasttest. Gibt es nur im Bereich „probe“ */
final class Probe {
  const DINGE = [
    ['Beamer', 1, 'Für Filmabende, mit HDMI-Kabel.'], ['Fußball', 4, 'Größe 5.'], ['Frisbee', 6, null], ['Wikinger-Schach', 2, 'Für 2 bis 12 Leute.'], ['Kabeltrommel 25 m', 3, null],
    ['Pavillon 3×3 m', 2, 'Aufbau zu zweit in 10 Minuten.'], ['Bierzeltgarnitur', 8, '1 Tisch, 2 Bänke.'], ['Funkmikrofon', 2, null], ['Bluetooth-Lautsprecher', 1, 'Akku hält etwa 8 Stunden.'], ['Bastelscheren', 24, null],
    ['Buttonmaschine', 1, 'Rohlinge bitte selbst mitbringen.'], ['Lichterkette 20 m', 5, null], ['Slackline', 1, 'Nur an dicken Bäumen, mit Baumschutz.'], ['Springseil', 10, null],
    ['Knete', 12, 'Dose je 150 g.'], ['Sprühdose Rot', 6, null], ['100 Spiele ohne Material', 1, 'Zum Nachlesen für Gruppenstunden.'], ['Der lange Weg nach Hause', 1, 'Abenteuerfilm, 98 Minuten.'],
  ];
  /** Nummer in DINGE => Box oder Platz und weitere Angaben */
  const LIEGT = [0 => 'R:B:2', 1 => 1, 2 => 1, 3 => 'R:A:2', 4 => 2, 5 => 'R:B:1', 6 => 'R:B:1', 7 => 2, 8 => 'R:B:2', 9 => 'R:A:3', 10 => 'R:A:3', 11 => 'R:B:4', 12 => 'R:A:2', 13 => 'R:A:2', 14 => 3, 15 => 3, 16 => 'R:A:5', 17 => 'R:A:5'];
  const MEHR = [0 => ['anschaffung' => '2023-05-12', 'preis' => 549.9, 'foerderer_id' => 1], 5 => ['anschaffung' => '2022-04-01', 'preis' => 389.0, 'foerderer_id' => 1], 14 => ['verbrauch' => true, 'mindestbestand' => 20], 15 => ['verbrauch' => true, 'art' => 'spray', 'farbe' => ['name' => 'Rot', 'hex' => '#c62828']], 16 => ['art' => 'buch', 'buch' => ['autoren' => 'Ein Beispiel-Team', 'seiten' => 120]], 17 => ['art' => 'film', 'film' => ['fsk' => 12, 'jahr' => 2019]]];
  /** Farbnummer, Farbname, Farbton, Anzahl, Box oder Fach im Graffitiregal, Mindestbestand. Baby Blue liegt absichtlich an zwei Stellen, in Fach 3 der Ebene 5 stehen zwei Marken, Stealth füllt zwei Fächer */
  const DOSEN = [
    ['G5020', 'Baby Blue', '#6fc8e6', 4, 'R:G:5:1', 4],
    ['G5020', 'Baby Blue', '#6fc8e6', 2, 4, 4],
    ['1000', '100% Yellow', '#ffee00', 5, 4, 3],
    ['SHOCK 3020', 'Kent Blood Red', '#af151a', 1, 4, 4],
    ['SHOCK 6020', 'Green Dark', '#00612f', 3, 'R:G:4:3', 3],
    ['CLASSIC 5220', 'Denim Stonewashed', '#6598c6', 4, 'R:G:5:2', 0],
    ['LP-181', 'Kalmar', '#c9a7cb', 2, 'R:G:5:3', 0],
    ['G7070', 'Stealth', '#313c3f', 6, 'R:G:1:8', 0],
    ['G2020', 'Creme Orange', '#f9c173', 3, 'R:G:7:5', 0],
    ['G6260', 'Aqua', '#0086a2', 2, 'R:G:5:3', 6],
  ];
  const PLAN = ['raeume' => [['id' => 'r1', 'name' => 'Lager', 'x' => 0, 'y' => 0, 'b' => 600, 't' => 400], ['id' => 'r2', 'name' => 'Flur', 'x' => 600, 'y' => 0, 'b' => 250, 't' => 400]],
    'dinge' => [['id' => 'd1', 'art' => 'regal', 'bezug' => 'A', 'name' => 'Regal A', 'x' => 20, 'y' => 60, 'b' => 60, 't' => 300], ['id' => 'd2', 'art' => 'regal', 'bezug' => 'B', 'name' => 'Regal B', 'x' => 200, 'y' => 50, 'b' => 300, 't' => 60],
      ['id' => 'd6', 'art' => 'regal', 'bezug' => 'G', 'name' => 'Graffitiregal', 'x' => 340, 'y' => 335, 'b' => 160, 't' => 50],
      ['id' => 'd3', 'art' => 'moebel', 'name' => 'Tisch', 'x' => 260, 'y' => 220, 'b' => 160, 't' => 80], ['id' => 'd4', 'art' => 'tuer', 'name' => 'Tür', 'x' => 590, 'y' => 270, 'b' => 20, 't' => 90], ['id' => 'd5', 'art' => 'tablet', 'name' => 'Tablet', 'x' => 620, 'y' => 180, 'b' => 20, 't' => 40]]];
  public static function neu(Bestand $b, string $umfang): array {
    $db = $b->db;
    return schreibend($db, function () use ($db, $umfang) {
      foreach ([...Bestand::INHALT, 'auftraege'] as $t) $db->exec("DELETE FROM $t");
      merken($db, 'stand', '1');
      merken($db, 'reihe', bin2hex(random_bytes(6)));
      merken($db, 'katalog', 'offen');
      frage($db, "INSERT INTO einstellungen (name, inhalt, stand) VALUES ('lager', ?, 1)", [json_encode(['regale' => [['id' => 'A', 'name' => 'Regal A', 'ebenen' => 5], ['id' => 'B', 'name' => 'Regal B', 'ebenen' => 5], ['id' => 'G', 'name' => 'Graffitiregal', 'ebenen' => 7, 'faecher' => 8]], 'orte' => []])]);
      foreach ([['BOX-0001', 'Spielekiste Outdoor', 'R:A:1'], ['BOX-0002', 'Technik & Musik', 'R:B:3'], ['BOX-0003', 'Bastelkiste', 'R:A:4'], ['BOX-0004', 'Dosenbox', 'R:B:5']] as $i => [$code, $name, $platz]) {
        frage($db, 'INSERT INTO boxen (id, code, name, platz, stand) VALUES (?, ?, ?, ?, 1)', [$i + 1, $code, $name, $platz]);
        frage($db, 'INSERT INTO codes VALUES (?, ?, ?)', [$code, 'box', $i + 1]);
      }
      $tag = fn (int $n): string => date('Y-m-d', strtotime("+$n days"));
      frage($db, "INSERT INTO einstellungen (name, inhalt, stand) VALUES ('raumplan', ?, 1)", [json_encode(self::PLAN, JSON_UNESCAPED_UNICODE)]);
      $zahl = $umfang === 'gross' ? 400 : count(self::DINGE);
      for ($i = 0; $i < $zahl; $i++) {
        [$name, $menge, $text] = self::DINGE[$i % count(self::DINGE)];
        if ($i >= count(self::DINGE)) $name .= ' ' . (intdiv($i, count(self::DINGE)) + 1);
        $code = sprintf('ART-%04d', $i + 1);
        $ort = self::LIEGT[$i] ?? null;
        frage($db, 'INSERT INTO gegenstaende (id, code, name, gesamtzahl, beschreibung, box, platz, mehr, stand) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)', [$i + 1, $code, $name, $menge, $text, is_int($ort) ? $ort : null, is_string($ort) ? $ort : null, json_encode($i === 4 ? ['pruefungen' => [['id' => 'p1', 'bezeichnung' => 'Elektro-Prüfung', 'faellig' => $tag(12), 'intervall_monate' => 12, 'sperren' => true]]] : (self::MEHR[$i] ?? new stdClass), JSON_UNESCAPED_UNICODE)]);
        frage($db, 'INSERT INTO codes VALUES (?, ?, ?)', [$code, 'gegenstand', $i + 1]);
      }
      foreach ($umfang === 'gross' ? [] : self::DOSEN as $i => [$nr, $farbe, $hex, $menge, $wo, $mindest]) {
        [$marke, $kurz, $linie] = str_starts_with($nr, 'LP-') ? ['loop', 'LOOP', 'LOOP 400 ml'] : ['montana', 'Montana GOLD', 'Montana GOLD 400ml - Colors'];
        $id = ++$zahl; $code = sprintf('ART-%04d', $id);
        frage($db, 'INSERT INTO gegenstaende (id, code, name, gesamtzahl, box, platz, mehr, stand) VALUES (?, ?, ?, ?, ?, ?, ?, 1)', [$id, $code, "$kurz $nr $farbe", $menge, is_int($wo) ? $wo : null, is_string($wo) ? $wo : null,
          json_encode(['verbrauch' => true, 'art' => 'spray', 'farbe' => ['marke' => $marke, 'linie' => $linie, 'code' => $nr, 'name' => $farbe, 'hex' => $hex]] + ($mindest ? ['mindestbestand' => $mindest] : []) + ($nr === 'G7070' ? ['weitere_plaetze' => ['R:G:1:7']] : []))]);
        frage($db, 'INSERT INTO codes VALUES (?, ?, ?)', [$code, 'gegenstand', $id]);
      }
      foreach ([
        ['packliste', 1, ['name' => 'Sommerfest', 'barcode' => 'PAKET-0001', 'beschreibung' => 'Alles für ein Fest im Freien', 'eintraege' => [['typ' => 'box', 'id' => 1], ['typ' => 'artikel', 'id' => 6, 'menge' => 1], ['typ' => 'artikel', 'id' => 7, 'menge' => 4]]]],
        ['anleitung', 1, ['stil' => ['personen' => '2', 'dauer' => '10 Minuten', 'zeichen' => ['wind']], 'titel' => 'Pavillon aufbauen', 'text' => "1. **Gestänge** auslegen\n2. Dach auflegen\n3. Zu zweit hochheben\n4. Heringe einschlagen\n! Bei starkem Wind sofort abbauen\nTipp: Ein Foto vom fertigen Aufbau hilft beim nächsten Mal\n# Vor dem Zurückbringen\n[ ] Alle Heringe sind im Beutel\n[ ] Das Dach ist trocken", 'zu' => [['typ' => 'artikel', 'id' => 6]]]],
        ['mittelgeber', 1, ['name' => 'Beispiel-Stiftung', 'jahr' => '2023', 'zweckbindung_bis' => $tag(700)]],
        ['vormerkung', 1, ['von' => $tag(5), 'bis' => $tag(7), 'status' => 'aktiv', 'positionen' => [['artikel_id' => 6, 'artikel_name' => 'Pavillon 3×3 m', 'menge' => 1], ['artikel_id' => 7, 'artikel_name' => 'Bierzeltgarnitur', 'menge' => 6]]]],
      ] as [$art, $id, $inhalt]) frage($db, 'INSERT INTO eintraege (art, id, inhalt, stand) VALUES (?, ?, ?, 1)', [$art, $id, json_encode($inhalt, JSON_UNESCAPED_UNICODE)]);
      frage($db, "INSERT INTO codes VALUES ('PAKET-0001', 'packliste', 1)");
      return ['gegenstaende' => $zahl];
    });
  }
}
