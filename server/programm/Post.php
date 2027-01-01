<?php
declare(strict_types=1);

/**
 * Mails ans Team. Die an Ausleihende stehen in Mitglieder.php. Nie mit Namen, nie mit Freitexten (die kann der Server gar nicht lesen), nie an jemand anderen als die eingetragenen
 * Adressen. Einen Wecker hat der Webspace nicht: Angestoßen wird das alle paar Minuten, wenn sich ein Gerät meldet.
 */
final class Post {
  const ARTEN = ['meldung', 'wunsch', 'reservierung', 'ausleihe', 'rueckgabe', 'taeglich', 'woche'];
  const HOECHSTENS = 5;
  const PROTOKOLL = 40;
  const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  public function __construct(private Zugang $z, private array $einst) {}

  public function einstellung(): array { return (json_decode(merker($this->z->db, 'post') ?? '', true) ?: []) + ['an' => [], 'was' => [], 'zeit' => 7, 'mitglieder' => []]; }
  public function speichern(array $d): array {
    $an = is_array($d['an'] ?? null) ? array_values(array_unique(array_filter(array_map(fn ($x) => is_string($x) ? trim($x) : '', $d['an'])))) : [];
    if (count($an) > self::HOECHSTENS) nein(400, 'mail', 'Höchstens ' . self::HOECHSTENS . ' Adressen.');
    foreach ($an as $a) if (!filter_var($a, FILTER_VALIDATE_EMAIL)) nein(400, 'mail', 'Diese Adresse stimmt nicht: ' . mb_substr($a, 0, 60));
    $zeit = $d['zeit'] ?? $this->einstellung()['zeit'];
    if (!is_int($zeit) || $zeit < 0 || $zeit > 23) nein(400, 'angabe', 'Die Uhrzeit ist eine volle Stunde von 0 bis 23.');
    $e = ['an' => $an, 'was' => array_values(array_intersect(self::ARTEN, is_array($d['was'] ?? null) ? $d['was'] : [])), 'zeit' => $zeit,
      'mitglieder' => is_array($d['mitglieder'] ?? null) ? array_values(array_intersect(Mitglieder::ARTEN, $d['mitglieder'])) : $this->einstellung()['mitglieder']];
    merken($this->z->db, 'post', json_encode($e));
    return $e;
  }
  /** Die letzten Mails: wann, worüber, angenommen oder nicht. Ohne Adressen */
  public function protokoll(): array { return json_decode(merker($this->z->db, 'post_protokoll') ?? '', true) ?: []; }
  /** Probe-Mail. Sagt nur, ob der Webspace sie angenommen hat, nicht, ob sie ankam */
  public function probe(): void {
    $e = $this->einstellung();
    if (!$e['an']) nein(400, 'mail', 'Es ist noch keine Adresse gespeichert.');
    $letzte = (int) merker($this->z->db, 'post_probe');
    if ($letzte > time() - 60) nein(429, 'pause', 'Gerade ging schon eine Probe-Mail raus. Wartet bitte eine Minute.');
    merken($this->z->db, 'post_probe', (string) time());
    if (!$this->senden($e['an'], 'probe', 'Probe-Mail', "Diese Mail kommt vom Verleih-Server.\nWenn ihr sie lest, funktionieren die Benachrichtigungen.")) nein(502, 'mail', 'Der Webspace hat die Mail nicht angenommen.');
  }
  public function senden(array $an, string $art, string $betreff, string $text): bool {
    $von = $this->einst['absender'] ?? '' ?: 'verleih@' . preg_replace('/:\d+$/', '', $this->einst['adresse']);
    $kopf = ['From' => "Verleih <$von>", 'MIME-Version' => '1.0', 'Content-Type' => 'text/plain; charset=utf-8', 'Content-Transfer-Encoding' => '8bit', 'Auto-Submitted' => 'auto-generated'];
    $gut = true;
    foreach ($an as $a) $gut = @mail($a, mb_encode_mimeheader($betreff, 'UTF-8'), $text, $kopf) && $gut; // einzeln: Niemand sieht die Adressen der anderen
    $db = $this->z->db;
    schreibend($db, fn () => merken($db, 'post_protokoll', json_encode(array_slice([['zeit' => jetzt(), 'art' => $art, 'betreff' => $betreff, 'ok' => $gut], ...$this->protokoll()], 0, self::PROTOKOLL))));
    return $gut;
  }

