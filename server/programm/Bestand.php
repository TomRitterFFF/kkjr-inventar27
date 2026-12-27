<?php
declare(strict_types=1);

/**
 * Gegenstände, Boxen und Ausleihen eines Bereichs („echt“ oder „probe“). Beide Bereiche sind getrennte Dateien:
 * Üben kann echte Daten nie berühren.
 *
 * „Stand“: Jede Änderung zählt eine Zahl hoch, jeder geänderte Datensatz merkt sie sich. Geräte fragen „was ist neu seit …?“.
 * „Fassung“: Wer etwas ändert, sagt, welche Fassung er vor sich hatte. Ist sie veraltet, lehnt der Server ab, statt still zu überschreiben.
 */
final class Bestand {
  // Nur ergänzen, nie ändern. Felder ohne eigene Spalte stehen als JSON in „mehr“, so geht beim Umzug nichts Unbekanntes verloren
  const UMBAUTEN = [
    "CREATE TABLE merker (name TEXT PRIMARY KEY, wert TEXT NOT NULL);
     INSERT INTO merker VALUES ('stand', '1'), ('reihe', lower(hex(randomblob(6))));
     CREATE TABLE boxen (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, name TEXT NOT NULL, platz TEXT, mehr TEXT NOT NULL DEFAULT '{}',
       fassung INTEGER NOT NULL DEFAULT 1, stand INTEGER NOT NULL, geloescht INTEGER NOT NULL DEFAULT 0);
     CREATE TABLE gegenstaende (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT, name TEXT NOT NULL, gesamtzahl INTEGER NOT NULL CHECK (gesamtzahl >= 0),
       box INTEGER REFERENCES boxen(id), platz TEXT, status TEXT NOT NULL DEFAULT 'verfuegbar' CHECK (status IN ('verfuegbar', 'defekt', 'ausgemustert')),
       beschreibung TEXT, foto TEXT, unterwegs INTEGER NOT NULL DEFAULT 1, mehr TEXT NOT NULL DEFAULT '{}',
       fassung INTEGER NOT NULL DEFAULT 1, stand INTEGER NOT NULL, geloescht INTEGER NOT NULL DEFAULT 0, CHECK (box IS NULL OR platz IS NULL));
     CREATE TABLE codes (form TEXT PRIMARY KEY, art TEXT NOT NULL, ziel INTEGER NOT NULL);
     CREATE TABLE vorgaenge (id INTEGER PRIMARY KEY AUTOINCREMENT, art TEXT NOT NULL CHECK (art IN ('ausleihe', 'rueckgabe')), auftrag TEXT UNIQUE, datum TEXT NOT NULL,
       status TEXT NOT NULL, rueckgabe_geplant TEXT, geheim TEXT, geraet INTEGER, mehr TEXT NOT NULL DEFAULT '{}', stand INTEGER NOT NULL);
     CREATE INDEX vorgaenge_offen ON vorgaenge (art, status);
     CREATE TABLE positionen (id INTEGER PRIMARY KEY AUTOINCREMENT, vorgang INTEGER NOT NULL REFERENCES vorgaenge(id), gegenstand INTEGER REFERENCES gegenstaende(id), name TEXT NOT NULL,
       menge INTEGER NOT NULL CHECK (menge >= 0), menge_zurueck INTEGER NOT NULL DEFAULT 0 CHECK (menge_zurueck BETWEEN 0 AND menge), bezug INTEGER REFERENCES positionen(id), mehr TEXT NOT NULL DEFAULT '{}');
     CREATE INDEX positionen_gegenstand ON positionen (gegenstand);
     CREATE INDEX positionen_vorgang ON positionen (vorgang);
     CREATE TABLE auftraege (nummer TEXT PRIMARY KEY, geraet INTEGER, abdruck TEXT NOT NULL, antwort TEXT NOT NULL, zeit INTEGER NOT NULL);
     CREATE TABLE fotos (id TEXT PRIMARY KEY, art TEXT NOT NULL, groesse INTEGER NOT NULL, zeit TEXT NOT NULL)",
    // Übernahme aus der bisherigen App. „geheim“: Notizen und alles, was einen Menschen nennen könnte. „zu“: woran geheim gebunden ist
    "ALTER TABLE boxen ADD COLUMN foto TEXT;
     ALTER TABLE boxen ADD COLUMN geheim TEXT;
     ALTER TABLE gegenstaende ADD COLUMN geheim TEXT;
     ALTER TABLE positionen ADD COLUMN geheim TEXT;
     CREATE TABLE eintraege (art TEXT NOT NULL, id INTEGER NOT NULL, inhalt TEXT NOT NULL DEFAULT '{}', geheim TEXT, zu TEXT,
       fassung INTEGER NOT NULL DEFAULT 1, stand INTEGER NOT NULL, geloescht INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (art, id));
     CREATE TABLE einstellungen (name TEXT PRIMARY KEY, inhalt TEXT NOT NULL DEFAULT 'null', geheim TEXT, fassung INTEGER NOT NULL DEFAULT 1, stand INTEGER NOT NULL);
     CREATE TABLE bilder (name TEXT PRIMARY KEY, foto TEXT, geheim TEXT, stand INTEGER NOT NULL)",
  ];
  /** Alles, was Übungsdaten und Übernahme ersetzen. Reihenfolge zum Leeren: Verweise zuerst */
  const INHALT = ['positionen', 'vorgaenge', 'gegenstaende', 'boxen', 'codes', 'eintraege', 'einstellungen', 'bilder'];
  const MAX_FOTO = 2 * 1024 * 1024;
  const PLATZ_FOTOS = 3 * 1024 ** 3;
  const FOTO = '/^[a-f0-9]{64}$/';
  const GELIEHEN = "(SELECT COALESCE(SUM(p.menge - p.menge_zurueck), 0) FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang AND v.art = 'ausleihe' WHERE p.gegenstand = g.id)";

