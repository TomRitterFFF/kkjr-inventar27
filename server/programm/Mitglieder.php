<?php
declare(strict_types=1);

/**
 * Mails an Ausleihende, nur wenn sie es am Tablet selbst möchten: eine Erinnerung an die Rückgabe oder der Katalog.
 * Die Adresse für die Erinnerung liegt in einer eigenen Datei, nie in Tagesständen oder Kopien, und nirgends ist sie zu sehen. Gelöscht wird
 * sie, BEVOR die Mail rausgeht: Nach dem Versand, nach einem Fehlschlag und nach früherer Rückgabe ist sie also immer weg.
 * Die Adresse für den Katalog wird gar nicht gespeichert.
 */
final class Mitglieder {
  const ARTEN = ['erinnerung', 'katalog'];
  const JE_STUNDE = 20;
  const AB_UHR = 8;
  const BIS_UHR = 20;
  const UMBAUTEN = ["CREATE TABLE erinnerungen (bereich TEXT NOT NULL, auftrag TEXT NOT NULL, an TEXT NOT NULL, seit INTEGER NOT NULL, PRIMARY KEY (bereich, auftrag));
    CREATE TABLE verschickt (nummer TEXT PRIMARY KEY, zeit INTEGER NOT NULL)"];
  private ?PDO $db = null;
  public function __construct(private string $ordner, private Post $post) {}
  /** secure_delete: Gelöschtes wird in der Datei überschrieben */
  private function db(): PDO { if (!$this->db) { $this->db = Datenbank::oeffnen($this->ordner, 'erinnerungen', self::UMBAUTEN); $this->db->exec('PRAGMA secure_delete = ON'); } return $this->db; }

  private function adresse(array $d, string $art): string {
    if (!in_array($art, $this->post->einstellung()['mitglieder'], true)) nein(403, 'mail_aus', 'Das ist gerade ausgeschaltet.');
    $an = is_string($d['an'] ?? null) ? trim($d['an']) : '';
    if (strlen($an) > 120 || !filter_var($an, FILTER_VALIDATE_EMAIL)) nein(400, 'mail', 'Diese Adresse stimmt noch nicht ganz. Schau bitte noch einmal nach.');
    return $an;
  }
  /** Zählt jeden Wunsch nur einmal und bremst. Gemerkt wird nur eine Zufallsnummer, nie die Adresse. false: war schon da */
  private function zaehlen(array $d): bool {
    $nr = text($d, 'auftrag', 40); if ($nr === '') nein(400, 'auftrag', 'Die Auftragsnummer fehlt.');
    frage($this->db(), 'DELETE FROM verschickt WHERE zeit < ?', [time() - 3600]);
    if (frage($this->db(), 'SELECT 1 FROM verschickt WHERE nummer = ?', [$nr])->fetchColumn()) return false;
    if ((int) $this->db()->query('SELECT COUNT(*) FROM verschickt')->fetchColumn() >= self::JE_STUNDE) nein(429, 'pause', 'Gerade wurden viele Mails bestellt. Versuch es bitte später noch einmal.');
    frage($this->db(), 'INSERT INTO verschickt VALUES (?, ?)', [$nr, time()]);
    return true;
  }

  // ---------- Erinnerung ----------
  /** ausleihe ist die Auftragsnummer der Ausleihe. Nur kurz danach, damit niemand eine fremde Ausleihe trifft */
  public function erinnern(Bestand $b, array $d): array {
    $an = $this->adresse($d, 'erinnerung'); $nr = text($d, 'ausleihe', 40);
    $v = frage($b->db, "SELECT id, rueckgabe_geplant AS bis FROM vorgaenge WHERE auftrag = ? AND art = 'ausleihe' AND status IN ('offen', 'teilweise') AND datum > ?", [$nr, date('Y-m-d H:i:s', time() - 3600)])->fetch();
    if (!$v || !$v['bis']) nein(409, 'zu_spaet', 'Für diese Ausleihe geht das nicht mehr. Schreib dir den Tag bitte selbst auf.');
    schreibend($this->db(), function () use ($d, $b, $nr, $an) { if ($this->zaehlen($d)) frage($this->db(), 'INSERT OR REPLACE INTO erinnerungen VALUES (?, ?, ?, ?)', [$b->bereich, $nr, $an, time()]); });
    return ['ok' => true];
  }
  /** Zurückgegeben, gelöscht oder ersetzt: Die Adresse wird nicht mehr gebraucht. Liefert, was noch offen ist */
  public function aufraeumen(Bestand $b): array {
    $offen = [];
    if (!glob("$this->ordner/erinnerungen-*.sqlite")) return $offen; // noch nie benutzt
    frage($this->db(), 'DELETE FROM erinnerungen WHERE seit < ? OR (bereich != ? AND seit < ?)', [time() - 370 * 86400, $b->bereich, time() - 30 * 86400]);
    foreach (frage($this->db(), 'SELECT auftrag FROM erinnerungen WHERE bereich = ?', [$b->bereich])->fetchAll(PDO::FETCH_COLUMN) as $nr) {
      $v = frage($b->db, "SELECT id, auftrag, rueckgabe_geplant AS bis FROM vorgaenge WHERE auftrag = ? AND art = 'ausleihe' AND status IN ('offen', 'teilweise')", [$nr])->fetch();
      if ($v && $v['bis']) $offen[] = $v; else frage($this->db(), 'DELETE FROM erinnerungen WHERE bereich = ? AND auftrag = ?', [$b->bereich, $nr]);
    }
    return $offen;
  }
  /** Einen Tag vorher, tagsüber. Angestoßen alle paar Minuten, wenn sich ein Gerät meldet */
  public function anstossen(Bestand $b): void {
    try {
      foreach ($this->aufraeumen($b) as $v) {
        if ($v['bis'] > date('Y-m-d', strtotime('+1 day')) || (int) date('G') < self::AB_UHR || (int) date('G') >= self::BIS_UHR) continue;
        $an = schreibend($this->db(), function () use ($b, $v) { // Nur eines der Geräte bekommt sie
          $an = frage($this->db(), 'SELECT an FROM erinnerungen WHERE bereich = ? AND auftrag = ?', [$b->bereich, $v['auftrag']])->fetchColumn();
          frage($this->db(), 'DELETE FROM erinnerungen WHERE bereich = ? AND auftrag = ?', [$b->bereich, $v['auftrag']]);
          return $an;
        });
        if ($an) $this->post->senden([$an], 'erinnerung', ...self::erinnerung($b, $v));
      }
    } catch (Throwable $e) { error_log('Verleih: Erinnerung: ' . $e->getMessage()); }
  }
  public static function erinnerung(Bestand $b, array $v): array {
    $tag = Post::tagText($v['bis']);
    return [Post::vorsatz($b) . "Erinnerung: zurück bis $tag", ($v['bis'] < heute() ? "deine Ausleihe sollte am $tag zurück sein." : "kleine Erinnerung: Deine Ausleihe muss bald zurück.") . "\n\nZurück bis: $tag\nAusleihe Nr. {$v['id']}\n\nBeim Zurückgeben tippst du am Tablet auf „Etwas zurückgeben“."
      . "\n\nDiese Mail hast du dir selbst am Tablet gewünscht. Deine Adresse haben wir jetzt gelöscht. Bitte antworte nicht auf diese Mail, sie kommt von einem Programm."];
  }

  // ---------- Katalog ----------
  public function katalog(Bestand $b, array $d): array {
    $an = $this->adresse($d, 'katalog');
    if (schreibend($this->db(), fn () => $this->zaehlen($d)) && !$this->post->senden([$an], 'katalog', ...self::katalogMail($b))) nein(502, 'mail', 'Die Mail ließ sich nicht verschicken. Versuch es bitte später noch einmal.');
    return ['ok' => true];
  }
  const GRUPPEN = ['Ausstattung' => 'sonst', 'Bücher' => 'buch', 'Filme' => 'film', 'Spraydosen' => 'spray', 'Verbrauchsmaterial' => 'verbrauch'];
  /** Nur, was auch von unterwegs zu sehen sein darf */
  public static function katalogMail(Bestand $b): array {
    $l = array_fill_keys(self::GRUPPEN, []);
    foreach ($b->gegenstaende("g.geloescht = 0 AND g.unterwegs = 1 AND g.status != 'ausgemustert'") as $g) {
      $wo = in_array($g['art'], ['buch', 'film', 'spray'], true) ? $g['art'] : ($g['verbrauch'] ? 'verbrauch' : 'sonst');
      $name = $g['name'] . ($g['art'] === 'film' && $g['fsk'] ? " (ab {$g['fsk']})" : ''); $l[$wo][$name] = ($l[$wo][$name] ?? 0) + $g['gesamtzahl'];
    }
    $teile = [];
    foreach (self::GRUPPEN as $titel => $wo) if ($l[$wo]) { uksort($l[$wo], 'strnatcasecmp'); $teile[] = "$titel\n" . implode("\n", array_map(fn ($name, $n) => "- $name" . ($n > 1 ? ", $n Stück" : ''), array_keys($l[$wo]), $l[$wo])); }
    return [Post::vorsatz($b) . 'Unser Katalog vom ' . date('d.m.Y'), "Das kannst du bei uns ausleihen:\n\n" . ($teile ? implode("\n\n", $teile) : 'Gerade ist nichts eingetragen.') . "\n\nWas gerade frei ist, siehst du am Tablet.\n\nDiese Mail hast du dir selbst am Tablet gewünscht. Deine Adresse haben wir nicht gespeichert. Bitte antworte nicht auf diese Mail, sie kommt von einem Programm."];
  }
}
