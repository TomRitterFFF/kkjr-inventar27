<?php
declare(strict_types=1);

/**
 * Übernimmt die Daten der bisherigen App. Umgewandelt und verschlüsselt hat sie schon das Gerät (importieren/), der Server prüft und speichert.
 * Erst kommen die Teile einzeln an, jedes unter seinem Prüfwert. Dann ersetzt ein einziger Schritt alles oder nichts: Stimmt am Ende
 * ein Code, ein Platz oder ein Bestand nicht mit dem überein, was das Gerät aus der Datei erwartet, bleibt der alte Stand.
 */
final class Uebernahme {
  const MAX_TEIL = 4 * 1024 * 1024;
  const MAX_ORDNER = 300 * 1024 * 1024;
  /** Tabelle → erlaubte Spalten und ihre Art. „offen“ ist JSON als Text, das der Server lesen darf */
  const SPALTEN = [
    'boxen' => ['id' => 'nr', 'code' => 'text', 'name' => 'text', 'platz' => 'text', 'foto' => 'foto', 'mehr' => 'offen', 'geheim' => 'geheim', 'zu' => 'text', 'fassung' => 'nr', 'geloescht' => 'zahl'],
    'gegenstaende' => ['id' => 'nr', 'code' => 'text', 'name' => 'text', 'gesamtzahl' => 'zahl', 'box' => 'nr', 'platz' => 'text', 'status' => 'text', 'beschreibung' => 'text', 'foto' => 'foto', 'unterwegs' => 'zahl', 'mehr' => 'offen', 'geheim' => 'geheim', 'zu' => 'text', 'fassung' => 'nr', 'geloescht' => 'zahl'],
    'vorgaenge' => ['id' => 'nr', 'art' => 'text', 'auftrag' => 'text', 'datum' => 'text', 'status' => 'text', 'rueckgabe_geplant' => 'text', 'mehr' => 'offen', 'geheim' => 'geheim'],
    'positionen' => ['id' => 'nr', 'vorgang' => 'nr', 'gegenstand' => 'nr', 'name' => 'text', 'menge' => 'zahl', 'menge_zurueck' => 'zahl', 'bezug' => 'nr', 'mehr' => 'offen', 'geheim' => 'geheim'],
    'eintraege' => ['art' => 'text', 'id' => 'nr', 'inhalt' => 'offen', 'geheim' => 'geheim', 'zu' => 'text', 'fassung' => 'nr', 'geloescht' => 'zahl'],
    'einstellungen' => ['name' => 'text', 'inhalt' => 'offen', 'geheim' => 'geheim', 'fassung' => 'nr'],
    'bilder' => ['name' => 'text', 'foto' => 'foto', 'geheim' => 'geheim'],
    'aenderungen' => ['id' => 'nr', 'art' => 'text', 'ziel' => 'nr', 'zeit' => 'text', 'was' => 'text'],
  ];
  /** Diese Angaben dürfen nie lesbar ankommen. Zweites Netz, falls sich das Gerät irrt */
  const NIE_OFFEN = ['person', 'telefon', 'kontakt', 'bemerkung', 'anmerkung', 'anmerkungen', 'notiz', 'wunsch', 'unterschrift', 'zustand_rueckgabe', 'ansprechpartner', 'historie', 'lagerort', 'meldung_details'];
  private PDO $db;
  private string $eigen;
  public function __construct(private Bestand $b) { $this->db = $b->db; $this->eigen = "$b->ordner/uebernahme-$b->bereich"; }

  public function teilAblegen(string $nr): array {
    $t = rumpf(self::MAX_TEIL);
    if (!hash_equals($nr, hash('sha256', $t))) nein(400, 'teil', 'Ein Teil kam beschädigt an.');
    Datenbank::ordner($this->eigen);
    $voll = 0;
    foreach (glob("$this->eigen/*") ?: [] as $d) if (@filemtime($d) < time() - 86400) @unlink($d); else $voll += (int) @filesize($d); // liegen geblieben von einem abgebrochenen Versuch
    if ($voll + strlen($t) > self::MAX_ORDNER) nein(507, 'voll', 'Der Speicherplatz für die Übernahme ist voll.');
    ablegen("$this->eigen/$nr.teil", $t);
    return ['ok' => true];
  }