  public PDO $db;
  private string $eigen;
  public function __construct(public readonly string $ordner, public readonly string $bereich, private string $schloss) {
    $this->db = Datenbank::oeffnen($ordner, "bestand-$bereich", self::UMBAUTEN);
    $this->eigen = "$ordner/fotos-$bereich";
  }

  // ---------- Stand ----------
  private function neuerStand(): int { return (int) $this->db->query("UPDATE merker SET wert = wert + 1 WHERE name = 'stand' RETURNING wert")->fetchColumn(); }
  /**
   * Reihe wechselt, wenn alles ersetzt oder eine Sicherung zurückgeholt wird. Dann holen die Geräte alles neu, statt Änderungen zu verpassen.
   * Das Datum gehört dazu, weil über Nacht eine Prüfung überfällig werden kann, ohne dass jemand etwas ändert
   */
  private function standText(): string { return merker($this->db, 'reihe') . '.' . merker($this->db, 'stand') . '.' . heute(); }
  /** Ab welcher Zahl ist etwas neu? 0 = alles holen */
  private function ab(string $seit): int { [$reihe, $n, $tag] = explode('.', $seit . '..'); return $reihe === merker($this->db, 'reihe') && $tag === heute() ? (int) $n : 0; }

  public function gegenstaende(string $wo, array $werte = []): array {
    return array_map(function ($g) {
      $g['gesperrt'] = Regeln::gesperrt([...self::pruefungen($g['mehr']), ...self::pruefungen($g['box_mehr'])], heute());
      unset($g['mehr'], $g['box_mehr']);
      return ['unterwegs' => (bool) $g['unterwegs'], 'geloescht' => (bool) $g['geloescht'], 'frei' => Regeln::verfuegbar($g)] + $g;
    }, frage($this->db, 'SELECT g.id, g.code, g.name, g.gesamtzahl, g.box, g.platz, g.status, g.beschreibung, g.foto, g.unterwegs, g.fassung, g.geloescht, g.mehr, b.mehr AS box_mehr, ' . self::GELIEHEN . " AS ausgeliehen FROM gegenstaende g LEFT JOIN boxen b ON b.id = g.box WHERE $wo ORDER BY g.id", $werte)->fetchAll());
  }
  private static function pruefungen(?string $mehr): array { $p = $mehr && str_contains($mehr, '"pruefungen"') ? json_decode($mehr, true)['pruefungen'] ?? null : null; return is_array($p) ? $p : []; }
  private function gegenstand(int $id): array { return $this->gegenstaende('g.id = ? AND g.geloescht = 0', [$id])[0] ?? nein(404, 'gibt_es_nicht', 'Diesen Gegenstand gibt es nicht mehr.'); }

