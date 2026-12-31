<?php
declare(strict_types=1);

/**
 * Neuer Schlüssel für die Namen, zum Beispiel nach einem Diebstahl. Öffnen und neu verschlüsseln kann nur das Gerät der Leitung.
 * Es holt alle geheimen Teile beider Bereiche ab, schickt sie neu verschlüsselt zurück, und erst ein letzter Schritt tauscht alles auf
 * einmal: Teile, Schlüssel, Tresore. Kam währenddessen etwas Neues dazu, wird nichts getauscht und das Gerät holt es nach.
 *
 * Der alte Schlüssel bleibt, mit dem neuen verschlossen, unter „alteSchluessel“. So lassen sich ältere Tagesstände und Buchungen, die auf
 * einem Tablet noch warteten, weiter öffnen.
 */
final class Schluesselwechsel {
  /** Wo Verschlüsseltes liegt und woran es gebunden ist. Muss zu zuVon in importieren/sicherung.ts passen */
  const TEILE = [
    'boxen' => "COALESCE(zu, 'box:' || id)", 'gegenstaende' => "COALESCE(zu, 'gegenstand:' || id)", 'vorgaenge' => 'auftrag', 'positionen' => "'position:' || id",
    'eintraege' => "COALESCE(zu, art || ':' || id)", 'einstellungen' => "'einstellung:' || name", 'bilder' => "'bild:' || name", 'gruppen' => 'zu',
  ];
  const JE_ANTWORT = 400;
  const MAX_TEIL = 4 * 1024 * 1024;
  /** Steht im Konto statt des Tresors, bis die Leitung ein neues Passwort setzt */
  const OHNE_TRESOR = 'neu';
  public function __construct(private Zugang $z) {}

  public static function alte(PDO $db): array { return json_decode(merker($db, 'alteSchluessel') ?? '[]', true) ?: []; }
  /** Wie viel lässt sich mit dem heutigen Schlüssel nicht öffnen? Mehr als 0 nur, wenn ein älterer Tagesstand zurückgeholt wurde */
  public function fremd(Bestand $b): int {
    $n = 0;
    foreach (array_keys(self::TEILE) as $t) $n += (int) frage($b->db, "SELECT COUNT(*) FROM $t WHERE geheim IS NOT NULL AND substr(geheim, 4, 16) <> ?", [$this->z->schlossKennung()])->fetchColumn();
    return $n;
  }
  public function auskunft(): array { return ['schloss' => merker($this->z->db, 'schloss'), 'alte' => self::alte($this->z->db)]; }
  /** Eine Handvoll geheimer Teile einer Tabelle. nurFremd: nur, was mit einem älteren Schlüssel verschlossen ist */
  public function teile(Bestand $b, mixed $tabelle, mixed $ab, bool $nurFremd): array {
    $zu = is_string($tabelle) ? self::TEILE[$tabelle] ?? null : null;
    if ($zu === null || !is_string($ab) || !ctype_digit($ab)) nein(400, 'teil', 'Unbekannter Teil.');
    $z = frage($b->db, "SELECT rowid AS nr, geheim, $zu AS zu FROM $tabelle WHERE geheim IS NOT NULL AND rowid > CAST(? AS INTEGER)" . ($nurFremd ? ' AND substr(geheim, 4, 16) <> ?' : '') . ' ORDER BY rowid LIMIT ' . self::JE_ANTWORT, $nurFremd ? [$ab, $this->z->schlossKennung()] : [$ab])->fetchAll();
    return ['teile' => array_map(fn ($x) => ['geheim' => $x['geheim'], 'zu' => $x['zu']], $z), 'weiter' => count($z) === self::JE_ANTWORT ? (int) end($z)['nr'] : null];
  }
  /** Neu verschlüsselte Teile, abgelegt unter dem Prüfwert des alten. Gilt noch nicht */
  public function ablegen(): array {
    $d = json_decode(rumpf(self::MAX_TEIL), true, 4);
    if (!is_array($d['teile'] ?? null)) nein(400, 'teil', 'Ein Teil ist nicht lesbar.');
    schreibend($this->z->db, function () use ($d) {
      frage($this->z->db, 'DELETE FROM wechsel WHERE zeit < ?', [time() - 86400]);
      $s = $this->z->db->prepare('INSERT INTO wechsel VALUES (?, ?, ?) ON CONFLICT(alt) DO UPDATE SET neu = excluded.neu, zeit = excluded.zeit');
      foreach ($d['teile'] as $alt => $neu) {
        if (!preg_match('/^[a-f0-9]{64}$/D', (string) $alt) || !is_string($neu) || !preg_match('/^G1\.[a-f0-9]{16}\.[A-Za-z0-9_-]{120,}$/D', $neu)) nein(400, 'geheim', 'Ein Teil kam nicht verschlüsselt an. Es wurde nichts geändert.');
        $s->execute([$alt, $neu, time()]);
      }
    });
    return ['ok' => true];
  }
  /** Setzt die abgelegten Teile in einer Datenbank ein. Liefert, was noch fehlt */
  private function einsetzen(PDO $db, string $wo, string $wechsel, string $kennung, array $ohne): array {
    $fehlt = 0; $n = 0;
    $neu = $db->prepare("SELECT neu FROM $wechsel.wechsel WHERE alt = ?");
    foreach (array_keys(self::TEILE) as $t) {
      $setzen = $db->prepare("UPDATE $wo.$t SET geheim = ? WHERE rowid = ?");
      foreach (frage($db, "SELECT rowid AS nr, geheim FROM $wo.$t WHERE geheim IS NOT NULL AND substr(geheim, 4, 16) <> ?", [$kennung])->fetchAll() as $z) {
        $h = hash('sha256', $z['geheim']);
        $neu->execute([$h]); $x = $neu->fetchColumn(); $neu->closeCursor();
        if ($x === false || substr($x, 3, 16) !== $kennung) { if (!isset($ohne[$h])) $fehlt++; continue; }
        $setzen->execute([$x, $z['nr']]); $n++;
      }
    }
    if ($n) frage($db, "UPDATE $wo.merker SET wert = ? WHERE name = 'reihe'", [bin2hex(random_bytes(6))]); // alle Geräte holen alles neu
    return [$fehlt, $n];
  }
  private static function datei(PDO $db): string { return (string) $db->query('PRAGMA database_list')->fetch()['file']; }
  /** Teile, die sich mit keinem Schlüssel öffnen ließen. Sie bleiben, wie sie sind, und halten den Wechsel nicht auf */
  private static function ohne(array $d): array { return array_flip(array_filter(is_array($d['ohne'] ?? null) ? $d['ohne'] : [], 'is_string')); }

