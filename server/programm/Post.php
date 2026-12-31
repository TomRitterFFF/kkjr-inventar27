<?php
declare(strict_types=1);

/**
 * Mails ans Team. Nie mit Namen, nie mit Freitexten (die kann der Server gar nicht lesen), nie an jemand anderen als die eingetragenen
 * Adressen. Einen Wecker hat der Webspace nicht: Angestoßen wird das alle paar Minuten, wenn sich ein Gerät meldet.
 */
final class Post {
  const ARTEN = ['meldung', 'wunsch', 'reservierung', 'taeglich'];
  const HOECHSTENS = 5;
  public function __construct(private Zugang $z, private array $einst) {}

  public function einstellung(): array { return json_decode(merker($this->z->db, 'post') ?? '', true) ?: ['an' => [], 'was' => []]; }
  public function speichern(array $d): array {
    $an = is_array($d['an'] ?? null) ? array_values(array_unique(array_filter(array_map(fn ($x) => is_string($x) ? trim($x) : '', $d['an'])))) : [];
    if (count($an) > self::HOECHSTENS) nein(400, 'mail', 'Höchstens ' . self::HOECHSTENS . ' Adressen.');
    foreach ($an as $a) if (!filter_var($a, FILTER_VALIDATE_EMAIL)) nein(400, 'mail', 'Diese Adresse stimmt nicht: ' . mb_substr($a, 0, 60));
    $e = ['an' => $an, 'was' => array_values(array_intersect(self::ARTEN, is_array($d['was'] ?? null) ? $d['was'] : []))];
    merken($this->z->db, 'post', json_encode($e));
    return $e;
  }
  /** Probe-Mail. Sagt nur, ob der Webspace sie angenommen hat, nicht, ob sie ankam */
  public function probe(): void {
    $e = $this->einstellung();
    if (!$e['an']) nein(400, 'mail', 'Es ist noch keine Adresse gespeichert.');
    $letzte = (int) merker($this->z->db, 'post_probe');
    if ($letzte > time() - 60) nein(429, 'pause', 'Gerade ging schon eine Probe-Mail raus. Wartet bitte eine Minute.');
    merken($this->z->db, 'post_probe', (string) time());
    if (!$this->senden($e['an'], 'Probe-Mail', "Diese Mail kommt vom Verleih-Server.\nWenn ihr sie lest, funktionieren die Benachrichtigungen.")) nein(502, 'mail', 'Der Webspace hat die Mail nicht angenommen.');
  }
  private function senden(array $an, string $betreff, string $text): bool {
    $von = $this->einst['absender'] ?? '' ?: 'verleih@' . preg_replace('/:\d+$/', '', $this->einst['adresse']);
    $kopf = ['From' => "Verleih <$von>", 'MIME-Version' => '1.0', 'Content-Type' => 'text/plain; charset=utf-8', 'Content-Transfer-Encoding' => '8bit', 'Auto-Submitted' => 'auto-generated'];
    $gut = true;
    foreach ($an as $a) $gut = @mail($a, mb_encode_mimeheader($betreff, 'UTF-8'), $text, $kopf) && $gut; // einzeln: Niemand sieht die Adressen der anderen
    return $gut;
  }

