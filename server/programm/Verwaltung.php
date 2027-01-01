<?php
declare(strict_types=1);

/** Alles, was das Team ändert: Boxen, Gegenstände, Packlisten, Plätze … Jede Änderung ist ein Auftrag und nennt die Fassung, die sie vor sich hatte */
final class Verwaltung {
  const EINTRAEGE = ['packliste', 'anleitung', 'mittelgeber', 'inventur'];
  const VERALTET = 'Jemand anderes hat das gerade geändert. Schaut euch den neuen Stand an und ändert dann noch einmal.';
  private PDO $db;
  public function __construct(private Bestand $b) { $this->db = $b->db; }

  // ---------- Lesen ----------
  /** Was der Kiosk nicht braucht: Notizen, Preise, Prüftermine, Meldungen, Mittelgeber … */
  public function lesen(string $seit, array $sicherung, array $unterwegs): array {
    return lesend($this->db, function () use ($seit, $sicherung, $unterwegs) {
      $stand = $this->b->standText();
      $immer = ['stand' => $stand, 'sicherung' => $sicherung];
      if ($seit === $stand) return $immer + ['unveraendert' => true];
      $alle = fn (string $sql): array => $this->db->query($sql)->fetchAll();
      return $immer + ['unterwegs' => $unterwegs,
        'gegenstaende' => $alle("SELECT id, mehr, geheim, COALESCE(zu, 'gegenstand:' || id) AS zu, fassung FROM gegenstaende WHERE geloescht = 0"),
        'boxen' => $alle("SELECT id, mehr, geheim, COALESCE(zu, 'box:' || id) AS zu, fassung FROM boxen WHERE geloescht = 0"),
        'eintraege' => $alle("SELECT art, id, CASE art WHEN 'inventur' THEN json_remove(inhalt, '$.bericht') ELSE inhalt END AS inhalt, geheim, zu, fassung FROM eintraege WHERE geloescht = 0 AND art NOT IN ('klaerung', 'rest', 'vormerkung', 'verlauf', 'druckauftrag') ORDER BY art, id"),
        'einstellungen' => $alle("SELECT name, inhalt, geheim, fassung FROM einstellungen WHERE name IN ('lager', 'raumplan', 'etiketten', 'vertrag', 'wartezeiten', 'niimbot', 'regallicht', 'anleitung_frei')"),
        'meldungen' => $this->vorgaenge("v.status = 'meldung_offen'", [], 500),
        'ausleihen' => $this->b->offene(),
      ];
    });
  }
  private function vorgaenge(string $wo, array $werte, int $anzahl): array {
    $v = frage($this->db, "SELECT v.id, v.art, v.auftrag, v.datum, v.status, v.rueckgabe_geplant, v.geheim, v.mehr FROM vorgaenge v WHERE $wo ORDER BY v.id DESC LIMIT $anzahl", $werte)->fetchAll();
    if (!$v) return [];
    $p = $this->db->query('SELECT vorgang, id, gegenstand, name, menge, menge_zurueck, json_extract(mehr, \'$.verbraucht\') AS verbraucht FROM positionen WHERE vorgang IN (' . implode(',', array_column($v, 'id')) . ') ORDER BY id')->fetchAll(PDO::FETCH_GROUP | PDO::FETCH_ASSOC);
    return array_map(fn ($x) => $x + ['positionen' => $p[$x['id']] ?? []], $v);
  }
  const NUR = ['ausleihe' => " AND v.art = 'ausleihe'", 'rueckgabe' => " AND v.art = 'rueckgabe'", 'meldung' => " AND v.art = 'rueckgabe' AND v.geheim IS NOT NULL", 'verbrauch' => ' AND v.id IN (SELECT vorgang FROM positionen WHERE json_extract(mehr, \'$.verbraucht\') > 0)'];
  /** Der Verlauf, immer 100 auf einmal, die neuesten zuerst */
  public function verlauf(): array {
    $vor = ctype_digit((string) ($_GET['vor'] ?? '')) ? (int) $_GET['vor'] : PHP_INT_MAX;
    $g = ctype_digit((string) ($_GET['gegenstand'] ?? '')) ? (int) $_GET['gegenstand'] : 0;
    $v = $this->vorgaenge('v.id < ?' . ($g ? " AND v.id IN (SELECT vorgang FROM positionen WHERE gegenstand = $g)" : '') . (self::NUR[$_GET['nur'] ?? ''] ?? ''), [$vor], 101);
    // Eine Rückgabe ohne Meldung trägt keinen Namen. Wer es war, steht bei der Ausleihe, auf die sie sich bezieht
    $von = [];
    $ids = implode(',', array_column(array_filter($v, fn ($x) => $x['art'] === 'rueckgabe'), 'id'));
    if ($ids) foreach ($this->db->query("SELECT DISTINCT r.vorgang, a.auftrag, a.geheim FROM positionen r JOIN positionen p ON p.id = r.bezug JOIN vorgaenge a ON a.id = p.vorgang WHERE r.vorgang IN ($ids) ORDER BY a.id") as $z) $von[$z['vorgang']][] = ['auftrag' => $z['auftrag'], 'geheim' => $z['geheim']];
    $v = array_map(fn ($x) => $x + ['von' => $von[$x['id']] ?? []], $v);
    return ['vorgaenge' => array_slice($v, 0, 100), 'weitere' => count($v) > 100];
  }
  /** Verschlüsselt. Das Gerät öffnet sie nur, um den Leihvertrag zu drucken */
  public function unterschrift(): array {
    $z = frage($this->db, "SELECT b.name, b.geheim FROM vorgaenge v JOIN bilder b ON b.name IN ('unterschrift:' || v.auftrag, 'unterschrift:' || v.id) WHERE v.id = ? AND b.geheim IS NOT NULL LIMIT 1", [(int) ($_GET['vorgang'] ?? 0)])->fetch();
    return ['unterschrift' => $z ?: null];
  }
  /** Was wurde hier geändert? Ohne Namen von Menschen */
  public function historie(): array {
    $art = ($_GET['art'] ?? '') === 'box' ? 'box' : 'gegenstand'; $id = (int) ($_GET['id'] ?? 0);
    return lesend($this->db, fn () => [
      'historie' => frage($this->db, 'SELECT zeit, was FROM aenderungen WHERE art = ? AND ziel = ? ORDER BY id DESC LIMIT 100', [$art, $id])->fetchAll(),
      // Vom Team notiert. Was dort steht, öffnet nur das Gerät
      'eintraege' => frage($this->db, "SELECT DISTINCT e.id, e.fassung, json_extract(e.inhalt, '$.typ') AS typ, json_extract(e.inhalt, '$.zeit') AS zeit, e.geheim, e.zu FROM eintraege e, json_each(e.inhalt, '$.ziele') z
        WHERE e.art = 'verlauf' AND e.geloescht = 0 AND json_extract(z.value, '$.art') = ? AND json_extract(z.value, '$.id') = CAST(? AS INTEGER) ORDER BY e.id DESC LIMIT 200", [$art, $id])->fetchAll(),
      // Bei Rückgaben gemeldet. Ob es um genau dieses Teil ging, steht bei früheren Meldungen nur im verschlüsselten Text
      'meldungen' => $this->vorgaenge("v.art = 'rueckgabe' AND v.geheim IS NOT NULL AND v.id IN (SELECT p.vorgang FROM positionen p JOIN gegenstaende g ON g.id = p.gegenstand WHERE " . ($art === 'box' ? 'g.box' : 'g.id') . ' = CAST(? AS INTEGER))', [$id], 100),
    ]);
  }
  /** Was wurde in den letzten Monaten aufgebraucht? Aus Rückgaben und aus Inventuren, die weniger gezählt haben */
  const VERBRAUCH_TAGE = 180;
  public function verbrauch(): array {
    return lesend($this->db, function () {
      $ab = date('Y-m-d', strtotime('-' . self::VERBRAUCH_TAGE . ' days')); $r = [];
      $dazu = function (int $id, int $n, string $am) use (&$r) { $x = $r[$id] ?? ['id' => $id, 'menge' => 0, 'mal' => 0, 'seit' => $am]; $r[$id] = ['id' => $id, 'menge' => $x['menge'] + $n, 'mal' => $x['mal'] + 1, 'seit' => min($x['seit'], $am)]; };
      foreach (frage($this->db, "SELECT p.gegenstand AS id, json_extract(p.mehr, '$.verbraucht') AS n, substr(v.datum, 1, 10) AS am FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang WHERE v.art = 'rueckgabe' AND p.gegenstand IS NOT NULL AND substr(v.datum, 1, 10) >= ? AND json_extract(p.mehr, '$.verbraucht') > 0", [$ab]) as $z) $dazu($z['id'], (int) $z['n'], $z['am']);
      foreach ($this->gezaehltWeg($ab, '9999-12-31') as $z) $dazu($z['id'], $z['n'], $z['am']);
      return ['verbrauch' => array_values($r)];
    });
  }
  /** Alles, woraus das Gerät die Auswertung rechnet: Ausleihen, die den Zeitraum berühren, Verbrauch, Farben der Dosen und die Monatsstände. Namen verschlüsselt */
  public function nutzung(): array {
    $von = datum($_GET['von'] ?? null) ?? '0000-01-01'; $bis = datum($_GET['bis'] ?? null) ?? '9999-12-31';
    return lesend($this->db, function () use ($von, $bis) {
      $farbe = function (?string $mehr, string $feld): ?array { $m = json_decode($mehr ?? '', true); $f = $feld === 'merkmal' ? $m['merkmal'] ?? null : $m; return is_array($f) && ($f['art'] ?? null) === 'spray' ? array_intersect_key($feld === 'merkmal' ? $f : (array) ($f['farbe'] ?? []), ['marke' => 1, 'linie' => 1, 'code' => 1, 'name' => 1, 'hex' => 1]) : null; };
      $farben = [];
      foreach ($this->db->query("SELECT id, mehr FROM gegenstaende WHERE json_extract(mehr, '$.art') = 'spray'") as $g) if ($f = $farbe($g['mehr'], 'farbe')) $farben[$g['id']] = $f;
      // Steht der Gegenstand noch da, gilt seine Farbe. Sonst weiß nur noch die Ausleihe, welche es war
      $dazu = fn (?int $id, ?string $mehr): array => !isset($farben[$id ?? 0]) && ($f = $farbe($mehr, 'merkmal')) ? ['farbe' => $f] : [];
      $welche = "SELECT id FROM vorgaenge WHERE art = 'ausleihe' AND substr(datum, 1, 10) <= ? AND (substr(datum, 1, 10) >= ? OR status IN ('offen', 'teilweise') OR id IN (SELECT p.vorgang FROM vorgaenge w JOIN positionen r ON r.vorgang = w.id JOIN positionen p ON p.id = r.bezug WHERE w.art = 'rueckgabe' AND substr(w.datum, 1, 10) >= ?))"; $werte = [$bis, $von, $von];
      $zurueck = [];
      foreach (frage($this->db, "SELECT r.bezug, substr(w.datum, 1, 10) AS am, r.menge + COALESCE(json_extract(r.mehr, '$.verbraucht'), 0) AS n FROM positionen r JOIN vorgaenge w ON w.id = r.vorgang JOIN positionen p ON p.id = r.bezug WHERE w.art = 'rueckgabe' AND p.vorgang IN ($welche) ORDER BY w.datum", $werte) as $r) if ($r['n'] > 0) $zurueck[$r['bezug']][] = [$r['am'], (int) $r['n']];
      $positionen = [];
      foreach (frage($this->db, "SELECT id, vorgang, gegenstand, name, menge, menge_zurueck, mehr FROM positionen WHERE vorgang IN ($welche) ORDER BY id", $werte) as $p) $positionen[$p['vorgang']][] = ['gegenstand' => $p['gegenstand'], 'name' => $p['name'], 'menge' => $p['menge'], 'offen' => max(0, $p['menge'] - $p['menge_zurueck']), 'zurueck' => $zurueck[$p['id']] ?? []] + $dazu($p['gegenstand'], $p['mehr']);
      $ausleihen = [];
      foreach (frage($this->db, "SELECT id, auftrag, substr(datum, 1, 10) AS datum, status, rueckgabe_geplant, geheim, mehr FROM vorgaenge WHERE id IN ($welche) ORDER BY id", $werte) as $a) {
        $m = json_decode($a['mehr'], true) ?: [];
        $ausleihen[] = ['zu' => $a['auftrag'], 'datum' => $a['datum'], 'offen' => in_array($a['status'], ['offen', 'teilweise'], true), 'geplant' => $a['rueckgabe_geplant'], 'geheim' => $a['geheim'], 'boxen' => Bestand::nummern($m['ganze_box_ids'] ?? (isset($m['ganze_box_id']) ? [$m['ganze_box_id']] : null)),
          'pakete' => array_values(array_filter(is_array($m['pakete'] ?? null) ? $m['pakete'] : [], fn ($p) => is_int($p['id'] ?? null) && is_string($p['name'] ?? null))), 'positionen' => $positionen[$a['id']] ?? []];
      }
      $verbrauch = [];
      foreach (frage($this->db, "SELECT p.gegenstand, p.name, json_extract(p.mehr, '$.verbraucht') AS menge, substr(v.datum, 1, 10) AS am, a.mehr FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang LEFT JOIN positionen a ON a.id = p.bezug WHERE v.art = 'rueckgabe' AND json_extract(p.mehr, '$.verbraucht') > 0 AND substr(v.datum, 1, 10) BETWEEN ? AND ?", [$von, $bis]) as $x) $verbrauch[] = ['gegenstand' => $x['gegenstand'], 'name' => $x['name'], 'menge' => (int) $x['menge'], 'am' => $x['am']] + $dazu($x['gegenstand'], $x['mehr']);
      foreach ($this->gezaehltWeg($von, $bis) as $x) $verbrauch[] = ['gegenstand' => $x['id'], 'name' => $x['name'], 'menge' => $x['n'], 'am' => $x['am']];
      $staende = [];
      foreach ($this->db->query("SELECT substr(name, 11) AS monat, inhalt FROM einstellungen WHERE name GLOB 'statistik:[0-9][0-9][0-9][0-9]-[0-9][0-9]' ORDER BY name") as $s) { $i = json_decode($s['inhalt'], true); if (is_array($i)) $staende[] = ['monat' => $s['monat'], 'je' => (object) ($i['je'] ?? []), 'familien' => (object) ($i['familien'] ?? [])]; }
      return ['ausleihen' => $ausleihen, 'verbrauch' => $verbrauch, 'farben' => (object) $farben, 'staende' => $staende];
    });
  }
  /** Inventuren und „Verbrauch zählen“, bei denen weniger da war als gedacht */
  private function gezaehltWeg(string $von, string $bis): array {
    $r = [];
    foreach (frage($this->db, "SELECT a.ziel AS id, g.name, a.was, substr(a.zeit, 1, 10) AS am FROM aenderungen a JOIN gegenstaende g ON g.id = a.ziel WHERE a.art = 'gegenstand' AND a.was LIKE 'Gezählt: %' AND substr(a.zeit, 1, 10) BETWEEN ? AND ?", [$von, $bis]) as $z) if (preg_match('/: (\d+) → (\d+)$/D', $z['was'], $m) && $m[1] > $m[2]) $r[] = ['id' => $z['id'], 'name' => $z['name'], 'n' => $m[1] - $m[2], 'am' => $z['am']];
    return $r;
  }
  public function statistik(): array {
    $von = datum($_GET['von'] ?? null) ?? '0000-01-01'; $bis = datum($_GET['bis'] ?? null) ?? '9999-12-31';
    return lesend($this->db, function () use ($von, $bis) {
      $wo = 'substr(v.datum, 1, 10) BETWEEN ? AND ?'; $zeit = [$von, $bis];
      $eins = fn (string $sql): array => frage($this->db, $sql, $zeit)->fetch();
      $alle = fn (string $sql): array => frage($this->db, $sql, $zeit)->fetchAll();
      return [
        'erste' => $this->db->query("SELECT MIN(substr(datum, 1, 10)) FROM vorgaenge WHERE art = 'ausleihe'")->fetchColumn() ?: null,
        'zahlen' => $eins("SELECT COUNT(DISTINCT CASE WHEN v.art = 'ausleihe' THEN v.id END) AS ausleihen, COALESCE(SUM(CASE WHEN v.art = 'ausleihe' THEN p.menge END), 0) AS stueck, COUNT(DISTINCT CASE WHEN v.art = 'rueckgabe' THEN v.id END) AS rueckgaben,
          COUNT(DISTINCT CASE WHEN json_extract(v.mehr, '$.defekt') THEN v.id END) AS schaeden, COALESCE(SUM(json_extract(p.mehr, '$.verbraucht')), 0) AS verbraucht FROM vorgaenge v LEFT JOIN positionen p ON p.vorgang = v.id WHERE $wo"),
        'monate' => $alle("SELECT substr(v.datum, 1, 7) AS monat, COUNT(*) AS ausleihen FROM vorgaenge v WHERE v.art = 'ausleihe' AND $wo GROUP BY 1 ORDER BY 1"),
        'beliebt' => $alle("SELECT p.gegenstand AS id, p.name, COUNT(DISTINCT v.id) AS ausleihen, SUM(p.menge) AS stueck FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang WHERE v.art = 'ausleihe' AND $wo GROUP BY COALESCE(p.gegenstand, p.name) ORDER BY 3 DESC, 4 DESC, 2 LIMIT 20"),
        'nie' => $alle("SELECT g.id, g.name FROM gegenstaende g WHERE g.geloescht = 0 AND g.status != 'ausgemustert' AND NOT EXISTS (SELECT 1 FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang WHERE p.gegenstand = g.id AND v.art = 'ausleihe' AND $wo) ORDER BY g.name COLLATE NOCASE LIMIT 200"),
      ];
    });
  }

  // ---------- Helfer ----------
  private function vermerken(string $art, int $id, array $was): void {
    foreach (array_filter($was) as $w) frage($this->db, 'INSERT INTO aenderungen (art, ziel, zeit, was) VALUES (?, ?, ?, ?)', [$art, $id, jetzt(), $w]);
  }
  private function fassung(array $d, int $ist, array $mehr = []): void { if (zahl($d['fassung'] ?? null) !== $ist) nein(409, 'veraltet', self::VERALTET, $mehr); }
  /** Angaben ergänzen. Als Objekt, denn aus {} würde sonst [] */
  private static function ergaenzt(?string $alt, array $neu): string {
    $o = json_decode($alt ?: '{}');
    if (!is_object($o)) $o = new stdClass;
    foreach ($neu as $k => $v) if ($v === null) unset($o->$k); else $o->$k = $v;
    return Bestand::alsText($o);
  }
  private function box(int $id): array { return frage($this->db, 'SELECT * FROM boxen WHERE id = ? AND geloescht = 0', [$id])->fetch() ?: nein(404, 'gibt_es_nicht', 'Diese Box gibt es nicht mehr.'); }
  private function foto(mixed $f): ?string {
    if ($f === null) return null;
    return is_string($f) && frage($this->db, 'SELECT 1 FROM fotos WHERE id = ?', [$f])->fetchColumn() ? $f : nein(400, 'foto', 'Dieses Foto gibt es nicht.');
  }
  private function platz(mixed $p): ?string {
    if ($p === null || $p === '') return null;
    return is_string($p) && Regeln::platzText($p, $this->b->lager()) !== null ? $p : nein(404, 'platz', 'Diesen Platz gibt es nicht mehr.');
  }
  /** Dosen einer Farbe stehen oft in mehreren Fächern und haben doch denselben Code. „platz“ ist das erste Fach, die übrigen stehen in „mehr“. Nur der Server ändert sie */
  private function plaetzeSetzen(int $id, array $plaetze, int $stand): void {
    $mehr = frage($this->db, 'SELECT mehr FROM gegenstaende WHERE id = ?', [$id])->fetchColumn();
    frage($this->db, 'UPDATE gegenstaende SET box = NULL, platz = ?, mehr = ?, stand = ?, fassung = fassung + 1 WHERE id = ?', [$plaetze[0], self::ergaenzt($mehr, ['weitere_plaetze' => array_slice($plaetze, 1) ?: null]), $stand, $id]);
  }
  /** Woanders hingeräumt: „links hinten“ stimmt dann nicht mehr. Leer heißt auch, dass der verschlüsselte Zusatz aus der früheren App nicht mehr gilt */
  private function zusatzWeg(string $tabelle, int $id): void {
    frage($this->db, "UPDATE $tabelle SET mehr = json_set(mehr, '$.platz_zusatz', '') WHERE id = ? AND (geheim IS NOT NULL OR json_extract(mehr, '$.platz_zusatz') IS NOT NULL)", [$id]);
  }
  private function platzName(?string $p): string { return $p === null ? 'kein Platz' : Regeln::platzText($p, $this->b->lager()) ?? 'unbekannter Platz'; }
  /** „neu“ vergibt der Server, so entsteht keiner doppelt */
  private function code(mixed $c, string $praefix): ?string {
    if ($c === null) return null;
    if ($c === 'neu') return Regeln::naechsterCode($praefix, $this->db->query('SELECT form FROM codes')->fetchAll(PDO::FETCH_COLUMN));
    return Regeln::code(is_string($c) ? $c : '');
  }
  private function codeSetzen(string $art, int $id, ?string $code): void {
    frage($this->db, 'DELETE FROM codes WHERE art = ? AND ziel = ?', [$art, $id]);
    if ($code === null) return;
    if (!frage($this->db, 'INSERT OR IGNORE INTO codes VALUES (?, ?, ?)', [Regeln::codeForm($code), $art, $id])->rowCount()) nein(409, 'code_vergeben', "Den Barcode „{$code}“ gibt es schon.");
  }
  /** Notizen: nur verschlüsselt. Gebunden an den Auftrag, mit dem sie kamen */
  private function notiz(array $d, ?string $alt, ?string $altZu, string $nr): array {
    if (!array_key_exists('geheim', $d)) return [$alt, $altZu];
    return $d['geheim'] === null ? [null, null] : [$this->b->verschlossen($d['geheim'] ?? null), $nr];
  }

  // ---------- Boxen und Gegenstände ----------
  public function boxSpeichern(?int $id, array $d, array $ich): array {
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($id, $d) {
      $alt = $id === null ? null : $this->box($id);
      if ($alt) $this->fassung($d, $alt['fassung']);
      $wert = fn (string $k) => array_key_exists($k, $d) ? $d[$k] : ($alt[$k] ?? null);
      $name = text(['x' => $wert('name')], 'x', 120);
      if ($name === '') nein(400, 'name', 'Der Name fehlt.');
      $code = $this->code($wert('code') ?? 'neu', 'BOX');
      $platz = array_key_exists('platz', $d) ? $this->platz($d['platz']) : ($alt['platz'] ?? null);
      $mehr = self::ergaenzt($alt['mehr'] ?? null, array_key_exists('mehr', $d) ? Angaben::pruefen('box', $d['mehr']) : []);
      [$geheim, $zu] = $this->notiz($d, $alt['geheim'] ?? null, $alt['zu'] ?? null, $nr);
      $werte = [$name, $code, $platz, $this->foto($wert('foto')), $mehr, $geheim, $zu, $stand];
      if ($alt) {
        frage($this->db, 'UPDATE boxen SET name = ?, code = ?, platz = ?, foto = ?, mehr = ?, geheim = ?, zu = ?, stand = ?, fassung = fassung + 1 WHERE id = ?', [...$werte, $id]);
        if ($mehr !== $alt['mehr']) frage($this->db, 'UPDATE gegenstaende SET stand = ? WHERE box = ?', [$stand, $id]); // eine Prüfung der Box sperrt auch ihren Inhalt
      } else { frage($this->db, 'INSERT INTO boxen (name, code, platz, foto, mehr, geheim, zu, stand) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', $werte); $id = (int) $this->db->lastInsertId(); }
      if ($alt && $alt['platz'] !== $platz && !isset($d['mehr']['platz_zusatz'])) $this->zusatzWeg('boxen', $id);
      $this->codeSetzen('box', $id, $code);
      $this->vermerken('box', $id, !$alt ? ['Angelegt'] : [$alt['name'] !== $name ? "Name geändert: vorher „{$alt['name']}“" : null, $alt['platz'] !== $platz ? 'Umgeräumt: ' . $this->platzName($alt['platz']) . ' → ' . $this->platzName($platz) : null,
        $alt['code'] !== $code ? "Barcode geändert: vorher {$alt['code']}" : null, $alt['mehr'] !== $mehr ? 'Angaben oder Prüftermine geändert' : null, $alt['foto'] !== $werte[3] ? 'Foto geändert' : null]);
      return ['box' => ['id' => $id, 'code' => $code]];
    });
  }

  public function gegenstandSpeichern(?int $id, array $d, array $ich): array {
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($id, $d) {
      $alt = $id === null ? null : $this->b->gegenstand($id);
      if ($alt) $this->fassung($d, $alt['fassung'], ['gegenstand' => $alt]);
      $roh = $alt ? frage($this->db, 'SELECT mehr, geheim, zu FROM gegenstaende WHERE id = ?', [$id])->fetch() : ['mehr' => '{}', 'geheim' => null, 'zu' => null];
      $wert = fn (string $k, mixed $sonst) => array_key_exists($k, $d) ? $d[$k] : ($alt[$k] ?? $sonst);
      $name = text(['x' => $wert('name', '')], 'x', 120);
      if ($name === '') nein(400, 'name', 'Der Name fehlt.');
      $gesamt = Regeln::gesamtzahl($wert('gesamtzahl', 1), $alt['ausgeliehen'] ?? 0);
      $status = $wert('status', 'verfuegbar');
      if (!in_array($status, ['verfuegbar', 'defekt', 'ausgemustert'], true)) nein(400, 'status', 'Diesen Zustand gibt es nicht.');
      if ($status === 'ausgemustert' && ($alt['ausgeliehen'] ?? 0)) nein(409, 'noch_ausgeliehen', 'Das ist gerade noch ausgeliehen. Mustert es aus, wenn es wieder da ist.');
      $box = $wert('box', null);
      if ($box !== null) $box = $this->box(zahl($box) ?? 0)['id'];
      $platz = $box !== null ? null : (array_key_exists('platz', $d) ? $this->platz($d['platz']) : ($alt['platz'] ?? null)); // in einer Box gilt der Platz der Box
      $beschreibung = text(['x' => $wert('beschreibung', null)], 'x', 4000) ?: null;
      $foto = $this->foto($wert('foto', null));
      $code = $this->code($wert('code', null), 'ART');
      $mehr = self::ergaenzt($roh['mehr'], array_key_exists('mehr', $d) ? Angaben::pruefen('gegenstand', $d['mehr']) : []);
      if ($alt && ($alt['box'] !== $box || $alt['platz'] !== $platz)) $mehr = self::ergaenzt($mehr, ['weitere_plaetze' => null]); // woanders hingeräumt: Die übrigen Fächer gelten nicht mehr
      [$geheim, $zu] = $this->notiz($d, $roh['geheim'], $roh['zu'], $nr);
      $werte = [$name, $gesamt, $status, $box, $platz, $beschreibung, $foto, $wert('unterwegs', true) ? 1 : 0, $code, $mehr, $geheim, $zu, $stand];
      if ($alt) frage($this->db, 'UPDATE gegenstaende SET name = ?, gesamtzahl = ?, status = ?, box = ?, platz = ?, beschreibung = ?, foto = ?, unterwegs = ?, code = ?, mehr = ?, geheim = ?, zu = ?, stand = ?, fassung = fassung + 1 WHERE id = ?', [...$werte, $id]);
      else { frage($this->db, 'INSERT INTO gegenstaende (name, gesamtzahl, status, box, platz, beschreibung, foto, unterwegs, code, mehr, geheim, zu, stand) VALUES (' . implode(', ', array_fill(0, 13, '?')) . ')', $werte); $id = (int) $this->db->lastInsertId(); }
      if ($alt && ($alt['box'] !== $box || $alt['platz'] !== $platz) && !isset($d['mehr']['platz_zusatz'])) $this->zusatzWeg('gegenstaende', $id);
      $this->codeSetzen('gegenstand', $id, $code);
      $wo = fn (?int $b, ?string $p): string => $b ? 'Box „' . frage($this->db, 'SELECT name FROM boxen WHERE id = ?', [$b])->fetchColumn() . '“' : $this->platzName($p);
      $worte = ['verfuegbar' => 'in Ordnung', 'defekt' => 'defekt', 'ausgemustert' => 'ausgemustert'];
      $this->vermerken('gegenstand', $id, !$alt ? ['Angelegt'] : [$alt['name'] !== $name ? "Name geändert: vorher „{$alt['name']}“" : null, $alt['gesamtzahl'] !== $gesamt ? (($d['gezaehlt'] ?? false) === true ? 'Gezählt' : 'Anzahl geändert') . ": {$alt['gesamtzahl']} → $gesamt" : null,
        $alt['status'] !== $status ? "Zustand: {$worte[$status]}" : null, $alt['box'] !== $box || $alt['platz'] !== $platz ? 'Umgeräumt: ' . $wo($alt['box'], $alt['platz']) . ' → ' . $wo($box, $platz) : null,
        $alt['code'] !== $code ? 'Barcode geändert: vorher ' . ($alt['code'] ?? 'keiner') : null, $roh['mehr'] !== $mehr || $alt['beschreibung'] !== $beschreibung ? 'Angaben geändert' : null, $alt['foto'] !== $foto ? 'Foto geändert' : null]);
      return ['gegenstand' => $this->b->gegenstand($id)];
    });
  }