  /** Nach dem Zurückholen eines älteren Tagesstands: dieselben Teile, aber mit dem heutigen Schlüssel */
  public function nachholen(Bestand $b, array $d): array {
    $db = $b->db; $db->exec('ATTACH ' . $db->quote(self::datei($this->z->db)) . ' AS zugang');
    [$fehlt, $n] = schreibend($db, fn () => $this->einsetzen($db, 'main', 'zugang', $this->z->schlossKennung(), self::ohne($d)));
    $this->z->db->exec('DELETE FROM wechsel');
    return ['fehlt' => $fehlt, 'neu' => $n];
  }

  /** Alles oder nichts, über alle drei Datenbanken: SQLite schreibt sie in einer gemeinsamen Transaktion fest */
  public function wechseln(array $ich, array $d, Bestand $echt, Bestand $probe): array {
    $this->z->selbst($ich, $d);
    $schloss = text($d, 'schloss', 200);
    if (strlen((string) base64_decode($schloss, true)) !== 65 || $schloss === merker($this->z->db, 'schloss')) nein(400, 'schluessel', 'Der neue Schlüssel fehlt.');
    Zugang::tresorPruefen($d['tresor'] ?? null); Zugang::tresorPruefen($d['notTresor'] ?? null);
    $kennung = substr(hash('sha256', $schloss), 0, 16);
    $alte = is_array($d['alte'] ?? null) ? array_values($d['alte']) : [];
    foreach ($alte as $a) if (!is_array($a) || !preg_match('/^[a-f0-9]{16}$/D', (string) ($a['kennung'] ?? '')) || !preg_match("/^G1\.$kennung\.[A-Za-z0-9_-]{120,2000}$/D", (string) ($a['geheim'] ?? ''))) nein(400, 'schluessel', 'Der bisherige Schlüssel fehlt.');
    if (!in_array($this->z->schlossKennung(), array_column($alte, 'kennung'), true)) nein(400, 'schluessel', 'Der bisherige Schlüssel fehlt.'); // sonst wären ältere Tagesstände verloren
    foreach ([$echt, $probe] as $b) Datenbank::kopie($b->db, $b->ordner, "bestand-$b->bereich-vor-schluesselwechsel", 1);
    $db = $this->z->db;
    $db->exec('ATTACH ' . $db->quote(self::datei($echt->db)) . ' AS echt'); $db->exec('ATTACH ' . $db->quote(self::datei($probe->db)) . ' AS probe');
    return schreibend($db, function () use ($db, $d, $ich, $schloss, $kennung, $alte) {
      $fehlt = 0; $n = 0;
      foreach (['echt', 'probe'] as $wo) { [$f, $x] = $this->einsetzen($db, $wo, 'main', $kennung, self::ohne($d)); $fehlt += $f; $n += $x; }
      if ($fehlt) nein(409, 'zwischendurch', 'Während des Wechsels kam etwas Neues dazu. Es wurde nichts geändert.');
      merken($db, 'schloss', $schloss); merken($db, 'notTresor', $d['notTresor']); merken($db, 'gewechselt', jetzt());
      merken($db, 'alteSchluessel', json_encode(array_map(fn ($a) => ['kennung' => $a['kennung'], 'geheim' => $a['geheim']], $alte)));
      // Den Tresor der anderen kann nur ihr Passwort packen. Bis die Leitung ein neues setzt, kommen sie nicht hinein
      frage($db, "UPDATE konten SET beweis = '', tresor = ? WHERE tresor IS NOT NULL AND name <> ?", [self::OHNE_TRESOR, $ich['konto']]);
      frage($db, 'UPDATE konten SET tresor = ? WHERE name = ?', [$d['tresor'], $ich['konto']]);
      $db->exec("UPDATE geraete SET zustand = 'abgemeldet' WHERE zustand = 'frei'"); $db->exec('DELETE FROM freigaben'); $db->exec('DELETE FROM main.wechsel');
      return ['ok' => true, 'neu' => $n];
    });
  }
}