  public function abschliessen(array $d, array $ich): array {
    $teile = is_array($d['teile'] ?? null) ? array_values($d['teile']) : [];
    if (!$teile || count($teile) > 2000) nein(400, 'teil', 'Die Daten sind nicht vollständig angekommen.');
    foreach ($teile as $t) if (!is_string($t) || !preg_match(Bestand::FOTO . 'D', $t)) nein(400, 'teil', 'Die Daten sind nicht vollständig angekommen.');
    $dateien = array_map(fn ($t) => "$this->eigen/$t.teil", $teile);
    $da = fn (): bool => !array_filter($dateien, fn ($f) => !is_file($f));
    if ($da()) Datenbank::kopie($this->db, $this->b->ordner, "bestand-{$this->b->bereich}-vor-uebernahme", Datenbank::VOR_UMBAU);
    $r = $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($dateien, $da) {
      if (!$da()) nein(409, 'teil', 'Die Daten sind nicht vollständig angekommen. Fangt bitte noch einmal an.');
      $this->db->exec('PRAGMA defer_foreign_keys = ON'); // Verweise dürfen vorwärts zeigen, geprüft wird am Schluss
      foreach (Bestand::INHALT as $t) $this->db->exec("DELETE FROM $t");
      $soll = [];
      $anzahl = array_map(fn () => 0, self::SPALTEN);
      foreach ($dateien as $f) {
        foreach (json_decode((string) file_get_contents($f), true, 64) ?? nein(400, 'teil', 'Ein Teil ist nicht lesbar.') as $z) {
          if (!is_array($z) || !is_string($z[0] ?? null) || !is_array($z[1] ?? null)) nein(400, 'teil', 'Ein Teil ist nicht lesbar.');
          if ($z[0] === 'soll') { $soll[] = $z[1]; continue; }
          $this->zeile($z[0], $z[1], $stand);
          $anzahl[$z[0]]++;
        }
      }
      $this->codes();
      if ($this->db->query('PRAGMA foreign_key_check')->fetch()) nein(422, 'verweis', 'Ein Verweis führt ins Leere. Es wurde nichts geändert.');
      $falsch = $this->vergleichen($soll);
      if ($falsch) nein(422, 'abweichung', 'Beim Nachprüfen passte etwas nicht zur Sicherung. Es wurde nichts geändert.', ['abweichungen' => array_slice($falsch, 0, 50)]);
      merken($this->db, 'katalog', 'zu');
      merken($this->db, 'reihe', bin2hex(random_bytes(6)));
      return ['anzahl' => $anzahl, 'geprueft' => count($soll)];
    });
    foreach ($dateien as $f) @unlink($f);
    return $r;
  }

  private function zeile(string $tabelle, array $z, int $stand): void {
    $spalten = self::SPALTEN[$tabelle] ?? nein(400, 'teil', 'Unbekannter Teil.');
    $wo = "$tabelle " . (is_scalar($z['id'] ?? $z['name'] ?? null) ? mb_substr((string) ($z['id'] ?? $z['name']), 0, 40) : '');
    $werte = ['stand' => $stand];
    if (in_array($tabelle, ['positionen', 'aenderungen'], true)) $werte = [];
    foreach ($z as $k => $v) {
      $art = $spalten[$k] ?? nein(400, 'unbekanntes_feld', "Unbekannte Angabe bei $wo.");
      if ($v === null) continue; // Vorgabe der Datenbank
      $werte[$k] = match ($art) {
        'nr' => is_int($v) && $v > 0 && zahl($v) !== null ? $v : nein(400, 'zeile', "Eine Nummer stimmt nicht: $wo."),
        'zahl' => zahl($v) ?? nein(400, 'zeile', "Eine Zahl stimmt nicht: $wo."),
        'text' => is_string($v) ? $v : nein(400, 'zeile', "Ein Text stimmt nicht: $wo."),
        'foto' => is_string($v) && frage($this->db, 'SELECT 1 FROM fotos WHERE id = ?', [$v])->fetchColumn() ? $v : nein(400, 'foto', "Ein Foto fehlt: $wo."),
        'geheim' => $this->b->verschlossen($v),
        'offen' => self::offen($v, $wo),
      };
    }
    try { frage($this->db, "INSERT INTO $tabelle (" . implode(', ', array_keys($werte)) . ') VALUES (' . implode(', ', array_fill(0, count($werte), '?')) . ')', array_values($werte)); } catch (PDOException $e) {
      if (($e->errorInfo[1] ?? 0) !== 19) throw $e; // 19: verletzt eine Regel der Tabelle
      nein(422, 'zeile', "Eine Angabe passt nicht: $wo. Es wurde nichts geändert.");
    }
  }
  /** Bleibt genau so, wie das Gerät es geschrieben hat: Beim Umwandeln würde PHP aus {} ein [] machen */
  private static function offen(mixed $v, string $wo): string {
    $d = is_string($v) ? json_decode($v, true, 32) : null;
    if ($d === null && $v !== 'null') nein(400, 'zeile', "Eine Angabe ist nicht lesbar: $wo.");
    if (is_array($d)) self::ohneKlartext($d, $wo);
    return $v;
  }
  private static function ohneKlartext(array $d, string $wo): void {
    foreach ($d as $k => $x) {
      if (is_string($k) && in_array(strtolower($k), self::NIE_OFFEN, true)) nein(400, 'klartext', "Bei $wo kam etwas unverschlüsselt an. Es wurde nichts gespeichert.");
      if (is_array($x)) self::ohneKlartext($x, $wo);
    }
  }

  private function codes(): void {
    $q = "SELECT code, 'box' AS art, id FROM boxen WHERE geloescht = 0 UNION ALL SELECT code, 'gegenstand', id FROM gegenstaende WHERE code IS NOT NULL AND geloescht = 0
      UNION ALL SELECT json_extract(inhalt, '$.barcode'), art, id FROM eintraege WHERE art = 'packliste' AND geloescht = 0 AND json_extract(inhalt, '$.barcode') IS NOT NULL";
    foreach ($this->db->query($q)->fetchAll() as $c) {
      if (!frage($this->db, 'INSERT OR IGNORE INTO codes VALUES (?, ?, ?)', [Regeln::codeForm((string) $c['code']), $c['art'], $c['id']])->rowCount()) nein(409, 'code_vergeben', "Den Barcode „{$c['code']}“ gibt es doppelt. Es wurde nichts geändert.");
    }
  }

  /** Vergleicht den neuen Stand mit dem, was die bisherige App zu dieser Datei sagen würde */
  private function vergleichen(array $soll): array {
    $falsch = [];
    $teile = array_column($this->b->gegenstaende('g.geloescht = 0'), null, 'id');
    $lager = $this->b->lager();
    $text = fn (mixed $x): string => json_encode($x, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    foreach ($soll as $s) {
      if (isset($s['code'])) {
        $t = $this->b->nachschlagen([$s['code']])[0];
        [$was, $ist] = ["Code {$s['code']}", $t['art'] === null ? null : ($t['art'] === 'platz' ? "platz:{$t['platz']}" : "{$t['art']}:{$t['id']}")];
      } elseif (isset($s['gegenstand'])) {
        $g = $teile[$s['gegenstand']] ?? null;
        [$was, $ist] = ["Bestand von Gegenstand {$s['gegenstand']}", $g ? [$g['gesamtzahl'], $g['ausgeliehen'], $g['platz']] : null];
      } elseif (isset($s['platz'])) [$was, $ist] = ["Platz {$s['platz']}", Regeln::platzText((string) $s['platz'], $lager)];
      elseif (isset($s['tabelle'], self::SPALTEN[$s['tabelle']])) [$was, $ist] = ["Anzahl {$s['tabelle']}", (int) $this->db->query("SELECT COUNT(*) FROM {$s['tabelle']}")->fetchColumn()];
      else nein(400, 'teil', 'Unbekannte Prüfung.');
      if ($text($ist) !== $text($s['ist'] ?? null)) $falsch[] = "$was: erwartet " . $text($s['ist'] ?? null) . ', bekommen ' . $text($ist);
    }
    return $falsch;
  }
}