  /** Nach dem Einkauf: kommt zu dem dazu, was da ist. Deshalb braucht es keine Fassung. gegenstaende: [{ id, dazu }] */
  public function auffuellen(array $d, array $ich): array {
    $liste = $d['gegenstaende'] ?? null;
    if (!is_array($liste) || !array_is_list($liste) || !$liste || count($liste) > 200) nein(400, 'angabe', 'Es fehlt, was dazugekommen ist.');
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($liste) {
      $r = [];
      foreach ($liste as $x) {
        $n = zahl(is_array($x) ? $x['dazu'] ?? null : null) ?? 0; $g = $this->b->gegenstand(zahl($x['id'] ?? null) ?? 0);
        if ($n < 1) nein(400, 'menge', 'Tragt bitte ein, wie viele dazugekommen sind.');
        if ($g['status'] === 'ausgemustert') nein(409, 'ausgemustert', "„{$g['name']}“ ist ausgemustert.");
        $gesamt = Regeln::gesamtzahl($g['gesamtzahl'] + $n, $g['ausgeliehen']);
        frage($this->db, 'UPDATE gegenstaende SET gesamtzahl = ?, stand = ?, fassung = fassung + 1 WHERE id = ?', [$gesamt, $stand, $g['id']]);
        $this->vermerken('gegenstand', $g['id'], ["Aufgefüllt: {$g['gesamtzahl']} → $gesamt"]);
        $r[] = ['id' => $g['id'], 'gesamtzahl' => $gesamt];
      }
      return ['gegenstaende' => $r];
    });
  }

  const NOTIZEN = ['repariert', 'schaden', 'pruefung', 'notiz'];
  /** Eintrag im Verlauf. Der Text könnte einen Menschen nennen und kommt deshalb nur verschlüsselt. ziele: [{ art, id }] */
  private function verlaufEintragen(array $d, string $typ, string $nr, int $stand): int {
    $ziele = [];
    foreach (array_slice(is_array($d['ziele'] ?? null) ? $d['ziele'] : [], 0, 200) as $z) {
      $id = zahl(is_array($z) ? $z['id'] ?? null : null) ?? 0;
      $ziele[] = ($z['art'] ?? null) === 'box' ? ['art' => 'box', 'id' => $this->box($id)['id']] : ['art' => 'gegenstand', 'id' => $this->b->gegenstand($id)['id']];
    }
    if (!$ziele) nein(400, 'ziele', 'Es fehlt, wozu der Eintrag gehört.');
    return $this->b->eintragNeu('verlauf', ['typ' => $typ, 'zeit' => jetzt(), 'ziele' => $ziele], $this->b->verschlossen($d['geheim'] ?? null), $nr, $stand);
  }
  public function notieren(array $d, array $ich): array {
    $typ = text($d, 'typ');
    if (!in_array($typ, self::NOTIZEN, true)) nein(400, 'typ', 'Diese Art von Eintrag gibt es nicht.');
    return $this->b->auftrag($d, $ich, fn (string $nr, int $stand) => ['eintrag' => $this->verlaufEintragen($d, $typ, $nr, $stand)]);
  }

  /** Mehreres auf einmal an einen Platz oder in eine Box legen */
  /** wie: ohne Angabe liegt es danach nur noch dort. „dazu“: steht auch in diesem Fach. „weg“: steht nicht mehr in diesem Fach */
  public function umraeumen(array $d, array $ich): array {
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($d) {
      $wie = $d['wie'] ?? null;
      if (!in_array($wie, [null, 'dazu', 'weg'], true)) nein(400, 'wie', 'Das hat die App nicht verstanden.');
      $box = isset($d['box']) ? $this->box(zahl($d['box']) ?? 0) : null;
      $platz = $box ? null : ($this->platz($d['platz'] ?? null) ?? nein(400, 'platz', 'Sagt bitte, wohin es soll.'));
      $wohin = $box ? "Box „{$box['name']}“" : $this->platzName($platz);
      $boxen = Bestand::nummern($d['boxen'] ?? null); $dinge = Bestand::nummern($d['gegenstaende'] ?? null);
      if (!$boxen && !$dinge) nein(400, 'leer', 'Es ist noch nichts ausgewählt.');
      if ($box && $boxen) nein(400, 'box_in_box', 'Eine Box passt nicht in eine andere Box.');
      if ($wie && ($box || $boxen || !Regeln::fachVon($platz))) nein(400, 'kein_fach', 'In mehreren Fächern kann nur ein Gegenstand stehen, keine Box.');
      $teile = [...array_map(fn ($id) => ['box', $id], $boxen), ...array_map(fn ($id) => ['gegenstand', $id], $dinge)];
      $vorher = array_map(fn ($t) => $this->stelle(...$t), $teile);
      foreach ($boxen as $id) {
        $bisher = $this->box($id)['platz'];
        frage($this->db, 'UPDATE boxen SET platz = ?, stand = ?, fassung = fassung + 1 WHERE id = ?', [$platz, $stand, $id]);
        if ($bisher !== $platz) $this->zusatzWeg('boxen', $id);
        $this->vermerken('box', $id, ["Umgeräumt: → $wohin"]);
      }
      foreach ($dinge as $id) {
        $g = $this->b->gegenstand($id); $bisher = Regeln::fachVon($g['platz']) ? [$g['platz'], ...$g['auch']] : [];
        if ($wie === 'weg') {
          if (!in_array($platz, $bisher, true)) continue;
          if (count($bisher) < 2) nein(409, 'letztes_fach', "„{$g['name']}“ steht nur in diesem Fach. Räumt es woandershin, dann ist es hier weg.");
          $this->plaetzeSetzen($id, array_values(array_diff($bisher, [$platz])), $stand);
          $this->vermerken('gegenstand', $id, ["Steht nicht mehr hier: $wohin"]);
        } elseif ($wie === 'dazu' && $bisher) {
          if (in_array($platz, $bisher, true)) continue;
          if (count($bisher) >= 60) nein(400, 'zu_viele', 'Mehr als 60 Fächer für einen Gegenstand gehen nicht.');
          $this->plaetzeSetzen($id, [...$bisher, $platz], $stand);
          $this->vermerken('gegenstand', $id, ["Steht jetzt auch hier: $wohin"]);
        } elseif ($box) {
          frage($this->db, "UPDATE gegenstaende SET box = ?, platz = NULL, mehr = json_remove(mehr, '$.weitere_plaetze'), stand = ?, fassung = fassung + 1 WHERE id = ?", [$box['id'], $stand, $id]);
          if ($g['box'] !== $box['id']) $this->zusatzWeg('gegenstaende', $id);
          $this->vermerken('gegenstand', $id, ["Umgeräumt: → $wohin"]);
        } else {
          $this->plaetzeSetzen($id, [$platz], $stand);
          if ($g['platz'] !== $platz) $this->zusatzWeg('gegenstaende', $id);
          $this->vermerken('gegenstand', $id, ["Umgeräumt: → $wohin"]);
        }
      }
      foreach ($vorher as $i => $x) { $jetzt = $this->stelle(...$teile[$i])['fassung']; if ($jetzt === $x['fassung']) unset($vorher[$i]); else $vorher[$i]['fassung'] = $jetzt; } // was schon da lag, braucht kein Zurück
      return ['anzahl' => count($teile), 'wohin' => $wohin, 'vorher' => array_values($vorher)];
    });
  }
  /** Wo etwas gerade liegt. zusatz ist „Wo genau?“, null heißt: gar nicht angegeben */
  private function stelle(string $art, int $id): array {
    $x = $art === 'box' ? $this->box($id) : frage($this->db, 'SELECT * FROM gegenstaende WHERE id = ?', [$this->b->gegenstand($id)['id']])->fetch(); $mehr = json_decode($x['mehr'], true) ?: [];
    return ['art' => $art, 'id' => $id, 'fassung' => $x['fassung'], 'box' => $x['box'] ?? null, 'platz' => $x['platz'], 'auch' => $mehr['weitere_plaetze'] ?? [], 'zusatz' => $mehr['platz_zusatz'] ?? null];
  }
  /** Umräumen zurücknehmen. teile ist, was umraeumen als „vorher“ geantwortet hat. Alles oder nichts: Hat jemand eines davon inzwischen geändert, bleibt alles, wie es ist */
  public function zurueckraeumen(array $d, array $ich): array {
    $teile = $d['teile'] ?? null;
    if (!is_array($teile) || !array_is_list($teile) || !$teile || count($teile) > 2000 || array_filter($teile, fn ($x) => !is_array($x))) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($teile) {
      foreach ($teile as $x) {
        $art = ($x['art'] ?? null) === 'box' ? 'box' : 'gegenstand'; $tabelle = $art === 'box' ? 'boxen' : 'gegenstaende'; $id = zahl($x['id'] ?? null) ?? 0;
        if ($this->stelle($art, $id)['fassung'] !== zahl($x['fassung'] ?? null)) nein(409, 'veraltet', 'Das lässt sich nicht mehr zurücknehmen, denn jemand hat inzwischen etwas daran geändert. Räumt es bitte von Hand um.');
        $auch = $x['auch'] ?? []; if (!is_array($auch) || !array_is_list($auch) || count($auch) > 60) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
        $zusatz = Angaben::pruefen($art, ['platz_zusatz' => $x['zusatz'] ?? null]); $platz = $this->platz($x['platz'] ?? null);
        $box = $art === 'gegenstand' && isset($x['box']) ? $this->box(zahl($x['box']) ?? 0) : null; if ($box) $platz = null;
        $mehr = self::ergaenzt(frage($this->db, "SELECT mehr FROM $tabelle WHERE id = ?", [$id])->fetchColumn(), $zusatz + ($art === 'gegenstand' ? ['weitere_plaetze' => $platz === null ? null : (array_map(fn ($p) => $this->platz($p), $auch) ?: null)] : []));
        frage($this->db, "UPDATE $tabelle SET " . ($art === 'box' ? '' : 'box = ' . ($box['id'] ?? 'NULL') . ', ') . 'platz = ?, mehr = ?, stand = ?, fassung = fassung + 1 WHERE id = ?', [$platz, $mehr, $stand, $id]);
        $this->vermerken($art, $id, ['Umräumen zurückgenommen: → ' . ($box ? "Box „{$box['name']}“" : $this->platzName($platz))]);
      }
      return ['anzahl' => count($teile)];
    });
  }

  /** Löschen lässt die Zeile stehen, damit der Verlauf stimmt. Ihr Barcode wird wieder frei */
  public function loeschen(array $d, array $ich): array {
    $art = text($d, 'art'); $id = zahl($d['id'] ?? null) ?? 0;
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($art, $id, $d) {
      if ($art === 'box') {
        $x = $this->box($id); $this->fassung($d, $x['fassung']);
        if (frage($this->db, 'SELECT 1 FROM gegenstaende WHERE box = ? AND geloescht = 0', [$id])->fetchColumn()) nein(409, 'nicht_leer', 'In dieser Box liegt noch etwas. Räumt sie zuerst leer.');
        frage($this->db, 'UPDATE boxen SET geloescht = 1, stand = ?, fassung = fassung + 1 WHERE id = ?', [$stand, $id]);
      } elseif ($art === 'gegenstand') {
        $x = $this->b->gegenstand($id); $this->fassung($d, $x['fassung']);
        if ($x['ausgeliehen']) nein(409, 'noch_ausgeliehen', 'Das ist gerade ausgeliehen und lässt sich nicht löschen.');
        if (frage($this->db, "SELECT 1 FROM eintraege e, json_each(e.inhalt, '$.positionen') p WHERE e.art = 'vormerkung' AND e.geloescht = 0 AND json_extract(e.inhalt, '$.status') = 'aktiv' AND json_extract(p.value, '$.artikel_id') = CAST(? AS INTEGER)", [$id])->fetchColumn()) nein(409, 'vorgemerkt', 'Das ist noch vorgemerkt. Sagt zuerst die Vormerkung ab.');
        frage($this->db, 'UPDATE gegenstaende SET geloescht = 1, code = NULL, stand = ?, fassung = fassung + 1 WHERE id = ?', [$stand, $id]);
      } elseif (in_array($art, [...self::EINTRAEGE, 'wunsch'], true)) {
        $x = $this->eintrag($art, $id); $this->fassung($d, $x['fassung']);
        if ($art === 'mittelgeber' && frage($this->db, "SELECT 1 FROM (SELECT mehr FROM gegenstaende WHERE geloescht = 0 UNION ALL SELECT mehr FROM boxen WHERE geloescht = 0) WHERE json_extract(mehr, '$.foerderer_id') = CAST(? AS INTEGER)", [$id])->fetchColumn()) nein(409, 'nicht_leer', 'Diesem Mittelgeber sind noch Boxen oder Gegenstände zugeordnet.');
        frage($this->db, 'UPDATE eintraege SET geloescht = 1, stand = ?, fassung = fassung + 1 WHERE art = ? AND id = ?', [$stand, $art, $id]);
      } elseif ($art === 'verlauf') { // dort kann ein Name stehen: Es bleibt nichts übrig
        $x = $this->eintrag($art, $id); $this->fassung($d, $x['fassung']);
        frage($this->db, "UPDATE eintraege SET geloescht = 1, inhalt = '{}', geheim = NULL, zu = NULL, stand = ?, fassung = fassung + 1 WHERE art = 'verlauf' AND id = ?", [$stand, $id]);
      } else nein(400, 'art', 'Das lässt sich hier nicht löschen.');
      frage($this->db, 'DELETE FROM codes WHERE art = ? AND ziel = ?', [$art, $id]);
      return ['ok' => true];
    });
  }
  /** Merkt sich, wofür schon ein Etikett gedruckt ist */
  public function etikettiert(array $d, array $ich): array {
    return $this->b->auftrag($d, $ich, function () use ($d) {
      foreach (['boxen' => 'boxen', 'gegenstaende' => 'gegenstaende'] as $feld => $tabelle) foreach (Bestand::nummern($d[$feld] ?? null) as $id) frage($this->db, "UPDATE $tabelle SET mehr = json_set(mehr, '$.etikett_am', ?) WHERE id = ?", [jetzt(), $id]);
      foreach (Bestand::nummern($d['packlisten'] ?? null) as $id) frage($this->db, "UPDATE eintraege SET inhalt = json_set(inhalt, '$.etikett_am', ?) WHERE art = 'packliste' AND id = ?", [jetzt(), $id]);
      return ['ok' => true];
    });
  }

  /** Etiketten vom Laptop: Sie warten hier, bis das Tablet mit dem Drucker sie druckt. Das Etikett steht fertig beschrieben dabei */
  public function druckauftrag(array $d, array $ich): array {
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($d) {
      $a = array_filter(Angaben::pruefen('druckauftrag', array_diff_key($d, ['auftrag' => 1])), fn ($x) => $x !== null);
      $a['je'] = max(1, min(50, $a['je'] ?? 1));
      if (!($a['stuecke'] ?? []) || array_filter($a['stuecke'], fn ($s) => ($s['key'] ?? '') === '' || ($s['code'] ?? '') === '')) nein(400, 'angabe', 'Es ist kein Etikett ausgewählt.');
      if (count($a['stuecke']) * $a['je'] > 500) nein(400, 'zu_viele', 'Das sind zu viele auf einmal. Schickt höchstens 500 Etiketten.');
      if ((int) $this->db->query("SELECT COUNT(*) FROM eintraege WHERE art = 'druckauftrag' AND geloescht = 0")->fetchColumn() >= 20) nein(409, 'zu_viele', 'Am Tablet warten schon 20 Aufträge. Druckt die bitte zuerst.');
      return ['id' => $this->b->eintragNeu('druckauftrag', $a + ['zeit' => jetzt()], null, null, $stand)];
    });
  }
  /** Was davon fertig oder verworfen ist, verschwindet. Der Rest wartet weiter */
  public function gedruckt(array $d, array $ich): array {
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($d) {
      $id = zahl($d['id'] ?? null) ?? nein(400, 'angabe', 'Der Auftrag fehlt.');
      $keys = $d['stuecke'] ?? null;
      if (!is_array($keys) || count($keys) > 2000 || array_filter($keys, fn ($k) => !is_string($k))) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
      $t = frage($this->db, "SELECT inhalt FROM eintraege WHERE art = 'druckauftrag' AND id = ? AND geloescht = 0", [$id])->fetchColumn();
      if ($t === false) return ['ok' => true]; // inzwischen zurückgezogen
      $a = json_decode($t, true); $weg = array_filter($a['stuecke'], fn ($s) => in_array($s['key'], $keys, true));
      if (($d['verworfen'] ?? false) !== true) foreach ($weg as $s) if (preg_match('/^([bgp])(\d{1,9})$/D', $s['key'], $m)) {
        if ($m[1] === 'p') frage($this->db, "UPDATE eintraege SET inhalt = json_set(inhalt, '$.etikett_am', ?), stand = ? WHERE art = 'packliste' AND id = ?", [jetzt(), $stand, $m[2]]);
        else frage($this->db, 'UPDATE ' . ($m[1] === 'b' ? 'boxen' : 'gegenstaende') . " SET mehr = json_set(mehr, '$.etikett_am', ?), stand = ? WHERE id = ?", [jetzt(), $stand, $m[2]]);
      }
      $a['stuecke'] = array_values(array_diff_key($a['stuecke'], $weg));
      frage($this->db, "UPDATE eintraege SET inhalt = ?, geloescht = ?, stand = ?, fassung = fassung + 1 WHERE art = 'druckauftrag' AND id = ?", [Bestand::alsText($a), $a['stuecke'] ? 0 : 1, $stand, $id]);
      return ['ok' => true];
    });
  }

  // ---------- Packlisten, Anleitungen, Mittelgeber, Inventuren ----------
  private function eintrag(string $art, int $id): array { return frage($this->db, 'SELECT * FROM eintraege WHERE art = ? AND id = ? AND geloescht = 0', [$art, $id])->fetch() ?: nein(404, 'gibt_es_nicht', 'Diesen Eintrag gibt es nicht mehr.'); }
  public function eintragSpeichern(?int $id, array $d, array $ich): array {
    $art = text($d, 'art');
    if (!in_array($art, self::EINTRAEGE, true)) nein(400, 'art', 'Das lässt sich hier nicht speichern.');
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($id, $d, $art) {
      $neu = Angaben::pruefen($art, $d['inhalt'] ?? null);
      $alt = $id === null ? null : $this->eintrag($art, $id);
      if ($alt) $this->fassung($d, $alt['fassung']); elseif (($neu[Angaben::PFLICHT[$art]] ?? '') === '') nein(400, 'name', 'Der Name fehlt.');
      if (!$alt) $neu += ['erstellt_am' => jetzt()]; elseif ($art === 'anleitung') $neu += ['geaendert_am' => jetzt()];
      if ($art === 'inventur' && !$alt && frage($this->db, "SELECT 1 FROM eintraege WHERE art = 'inventur' AND geloescht = 0 AND json_extract(inhalt, '$.status') = 'laeuft'")->fetchColumn()) nein(409, 'laeuft_schon', 'Es läuft schon eine Inventur. Schließt sie zuerst ab.');
      $code = null;
      if ($art === 'packliste') { $code = $this->code(array_key_exists('code', $d) ? $d['code'] : (json_decode($alt['inhalt'] ?? '{}')->barcode ?? 'neu'), 'PAKET'); $neu['barcode'] = $code; }
      $inhalt = self::ergaenzt($alt['inhalt'] ?? null, $neu);
      [$geheim, $zu] = $this->notiz($d, $alt['geheim'] ?? null, $alt['zu'] ?? null, $nr);
      if ($alt) frage($this->db, 'UPDATE eintraege SET inhalt = ?, geheim = ?, zu = ?, stand = ?, fassung = fassung + 1 WHERE art = ? AND id = ?', [$inhalt, $geheim, $zu, $stand, $art, $id]);
      else {
        $id = $this->b->eintragNeu($art, [], $geheim, $zu, $stand);
        frage($this->db, 'UPDATE eintraege SET inhalt = ? WHERE art = ? AND id = ?', [$inhalt, $art, $id]);
      }
      if ($art === 'packliste') $this->codeSetzen('packliste', $id, $code);
      if ($art === 'anleitung' && array_key_exists('fotos', $d)) $this->papierfotos($id, $d['fotos'], $stand);
      return ['id' => $id, 'fassung' => ($alt['fassung'] ?? 0) + 1];
    });
  }
  /** Der Bericht einer abgeschlossenen Inventur. In der großen Liste fehlt er, weil er lang ist und selten gebraucht wird */
  public function inventurbericht(): array { return ['bericht' => json_decode($this->eintrag('inventur', (int) ($_GET['id'] ?? 0))['inhalt'])->bericht ?? null]; }
  /** Mehreren Boxen und Gegenständen auf einmal einen Mittelgeber geben. mittelgeber null: Zuordnung entfernen */
  public function zuordnen(array $d, array $ich): array {
    if (!array_key_exists('mittelgeber', $d)) nein(400, 'angabe', 'Sagt bitte, welcher Mittelgeber es sein soll.');
    $boxen = Bestand::nummern($d['boxen'] ?? null); $dinge = Bestand::nummern($d['gegenstaende'] ?? null);
    if (!$boxen && !$dinge) nein(400, 'leer', 'Es ist noch nichts ausgewählt.');
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($d, $boxen, $dinge) {
      $m = $d['mittelgeber'] === null ? null : zahl($d['mittelgeber']) ?? 0;
      $name = $m === null ? 'keiner' : json_decode($this->eintrag('mittelgeber', $m)['inhalt'])->name ?? '';
      $n = 0;
      foreach (['box' => $boxen, 'gegenstand' => $dinge] as $art => $ids) foreach ($ids as $id) {
        $tabelle = $art === 'box' ? 'boxen' : 'gegenstaende';
        $mehr = $art === 'box' ? $this->box($id)['mehr'] : frage($this->db, 'SELECT mehr FROM gegenstaende WHERE id = ?', [$this->b->gegenstand($id)['id']])->fetchColumn();
        if ((json_decode($mehr ?: '{}')->foerderer_id ?? null) === $m) continue;
        frage($this->db, "UPDATE $tabelle SET mehr = ?, stand = ?, fassung = fassung + 1 WHERE id = ?", [self::ergaenzt($mehr, ['foerderer_id' => $m]), $stand, $id]);
        $this->vermerken($art, $id, ["Mittelgeber: $name"]); $n++;
      }
      return ['anzahl' => $n];
    });
  }
  /** Was im öffentlichen Katalog steht. In der Datenbank heißt das Feld „unterwegs“ */
  public function oeffentlich(array $d, array $ich): array {
    $dinge = Bestand::nummern($d['gegenstaende'] ?? null); $an = $d['oeffentlich'] ?? null;
    if (!is_bool($an)) nein(400, 'angabe', 'Sagt bitte, ob es öffentlich sein soll.');
    if (!$dinge) nein(400, 'leer', 'Es ist noch nichts ausgewählt.');
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($dinge, $an) {
      $n = 0;
      foreach ($dinge as $id) {
        if ($this->b->gegenstand($id)['unterwegs'] === $an) continue;
        frage($this->db, 'UPDATE gegenstaende SET unterwegs = ?, stand = ?, fassung = fassung + 1 WHERE id = ?', [(int) $an, $stand, $id]); $n++;
      }
      return ['anzahl' => $n];
    });
  }
  /** Gemeinsam zählen: nur die eigenen Zahlen schicken. vorher ist die Zahl, die das Gerät kannte. Hat inzwischen jemand etwas anderes gezählt, bleibt dessen Zahl und kommt unter „anders“ zurück. platz: wo es lag, falls jemand den Platz gescannt hat. boxen: an welchem Platz eine Box stand */
  public function zaehlen(array $d, array $ich): array {
    $id = zahl($d['inventur'] ?? null) ?? 0; $neu = $d['gezaehlt'] ?? []; $boxen = $d['boxen'] ?? [];
    foreach ([$neu, $boxen] as $l) if (!is_array($l) || !array_is_list($l) || count($l) > 2000 || array_filter($l, fn ($x) => !is_array($x))) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
    if (!$neu && !$boxen) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($id, $neu, $boxen) {
      $e = $this->eintrag('inventur', $id); $o = json_decode($e['inhalt']);
      if (($o->status ?? '') !== 'laeuft') nein(409, 'abgeschlossen', 'Diese Inventur hat inzwischen jemand abgeschlossen.');
      $da = []; foreach ($o->gezaehlt ?? [] as $x) $da[$x->id] = $x;
      $anders = [];
      foreach ($neu as $x) {
        $g = zahl($x['id'] ?? null); $menge = zahl($x['menge'] ?? null); $vorher = $x['vorher'] ?? null;
        if (!$g || $menge === null || ($vorher !== null && zahl($vorher) === null)) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
        $ist = $da[$g]->menge ?? null;
        if ($ist !== $menge && $ist !== $vorher) { $anders[] = ['id' => $g, 'menge' => $ist]; continue; }
        if (isset($da[$g])) $da[$g]->menge = $menge; else $da[$g] = (object) ['id' => $g, 'menge' => $menge];
        if (array_key_exists('platz', $x)) { $p = $this->platz($x['platz']); if ($p === null) unset($da[$g]->platz); else $da[$g]->platz = $p; }
      }
      $kisten = []; foreach ($o->boxen ?? [] as $x) $kisten[$x->id] = $x;
      foreach ($boxen as $x) $kisten[$b = $this->box(zahl($x['id'] ?? null) ?? 0)['id']] = (object) ['id' => $b, 'platz' => $this->platz($x['platz'] ?? null) ?? nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.')];
      frage($this->db, 'UPDATE eintraege SET inhalt = ?, stand = ?, fassung = fassung + 1 WHERE art = ? AND id = ?', [self::ergaenzt($e['inhalt'], ['gezaehlt' => array_values($da), 'boxen' => array_values($kisten) ?: null]), $stand, 'inventur', $id]);
      return ['fassung' => $e['fassung'] + 1, 'anders' => $anders];
    });
  }
  /** Alle Fotos der Papier-Anleitung in ihrer Reihenfolge. Was übrig ist, bleibt als leere Zeile, damit auch die Tablets es weglassen */
  private function papierfotos(int $id, mixed $fotos, int $stand): void {
    if (!is_array($fotos) || !array_is_list($fotos) || count($fotos) > 40) nein(400, 'foto', 'Das sind zu viele Fotos. Höchstens 40 passen zu einer Anleitung.');
    $alt = frage($this->db, 'SELECT name, foto FROM bilder WHERE name LIKE ?', ["anleitung:$id:%"])->fetchAll(PDO::FETCH_KEY_PAIR);
    foreach ($fotos as $i => $f) {
      $f = $this->foto($f) ?? nein(400, 'foto', 'Das Bild fehlt.'); $name = "anleitung:$id:$i";
      if (($alt[$name] ?? null) !== $f) frage($this->db, 'INSERT INTO bilder (name, foto, stand) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET foto = excluded.foto, stand = excluded.stand', [$name, $f, $stand]);
      unset($alt[$name]);
    }
    foreach ($alt as $name => $f) if ($f !== null) frage($this->db, 'UPDATE bilder SET foto = NULL, stand = ? WHERE name = ?', [$stand, $name]);
  }
  /** Bild zu einer Anleitung. Es bleibt auch dann, wenn der Text gerade nicht darauf zeigt */
  public function bildSpeichern(array $d, array $ich): array {
    $name = text($d, 'name', 60);
    if (!preg_match('/^(anleitung:\d{1,7}:\d{1,3}|anbild:[a-z0-9]{4,20})$/D', $name)) nein(400, 'foto', 'So darf das Bild nicht heißen.');
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($d, $name) {
      frage($this->db, 'INSERT INTO bilder (name, foto, stand) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET foto = excluded.foto, stand = excluded.stand', [$name, $this->foto($d['foto'] ?? null) ?? nein(400, 'foto', 'Das Bild fehlt.'), $stand]);
      return ['ok' => true];
    });
  }

  // ---------- Einstellungen, die zum Bestand gehören ----------
  public function einstellungSpeichern(array $d, array $ich): array {
    $name = text($d, 'name');
    if (!in_array($name, ['lager', 'raumplan', 'etiketten', 'vertrag', 'wartezeiten', 'niimbot', 'regallicht', 'anleitung_frei'], true)) nein(400, 'art', 'Diese Einstellung gibt es nicht.');
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($d, $name) {
      $alt = frage($this->db, 'SELECT * FROM einstellungen WHERE name = ?', [$name])->fetch();
      $this->fassung($d, $alt['fassung'] ?? 0);
      $geheim = null;
      if ($name === 'vertrag') { $inhalt = 'null'; $geheim = $this->b->verschlossen($d['geheim'] ?? null); } // Er kann Namen und Anschriften nennen
      elseif ($name === 'lager') {
        $belegt = $this->db->query('SELECT platz FROM boxen WHERE platz IS NOT NULL AND geloescht = 0 UNION SELECT platz FROM gegenstaende WHERE platz IS NOT NULL AND geloescht = 0 UNION SELECT p.value FROM gegenstaende g, json_each(g.mehr, \'$.weitere_plaetze\') p WHERE g.geloescht = 0')->fetchAll(PDO::FETCH_COLUMN);
        $neu = Regeln::lager($this->b->lager(), is_array($d['inhalt'] ?? null) ? $d['inhalt'] : [], $belegt);
        if (in_array($d['inhalt']['ebene1'] ?? null, ['oben', 'unten'], true)) $neu['ebene1'] = $d['inhalt']['ebene1'];
        $inhalt = self::ergaenzt($alt['inhalt'] ?? null, $neu);
      } elseif ($name === 'anleitung_frei') { // Was keine Anleitung braucht: „box:3“, „artikel:7“, wie in der bisherigen App
        $neu = $d['inhalt'] ?? null;
        if (!is_array($neu) || !array_is_list($neu) || count($neu) > 5000 || array_filter($neu, fn ($x) => !is_string($x) || !preg_match('/^(box|artikel):\d{1,9}$/D', $x))) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
        $inhalt = json_encode(array_values(array_unique($neu)));
      } else {
        $neu = Angaben::pruefen($name, $d['inhalt'] ?? null);
        if ($name === 'wartezeiten' && (($neu['nachfrage'] ?? 0) < 1 || $neu['nachfrage'] > 30 || ($neu['ruhe'] ?? -1) < 0 || $neu['ruhe'] > 120)) nein(400, 'angabe', 'Die Nachfrage geht von 1 bis 30 Minuten, der Ruhebildschirm von 0 bis 120.');
        if ($name === 'regallicht') $neu = self::regallicht($neu);
        foreach ($name === 'niimbot' ? ['dichte' => [1, 5], 'art' => [1, 11], 'versatz' => [-48, 48], 'schwelle' => [80, 230]] : [] as $k => [$von, $bis]) if (($neu[$k] ?? $von) < $von || ($neu[$k] ?? $von) > $bis) nein(400, 'angabe', 'Eine Angabe zum Drucker stimmt nicht: ' . ucfirst($k));
        $inhalt = self::ergaenzt(null, $neu);
      }
      frage($this->db, 'INSERT INTO einstellungen (name, inhalt, geheim, stand) VALUES (?, ?, ?, ?) ON CONFLICT(name) DO UPDATE SET inhalt = excluded.inhalt, geheim = excluded.geheim, stand = excluded.stand, fassung = fassung + 1', [$name, $inhalt, $geheim, $stand]);
      return ['fassung' => ($alt['fassung'] ?? 0) + 1];
    });
  }

  /** Licht am Regal: Adressen nur im eigenen WLAN, und jedes Band hat ein Gerät und eine sinnvolle Zahl an Lämpchen */
  private static function regallicht(array $n): array {
    $n += ['geraete' => null, 'baender' => null]; $n['geraete'] ??= []; $n['baender'] ??= []; $ids = [];
    if (count($n['geraete']) > 50 || count($n['baender']) > 200) nein(400, 'angabe', 'Das sind zu viele Lichtgeräte.');
    foreach ($n['geraete'] as &$g) {
      if (($g['id'] ?? '') === '' || isset($ids[$g['id']])) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
      if (($g['name'] ?? '') === '') nein(400, 'name', 'Der Name fehlt.');
      $g['adresse'] = Regeln::lichtadresse($g['adresse'] ?? null); $ids[$g['id']] = true;
    }
    unset($g);
    foreach ($n['baender'] as $b) {
      if (($b['id'] ?? '') === '' || ($b['regal'] ?? '') === '' || !isset($b['art'])) nein(400, 'angabe', 'Eine Angabe ist nicht lesbar.');
      if (!isset($ids[$b['geraet'] ?? ''])) nein(400, 'geraet', 'Dieses Lichtgerät gibt es nicht mehr.');
      if (($b['erste'] ?? 0) < 1 || ($b['leds'] ?? 0) < 1 || $b['erste'] > 2000 || $b['leds'] > 2000 || ($b['luecke'] ?? 0) > 2000 || ($b['von'] ?? 1) < 1 || ($b['bis'] ?? 1) < 1 || max($b['von'] ?? 1, $b['bis'] ?? 1) > 100) nein(400, 'angabe', 'Eine Zahl zum Lichtband stimmt nicht.');
    }
    if (($n['hell'] ?? 160) < 1 || ($n['hell'] ?? 160) > 255) nein(400, 'angabe', 'Die Helligkeit geht von 1 bis 255.');
    return $n;
  }

  // ---------- Eingriffe in den Verleih ----------
  /** Warum das Team absagt. Eine feste Liste statt Freitext: Der Text steht unverschlüsselt da und wird unter dem eigenen Link gezeigt */
  const GRUENDE = ['kaputt', 'gebraucht', 'melden'];
  /** Zeitraum und Mengen ändern. Menge 0 nimmt etwas heraus. Die Grenzen für unterwegs gelten fürs Team nicht, frei sein muss es trotzdem */
  public function vormerkungAendern(int $id, array $d, array $ich): array {
    $von = datum($d['von'] ?? null) ?? nein(400, 'datum', 'Sagt bitte, ab wann.');
    $bis = datum($d['bis'] ?? null) ?? $von;
    if ($bis < $von) nein(400, 'datum', 'Der letzte Tag liegt vor dem ersten.');
    if ($bis < heute()) nein(400, 'datum_vorbei', 'Dieser Tag ist schon vorbei. Nehmt bitte einen späteren.');
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($id, $d, $von, $bis) {
      $x = $this->eintrag('vormerkung', $id); $o = json_decode($x['inhalt'], true);
      if (($o['status'] ?? '') !== 'aktiv') nein(409, 'schon_erledigt', 'Diese Vormerkung ist schon abgeholt oder abgesagt.');
      $this->fassung($d, $x['fassung']);
      if ($von !== $o['von'] && $von < heute()) nein(400, 'datum_vorbei', 'Dieser Tag ist schon vorbei. Nehmt bitte einen späteren.');
      $neu = array_values(array_filter(is_array($d['positionen'] ?? null) ? $d['positionen'] : [], fn ($p) => ($p['menge'] ?? null) !== 0));
      if (!$neu) nein(400, 'leer', 'Es bliebe nichts übrig. Sagt die Vormerkung dann lieber ab.');
      [$mengen, $bestand] = $this->b->belegbar($neu, $von, $bis, $id);
      $alt = array_column($o['positionen'], 'menge', 'artikel_id');
      $was = [...($von !== $o['von'] || $bis !== $o['bis'] ? ['zeit'] : []), ...($mengen != $alt ? ['menge'] : [])];
      if ($was) $this->b->eintragErgaenzen('vormerkung', $id, ['von' => $von, 'bis' => $bis, 'positionen' => Bestand::vorgemerkt($mengen, $bestand), 'geaendert_am' => jetzt(), 'geaendert' => array_values(array_unique([...($o['geaendert'] ?? []), ...$was]))], $stand);
      return ['fassung' => $x['fassung'] + ($was ? 1 : 0)];
    });
  }
  public function absagen(array $d, array $ich): array {
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($d) {
      $x = $this->eintrag('vormerkung', $id = zahl($d['vormerkung'] ?? null) ?? 0);
      if ((json_decode($x['inhalt'])->status ?? '') !== 'aktiv') nein(409, 'schon_erledigt', 'Diese Vormerkung ist schon abgeholt oder abgesagt.');
      $this->b->eintragErgaenzen('vormerkung', $id, ['status' => 'storniert', 'storniert_am' => jetzt()] + (in_array($d['grund'] ?? null, self::GRUENDE, true) ? ['grund' => $d['grund']] : []), $stand);
      return ['ok' => true];
    });
  }
  public function verlaengern(array $d, array $ich): array {
    $bis = datum($d['bis'] ?? null) ?? nein(400, 'datum', 'Sagt bitte, bis wann.');
    if ($bis < heute()) nein(400, 'datum_vorbei', 'Dieser Tag ist schon vorbei. Nehmt bitte einen späteren.');
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($d, $bis) {
      $n = frage($this->db, "UPDATE vorgaenge SET rueckgabe_geplant = ?, stand = ? WHERE id = ? AND art = 'ausleihe' AND status IN ('offen', 'teilweise')", [$bis, $stand, zahl($d['vorgang'] ?? null) ?? 0])->rowCount();
      if (!$n) nein(404, 'gibt_es_nicht', 'Diese Ausleihe ist schon zurück.');
      return ['ok' => true];
    });
  }
  const WUNSCH = ['offen', 'geplant', 'erledigt', 'abgelehnt'];
  /** Meldung oder Wunsch erledigt, oder doch wieder offen. Ein Wunsch kann auch geplant oder abgelehnt sein und eine Notiz bekommen */
  public function erledigt(array $d, array $ich): array {
    $art = text($d, 'art'); $id = zahl($d['id'] ?? null) ?? 0; $offen = ($d['offen'] ?? false) === true;
    return $this->b->auftrag($d, $ich, function (string $nr, int $stand) use ($d, $art, $id, $offen) {
      $wann = $offen ? null : jetzt();
      if ($art === 'wunsch') {
        $w = $this->eintrag('wunsch', $id); $status = $d['status'] ?? ($offen ? 'offen' : 'erledigt');
        if (!in_array($status, self::WUNSCH, true)) nein(400, 'status', 'Diesen Zustand gibt es nicht.');
        // Die Notiz steht mit dem Wunsch zusammen im verschlüsselten Teil. Deshalb darf ihn dazwischen niemand geändert haben
        if (isset($d['geheim'])) { $this->fassung($d, $w['fassung']); frage($this->db, 'UPDATE eintraege SET geheim = ?, zu = ? WHERE art = ? AND id = ?', [$this->b->verschlossen($d['geheim']), $nr, 'wunsch', $id]); }
        $this->b->eintragErgaenzen('wunsch', $id, ['status' => $status, 'erledigt_am' => in_array($status, ['erledigt', 'abgelehnt'], true) ? jetzt() : null], $stand); return ['ok' => true];
      }
      $v = $art === 'meldung' ? frage($this->db, "SELECT mehr FROM vorgaenge WHERE id = ? AND art = 'rueckgabe' AND geheim IS NOT NULL", [$id])->fetchColumn() : false;
      if ($v === false) nein(404, 'gibt_es_nicht', 'Diese Meldung gibt es nicht mehr.');
      frage($this->db, 'UPDATE vorgaenge SET status = ?, mehr = ?, stand = ? WHERE id = ?', [$offen ? 'meldung_offen' : 'abgeschlossen', self::ergaenzt($v, ['erledigt_am' => $wann, 'schaden_erledigt' => $offen ? null : 1, 'wunsch_erledigt' => $offen ? null : 1]), $stand, $id]);
      if (!$offen && isset($d['geheim'])) $this->verlaufEintragen($d, 'repariert', $nr, $stand); // Was wurde gemacht?
      return ['ok' => true];
    });
  }
}