  /** Regale und sonstige Orte */
  public function lager(): array { return (array) json_decode((string) frage($this->db, "SELECT inhalt FROM einstellungen WHERE name = 'lager'")->fetchColumn(), true) + ['regale' => [], 'orte' => []]; }
  /** Was steckt hinter diesen Codes? Ein Platz geht vor. art null = unbekannt */
  public function nachschlagen(mixed $codes): array {
    if (!is_array($codes) || !$codes || count($codes) > 500) nein(400, 'code', 'Dieser Barcode geht nicht.');
    $lager = $this->lager();
    return array_map(function ($c) use ($lager) {
      if (!is_string($c) || mb_strlen($c) > 128) nein(400, 'code', 'Dieser Barcode geht nicht.');
      foreach (Regeln::scanFormen($c) as $form) {
        if ($platz = Regeln::platzAusCode($form, $lager)) return ['code' => $c, 'art' => 'platz', 'platz' => $platz, 'name' => Regeln::platzText($platz, $lager)];
        $z = frage($this->db, "SELECT c.art, c.ziel AS id, CASE c.art WHEN 'box' THEN (SELECT name FROM boxen WHERE id = c.ziel) WHEN 'gegenstand' THEN (SELECT name FROM gegenstaende WHERE id = c.ziel)
          ELSE (SELECT json_extract(inhalt, '$.name') FROM eintraege WHERE art = c.art AND id = c.ziel) END AS name FROM codes c WHERE c.form = ?", [$form])->fetch();
        if ($z) return ['code' => $c] + $z;
      }
      return ['code' => $c, 'art' => null];
    }, array_values($codes));
  }

  public function lesen(string $seit): array {
    return lesend($this->db, function () use ($seit) {
      $stand = $this->standText();
      if ($seit === $stand) return ['stand' => $stand, 'unveraendert' => true];
      $ab = $this->ab($seit);
      return ['stand' => $stand, 'alles' => $ab === 0, 'gegenstaende' => $this->gegenstaende('g.stand > ?' . ($ab ? '' : ' AND g.geloescht = 0'), [$ab]),
        'boxen' => array_map(fn ($b) => ['geloescht' => (bool) $b['geloescht']] + $b, frage($this->db, 'SELECT id, code, name, platz, fassung, geloescht FROM boxen WHERE stand > ?' . ($ab ? '' : ' AND geloescht = 0') . ' ORDER BY id', [$ab])->fetchAll())]
        + (!$ab || frage($this->db, "SELECT 1 FROM einstellungen WHERE name = 'lager' AND stand > ?", [$ab])->fetchColumn() ? ['lager' => $this->lager()] : []);
    });
  }
  /** Für alle mit dem Link: ohne Plätze, Codes, Preise, Zustand und Namen */
  public function katalog(string $seit): array {
    // Übungsdaten sind frei. Nach einer Übernahme bleibt der Katalog zu, bis ihn jemand freigibt
    if ((merker($this->db, 'katalog') ?? ($this->bereich === 'probe' ? 'offen' : 'zu')) !== 'offen') nein(404, 'katalog_zu', 'Der Katalog ist noch nicht freigegeben.');
    return lesend($this->db, function () use ($seit) {
      $stand = $this->standText();
      if ($seit === $stand) return ['stand' => $stand, 'unveraendert' => true];
      return ['stand' => $stand, 'gegenstaende' => array_map(fn ($g) => ['id' => $g['id'], 'name' => $g['name'], 'beschreibung' => $g['beschreibung'], 'foto' => $g['foto'], 'gesamtzahl' => $g['gesamtzahl'], 'frei' => $g['frei']],
        $this->gegenstaende("g.geloescht = 0 AND g.unterwegs = 1 AND g.status = 'verfuegbar'"))];
    });
  }
  public function offeneAusleihen(): array {
    return lesend($this->db, function () {
      $v = frage($this->db, "SELECT id, auftrag, datum, status, rueckgabe_geplant, geheim FROM vorgaenge WHERE art = 'ausleihe' AND status IN ('offen', 'teilweise') ORDER BY id")->fetchAll();
      $p = frage($this->db, "SELECT p.vorgang, p.id, p.gegenstand, p.name, p.menge, p.menge_zurueck FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang WHERE v.art = 'ausleihe' AND v.status IN ('offen', 'teilweise') ORDER BY p.id")->fetchAll(PDO::FETCH_GROUP | PDO::FETCH_ASSOC);
      return ['stand' => $this->standText(), 'ausleihen' => array_map(fn ($x) => $x + ['positionen' => $p[$x['id']] ?? []], $v)];
    });
  }

  // ---------- Aufträge ----------
  /**
   * Führt einen Auftrag genau einmal aus. Kam die Antwort nicht an und das Gerät fragt mit derselben Nummer noch einmal, bekommt es
   * dieselbe Antwort. Abgelehnte Aufträge merkt sich der Server nicht, denn dabei ist nichts passiert.
   */
  public function auftrag(array $d, array $ich, callable $tun): array {
    $nr = text($d, 'auftrag', 40);
    if (!preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/', $nr)) nein(400, 'auftrag', 'Die Auftragsnummer fehlt.');
    $abdruck = hash('sha256', $_SERVER['REQUEST_METHOD'] . ' ' . $_SERVER['REQUEST_URI'] . "\n" . rumpf());
    Datenbank::tagesstand($this->db, $this->ordner, "bestand-$this->bereich");
    return schreibend($this->db, function () use ($nr, $abdruck, $ich, $tun) {
      $alt = frage($this->db, 'SELECT * FROM auftraege WHERE nummer = ?', [$nr])->fetch();
      if ($alt) {
        if (!hash_equals($alt['abdruck'], $abdruck) || (int) $alt['geraet'] !== (int) $ich['id']) nein(409, 'auftrag_vergeben', 'Diese Auftragsnummer ist schon vergeben.');
        return json_decode($alt['antwort'], true) + ['wiederholt' => true];
      }
      $antwort = $tun($nr, $this->neuerStand());
      frage($this->db, 'INSERT INTO auftraege VALUES (?, ?, ?, ?, ?)', [$nr, $ich['id'], $abdruck, json_encode($antwort, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), time()]);
      frage($this->db, 'DELETE FROM auftraege WHERE zeit < ?', [time() - 90 * 86400]);
      return $antwort;
    });
  }
  /** Name und Freitext: nur verschlüsselt und nur mit dem gültigen Schlüssel */
  private function geheim(array $d): string {
    return $this->verschlossen(text($d, 'geheim', 20000));
  }
  public function verschlossen(mixed $g): string {
    if (!is_string($g) || !preg_match('/^G1\.([a-f0-9]{16})\.[A-Za-z0-9_-]{120,}$/D', $g, $m)) nein(400, 'geheim', 'Der Name kam nicht verschlüsselt an und wurde nicht gespeichert.');
    if (!hash_equals($this->schloss, $m[1])) nein(409, 'schloss_alt', 'Der Schlüssel wurde gewechselt. Bitte dieses Gerät neu anmelden.');
    return $g;
  }

  public function ausleihen(array $d, array $ich): array {
    $geheim = $this->geheim($d);
    $geplant = datum($d['rueckgabeGeplant'] ?? null);
    return $this->auftrag($d, $ich, function (string $nr, int $stand) use ($d, $ich, $geheim, $geplant) {
      if ($geplant && $geplant < heute()) nein(400, 'datum_vorbei', 'Dieser Tag ist schon vorbei. Nimm bitte einen späteren.');
      $wunsch = array_values(array_unique(array_filter(array_map(fn ($p) => is_array($p) ? zahl($p['gegenstand'] ?? null) : null, array_slice(is_array($d['positionen'] ?? null) ? $d['positionen'] : [], 0, 500)))));
      $da = $wunsch ? $this->gegenstaende('g.geloescht = 0 AND g.id IN (' . implode(',', $wunsch) . ')') : [];
      $bestand = array_column($da, null, 'id');
      $mengen = Regeln::ausleihe($d['positionen'] ?? null, $bestand);
      frage($this->db, "INSERT INTO vorgaenge (art, auftrag, datum, status, rueckgabe_geplant, geheim, geraet, stand) VALUES ('ausleihe', ?, ?, 'offen', ?, ?, ?, ?)", [$nr, jetzt(), $geplant, $geheim, $ich['id'], $stand]);
      $vorgang = (int) $this->db->lastInsertId();
      foreach ($mengen as $id => $n) {
        frage($this->db, 'INSERT INTO positionen (vorgang, gegenstand, name, menge) VALUES (?, ?, ?, ?)', [$vorgang, $id, $bestand[$id]['name'], $n]);
        frage($this->db, 'UPDATE gegenstaende SET stand = ? WHERE id = ?', [$stand, $id]);
      }
      return ['vorgang' => $vorgang, 'stueck' => array_sum($mengen), 'rueckgabeGeplant' => $geplant];
    });
  }

  public function zurueckgeben(array $d, array $ich): array {
    return $this->auftrag($d, $ich, function (string $nr, int $stand) use ($d, $ich) {
      $wahl = array_values(array_unique(array_filter(array_map(fn ($p) => is_array($p) ? zahl($p['position'] ?? null) : null, array_slice(is_array($d['positionen'] ?? null) ? $d['positionen'] : [], 0, 500)))));
      $offen = [];
      if ($wahl) foreach ($this->db->query("SELECT p.* FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang AND v.art = 'ausleihe' WHERE p.vorgang IN (SELECT vorgang FROM positionen WHERE id IN (" . implode(',', $wahl) . '))') as $p) $offen[$p['id']] = $p;
      $r = Regeln::rueckgabe($d['positionen'] ?? null, $offen);
      frage($this->db, "INSERT INTO vorgaenge (art, auftrag, datum, status, geraet, stand) VALUES ('rueckgabe', ?, ?, 'abgeschlossen', ?, ?)", [$nr, jetzt(), $ich['id'], $stand]);
      $vorgang = (int) $this->db->lastInsertId();
      foreach ($r['mengen'] as $id => $n) {
        frage($this->db, 'UPDATE positionen SET menge_zurueck = menge_zurueck + ? WHERE id = ?', [$n, $id]);
        frage($this->db, 'INSERT INTO positionen (vorgang, gegenstand, name, menge, bezug) VALUES (?, ?, ?, ?, ?)', [$vorgang, $offen[$id]['gegenstand'], $offen[$id]['name'], $n, $id]);
        frage($this->db, 'UPDATE gegenstaende SET stand = ? WHERE id = ?', [$stand, $offen[$id]['gegenstand']]);
      }
      foreach ($r['status'] as $v => $s) frage($this->db, 'UPDATE vorgaenge SET status = ?, stand = ? WHERE id = ?', [$s, $stand, $v]);
      return ['vorgang' => $vorgang, 'stueck' => array_sum($r['mengen']), 'ausleihen' => $r['status']];
    });
  }

  // ---------- Verwalten ----------
  private function codeSetzen(string $art, int $id, ?string $code): void {
    frage($this->db, 'DELETE FROM codes WHERE art = ? AND ziel = ?', [$art, $id]);
    if ($code === null) return;
    if (!frage($this->db, 'INSERT OR IGNORE INTO codes VALUES (?, ?, ?)', [Regeln::codeForm($code), $art, $id])->rowCount()) nein(409, 'code_vergeben', "Den Barcode „{$code}“ gibt es schon.");
  }
  /** Neu anlegen ($id = null) oder ändern. Einen neuen Barcode vergibt nur der Server, so entsteht keiner doppelt */
  public function gegenstandSpeichern(?int $id, array $d, array $ich): array {
    return $this->auftrag($d, $ich, function (string $nr, int $stand) use ($id, $d) {
      $alt = $id === null ? null : $this->gegenstand($id);
      if ($alt && zahl($d['fassung'] ?? null) !== $alt['fassung']) nein(409, 'veraltet', 'Jemand anderes hat das gerade geändert. Schaut euch den neuen Stand an und ändert dann noch einmal.', ['gegenstand' => $alt]);
      $wert = fn (string $k, mixed $sonst) => array_key_exists($k, $d) ? $d[$k] : ($alt[$k] ?? $sonst);
      $name = text(['x' => $wert('name', '')], 'x', 120);
      if ($name === '') nein(400, 'name', 'Der Name fehlt.');
      $gesamt = Regeln::gesamtzahl($wert('gesamtzahl', 1), $alt['ausgeliehen'] ?? 0);
      $status = $wert('status', 'verfuegbar');
      if (!in_array($status, ['verfuegbar', 'defekt', 'ausgemustert'], true)) nein(400, 'status', 'Diesen Zustand gibt es nicht.');
      $box = $wert('box', null);
      if ($box !== null && !frage($this->db, 'SELECT 1 FROM boxen WHERE id = ? AND geloescht = 0', [zahl($box) ?? 0])->fetchColumn()) nein(404, 'gibt_es_nicht', 'Diese Box gibt es nicht mehr.');
      $foto = $wert('foto', null);
      if ($foto !== null && (!is_string($foto) || !frage($this->db, 'SELECT 1 FROM fotos WHERE id = ?', [$foto])->fetchColumn())) nein(400, 'foto', 'Dieses Foto gibt es nicht.');
      $code = $wert('code', null);
      if ($code === 'neu') $code = Regeln::naechsterCode('ART', $this->db->query('SELECT form FROM codes')->fetchAll(PDO::FETCH_COLUMN));
      elseif ($code !== null) $code = Regeln::code(is_string($code) ? $code : '');
      $platz = $box === null ? (text(['x' => $wert('platz', null)], 'x', 80) ?: null) : null; // in einer Box gilt der Platz der Box
      $beschreibung = text(['x' => $wert('beschreibung', null)], 'x', 4000) ?: null;
      $werte = [$name, $gesamt, $status, $box, $platz, $beschreibung, $foto, $wert('unterwegs', true) ? 1 : 0, $code, $stand];
      if ($alt) frage($this->db, 'UPDATE gegenstaende SET name = ?, gesamtzahl = ?, status = ?, box = ?, platz = ?, beschreibung = ?, foto = ?, unterwegs = ?, code = ?, stand = ?, fassung = fassung + 1 WHERE id = ?', [...$werte, $id]);
      else { frage($this->db, 'INSERT INTO gegenstaende (name, gesamtzahl, status, box, platz, beschreibung, foto, unterwegs, code, stand) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', $werte); $id = (int) $this->db->lastInsertId(); }
      $this->codeSetzen('gegenstand', $id, $code);
      return ['gegenstand' => $this->gegenstand($id)];
    });
  }

  // ---------- Fotos ----------
  /** Die Nummer eines Fotos ist sein Prüfwert: Dasselbe Bild liegt nur einmal da und ändert sich nie */
  public function fotoAblegen(): array {
    $b = rumpf(self::MAX_FOTO);
    $art = (@getimagesizefromstring($b) ?: [])['mime'] ?? '';
    if (!in_array($art, ['image/jpeg', 'image/png', 'image/webp'], true)) nein(400, 'foto', 'Das ist kein Foto, das wir öffnen können.');
    $id = hash('sha256', $b);
    if (frage($this->db, 'SELECT 1 FROM fotos WHERE id = ?', [$id])->fetchColumn()) return ['foto' => $id];
    if ((int) $this->db->query('SELECT SUM(groesse) FROM fotos')->fetchColumn() + strlen($b) > self::PLATZ_FOTOS) nein(507, 'voll', 'Der Platz für Fotos ist voll.');
    ablegen(Datenbank::ordner($this->eigen) . "/$id.bild", $b);
    frage($this->db, 'INSERT OR IGNORE INTO fotos VALUES (?, ?, ?, ?)', [$id, $art, strlen($b), jetzt()]);
    return ['foto' => $id];
  }
  public function fotoZeigen(string $id): never {
    $art = preg_match(self::FOTO, $id) ? frage($this->db, 'SELECT art FROM fotos WHERE id = ?', [$id])->fetchColumn() : false;
    $datei = "$this->eigen/$id.bild";
    if (!$art || !is_file($datei)) nein(404, 'gibt_es_nicht', 'Dieses Foto gibt es nicht.');
    header("Content-Type: $art");
    header('Content-Length: ' . filesize($datei));
    header('Cache-Control: public, max-age=31536000, immutable');
    header("Content-Security-Policy: default-src 'none'; sandbox");
    header('Cross-Origin-Resource-Policy: cross-origin');
    readfile($datei);
    exit;
  }
  public function sicherungZuletzt(): ?string { return Datenbank::letzterStand($this->ordner, "bestand-$this->bereich"); }
}
