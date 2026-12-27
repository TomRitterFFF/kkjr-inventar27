<?php
declare(strict_types=1);

/** Erfundene Daten zum Üben und für den Lasttest. Gibt es nur im Bereich „probe“ */
final class Probe {
  const DINGE = [
    ['Beamer', 1, 'Für Filmabende, mit HDMI-Kabel.'], ['Fußball', 4, 'Größe 5.'], ['Frisbee', 6, null], ['Wikinger-Schach', 2, 'Für 2 bis 12 Leute.'], ['Kabeltrommel 25 m', 3, null],
    ['Pavillon 3×3 m', 2, 'Aufbau zu zweit in 10 Minuten.'], ['Bierzeltgarnitur', 8, '1 Tisch, 2 Bänke.'], ['Funkmikrofon', 2, null], ['Bluetooth-Lautsprecher', 1, 'Akku hält etwa 8 Stunden.'], ['Bastelscheren', 24, null],
    ['Buttonmaschine', 1, 'Rohlinge bitte selbst mitbringen.'], ['Lichterkette 20 m', 5, null], ['Slackline', 1, 'Nur an dicken Bäumen, mit Baumschutz.'], ['Springseil', 10, null],
  ];
  public static function neu(Bestand $b, string $umfang): array {
    $db = $b->db;
    return schreibend($db, function () use ($db, $umfang) {
      foreach ([...Bestand::INHALT, 'auftraege'] as $t) $db->exec("DELETE FROM $t");
      merken($db, 'stand', '1');
      merken($db, 'reihe', bin2hex(random_bytes(6)));
      merken($db, 'katalog', 'offen');
      frage($db, "INSERT INTO einstellungen (name, inhalt, stand) VALUES ('lager', ?, 1)", [json_encode(['regale' => [['id' => 'A', 'name' => 'Regal A', 'ebenen' => 5], ['id' => 'B', 'name' => 'Regal B', 'ebenen' => 5]], 'orte' => []])]);
      foreach ([['BOX-0001', 'Spielekiste Outdoor', 'R:A:1'], ['BOX-0002', 'Technik & Musik', 'R:B:3']] as $i => [$code, $name, $platz]) {
        frage($db, 'INSERT INTO boxen (id, code, name, platz, stand) VALUES (?, ?, ?, ?, 1)', [$i + 1, $code, $name, $platz]);
        frage($db, 'INSERT INTO codes VALUES (?, ?, ?)', [$code, 'box', $i + 1]);
      }
      $zahl = $umfang === 'gross' ? 400 : count(self::DINGE);
      for ($i = 0; $i < $zahl; $i++) {
        [$name, $menge, $text] = self::DINGE[$i % count(self::DINGE)];
        if ($i >= count(self::DINGE)) $name .= ' ' . (intdiv($i, count(self::DINGE)) + 1);
        $code = sprintf('ART-%04d', $i + 1);
        frage($db, 'INSERT INTO gegenstaende (id, code, name, gesamtzahl, beschreibung, box, stand) VALUES (?, ?, ?, ?, ?, ?, 1)', [$i + 1, $code, $name, $menge, $text, [1 => 1, 2 => 1, 4 => 2, 7 => 2][$i] ?? null]);
        frage($db, 'INSERT INTO codes VALUES (?, ?, ?)', [$code, 'gegenstand', $i + 1]);
      }
      return ['gegenstaende' => $zahl];
    });
  }
}