  /** Was kommt an? Nichts wird verschickt. Bei Ausleihe und Rückgabe die letzte, die es gab */
  public function vorschau(Bestand $b, string $art): array {
    if ($art === 'katalog') { [$betreff, $text] = Mitglieder::katalogMail($b); return ['betreff' => $betreff, 'text' => $text]; }
    if ($art === 'erinnerung') { [$betreff, $text] = Mitglieder::erinnerung($b, $b->db->query("SELECT id, rueckgabe_geplant AS bis FROM vorgaenge WHERE art = 'ausleihe' AND rueckgabe_geplant IS NOT NULL ORDER BY id DESC LIMIT 1")->fetch() ?: ['id' => 1, 'bis' => date('Y-m-d', strtotime('+1 day'))]); return ['betreff' => $betreff, 'text' => $text]; }
    if (!in_array($art, self::ARTEN, true)) nein(400, 'art', 'Diese Mail gibt es nicht.');
    $vorher = fn (string $was): int => (int) frage($b->db, 'SELECT COALESCE(MAX(id), 0) - 1 FROM vorgaenge WHERE art = ?' . ($was === 'rueckgabe' ? ' AND id IN (SELECT vorgang FROM positionen)' : ''), [$was])->fetchColumn();
    $m = match ($art) {
      'ausleihe' => self::ausleihen($b, $vorher('ausleihe')), 'rueckgabe' => self::rueckgaben($b, $vorher('rueckgabe')), 'woche' => self::woche($b),
      'taeglich' => ($t = self::tag($b, $this->z->kopieZuletzt())) ? self::aufgaben('Heute zu erledigen', $t) : null,
      default => self::aufgaben($t = '1 ' . self::WORTE[$art][0], [$t]),
    };
    return $m ? ['betreff' => self::vorsatz($b) . $m[0], 'text' => $m[1]] : ['betreff' => null, 'text' => $art === 'taeglich' ? 'Gerade ist nichts zu erledigen. Dann kommt an diesem Tag keine Mail.' : 'Dafür gibt es noch kein Beispiel. Es kommt mit der ersten Buchung.'];
  }

