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
    // Verwaltung: Notizen sind an den Auftrag gebunden, mit dem sie kamen (ohne „zu“ an box:<id> oder gegenstand:<id>). Dazu, was wann geändert wurde
    "ALTER TABLE boxen ADD COLUMN zu TEXT;
     ALTER TABLE gegenstaende ADD COLUMN zu TEXT;
     CREATE TABLE aenderungen (id INTEGER PRIMARY KEY AUTOINCREMENT, art TEXT NOT NULL, ziel INTEGER NOT NULL, zeit TEXT NOT NULL, was TEXT NOT NULL);
     CREATE INDEX aenderungen_ziel ON aenderungen (art, ziel)",
    // Gruppen-Codes für Reservierungen von unterwegs. Der Server kennt nur den Prüfwert des Codes, Name und Code stehen verschlüsselt in geheim
    "CREATE TABLE gruppen (id INTEGER PRIMARY KEY AUTOINCREMENT, kennwert TEXT NOT NULL UNIQUE, geheim TEXT NOT NULL, zu TEXT NOT NULL, gesperrt INTEGER NOT NULL DEFAULT 0, seit TEXT NOT NULL, fassung INTEGER NOT NULL DEFAULT 1)",
  ];
  /** Alles, was Übungsdaten und Übernahme ersetzen. Reihenfolge zum Leeren: Verweise zuerst */
  const INHALT = ['positionen', 'vorgaenge', 'gegenstaende', 'boxen', 'codes', 'eintraege', 'einstellungen', 'bilder', 'aenderungen'];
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
  public function neuerStand(): int { return (int) $this->db->query("UPDATE merker SET wert = wert + 1 WHERE name = 'stand' RETURNING wert")->fetchColumn(); }
  /**
   * Reihe wechselt, wenn alles ersetzt oder eine Sicherung zurückgeholt wird. Dann holen die Geräte alles neu, statt Änderungen zu verpassen.
   * Das Datum gehört dazu, weil über Nacht eine Prüfung überfällig werden kann, ohne dass jemand etwas ändert
   */
  public function standText(): string { return merker($this->db, 'reihe') . '.' . merker($this->db, 'stand') . '.' . heute(); }
  /** Ab welcher Zahl ist etwas neu? 0 = alles holen */
  private function ab(string $seit): int { [$reihe, $n, $tag] = explode('.', $seit . '..'); return $reihe === merker($this->db, 'reihe') && $tag === heute() ? (int) $n : 0; }

  public function gegenstaende(string $wo, array $werte = []): array {
    return array_map(function ($g) {
      $g['gesperrt'] = Regeln::gesperrt([...self::pruefungen($g['mehr']), ...self::pruefungen($g['box_mehr'])], heute());
      $mehr = strlen($g['mehr']) > 2 ? json_decode($g['mehr'], true) ?: [] : [];
      unset($g['mehr'], $g['box_mehr']);
      $g += ['verbrauch' => !empty($mehr['verbrauch']), 'art' => is_string($mehr['art'] ?? null) ? $mehr['art'] : null, 'fsk' => zahl($mehr['film']['fsk'] ?? null) ?? 0, 'hex' => $mehr['farbe']['hex'] ?? null, 'dose' => ($mehr['art'] ?? null) === 'spray' ? array_intersect_key((array) ($mehr['farbe'] ?? []), ['marke' => 1, 'linie' => 1, 'code' => 1, 'name' => 1]) ?: null : null, 'autoren' => $mehr['buch']['autoren'] ?? null, 'zusatz' => ($mehr['platz_zusatz'] ?? '') ?: null, 'auch' => is_array($mehr['weitere_plaetze'] ?? null) ? $mehr['weitere_plaetze'] : []];
      return ['unterwegs' => (bool) $g['unterwegs'], 'geloescht' => (bool) $g['geloescht'], 'frei' => Regeln::verfuegbar($g)] + $g;
    }, frage($this->db, 'SELECT g.id, g.code, g.name, g.gesamtzahl, g.box, g.platz, g.status, g.beschreibung, g.foto, g.unterwegs, g.fassung, g.geloescht, g.mehr, b.mehr AS box_mehr, ' . self::GELIEHEN . " AS ausgeliehen FROM gegenstaende g LEFT JOIN boxen b ON b.id = g.box WHERE $wo ORDER BY g.id", $werte)->fetchAll());
  }
  private static function pruefungen(?string $mehr): array { $p = $mehr && str_contains($mehr, '"pruefungen"') ? json_decode($mehr, true)['pruefungen'] ?? null : null; return is_array($p) ? $p : []; }
  public function gegenstand(int $id): array { return $this->gegenstaende('g.id = ? AND g.geloescht = 0', [$id])[0] ?? nein(404, 'gibt_es_nicht', 'Diesen Gegenstand gibt es nicht mehr.'); }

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
        'boxen' => array_map(fn ($b) => ['geloescht' => (bool) $b['geloescht']] + $b, frage($this->db, "SELECT id, code, name, platz, NULLIF(json_extract(mehr, '$.platz_zusatz'), '') AS zusatz, foto, fassung, geloescht FROM boxen WHERE stand > ?" . ($ab ? '' : ' AND geloescht = 0') . ' ORDER BY id', [$ab])->fetchAll()),
        'eintraege' => array_map(fn ($e) => ['geloescht' => (bool) $e['geloescht']] + $e, frage($this->db, "SELECT art, id, inhalt, CASE art WHEN 'vormerkung' THEN geheim END AS geheim, zu, fassung, geloescht FROM eintraege WHERE art IN ('packliste', 'anleitung', 'vormerkung', 'klaerung', 'druckauftrag') AND stand > ?"
          . ($ab ? '' : " AND geloescht = 0 AND (art != 'vormerkung' OR json_extract(inhalt, '$.status') = 'aktiv') AND (art != 'klaerung' OR json_extract(inhalt, '$.erledigt_am') IS NULL)") . ' ORDER BY art, id', [$ab])->fetchAll()),
        'bilder' => frage($this->db, "SELECT name, foto FROM bilder WHERE (name LIKE 'anbild:%' AND foto IS NOT NULL OR name LIKE 'anleitung:%' AND " . ($ab ? '(foto IS NOT NULL OR geheim IS NULL)' : 'foto IS NOT NULL') . ') AND stand > ? ORDER BY name', [$ab])->fetchAll(PDO::FETCH_KEY_PAIR) ?: new stdClass]
        + ($ab ? [] : ['vertrag' => frage($this->db, "SELECT geheim FROM einstellungen WHERE name = 'vertrag'")->fetchColumn() ?: null])
        + (!$ab || frage($this->db, "SELECT 1 FROM einstellungen WHERE name = 'lager' AND stand > ?", [$ab])->fetchColumn() ? ['lager' => $this->lager()] : [])
        + (!$ab || frage($this->db, "SELECT 1 FROM einstellungen WHERE name = 'raumplan' AND stand > ?", [$ab])->fetchColumn() ? ['raumplan' => frage($this->db, "SELECT inhalt FROM einstellungen WHERE name = 'raumplan'")->fetchColumn() ?: null] : [])
        + (!$ab || frage($this->db, "SELECT 1 FROM einstellungen WHERE name = 'niimbot' AND stand > ?", [$ab])->fetchColumn() ? ['niimbot' => frage($this->db, "SELECT inhalt FROM einstellungen WHERE name = 'niimbot'")->fetchColumn() ?: null] : [])
        + (!$ab || frage($this->db, "SELECT 1 FROM einstellungen WHERE name = 'wartezeiten' AND stand > ?", [$ab])->fetchColumn() ? ['wartezeiten' => json_decode((string) frage($this->db, "SELECT inhalt FROM einstellungen WHERE name = 'wartezeiten'")->fetchColumn(), true) ?: null] : [])
        + (!$ab || frage($this->db, "SELECT 1 FROM einstellungen WHERE name = 'regallicht' AND stand > ?", [$ab])->fetchColumn() ? ['regallicht' => json_decode((string) frage($this->db, "SELECT inhalt FROM einstellungen WHERE name = 'regallicht'")->fetchColumn(), true) ?: null] : [])
        + ($ab && ($v = frage($this->db, "SELECT geheim FROM einstellungen WHERE name = 'vertrag' AND stand > ?", [$ab])->fetchColumn()) ? ['vertrag' => $v] : []);
    });
  }
  public function offeneAusleihen(string $seit = ''): array {
    return lesend($this->db, fn () => $seit !== '' && $seit === $this->standText() ? ['stand' => $seit, 'unveraendert' => true] : ['stand' => $this->standText(), 'ausleihen' => $this->offene()]);
  }
  public function offene(): array {
    $v = frage($this->db, "SELECT id, auftrag, datum, status, rueckgabe_geplant, geheim, mehr FROM vorgaenge WHERE art = 'ausleihe' AND status IN ('offen', 'teilweise') ORDER BY id")->fetchAll();
    $p = frage($this->db, "SELECT p.vorgang, p.id, p.gegenstand, p.name, p.menge, p.menge_zurueck FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang WHERE v.art = 'ausleihe' AND v.status IN ('offen', 'teilweise') ORDER BY p.id")->fetchAll(PDO::FETCH_GROUP | PDO::FETCH_ASSOC);
    return array_map(function ($x) use ($p) {
      $m = json_decode($x['mehr'], true) ?: []; unset($x['mehr']);
      $boxen = self::nummern($m['ganze_box_ids'] ?? (isset($m['ganze_box_id']) ? [$m['ganze_box_id']] : null));
      return $x + ['boxen' => $boxen, 'nicht_dabei' => is_array($m['nicht_dabei'] ?? null) ? $m['nicht_dabei'] : [], 'positionen' => $p[$x['id']] ?? []];
    }, $v);
  }

  /** Einmal im Monat festhalten, wie viel da ist. Der heutige Bestand sagt später nichts über den Verlauf. Dieselbe Form wie in der bisherigen App */
  public function monatMerken(): void { try { $this->monatFesthalten(); } catch (Throwable $e) { error_log('Verleih: Monatsstand: ' . $e->getMessage()); } } // Scheitert das, klappt es beim nächsten Mal
  private function monatFesthalten(): void {
    $name = 'statistik:' . date('Y-m');
    if (frage($this->db, 'SELECT 1 FROM einstellungen WHERE name = ?', [$name])->fetchColumn()) return;
    $je = []; $familien = [];
    foreach ($this->db->query("SELECT gesamtzahl AS n, json_extract(mehr, '$.art') AS art, json_extract(mehr, '$.verbrauch') AS verbrauch, json_extract(mehr, '$.farbe.hex') AS hex FROM gegenstaende WHERE geloescht = 0 AND status != 'ausgemustert'") as $g) {
      $k = $g['art'] ?: ($g['verbrauch'] ? 'verbrauch' : 'ausstattung');
      $je[$k] = ['eintraege' => ($je[$k]['eintraege'] ?? 0) + 1, 'stueck' => ($je[$k]['stueck'] ?? 0) + $g['n']];
      if ($g['art'] === 'spray' && ($f = Regeln::familie($g['hex']))) $familien[$f] = ($familien[$f] ?? 0) + $g['n'];
    }
    if ($je) frage($this->db, 'INSERT OR IGNORE INTO einstellungen (name, inhalt, stand) VALUES (?, ?, ?)', [$name, json_encode(['zeit' => jetzt(), 'je' => $je, 'familien' => (object) $familien]), (int) merker($this->db, 'stand')]);
  }

  /** Frühere Namen, nur verschlüsselt. Das Tablet öffnet sie und schlägt sie ab zwei Buchstaben vor */
  public function namen(?string $vor = null): array {
    if ($vor !== null) return ['namen' => frage($this->db, "SELECT auftrag AS zu, geheim, substr(datum, 1, 10) AS datum FROM vorgaenge WHERE art = 'ausleihe' AND geheim IS NOT NULL AND auftrag IS NOT NULL AND substr(datum, 1, 10) < ? ORDER BY id", [$vor])->fetchAll()]; // für „zum ersten Mal“ in der Auswertung
    return ['namen' => $this->db->query("SELECT auftrag AS zu, geheim, substr(datum, 1, 10) AS datum FROM vorgaenge WHERE art = 'ausleihe' AND geheim IS NOT NULL AND auftrag IS NOT NULL ORDER BY datum DESC, id DESC LIMIT 400")->fetchAll()];
  }

  // ---------- Aufträge ----------
  /** Ein Tablet trägt nach einem Ausfall nach, was längst passiert ist (Adresse mit nachtrag=1). Dann wird gebucht statt abgelehnt */
  private static function nachtrag(): bool { return ($_GET['nachtrag'] ?? '') === '1'; }
  /** Wann es wirklich war, höchstens 60 Tage zurück. Sonst gilt die Uhr des Servers */
  private static function wann(array $d): string {
    $z = $d['zeit'] ?? null;
    return self::nachtrag() && is_string($z) && preg_match('/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/D', $z) && $z <= jetzt() && $z >= date('Y-m-d H:i:s', time() - 60 * 86400) ? $z : jetzt();
  }
  public function eintragNeu(string $art, array $inhalt, ?string $geheim, ?string $zu, int $stand): int {
    $id = (int) frage($this->db, 'SELECT COALESCE(MAX(id), 0) + 1 FROM eintraege WHERE art = ?', [$art])->fetchColumn();
    frage($this->db, 'INSERT INTO eintraege (art, id, inhalt, geheim, zu, stand) VALUES (?, ?, ?, ?, ?, ?)', [$art, $id, self::alsText($inhalt), $geheim, $zu, $stand]);
    return $id;
  }
  public function eintragErgaenzen(string $art, int $id, array $neu, int $stand): void {
    $alt = json_decode((string) frage($this->db, 'SELECT inhalt FROM eintraege WHERE art = ? AND id = ?', [$art, $id])->fetchColumn()) ?? new stdClass; // als Objekt: aus {} würde sonst []
    foreach ($neu as $k => $v) $alt->$k = $v;
    frage($this->db, 'UPDATE eintraege SET inhalt = ?, stand = ?, fassung = fassung + 1 WHERE art = ? AND id = ?', [self::alsText($alt), $stand, $art, $id]);
  }
  public static function alsText(array|object $x): string { return json_encode($x ?: new stdClass, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR); }
  /** Passte beim Nachtragen etwas nicht zusammen, erfährt es das Team. Ohne Namen von Menschen */
  private function zuKlaeren(array $punkte, string $was, ?int $vorgang, string $wann, int $stand): array {
    if (!$punkte) return [];
    return ['klaerung' => $this->eintragNeu('klaerung', ['was' => $was, 'vorgang' => $vorgang, 'zeit' => $wann, 'punkte' => $punkte], null, null, $stand)];
  }
  /**
   * Führt einen Auftrag genau einmal aus. Kam die Antwort nicht an und das Gerät fragt mit derselben Nummer noch einmal, bekommt es
   * dieselbe Antwort. Abgelehnte Aufträge merkt sich der Server nicht, denn dabei ist nichts passiert.
   */
  public function auftrag(array $d, array $ich, callable $tun): array {
    $nr = text($d, 'auftrag', 40);
    if (!preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/', $nr)) nein(400, 'auftrag', 'Die Auftragsnummer fehlt.');
    // Ob nachgetragen wird, gehört nicht zum Auftrag: Erst sofort versucht, dann nachgetragen, ist derselbe
    $abdruck = hash('sha256', $_SERVER['REQUEST_METHOD'] . ' ' . str_replace('&nachtrag=1', '', $_SERVER['REQUEST_URI']) . "\n" . rumpf());
    // Nach einem Schlüsselwechsel verschlüsselt das Tablet wartende Buchungen neu. Es bleibt derselbe Auftrag
    $ohneGeheim = hash('sha256', $_SERVER['REQUEST_METHOD'] . ' ' . str_replace('&nachtrag=1', '', $_SERVER['REQUEST_URI']) . "\n" . preg_replace('/G1\.[a-f0-9]{16}\.[A-Za-z0-9_-]++/', 'G1', rumpf()));
    Datenbank::tagesstand($this->db, $this->ordner, "bestand-$this->bereich");
    return schreibend($this->db, function () use ($nr, $abdruck, $ohneGeheim, $ich, $tun) {
      $alt = frage($this->db, 'SELECT * FROM auftraege WHERE nummer = ?', [$nr])->fetch();
      if ($alt) {
        // Nachtragen darf auch ein Tablet, das inzwischen neu angemeldet wurde
        if ((!hash_equals($alt['abdruck'], $ohneGeheim) && !hash_equals($alt['abdruck'], $abdruck)) || (!self::nachtrag() && (int) $alt['geraet'] !== (int) $ich['id'])) nein(409, 'auftrag_vergeben', 'Diese Auftragsnummer ist schon vergeben.');
        return json_decode($alt['antwort'], true) + ['wiederholt' => true];
      }
      $antwort = $tun($nr, $this->neuerStand());
      frage($this->db, 'INSERT INTO auftraege VALUES (?, ?, ?, ?, ?)', [$nr, $ich['id'], $ohneGeheim, json_encode($antwort, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), time()]);
      frage($this->db, 'DELETE FROM auftraege WHERE zeit < ?', [time() - 90 * 86400]);
      return $antwort;
    });
  }
  /** Name und Freitext: nur verschlüsselt und nur mit dem gültigen Schlüssel */
  private function geheim(array $d): string {
    return $this->verschlossen($d['geheim'] ?? null);
  }
  const MAX_GEHEIM = 150000;
  public function verschlossen(mixed $g): string {
    if (!is_string($g) || !preg_match('/^G1\.([a-f0-9]{16})\.[A-Za-z0-9_-]{120,}$/D', $g, $m)) nein(400, 'geheim', 'Der Name kam nicht verschlüsselt an und wurde nicht gespeichert.');
    if (strlen($g) > self::MAX_GEHEIM) nein(413, 'zu_lang', 'Der Text ist zu lang. Kürze ihn bitte etwas.'); // nie abschneiden: Ein halber Text lässt sich nicht mehr öffnen
    if (!hash_equals($this->schloss, $m[1])) nein(409, 'schloss_alt', 'Der Schlüssel wurde gewechselt. Bitte dieses Gerät neu anmelden.');
    return $g;
  }

  public function ausleihen(array $d, array $ich): array {
    $geheim = $this->geheim($d);
    $unterschrift = isset($d['unterschrift']) ? $this->verschlossen($d['unterschrift']) : null;
    $geplant = datum($d['rueckgabeGeplant'] ?? null);
    return $this->auftrag($d, $ich, function (string $nr, int $stand) use ($d, $ich, $geheim, $unterschrift, $geplant) {
      if ($geplant && $geplant < heute() && !self::nachtrag()) nein(400, 'datum_vorbei', 'Dieser Tag ist schon vorbei. Nimm bitte einen späteren.');
      $bestand = $this->genannte($d['positionen'] ?? null);
      ['mengen' => $mengen, 'klaeren' => $klaeren] = self::nachtrag() ? Regeln::ausleiheNachtrag($d['positionen'] ?? null, $bestand) : ['mengen' => Regeln::ausleihe($d['positionen'] ?? null, $bestand), 'klaeren' => []];
      $wann = self::wann($d);
      $vorgang = null;
      if ($mengen) {
        $inhalt = ($ids = self::nummern($d['boxen'] ?? null)) ? $this->gegenstaende('g.geloescht = 0 AND g.box IN (' . implode(',', $ids) . ')') : [];
        $ganze = array_values(array_filter($ids, fn ($id) => array_filter($inhalt, fn ($g) => $g['box'] === $id && isset($mengen[$g['id']])))); // Nimmt jemand doch nichts daraus mit, zählt die Box nicht
        $mehr = array_filter(['ganze_box_ids' => $ganze, 'nicht_dabei' => Regeln::nichtDabei(array_filter($inhalt, fn ($g) => in_array($g['box'], $ganze, true)), $mengen), 'pakete' => array_values(array_filter(array_map(fn ($id) => ($n = $this->eintrag('packliste', $id)) ? ['id' => $id, 'name' => $n->name ?? ''] : null, self::nummern($d['packlisten'] ?? null)))),
          'fsk_bestaetigt' => in_array($d['fsk'] ?? null, [12, 16, 18], true) ? $d['fsk'] : null]) + (self::nachtrag() ? ['nachgetragen_am' => jetzt()] : []);
        $vm = zahl($d['vormerkung'] ?? null);
        $abgeholt = $vm && ($this->eintrag('vormerkung', $vm)->status ?? '') === 'aktiv';
        if ($abgeholt) $mehr['vormerkung_id'] = $vm;
        frage($this->db, "INSERT INTO vorgaenge (art, auftrag, datum, status, rueckgabe_geplant, geheim, geraet, mehr, stand) VALUES ('ausleihe', ?, ?, 'offen', ?, ?, ?, ?, ?)", [$nr, $wann, $geplant, $geheim, $ich['id'], self::alsText($mehr), $stand]);
        $vorgang = (int) $this->db->lastInsertId();
        if ($abgeholt) $this->eintragErgaenzen('vormerkung', $vm, ['status' => 'abgeholt', 'vorgang_id' => $vorgang, 'abgeholt_am' => $wann], $stand);
        if ($unterschrift) frage($this->db, 'INSERT INTO bilder (name, geheim, stand) VALUES (?, ?, ?)', ["unterschrift:$nr", $unterschrift, $stand]);
        foreach ($mengen as $id => $n) {
          frage($this->db, 'INSERT INTO positionen (vorgang, gegenstand, name, menge) VALUES (?, ?, ?, ?)', [$vorgang, $id, $bestand[$id]['name'], $n]);
          frage($this->db, 'UPDATE gegenstaende SET stand = ? WHERE id = ?', [$stand, $id]);
        }
      }
      return ['vorgang' => $vorgang, 'stueck' => array_sum($mengen), 'rueckgabeGeplant' => $geplant] + $this->zuKlaeren($klaeren, 'ausleihe', $vorgang, $wann, $stand);
    });
  }
  /** Die genannten Gegenstände, soweit es sie noch gibt */
  private function genannte(mixed $positionen): array {
    $ids = self::nummern(is_array($positionen) ? array_map(fn ($p) => is_array($p) ? $p['gegenstand'] ?? null : null, $positionen) : null);
    return $ids ? array_column($this->gegenstaende('g.geloescht = 0 AND g.id IN (' . implode(',', $ids) . ')'), null, 'id') : [];
  }
  /** @return int[] höchstens 500 gültige Nummern, jede einmal */
  public static function nummern(mixed $x): array { return is_array($x) ? array_values(array_unique(array_filter(array_map('zahl', array_slice($x, 0, 500))))) : []; }
  private function eintrag(string $art, int $id): ?object { $t = frage($this->db, 'SELECT inhalt FROM eintraege WHERE art = ? AND id = ? AND geloescht = 0', [$art, $id])->fetchColumn(); return $t === false ? null : json_decode($t) ?? new stdClass; }

  /** Bitten ans Team bei der Rückgabe. Der Wortlaut steht verschlüsselt dabei */
  const BITTEN = ['auffuellen', 'reinigen', 'neu', 'sonst'];
  /** positionen: [{ position, menge, verbraucht }]. Statt position geht auch { ausleihe: Auftragsnummer, gegenstand }, denn nach einem Ausfall kennt das Tablet die Nummer noch nicht */
  public function zurueckgeben(array $d, array $ich): array {
    $geheim = isset($d['geheim']) ? $this->geheim($d) : null;
    return $this->auftrag($d, $ich, function (string $nr, int $stand) use ($d, $ich, $geheim) {
      $genannt = []; $klaeren = [];
      foreach (array_slice(is_array($d['positionen'] ?? null) ? $d['positionen'] : [], 0, 501) as $p) {
        if (is_array($p) && is_string($p['ausleihe'] ?? null)) {
          $p['position'] = frage($this->db, "SELECT p.id FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang AND v.art = 'ausleihe' WHERE v.auftrag = ? AND p.gegenstand = ?", [$p['ausleihe'], zahl($p['gegenstand'] ?? null) ?? 0])->fetchColumn() ?: 1000000; // gibt es nicht
        }
        $genannt[] = $p;
      }
      $wahl = self::nummern(array_map(fn ($p) => is_array($p) ? $p['position'] ?? null : null, $genannt));
      $offen = [];
      if ($wahl) foreach ($this->db->query("SELECT p.*, g.box, COALESCE(json_extract(g.mehr, '$.verbrauch'), 0) AS verbrauch FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang AND v.art = 'ausleihe' LEFT JOIN gegenstaende g ON g.id = p.gegenstand WHERE p.vorgang IN (SELECT vorgang FROM positionen WHERE id IN (" . implode(',', $wahl) . '))') as $p) $offen[$p['id']] = $p;
      $r = self::nachtrag() ? Regeln::rueckgabeNachtrag($genannt, $offen) : Regeln::rueckgabe($genannt, $offen);
      $klaeren = $r['klaeren'] ?? [];
      $wann = self::wann($d);
      $gemeldet = [];
      foreach (array_slice(is_array($d['gemeldet'] ?? null) ? $d['gemeldet'] : [], 0, 500) as $x) {
        $g = is_array($x) ? zahl($x['gegenstand'] ?? null) : null;
        if (!$g || !in_array($g, array_column($offen, 'gegenstand'), true)) continue; // nur, was zu diesen Ausleihen gehört
        $was = array_filter(['kaputt' => ($x['kaputt'] ?? null) === true, 'fehlt' => ($x['fehlt'] ?? null) === true]);
        if ($was) $gemeldet[$g] = ['gegenstand' => $g] + $was + ($gemeldet[$g] ?? []);
      }
      $bitten = array_values(array_intersect(self::BITTEN, is_array($d['bitten'] ?? null) ? $d['bitten'] : []));
      $defekt = ($d['kaputt'] ?? null) === true || array_filter($gemeldet, fn ($x) => isset($x['kaputt']));
      $meldung = $geheim !== null;
      $vorgang = null;
      if ($r['mengen'] || $meldung) {
        frage($this->db, "INSERT INTO vorgaenge (art, auftrag, datum, status, geheim, geraet, mehr, stand) VALUES ('rueckgabe', ?, ?, ?, ?, ?, ?, ?)", [$nr, $wann, $meldung ? 'meldung_offen' : 'abgeschlossen', $geheim, $ich['id'], self::alsText(($defekt ? ['defekt' => 1] : []) + ($gemeldet ? ['gemeldet' => array_values($gemeldet)] : []) + ($bitten ? ['bitten' => $bitten] : []) + (self::nachtrag() ? ['nachgetragen_am' => jetzt()] : [])), $stand]);
        $vorgang = (int) $this->db->lastInsertId();
      }
      foreach ($r['mengen'] as $id => $n) {
        $weg = $r['verbraucht'][$id] ?? 0;
        frage($this->db, 'UPDATE positionen SET menge_zurueck = menge_zurueck + ? WHERE id = ?', [$n + $weg, $id]);
        frage($this->db, 'INSERT INTO positionen (vorgang, gegenstand, name, menge, bezug, mehr) VALUES (?, ?, ?, ?, ?, ?)', [$vorgang, $offen[$id]['gegenstand'], $offen[$id]['name'], $n, $id, self::alsText($weg ? ['verbraucht' => $weg] : [])]);
        // Aufgebrauchtes gehört nicht mehr zum Bestand
        frage($this->db, 'UPDATE gegenstaende SET stand = ?, gesamtzahl = MAX(0, gesamtzahl - ?), fassung = fassung + ? WHERE id = ?', [$stand, $weg, $weg ? 1 : 0, $offen[$id]['gegenstand']]);
      }
      foreach ($r['status'] as $v => $s) frage($this->db, 'UPDATE vorgaenge SET status = ?, stand = ? WHERE id = ?', [$s, $stand, $v]);
      return ['vorgang' => $vorgang, 'stueck' => array_sum($r['mengen']), 'verbraucht' => array_sum($r['verbraucht']), 'ausleihen' => (object) $r['status']] + $this->zuKlaeren($klaeren, 'rueckgabe', $vorgang, $wann, $stand);
    });
  }

  // ---------- Vormerken und Wünschen ----------
  public function vormerken(array $d, array $ich): array {
    $geheim = $this->geheim($d);
    $von = datum($d['von'] ?? null) ?? nein(400, 'datum', 'Sag bitte, ab wann du es brauchst.');
    $bis = datum($d['bis'] ?? null) ?? $von;
    if ($bis < $von) nein(400, 'datum', 'Der letzte Tag liegt vor dem ersten. Schau bitte noch einmal nach.');
    if ($von < heute()) nein(400, 'datum_vorbei', 'Dieser Tag ist schon vorbei. Nimm bitte einen späteren.');
    if ($bis > date('Y-m-d', strtotime('+2 years'))) nein(400, 'datum', 'So weit im Voraus geht es noch nicht.');
    return $this->auftrag($d, $ich, function (string $nr, int $stand) use ($d, $geheim, $von, $bis) {
      [$mengen, $bestand] = $this->belegbar($d['positionen'] ?? null, $von, $bis);
      $box = zahl($d['box'] ?? null);
      return ['vormerkung' => $this->eintragNeu('vormerkung', ['von' => $von, 'bis' => $bis, 'status' => 'aktiv', 'erstellt_am' => jetzt()] + ($box ? ['box_id' => $box] : []) + ['positionen' => self::vorgemerkt($mengen, $bestand)], $geheim, $nr, $stand)];
    });
  }
  /** So stehen Mengen in einer Vormerkung */
  public static function vorgemerkt(array $mengen, array $bestand): array { return array_map(fn ($id, $n) => ['artikel_id' => $id, 'artikel_name' => $bestand[$id]['name'], 'menge' => $n], array_keys($mengen), $mengen); }
  /**
   * Ist das alles in diesem Zeitraum frei? Nur innerhalb eines Auftrags aufrufen: Dort ist immer nur einer dran, deshalb bekommt das letzte Stück genau einer.
   * $ohne: diese Vormerkung zählt nicht mit, weil sie gerade geändert wird. $unterwegs: nur, was im Katalog steht
   */
  public function belegbar(mixed $positionen, string $von, string $bis, int $ohne = 0, bool $unterwegs = false): array {
    $bestand = $this->genannte($positionen);
    if ($unterwegs) $bestand = array_filter($bestand, fn ($g) => $g['unterwegs']);
    $mengen = Regeln::ausleihe($positionen, array_map(fn ($g) => ['gesamtzahl' => Regeln::HOECHSTMENGE * 10, 'ausgeliehen' => 0] + $g, $bestand)); // wie viel frei ist, hängt vom Zeitraum ab
    foreach ($mengen as $id => $n) {
      $weg = frage($this->db, "SELECT p.menge - p.menge_zurueck AS menge, v.rueckgabe_geplant AS bis FROM positionen p JOIN vorgaenge v ON v.id = p.vorgang AND v.art = 'ausleihe' WHERE p.gegenstand = ? AND p.menge > p.menge_zurueck", [$id])->fetchAll();
      $vor = frage($this->db, "SELECT json_extract(p.value, '$.menge') AS menge, json_extract(e.inhalt, '$.von') AS von, json_extract(e.inhalt, '$.bis') AS bis FROM eintraege e, json_each(e.inhalt, '$.positionen') p WHERE e.art = 'vormerkung' AND e.id != ? AND e.geloescht = 0 AND json_extract(e.inhalt, '$.status') = 'aktiv' AND json_extract(p.value, '$.artikel_id') = CAST(? AS INTEGER)", [$ohne, $id])->fetchAll();
      $frei = Regeln::freiImZeitraum($bestand[$id], $weg, $vor, $von, $bis, heute());
      if ($n > $frei) nein(409, 'nicht_frei', $frei ? "Von „{$bestand[$id]['name']}“ sind in der Zeit nur $frei Stück frei." : "„{$bestand[$id]['name']}“ ist in der Zeit nicht frei.", ['gegenstand' => $id, 'frei' => $frei]);
    }
    return [$mengen, $bestand];
  }
  public function wuenschen(array $d, array $ich): array {
    $geheim = $this->geheim($d); $offen = Angaben::pruefen('wunsch', array_filter(['art' => $d['art'] ?? null, 'hex' => $d['hex'] ?? null], fn ($x) => $x !== null) ?: ['art' => 'sonst']);
    return $this->auftrag($d, $ich, fn (string $nr, int $stand) => ['wunsch' => $this->eintragNeu('wunsch', $offen + ['zeit' => jetzt(), 'art' => 'sonst', 'stimmen' => 1, 'status' => 'offen'], $geheim, $nr, $stand)]);
  }
  /** Ein Punkt unter „Zu klären“ ist erledigt */
  public function geklaert(int $id, array $d, array $ich): array {
    return $this->auftrag($d, $ich, function (string $nr, int $stand) use ($id) {
      if (!$this->eintrag('klaerung', $id)) nein(404, 'gibt_es_nicht', 'Diesen Punkt gibt es nicht mehr.');
      $this->eintragErgaenzen('klaerung', $id, ['erledigt_am' => jetzt()], $stand);
      return ['ok' => true];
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