  /** Gibt es etwas zu melden? Meldungen und Wünsche gleich, alles andere einmal am Tag */
  public function anstossen(Bestand $b, ?string $kopie): void { try { $this->nachsehen($b, $kopie); } catch (Throwable $e) { error_log('Verleih: Benachrichtigung: ' . $e->getMessage()); } }
  private function nachsehen(Bestand $b, ?string $kopie): void {
    $e = $this->einstellung();
    if (!$e['an'] || !$e['was']) return;
    $db = $this->z->db; $merk = "post_{$b->bereich}";
    $zeilen = []; $betreff = '';
    schreibend($db, function () use ($db, $b, $e, $merk, $kopie, &$zeilen, &$betreff) { // Nur eines der Geräte verschickt sie
      $bis = json_decode(merker($db, $merk) ?? '', true) ?: [];
      $neu = [
        'meldung' => (int) $b->db->query("SELECT COALESCE(MAX(id), 0) FROM vorgaenge WHERE art = 'rueckgabe' AND geheim IS NOT NULL")->fetchColumn(),
        'wunsch' => (int) $b->db->query("SELECT COALESCE(MAX(id), 0) FROM eintraege WHERE art = 'wunsch'")->fetchColumn(),
        'reservierung' => (int) $b->db->query("SELECT COALESCE(MAX(id), 0) FROM eintraege WHERE art = 'vormerkung'")->fetchColumn(),
      ];
      $reihe = merker($b->db, 'reihe');
      if (($bis['reihe'] ?? null) !== $reihe) $bis = ['reihe' => $reihe, 'tag' => $bis['tag'] ?? ''] + $neu; // Daten wurden ersetzt: Altes nicht noch einmal melden
      foreach (['meldung' => ['neue Meldung über etwas Kaputtes oder Fehlendes', 'neue Meldungen über Kaputtes oder Fehlendes'], 'wunsch' => ['neuer Wunsch', 'neue Wünsche'], 'reservierung' => ['neue Reservierung von unterwegs', 'neue Reservierungen von unterwegs']] as $art => $worte) {
        $bis[$art] ??= $neu[$art]; // diese Art gibt es erst seit einer neueren Fassung
        $n = $neu[$art] > $bis[$art] ? (int) frage($b->db, ['meldung' => "SELECT COUNT(*) FROM vorgaenge WHERE art = 'rueckgabe' AND geheim IS NOT NULL AND id > ?", 'wunsch' => "SELECT COUNT(*) FROM eintraege WHERE art = 'wunsch' AND id > ?",
          'reservierung' => "SELECT COUNT(*) FROM eintraege WHERE art = 'vormerkung' AND geloescht = 0 AND json_extract(inhalt, '$.schein') IS NOT NULL AND id > ?"][$art], [$bis[$art]])->fetchColumn() : 0;
        if ($n && in_array($art, $e['was'], true)) $zeilen[] = "$n " . $worte[$n === 1 ? 0 : 1];
        $bis[$art] = $neu[$art];
      }
      if ($zeilen) $betreff = $zeilen[0];
      if (in_array('taeglich', $e['was'], true) && ($bis['tag'] ?? '') !== heute() && (int) date('G') >= 7) {
        $bis['tag'] = heute();
        $t = self::tag($b, $kopie);
        if ($t) { $betreff = $betreff ?: 'Heute zu erledigen'; $zeilen = [...$zeilen, ...$t]; }
      }
      merken($db, $merk, json_encode($bis));
    });
    if ($zeilen) $this->senden($e['an'], ($b->bereich === 'probe' ? 'Zum Üben: ' : '') . $betreff, "Im Verleih gibt es etwas zu tun:\n\n- " . implode("\n- ", $zeilen) . "\n\nMehr steht in der Verwaltung auf der Startseite.\nDiese Mail enthält mit Absicht keine Namen.");
  }
  private static function tag(Bestand $b, ?string $kopie): array {
    $z = [];
    $n = (int) frage($b->db, "SELECT COUNT(*) FROM vorgaenge WHERE art = 'ausleihe' AND status IN ('offen', 'teilweise') AND rueckgabe_geplant < ?", [heute()])->fetchColumn();
    if ($n) $z[] = $n === 1 ? '1 Ausleihe ist überfällig' : "$n Ausleihen sind überfällig";
    $n = (int) frage($b->db, "SELECT COUNT(*) FROM (SELECT mehr FROM boxen WHERE geloescht = 0 UNION ALL SELECT mehr FROM gegenstaende WHERE geloescht = 0 AND status != 'ausgemustert') x, json_each(x.mehr, '$.pruefungen') p WHERE json_extract(p.value, '$.faellig') <= ?", [date('Y-m-d', strtotime('+30 days'))])->fetchColumn();
    if ($n) $z[] = $n === 1 ? '1 Prüfung ist in den nächsten 30 Tagen fällig' : "$n Prüfungen sind in den nächsten 30 Tagen fällig";
    $n = (int) $b->db->query("SELECT COUNT(*) FROM gegenstaende WHERE geloescht = 0 AND status != 'ausgemustert' AND gesamtzahl < json_extract(mehr, '$.mindestbestand')")->fetchColumn();
    if ($n) $z[] = $n === 1 ? 'Von 1 Gegenstand sind zu wenige da' : "Von $n Gegenständen sind zu wenige da";
    if ($kopie !== null && $kopie < date('Y-m-d', time() - 3 * 86400)) $z[] = 'Seit ' . date('d.m.', strtotime($kopie)) . ' hat kein Gerät mehr eine Kopie der Daten geholt';
    return $z;
  }
}