  /** Gibt es etwas zu melden? Angestoßen alle paar Minuten, die Tagesmail und der Wochenbericht kommen ab der eingestellten Uhrzeit */
  public function anstossen(Bestand $b, ?string $kopie): void { try { $this->nachsehen($b, $kopie); } catch (Throwable $e) { error_log('Verleih: Benachrichtigung: ' . $e->getMessage()); } }
  const WORTE = ['meldung' => ['neue Meldung bei einer Rückgabe', 'neue Meldungen bei Rückgaben'], 'wunsch' => ['neuer Wunsch', 'neue Wünsche'], 'reservierung' => ['neue Reservierung von unterwegs', 'neue Reservierungen von unterwegs']];
  private function nachsehen(Bestand $b, ?string $kopie): void {
    $e = $this->einstellung();
    if (!$e['an'] || !$e['was']) return;
    $db = $this->z->db; $merk = "post_{$b->bereich}";
    $mails = [];
    schreibend($db, function () use ($db, $b, $e, $merk, $kopie, &$mails) { // Nur eines der Geräte verschickt sie
      $will = fn (string $art): bool => in_array($art, $e['was'], true);
      $bis = json_decode(merker($db, $merk) ?? '', true) ?: [];
      $hoechste = fn (string $wo): int => (int) $b->db->query("SELECT COALESCE(MAX(id), 0) FROM $wo")->fetchColumn();
      $neu = ['meldung' => $hoechste("vorgaenge WHERE art = 'rueckgabe' AND geheim IS NOT NULL"), 'wunsch' => $hoechste("eintraege WHERE art = 'wunsch'"), 'reservierung' => $hoechste("eintraege WHERE art = 'vormerkung'"), 'ausleihe' => $hoechste("vorgaenge WHERE art = 'ausleihe'"), 'rueckgabe' => $hoechste("vorgaenge WHERE art = 'rueckgabe'")];
      $reihe = merker($b->db, 'reihe'); $woche = date('o-W'); $soweit = (int) date('G') >= $e['zeit'];
      if (($bis['reihe'] ?? null) !== $reihe) $bis = ['reihe' => $reihe, 'tag' => $bis['tag'] ?? '', 'woche' => $bis['woche'] ?? $woche] + $neu; // Daten wurden ersetzt: Altes nicht noch einmal melden
      $zeilen = []; $betreff = ''; $arten = [];
      foreach (self::WORTE as $art => $worte) {
        $bis[$art] ??= $neu[$art]; // diese Art gibt es erst seit einer neueren Fassung
        $n = $neu[$art] > $bis[$art] ? (int) frage($b->db, ['meldung' => "SELECT COUNT(*) FROM vorgaenge WHERE art = 'rueckgabe' AND geheim IS NOT NULL AND id > ?", 'wunsch' => "SELECT COUNT(*) FROM eintraege WHERE art = 'wunsch' AND id > ?",
          'reservierung' => "SELECT COUNT(*) FROM eintraege WHERE art = 'vormerkung' AND geloescht = 0 AND json_extract(inhalt, '$.schein') IS NOT NULL AND id > ?"][$art], [$bis[$art]])->fetchColumn() : 0;
        if ($n && $will($art)) { $zeilen[] = "$n " . $worte[$n === 1 ? 0 : 1]; $arten[] = $art; }
        $bis[$art] = $neu[$art];
      }
      if ($zeilen) $betreff = $zeilen[0];
      if ($will('taeglich') && ($bis['tag'] ?? '') !== heute() && $soweit) {
        $bis['tag'] = heute();
        $t = self::tag($b, $kopie);
        if ($t) { $betreff = $betreff ?: 'Heute zu erledigen'; $zeilen = [...$zeilen, ...$t]; $arten[] = 'taeglich'; }
      }
      if ($zeilen) $mails[] = [$arten[0], ...self::aufgaben($betreff, $zeilen)];
      foreach (['ausleihe' => self::ausleihen(...), 'rueckgabe' => self::rueckgaben(...)] as $art => $mail) {
        $bis[$art] ??= $neu[$art];
        if ($will($art) && $neu[$art] > $bis[$art] && ($m = $mail($b, $bis[$art]))) $mails[] = [$art, ...$m];
        $bis[$art] = $neu[$art];
      }
      // Montags. War da kein Gerät an, kommt der Bericht beim nächsten Mal
      $bis['woche'] ??= $woche;
      if ($bis['woche'] !== $woche && ($soweit || date('N') !== '1')) { $bis['woche'] = $woche; if ($will('woche')) $mails[] = ['woche', ...self::woche($b)]; }
      merken($db, $merk, json_encode($bis));
    });
    foreach ($mails as [$art, $betreff, $text]) $this->senden($e['an'], $art, self::vorsatz($b) . $betreff, $text);
  }

