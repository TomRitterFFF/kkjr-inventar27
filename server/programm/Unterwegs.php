<?php
declare(strict_types=1);

/**
 * Für alle mit dem Link: Katalog ansehen und mit einem Gruppen-Code reservieren. Hier ist niemand angemeldet, deshalb geht nur hinaus,
 * was jeder sehen darf: keine Namen, keine Plätze, keine Codes, keine Preise, keine Schäden, nicht einmal, dass etwas überfällig ist.
 *
 * Eine Reservierung ist eine Vormerkung mit zwei Angaben mehr: gruppe und schein. Der Schein ist der Prüfwert eines geheimen Zeichens,
 * das nur im eigenen Link steht. Wer den Link hat, sieht seine Reservierung und kann sie absagen.
 */
final class Unterwegs {
  const JE_GRUPPE = 10; // so viele Reservierungen darf ein Code gleichzeitig offen haben
  const AUFBEWAHREN = 30; // Tage nach dem letzten Tag, dann wird eine Reservierung mit dem Namen gelöscht
  const PRUEFWERT = '/^[a-f0-9]{64}$/D';
  const VON_AUSSEN = ['id' => 0]; // kein angemeldetes Gerät
  private PDO $db;
  public function __construct(private Bestand $b) { $this->db = $b->db; }

  // ---------- Freigabe ----------
  /** Übungsdaten sind frei. Nach einer Übernahme bleibt der Katalog zu, bis ihn die Leitung freigibt */
  private function offen(): bool { return (merker($this->db, 'katalog') ?? ($this->b->bereich === 'probe' ? 'offen' : 'zu')) === 'offen'; }
  private function nurOffen(): void { if (!$this->offen()) nein(404, 'katalog_zu', 'Der Katalog ist gerade nicht freigegeben.'); }
  /** Für die Verwaltung */
  public function lage(): array {
    return ['offen' => $this->offen(), 'kontakt' => merker($this->db, 'katalog_kontakt') ?? '', 'fassung' => (int) merker($this->db, 'katalog_fassung'),
      'gruppen' => array_map(fn ($g) => ['gesperrt' => (bool) $g['gesperrt']] + $g, $this->db->query('SELECT id, geheim, zu, gesperrt, seit, fassung FROM gruppen ORDER BY id')->fetchAll())];
  }
  public function freigeben(array $d, array $ich): array {
    if (!is_bool($d['offen'] ?? null)) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
    return $this->b->auftrag($d, $ich, function () use ($d) {
      $f = (int) merker($this->db, 'katalog_fassung');
      if (zahl($d['fassung'] ?? null) !== $f) nein(409, 'veraltet', Verwaltung::VERALTET);
      merken($this->db, 'katalog', $d['offen'] ? 'offen' : 'zu');
      merken($this->db, 'katalog_kontakt', text($d, 'kontakt', 300));
      merken($this->db, 'katalog_fassung', (string) ($f + 1));
      return ['fassung' => $f + 1];
    });
  }

