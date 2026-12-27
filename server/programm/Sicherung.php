<?php
declare(strict_types=1);

/**
 * Kopien außerhalb des Servers und Zurückholen. Eine Kopie enthält alles, Namen und Notizen aber nur verschlüsselt. Mit dem
 * Wiederherstellungsschlüssel vom Papier lässt sie sich auch auf einem neuen Server wieder einlesen (importieren/sicherung.ts).
 */
final class Sicherung {
  private PDO $db;
  public function __construct(private Bestand $b) { $this->db = $b->db; }

  /** Alle Zeilen in der Form, die auch die Übernahme versteht */
  public function holen(string $schloss, ?string $notTresor): array {
    return lesend($this->db, function () use ($schloss, $notTresor) {
      $zeilen = [];
      foreach (Uebernahme::SPALTEN as $tabelle => $spalten) foreach ($this->db->query('SELECT ' . implode(', ', array_keys($spalten)) . " FROM $tabelle ORDER BY rowid") as $z) $zeilen[] = [$tabelle, array_filter($z, fn ($v) => $v !== null)];
      return ['art' => 'Verleih-Sicherung', 'fassung' => 1, 'zeit' => date('c'), 'bereich' => $this->b->bereich, 'schloss' => $schloss, 'notTresor' => $notTresor, 'zeilen' => $zeilen,
        'fotos' => $this->db->query('SELECT foto FROM gegenstaende WHERE foto IS NOT NULL UNION SELECT foto FROM boxen WHERE foto IS NOT NULL UNION SELECT foto FROM bilder WHERE foto IS NOT NULL')->fetchAll(PDO::FETCH_COLUMN)];
    });
  }

  /** Tagesstände auf dem Server: Zeitpunkt => Datei */
  private function staende(): array {
    $r = [];
    foreach (glob("{$this->b->ordner}/staende/bestand-{$this->b->bereich}-tag-*.sqlite") ?: [] as $f) if (preg_match('/-tag-(\d{4}-\d\d-\d\d)_(\d\d)-(\d\d)-(\d\d)-/', $f, $m)) $r["$m[1] $m[2]:$m[3]:$m[4]"] = $f;
    krsort($r);
    return $r;
  }
  public function liste(): array {
    return ['staende' => array_map(function (string $zeit, string $f) {
      $s = new PDO("sqlite:$f", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
      $n = fn (string $sql): int => (int) $s->query($sql)->fetchColumn();
      return ['zeit' => $zeit, 'boxen' => $n('SELECT COUNT(*) FROM boxen WHERE geloescht = 0'), 'gegenstaende' => $n('SELECT COUNT(*) FROM gegenstaende WHERE geloescht = 0'), 'ausgeliehen' => $n("SELECT COUNT(*) FROM vorgaenge WHERE art = 'ausleihe' AND status IN ('offen', 'teilweise')")];
    }, array_keys($s = $this->staende()), $s)];
  }
  /** Einen Tagesstand zurückholen. Vorher entsteht eine Kopie vom jetzigen Stand, ersetzt wird alles oder nichts */
  public function zurueckholen(array $d, array $ich): array {
    $datei = $this->staende()[text($d, 'stand')] ?? nein(404, 'gibt_es_nicht', 'Diesen Tagesstand gibt es nicht mehr.');
    // Kommt derselbe Auftrag noch einmal, ist schon ersetzt: Eine weitere Kopie würde nur die wichtige verdrängen
    if (!frage($this->db, 'SELECT 1 FROM auftraege WHERE nummer = ?', [text($d, 'auftrag', 40)])->fetchColumn()) Datenbank::kopie($this->db, $this->b->ordner, "bestand-{$this->b->bereich}-vor-zurueckholen", Datenbank::VOR_UMBAU);
    $this->db->exec('ATTACH ' . $this->db->quote($datei) . ' AS alt');
    try {
      return $this->b->auftrag($d, $ich, function (string $nr, int $stand) {
        $this->db->exec('PRAGMA defer_foreign_keys = ON');
        foreach (Bestand::INHALT as $t) $this->db->exec("DELETE FROM main.$t");
        $spalten = fn (string $wo, string $t): array => array_column($this->db->query("PRAGMA $wo.table_info($t)")->fetchAll(), 'name');
        foreach (array_reverse(Bestand::INHALT) as $t) {
          $s = implode(', ', array_intersect($spalten('main', $t), $spalten('alt', $t))); // ein älterer Stand kennt neuere Spalten noch nicht
          if ($s !== '') $this->db->exec("INSERT INTO main.$t ($s) SELECT $s FROM alt.$t");
        }
        if ($this->db->query('PRAGMA main.foreign_key_check')->fetch()) nein(422, 'verweis', 'Dieser Tagesstand ist beschädigt. Es wurde nichts geändert.');
        merken($this->db, 'reihe', bin2hex(random_bytes(6)));
        return ['ok' => true];
      });
    } finally { $this->db->exec('DETACH alt'); }
  }
}