  // ---------- Texte. Jede Mail ist [Betreff, Text] ----------
  const OHNE = 'Diese Mail enthält mit Absicht keine Namen.';
  public static function vorsatz(Bestand $b): string { return $b->bereich === 'probe' ? 'Zum Üben: ' : ''; }
  private static function liste(array $z, int $hoechstens = 40): string { return '- ' . implode("\n- ", array_slice($z, 0, $hoechstens)) . (count($z) > $hoechstens ? "\n- und " . (count($z) - $hoechstens) . ' weitere' : ''); }
  public static function tagText(string $d): string { $t = strtotime($d); return self::TAGE[(int) date('w', $t)] . date(', d.m.Y', $t); }
  private static function wann(string $d): string { return self::tagText($d) . date(', H:i', strtotime($d)) . ' Uhr'; }
  private static function mehrzahl(int $n, string $eins, string $viele): string { return "$n " . ($n === 1 ? $eins : $viele); }
  private static function aufgaben(string $betreff, array $zeilen): array { return [$betreff, "Im Verleih gibt es etwas zu tun:\n\n" . self::liste($zeilen) . "\n\nMehr steht in der Verwaltung auf der Startseite.\n" . self::OHNE]; }
  private static function zusammen(array $teile, string $viele): ?array {
    if (!$teile) return null;
    $mehr = count($teile) - 10;
    return [count($teile) === 1 ? $teile[0][0] : count($teile) . " $viele", implode("\n\n\n", array_column(array_slice($teile, 0, 10), 1)) . ($mehr > 0 ? "\n\n\nUnd $mehr weitere. Sie stehen in der Verwaltung unter „Ausgeliehen“, „Verlauf“." : '') . "\n\n" . self::OHNE];
  }
  private static function ausleihen(Bestand $b, int $nach): ?array {
    $teile = [];
    foreach (frage($b->db, "SELECT id, datum, rueckgabe_geplant AS bis, mehr FROM vorgaenge WHERE art = 'ausleihe' AND id > ? ORDER BY id", [$nach])->fetchAll() as $v) {
      $p = frage($b->db, 'SELECT name, menge FROM positionen WHERE vorgang = ? ORDER BY id', [$v['id']])->fetchAll(); $n = array_sum(array_column($p, 'menge')); $m = json_decode($v['mehr'], true) ?: [];
      $ids = Bestand::nummern($m['ganze_box_ids'] ?? null); $boxen = $ids ? $b->db->query('SELECT name FROM boxen WHERE id IN (' . implode(',', $ids) . ') ORDER BY id')->fetchAll(PDO::FETCH_COLUMN) : []; $listen = array_column(is_array($m['pakete'] ?? null) ? $m['pakete'] : [], 'name');
      $teile[] = ["Ausleihe Nr. {$v['id']}: $n Stück, " . ($v['bis'] ? 'zurück bis ' . date('d.m.', strtotime($v['bis'])) : 'ohne Rückgabetag'),
        "Ausleihe Nr. {$v['id']}\nWann: " . self::wann($v['datum']) . "\nZurück bis: " . ($v['bis'] ? self::tagText($v['bis']) : 'nicht festgelegt') . ($boxen ? "\nGanze Box: " . implode(', ', $boxen) : '') . ($listen ? "\nPackliste: " . implode(', ', $listen) : '') . "\n\n" . self::liste(array_map(fn ($x) => "{$x['menge']} × {$x['name']}", $p))];
    }
    return self::zusammen($teile, 'neue Ausleihen');
  }
  private static function rueckgaben(Bestand $b, int $nach): ?array {
    $teile = [];
    foreach (frage($b->db, "SELECT id, datum, geheim IS NOT NULL AS meldung FROM vorgaenge WHERE art = 'rueckgabe' AND id > ? ORDER BY id", [$nach])->fetchAll() as $v) {
      $p = frage($b->db, "SELECT r.name, r.menge, COALESCE(json_extract(r.mehr, '$.verbraucht'), 0) AS weg, a.vorgang AS ausleihe FROM positionen r LEFT JOIN positionen a ON a.id = r.bezug WHERE r.vorgang = ? ORDER BY r.id", [$v['id']])->fetchAll();
      if (!$p) continue; // nur eine Meldung, dafür gibt es die eigene Mail
      $aus = array_values(array_unique(array_filter(array_column($p, 'ausleihe')))); $n = array_sum(array_column($p, 'menge')); $weg = array_sum(array_column($p, 'weg'));
      $offen = $aus ? $b->db->query('SELECT name, menge - menge_zurueck AS menge FROM positionen WHERE menge > menge_zurueck AND vorgang IN (' . implode(',', $aus) . ') ORDER BY id')->fetchAll() : []; $noch = array_sum(array_column($offen, 'menge'));
      $teile[] = ["Rückgabe Nr. {$v['id']}: " . ($offen ? "noch $noch Stück unterwegs" : 'alles zurück') . ($v['meldung'] ? ', mit Meldung' : ''),
        "Rückgabe Nr. {$v['id']}\nWann: " . self::wann($v['datum']) . ($aus ? "\nZu Ausleihe: Nr. " . implode(', Nr. ', $aus) : '') . "\nZurück: $n Stück" . ($weg ? ", aufgebraucht: $weg Stück" : '') . ($v['meldung'] ? "\nDabei wurde etwas gemeldet. Es steht in der Verwaltung unter „Schäden und Wünsche“." : '')
        . "\n\n" . self::liste(array_map(fn ($x) => implode(', ', array_filter([$x['menge'] ? "{$x['menge']} × {$x['name']}" : '', $x['weg'] ? ($x['menge'] ? '' : "{$x['name']}: ") . "{$x['weg']} aufgebraucht" : ''])), $p)) . "\n\n" . ($offen ? "Noch nicht zurück:\n" . self::liste(array_map(fn ($x) => "{$x['menge']} × {$x['name']}", $offen)) : 'Damit ist alles zurück.')];
    }
    return self::zusammen($teile, 'neue Rückgaben');
  }
  /** Die letzten sieben Tage bis gestern */
  private static function woche(Bestand $b): array {
    $von = date('Y-m-d', strtotime('-7 days')); $bis = date('Y-m-d', strtotime('-1 day')); $zeit = [$von, $bis]; $wo = 'substr(v.datum, 1, 10) BETWEEN ? AND ?';
    $z = frage($b->db, "SELECT COUNT(DISTINCT CASE WHEN v.art = 'ausleihe' THEN v.id END) AS aus, COALESCE(SUM(CASE WHEN v.art = 'ausleihe' THEN p.menge END), 0) AS stueck, COUNT(DISTINCT CASE WHEN v.art = 'rueckgabe' THEN v.id END) AS zurueck, COUNT(DISTINCT CASE WHEN json_extract(v.mehr, '$.defekt') THEN v.id END) AS kaputt FROM vorgaenge v LEFT JOIN positionen p ON p.vorgang = v.id WHERE $wo", $zeit)->fetch();
    // Pünktlich: was in diesen Tagen ganz zurückkam und einen Rückgabetag hatte
    $p = frage($b->db, "SELECT COUNT(*) AS alle, COALESCE(SUM(am <= bis), 0) AS gut FROM (SELECT a.rueckgabe_geplant AS bis, MAX(substr(v.datum, 1, 10)) AS am FROM vorgaenge a JOIN positionen p ON p.vorgang = a.id JOIN positionen r ON r.bezug = p.id JOIN vorgaenge v ON v.id = r.vorgang WHERE a.art = 'ausleihe' AND a.status NOT IN ('offen', 'teilweise') AND a.rueckgabe_geplant IS NOT NULL GROUP BY a.id) WHERE am BETWEEN ? AND ?", $zeit)->fetch();
    $oft = frage($b->db, "SELECT p.name, COUNT(DISTINCT v.id) AS mal, SUM(p.menge) AS stueck FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang WHERE v.art = 'ausleihe' AND $wo GROUP BY COALESCE(p.gegenstand, p.name) ORDER BY 2 DESC, 3 DESC, 1 LIMIT 5", $zeit)->fetchAll();
    $offen = (int) $b->db->query("SELECT COUNT(*) FROM vorgaenge WHERE art = 'ausleihe' AND status IN ('offen', 'teilweise')")->fetchColumn();
    $zeilen = [self::mehrzahl($z['aus'], 'Ausleihe', 'Ausleihen') . " mit {$z['stueck']} Stück", self::mehrzahl($z['zurueck'], 'Rückgabe', 'Rückgaben'), self::mehrzahl($z['kaputt'], 'Schaden gemeldet', 'Schäden gemeldet')];
    if ($p['alle']) $zeilen[] = round($p['gut'] / $p['alle'] * 100) . ' % waren pünktlich zurück';
    return ['Wochenbericht ' . date('d.m.', strtotime($von)) . ' bis ' . date('d.m.', strtotime($bis)) . ': ' . self::mehrzahl($z['aus'], 'Ausleihe', 'Ausleihen'),
      "Die Woche vom " . date('d.m.Y', strtotime($von)) . ' bis ' . date('d.m.Y', strtotime($bis)) . "\n\n" . self::liste($zeilen) . "\n\n" . ($oft ? "Am häufigsten ausgeliehen:\n" . self::liste(array_map(fn ($x) => "{$x['name']}: {$x['mal']}-mal, {$x['stueck']} Stück", $oft)) : 'Es wurde nichts ausgeliehen.') . "\n\nGerade " . ($offen === 1 ? 'ist 1 Ausleihe' : "sind $offen Ausleihen") . " offen.\n" . self::OHNE];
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