  // ---------- Katalog ----------
  public function katalog(string $seit): array {
    $this->nurOffen();
    return lesend($this->db, function () use ($seit) {
      $stand = $this->b->standText();
      if ($seit === $stand) return ['stand' => $stand, 'unveraendert' => true];
      $heute = heute(); $weg = []; $vor = [];
      // Überfälliges und Ausleihen ohne Termin sehen von außen gleich aus: Es ist weg, bis es zurückkommt
      foreach (frage($this->db, "SELECT p.gegenstand, CASE WHEN v.rueckgabe_geplant >= ? THEN v.rueckgabe_geplant END AS bis, SUM(p.menge - p.menge_zurueck) AS menge FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang AND v.art = 'ausleihe'
        WHERE p.gegenstand IS NOT NULL AND p.menge > p.menge_zurueck GROUP BY 1, 2 ORDER BY 1, 2", [$heute]) as $z) $weg[$z['gegenstand']][] = ['menge' => $z['menge'], 'bis' => $z['bis']];
      foreach (frage($this->db, "SELECT json_extract(p.value, '$.artikel_id') AS id, json_extract(e.inhalt, '$.von') AS von, json_extract(e.inhalt, '$.bis') AS bis, SUM(json_extract(p.value, '$.menge')) AS menge FROM eintraege e, json_each(e.inhalt, '$.positionen') p
        WHERE e.art = 'vormerkung' AND e.geloescht = 0 AND json_extract(e.inhalt, '$.status') = 'aktiv' AND json_extract(e.inhalt, '$.bis') >= ? GROUP BY 1, 2, 3 ORDER BY 1, 2, 3", [$heute]) as $z) $vor[$z['id']][] = ['menge' => $z['menge'], 'von' => $z['von'], 'bis' => $z['bis']];
      $dinge = array_map(fn ($g) => ['id' => $g['id'], 'name' => $g['name'], 'beschreibung' => $g['beschreibung'], 'foto' => $g['foto'], 'gesamtzahl' => $g['gesamtzahl'], 'frei' => $g['frei'], 'art' => $g['art'], 'fsk' => $g['fsk'], 'hex' => $g['hex'], 'dose' => $g['dose'], 'autoren' => $g['autoren'],
        'box' => $g['box'], 'pause' => $g['gesperrt'], 'weg' => $weg[$g['id']] ?? [], 'vor' => $vor[$g['id']] ?? []], $this->b->gegenstaende("g.geloescht = 0 AND g.unterwegs = 1 AND g.status = 'verfuegbar'"));
      $boxen = array_flip(array_filter(array_column($dinge, 'box'))); // eine Box, aus der nichts zu sehen ist, taucht nicht auf
      return ['stand' => $stand, 'kontakt' => merker($this->db, 'katalog_kontakt') ?? '', 'gegenstaende' => $dinge,
        'boxen' => array_values(array_filter($this->db->query('SELECT id, name, foto FROM boxen WHERE geloescht = 0 ORDER BY id')->fetchAll(), fn ($b) => isset($boxen[$b['id']])))];
    });
  }

  // ---------- Reservieren ----------
  /** Gilt sofort, niemand muss zustimmen */
  public function reservieren(array $d): array {
    $this->nurOffen();
    $von = datum($d['von'] ?? null) ?? nein(400, 'datum', 'Sag bitte, ab wann du es brauchst.');
    $bis = datum($d['bis'] ?? null) ?? $von;
    $schein = text($d, 'schein', 64);
    if (!preg_match(self::PRUEFWERT, $schein)) nein(400, 'schein', 'Die Anfrage ist nicht vollständig.');
    $kennwert = self::kennwert(text($d, 'code', 40));
    try { $geheim = $this->b->verschlossen(text($d, 'geheim', 20000)); } catch (Nein $e) { throw $e->art === 'schloss_alt' ? new Nein(409, 'schloss_alt', 'Reservieren geht gerade nicht. Sag bitte dem Team Bescheid.') : $e; }
    return $this->b->auftrag($d, self::VON_AUSSEN, function (string $nr, int $stand) use ($d, $von, $bis, $schein, $kennwert, $geheim) {
      $g = frage($this->db, 'SELECT id, gesperrt FROM gruppen WHERE kennwert = ?', [$kennwert])->fetch();
      if (!$g || $g['gesperrt']) nein(403, 'code_falsch', 'Diesen Gruppen-Code gibt es nicht. Schau bitte noch einmal nach oder frag das Team.');
      [$mengen, $bestand] = $this->b->belegbar($d['positionen'] ?? null, $von, $bis, 0, true);
      Regeln::reservierung($von, $bis, array_values($mengen), heute());
      $offen = (int) frage($this->db, "SELECT COUNT(*) FROM eintraege WHERE art = 'vormerkung' AND geloescht = 0 AND json_extract(inhalt, '$.gruppe') = CAST(? AS INTEGER) AND json_extract(inhalt, '$.status') = 'aktiv' AND json_extract(inhalt, '$.bis') >= ?", [$g['id'], heute()])->fetchColumn();
      if ($offen >= self::JE_GRUPPE) nein(409, 'zu_viele_offen', 'Mit diesem Gruppen-Code sind schon ' . self::JE_GRUPPE . ' Reservierungen offen. Sag eine ab oder frag das Team.');
      if ($this->suchen($schein)) nein(409, 'schein', 'Die Anfrage ist nicht vollständig.');
      $this->b->eintragNeu('vormerkung', ['von' => $von, 'bis' => $bis, 'status' => 'aktiv', 'erstellt_am' => jetzt(), 'positionen' => Bestand::vorgemerkt($mengen, $bestand), 'gruppe' => $g['id'], 'schein' => $schein], $geheim, $nr, $stand);
      return ['ok' => true];
    });
  }
  public static function kennwert(string $code): string { return hash('sha256', (string) preg_replace('/[^A-Z0-9]/', '', strtoupper($code))); }
  private function suchen(string $schein): array|false { return frage($this->db, "SELECT id, inhalt FROM eintraege WHERE art = 'vormerkung' AND geloescht = 0 AND json_extract(inhalt, '$.schein') = ?", [$schein])->fetch(); }
  /** Die Reservierung zum eigenen Link. Der Name kommt nicht mit, den kann der Server gar nicht lesen */
  private function meine(array $d): array { return $this->suchen(hash('sha256', text($d, 'zeichen', 100))) ?: nein(404, 'gibt_es_nicht', 'Diese Reservierung gibt es nicht oder nicht mehr.'); }
  public function ansehen(array $d): array {
    $o = json_decode($this->meine($d)['inhalt'], true);
    return ['von' => $o['von'], 'bis' => $o['bis'], 'status' => $o['status'] === 'aktiv' && $o['bis'] < heute() ? 'vorbei' : $o['status'], 'positionen' => array_map(fn ($p) => ['id' => $p['artikel_id'], 'name' => $p['artikel_name'], 'menge' => $p['menge']], $o['positionen']),
      'selbst' => $o['selbst'] ?? false, 'grund' => $o['grund'] ?? null, 'geaendert' => $o['geaendert'] ?? [], 'geaendertAm' => $o['geaendert_am'] ?? null];
  }
  public function absagen(array $d): array {
    return $this->b->auftrag($d, self::VON_AUSSEN, function (string $nr, int $stand) use ($d) {
      $x = $this->meine($d); $o = json_decode($x['inhalt'], true);
      if ($o['status'] !== 'aktiv') nein(409, 'schon_erledigt', $o['status'] === 'abgeholt' ? 'Das ist schon abgeholt. Bring es einfach zurück, wenn du fertig bist.' : 'Diese Reservierung ist schon abgesagt.');
      $this->b->eintragErgaenzen('vormerkung', (int) $x['id'], ['status' => 'storniert', 'storniert_am' => jetzt(), 'selbst' => true], $stand);
      return ['ok' => true];
    });
  }

  // ---------- Gruppen-Codes ----------
  /** Neu: kennwert und geheim. Umbenennen: geheim. Sperren und freigeben: gesperrt */
  public function gruppeSpeichern(?int $id, array $d, array $ich): array {
    $geheim = isset($d['geheim']) ? $this->b->verschlossen(text($d, 'geheim', 20000)) : null;
    return $this->b->auftrag($d, $ich, function (string $nr) use ($id, $d, $geheim) {
      if ($id === null) {
        if (!$geheim || !preg_match(self::PRUEFWERT, text($d, 'kennwert', 64))) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
        if (frage($this->db, 'SELECT 1 FROM gruppen WHERE kennwert = ?', [$d['kennwert']])->fetchColumn()) nein(409, 'code_vergeben', 'Diesen Code gibt es schon. Versucht es bitte noch einmal.');
        frage($this->db, 'INSERT INTO gruppen (kennwert, geheim, zu, seit) VALUES (?, ?, ?, ?)', [$d['kennwert'], $geheim, $nr, heute()]);
        return ['id' => (int) $this->db->lastInsertId(), 'fassung' => 1];
      }
      $alt = frage($this->db, 'SELECT * FROM gruppen WHERE id = ?', [$id])->fetch() ?: nein(404, 'gibt_es_nicht', 'Diese Gruppe gibt es nicht.');
      if (zahl($d['fassung'] ?? null) !== (int) $alt['fassung']) nein(409, 'veraltet', Verwaltung::VERALTET);
      frage($this->db, 'UPDATE gruppen SET geheim = ?, zu = ?, gesperrt = ?, fassung = fassung + 1 WHERE id = ?', [$geheim ?? $alt['geheim'], $geheim ? $nr : $alt['zu'], is_bool($d['gesperrt'] ?? null) ? (int) $d['gesperrt'] : $alt['gesperrt'], $id]);
      return ['id' => $id, 'fassung' => $alt['fassung'] + 1];
    });
  }

  // ---------- Löschfrist ----------
  /** Einmal am Tag, wenn sich ein Gerät meldet. Was gelöscht ist, enthält weder Namen noch Gegenstände */
  public function aufraeumen(): void {
    if (merker($this->db, 'aufgeraeumt') === heute()) return;
    schreibend($this->db, function () {
      merken($this->db, 'aufgeraeumt', heute());
      $alt = frage($this->db, "SELECT id FROM eintraege WHERE art = 'vormerkung' AND geloescht = 0 AND json_extract(inhalt, '$.schein') IS NOT NULL AND json_extract(inhalt, '$.bis') < ?", [date('Y-m-d', strtotime('-' . self::AUFBEWAHREN . ' days'))])->fetchAll(PDO::FETCH_COLUMN);
      if (!$alt) return;
      $stand = $this->b->neuerStand();
      foreach ($alt as $id) frage($this->db, "UPDATE eintraege SET geloescht = 1, inhalt = '{}', geheim = NULL, zu = NULL, stand = ?, fassung = fassung + 1 WHERE art = 'vormerkung' AND id = ?", [$stand, $id]);
    });
  }
}
