<?php
declare(strict_types=1);

/**
 * Wer darf was: Konten, angemeldete Geräte, Bremse gegen Raten.
 *
 * Das Passwort verlässt das Gerät nie. Das Gerät rechnet daraus einen „Beweis“ (zum Anmelden) und einen zweiten Schlüssel, der den
 * „Tresor“ öffnet. Im Tresor liegt der Schlüssel für die Namen. Der Server bewahrt den Tresor nur auf, öffnen kann er ihn nicht.
 * Rechnung: kern/schluessel.ts
 */
final class Zugang {
  const UMBAUTEN = [
    "CREATE TABLE merker (name TEXT PRIMARY KEY, wert TEXT NOT NULL);
     CREATE TABLE konten (name TEXT PRIMARY KEY, rolle TEXT NOT NULL CHECK (rolle IN ('leitung', 'team', 'tablet')), beweis TEXT NOT NULL, tresor TEXT, seit TEXT NOT NULL);
     CREATE TABLE geraete (id INTEGER PRIMARY KEY AUTOINCREMENT, konto TEXT NOT NULL REFERENCES konten(name), kennung TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
       zustand TEXT NOT NULL DEFAULT 'frei' CHECK (zustand IN ('frei', 'gesperrt', 'abgemeldet')), seit TEXT NOT NULL, gesehen INTEGER NOT NULL, bis INTEGER, version TEXT, lage TEXT NOT NULL DEFAULT '{}');
     CREATE TABLE versuche (anschluss TEXT NOT NULL, art TEXT NOT NULL, zeit INTEGER NOT NULL);
     CREATE INDEX versuche_zeit ON versuche (zeit);
     CREATE TABLE bekannt (anschluss TEXT NOT NULL PRIMARY KEY, zeit INTEGER NOT NULL)",
    // Das Team hat am Tablet die PIN eingegeben
    "CREATE TABLE freigaben (kennung TEXT PRIMARY KEY, geraet INTEGER NOT NULL, bis INTEGER NOT NULL)",
    // Schlüsselwechsel: Prüfwert des alten Teils => neu verschlüsselt. Gilt erst mit dem letzten Schritt (Schluesselwechsel.php)
    "CREATE TABLE wechsel (alt TEXT PRIMARY KEY, neu TEXT NOT NULL, zeit INTEGER NOT NULL)",
  ];
  const FEHLVERSUCHE = 10; // je Anschluss in 15 Minuten
  const FEHLVERSUCHE_ALLE = 300; // alle fremden Anschlüsse zusammen. Bekannte sind ausgenommen, sonst könnte ein Fremder das Team aussperren
  const SITZUNG = 12 * 3600; // Leitung und Team; Tablets bleiben angemeldet, bis sie gesperrt werden
  const PIN_VERSUCHE = 5; // je Tablet in 15 Minuten. Zählt der Server, deshalb hilft Neuladen nicht
  const FREIGABE = 600; // Sekunden ohne Anfrage. Das Tablet sperrt schon nach 5 Minuten
  const RECHTE = ['tablet' => 1, 'team' => 2, 'leitung' => 3];

  public PDO $db;
  public function __construct(private string $ordner) { $this->db = Datenbank::oeffnen($ordner, 'zugang', self::UMBAUTEN); }

  public function salz(): string {
    $s = merker($this->db, 'salz');
    if ($s === null) { frage($this->db, 'INSERT OR IGNORE INTO merker VALUES (?, ?)', ['salz', bin2hex(random_bytes(16))]); $s = (string) merker($this->db, 'salz'); }
    return $s;
  }
  public function bereit(): bool { return merker($this->db, 'schloss') !== null; }
  /** Kennung des Schlüssels, mit dem Namen gerade verschlüsselt werden */
  public function schlossKennung(): string { return substr(hash('sha256', (string) merker($this->db, 'schloss')), 0, 16); }

  // ---------- Bremse ----------
  /** Anschluss als Prüfwert. Bei IPv6 zählt das ganze Netz (/64), sonst hätte ein einziger Rechner unendlich viele Versuche */
  private function anschluss(): string {
    $roh = @inet_pton($_SERVER['REMOTE_ADDR'] ?? '') ?: '';
    if (strlen($roh) === 16) $roh = str_starts_with($roh, str_repeat("\0", 10) . "\xff\xff") ? substr($roh, 12) : substr($roh, 0, 8);
    return hash('sha256', bin2hex($roh) . $this->salz());
  }
  /** Zählt VOR der Prüfung, damit gleichzeitige Versuche nicht durchrutschen */
  private function versuch(string $art): string {
    $ich = $this->anschluss();
    schreibend($this->db, function () use ($ich, $art) {
      frage($this->db, 'DELETE FROM versuche WHERE zeit < ?', [time() - 900]);
      $n = (int) frage($this->db, 'SELECT COUNT(*) FROM versuche WHERE anschluss = ? AND art = ?', [$ich, $art])->fetchColumn();
      $alle = (int) frage($this->db, 'SELECT COUNT(*) FROM versuche WHERE art = ?', [$art])->fetchColumn();
      $bekannt = (bool) frage($this->db, 'SELECT 1 FROM bekannt WHERE anschluss = ? AND zeit > ?', [$ich, time() - 90 * 86400])->fetchColumn();
      if ($n >= self::FEHLVERSUCHE || (!$bekannt && $alle >= self::FEHLVERSUCHE_ALLE)) nein(429, 'pause', 'Zu viele Versuche. Bitte 15 Minuten warten.');
      frage($this->db, 'INSERT INTO versuche VALUES (?, ?, ?)', [$ich, $art, time()]);
    });
    return $ich;
  }
  /** Für alle ohne Anmeldung: höchstens so viele Versuche je Anschluss in 15 Minuten, auch erfolgreiche zählen */
  public function bremse(string $art): void { $this->versuch($art); }
  private function kontoPruefen(string $name, string $beweis): array {
    $ich = $this->versuch('anmelden');
    $k = frage($this->db, 'SELECT * FROM konten WHERE name = ?', [self::kontoName($name)])->fetch();
    $gleich = hash_equals($k ? $k['beweis'] : str_repeat('0', 64), hash('sha256', $beweis));
    if (!$k || !$gleich) nein(401, 'falsch', 'Benutzername oder Passwort stimmt nicht.');
    schreibend($this->db, function () use ($ich) {
      frage($this->db, 'DELETE FROM versuche WHERE anschluss = ?', [$ich]);
      frage($this->db, 'INSERT INTO bekannt VALUES (?, ?) ON CONFLICT(anschluss) DO UPDATE SET zeit = excluded.zeit', [$ich, time()]);
    });
    return $k;
  }

  // ---------- Einrichten ----------
  private function codeDatei(): string { return "$this->ordner/EINRICHTUNGSCODE.txt"; }
  public function codeBereitlegen(): void {
    if ($this->bereit() || is_file($this->codeDatei())) return;
    ablegen($this->codeDatei(), implode('-', str_split(strtoupper(bin2hex(random_bytes(10))), 4)) . "\n");
  }
  public function einrichten(array $d): void {
    if ($this->bereit()) nein(409, 'schon_eingerichtet', 'Der Server ist schon eingerichtet.');
    $this->versuch('einrichten');
    $form = fn (string $x) => (string) preg_replace('/[^A-Z0-9]/', '', strtoupper($x));
    $soll = $form((string) @file_get_contents($this->codeDatei()));
    if (strlen($soll) < 20 || !hash_equals($soll, $form(text($d, 'code')))) nein(401, 'code_falsch', 'Der Einrichtungscode stimmt nicht. Er steht auf dem Webspace in daten/EINRICHTUNGSCODE.txt.');
    $schloss = text($d, 'schloss', 200);
    if (strlen((string) base64_decode($schloss, true)) !== 65) nein(400, 'schluessel', 'Der Schlüssel fehlt.');
    self::tresorPruefen($d['tresor'] ?? null);
    self::tresorPruefen($d['notTresor'] ?? null);
    schreibend($this->db, function () use ($d, $schloss) {
      if ($this->bereit()) nein(409, 'schon_eingerichtet', 'Der Server ist schon eingerichtet.');
      $this->kontoAnlegen(text($d, 'name'), 'leitung', text($d, 'beweis'), $d['tresor']);
      merken($this->db, 'schloss', $schloss);
      merken($this->db, 'notTresor', $d['notTresor']);
    });
    @unlink($this->codeDatei());
  }
  private static function kontoName(string $n): string { return mb_strtolower(trim($n)); }
  public static function tresorPruefen(mixed $t): void { if (!is_string($t) || !preg_match('#^[A-Za-z0-9+/=]{150,1000}$#', $t)) nein(400, 'tresor', 'Der Schlüssel fehlt.'); }
  private function kontoAnlegen(string $name, string $rolle, string $beweis, ?string $tresor): void {
    $name = self::kontoName($name);
    if (!preg_match('/^[\p{L}\p{N}._-]{3,40}$/u', $name)) nein(400, 'name', 'Der Benutzername braucht 3 bis 40 Zeichen, ohne Leerzeichen.');
    if (!preg_match('/^[a-f0-9]{64}$/', $beweis)) nein(400, 'beweis', 'Das Passwort kam nicht richtig an.');
    if (frage($this->db, 'SELECT 1 FROM konten WHERE name = ?', [$name])->fetchColumn()) nein(409, 'name_vergeben', 'Diesen Benutzernamen gibt es schon.');
    frage($this->db, 'INSERT INTO konten VALUES (?, ?, ?, ?, ?)', [$name, $rolle, hash('sha256', $beweis), $tresor, jetzt()]);
  }

  // ---------- Anmelden ----------
  public function anmelden(array $d): array {
    $k = $this->kontoPruefen(text($d, 'name'), text($d, 'beweis'));
    $token = bin2hex(random_bytes(32));
    $bis = $k['rolle'] === 'tablet' ? null : time() + self::SITZUNG;
    $geraet = schlicht($d['geraet'] ?? '', 40) ?: 'Gerät';
    $id = schreibend($this->db, function () use ($k, $token, $bis, $geraet, $d) {
      frage($this->db, "DELETE FROM geraete WHERE (bis IS NOT NULL AND bis < ?) OR zustand = 'abgemeldet'", [time() - 30 * 86400]);
      frage($this->db, 'INSERT INTO geraete (konto, kennung, name, seit, gesehen, bis, version) VALUES (?, ?, ?, ?, ?, ?, ?)', [$k['name'], hash('sha256', $token), $geraet, jetzt(), time(), $bis, schlicht($d['version'] ?? '', 20)]);
      return (int) $this->db->lastInsertId();
    });
    return ['zugang' => $token, 'geraet' => $id, 'konto' => $k['name'], 'rolle' => $k['rolle'], 'tresor' => $k['tresor'], 'schloss' => merker($this->db, 'schloss')];
  }
  /** Prüft die Anmeldung bei jeder Anfrage neu. $ab: mindestens diese Rolle */
  public function ich(string $ab): array {
    $a = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    $g = is_string($a) && preg_match('/^Bearer ([a-f0-9]{64})$/', $a, $m)
      ? frage($this->db, 'SELECT g.*, k.rolle FROM geraete g JOIN konten k ON k.name = g.konto WHERE g.kennung = ?', [hash('sha256', $m[1])])->fetch() : false;
    if (!$g || $g['zustand'] === 'abgemeldet' || ($g['bis'] !== null && $g['bis'] < time())) nein(401, 'anmelden', $this->vorDemWechsel($g) ? 'Der Schlüssel für Namen wurde gewechselt. Meldet dieses Gerät bitte neu an.' : 'Bitte neu anmelden.');
    if ($g['zustand'] === 'gesperrt') nein(401, 'gesperrt', 'Dieses Gerät ist gesperrt. Bitte beim Team melden.');
    if (self::RECHTE[$g['rolle']] < self::RECHTE[$ab] && !($ab === 'team' && $this->freigegeben($g['id']))) nein(403, 'darf_nicht', 'Dafür fehlt diesem Zugang die Erlaubnis.');
    if ($g['gesehen'] < time() - 60) frage($this->db, 'UPDATE geraete SET gesehen = ? WHERE id = ?', [time(), $g['id']]); // höchstens einmal je Minute, sonst bremst jede Nachfrage
    return $g;
  }
  /** Abgemeldet, weil die Leitung den Schlüssel gewechselt hat? Abgemeldete Geräte vergisst der Server bald, deshalb zählen Unbekannte einen Monat lang dazu */
  private function vorDemWechsel(array|false $g): bool {
    $w = merker($this->db, 'gewechselt');
    return $w !== null && ($g ? $g['seit'] <= $w : strtotime($w) > time() - 30 * 86400);
  }
  // ---------- Verwaltung am Tablet ----------
  private function freigegeben(int $geraet): bool {
    $f = $_SERVER['HTTP_X_FREIGABE'] ?? '';
    if (!is_string($f) || !preg_match('/^[a-f0-9]{64}$/D', $f)) return false;
    $bis = frage($this->db, 'SELECT bis FROM freigaben WHERE kennung = ? AND geraet = ?', [hash('sha256', $f), $geraet])->fetchColumn();
    if ($bis === false || $bis < time()) nein(403, 'pin_noetig', 'Bitte gebt die PIN noch einmal ein.');
    if ($bis < time() + self::FREIGABE - 60) frage($this->db, 'UPDATE freigaben SET bis = ? WHERE kennung = ?', [time() + self::FREIGABE, hash('sha256', $f)]);
    return true;
  }
  public function pinGesetzt(): bool { return merker($this->db, 'pin') !== null; }
  public function pinSetzen(array $d): void {
    $h = password_hash(Regeln::pin($d['pin'] ?? null), PASSWORD_DEFAULT);
    schreibend($this->db, function () use ($h) { merken($this->db, 'pin', $h); $this->db->exec('DELETE FROM freigaben'); $this->db->exec("DELETE FROM versuche WHERE art = 'pin'"); });
  }
  /** Mit der richtigen PIN darf dieses Tablet für kurze Zeit, was das Team darf */
  public function pinEingeben(array $ich, array $d): array {
    $h = merker($this->db, 'pin') ?? nein(409, 'pin_fehlt', 'Es gibt noch keine PIN. Legt sie am Laptop unter „Tablet & PIN“ fest.');
    $wer = "geraet:{$ich['id']}";
    $rest = schreibend($this->db, function () use ($wer) {
      frage($this->db, 'DELETE FROM versuche WHERE zeit < ?', [time() - 900]);
      $alte = frage($this->db, "SELECT zeit FROM versuche WHERE anschluss = ? AND art = 'pin' ORDER BY zeit", [$wer])->fetchAll(PDO::FETCH_COLUMN);
      if (count($alte) >= self::PIN_VERSUCHE) nein(429, 'pause', 'Zu oft die falsche PIN. Bitte wartet ' . max(1, (int) ceil(($alte[count($alte) - self::PIN_VERSUCHE] + 900 - time()) / 60)) . ' Minuten.');
      frage($this->db, "INSERT INTO versuche VALUES (?, 'pin', ?)", [$wer, time()]);
      return self::PIN_VERSUCHE - count($alte) - 1;
    });
    if (!password_verify(text($d, 'pin'), $h)) nein(401, 'pin_falsch', 'Die PIN stimmt nicht. ' . ($rest === 0 ? 'Jetzt ist 15 Minuten Pause.' : ($rest === 1 ? 'Ein Versuch ist noch übrig.' : "Noch $rest Versuche.")));
    $f = bin2hex(random_bytes(32));
    schreibend($this->db, function () use ($wer, $f, $ich) {
      frage($this->db, 'DELETE FROM versuche WHERE anschluss = ?', [$wer]);
      frage($this->db, 'DELETE FROM freigaben WHERE geraet = ? OR bis < ?', [$ich['id'], time()]);
      frage($this->db, 'INSERT INTO freigaben VALUES (?, ?, ?)', [hash('sha256', $f), $ich['id'], time() + self::FREIGABE]);
    });
    return ['freigabe' => $f];
  }
  public function pinZu(array $ich): void { frage($this->db, 'DELETE FROM freigaben WHERE geraet = ?', [$ich['id']]); }
  /** Neueste Kopie der Daten, die ein Gerät geholt und geprüft hat */
  public function kopieZuletzt(): ?string { return $this->db->query("SELECT MAX(json_extract(lage, '$.kopie')) FROM geraete")->fetchColumn() ?: null; }

  public function abmelden(array $ich): void { frage($this->db, "UPDATE geraete SET zustand = 'abgemeldet' WHERE id = ?", [$ich['id']]); }

  // ---------- Statusseite ----------
  public function melden(array $ich, array $d): void {
    $lage = ['speicherFrei' => zahl($d['speicherFrei'] ?? null), 'wartend' => zahl($d['wartend'] ?? null) ?? 0];
    $kopie = datum($d['kopie'] ?? null);
    if ($kopie !== null && $kopie <= heute()) $lage['kopie'] = $kopie;
    if (is_array($d['probe'] ?? null)) $lage['probe'] = self::probe($d['probe']);
    frage($this->db, 'UPDATE geraete SET version = ?, lage = ?, gesehen = ? WHERE id = ?', [schlicht($d['version'] ?? '', 20), json_encode($lage), time(), $ich['id']]);
  }
  /** Ergebnis der Geräteprobe. Übernommen wird nur, was hier steht */
  private static function probe(array $p): array {
    $teile = []; $lauf = null;
    foreach (['geraet', 'scanner', 'tastatur', 'etiketten', 'papier', 'kamera', 'neustart'] as $t) if (in_array($p['teile'][$t] ?? null, ['gut', 'schlecht'], true)) $teile[$t] = $p['teile'][$t];
    if (is_array($p['lauf'] ?? null)) foreach (['tage', 'geraet', 'app', 'wir', 'offen', 'pausen', 'proben', 'fehler', 'programmfehler'] as $k) $lauf[$k] = zahl($p['lauf'][$k] ?? null) ?? 0;
    return ['teile' => (object) $teile, 'neustart' => in_array($p['neustart'] ?? null, ['selbst', 'getippt'], true) ? $p['neustart'] : null, 'modell' => schlicht($p['modell'] ?? '', 60), 'lauf' => $lauf];
  }
  public function geraete(int $ich): array {
    $alle = frage($this->db, "SELECT g.id, g.name, g.konto, k.rolle, g.zustand, g.seit, g.gesehen, g.version, g.lage FROM geraete g JOIN konten k ON k.name = g.konto
      WHERE g.zustand <> 'abgemeldet' AND (g.bis IS NULL OR g.bis > ?) ORDER BY k.rolle = 'tablet' DESC, g.gesehen DESC LIMIT 200", [time()])->fetchAll();
    return array_map(fn ($g) => ['ich' => $g['id'] === $ich, 'gesehen' => date('c', $g['gesehen']), 'lage' => json_decode($g['lage'], true) ?: (object) []] + $g, $alle);
  }
  public function sperren(int $id, int $ich): void {
    if ($id === $ich) nein(409, 'selbst', 'Das ist dieses Gerät. Meldet es stattdessen ab.');
    if (!frage($this->db, "UPDATE geraete SET zustand = 'gesperrt' WHERE id = ? AND zustand = 'frei'", [$id])->rowCount()) nein(404, 'gibt_es_nicht', 'Dieses Gerät gibt es nicht mehr.');
  }
  public function konten(): array {
    return array_map(fn ($k) => ['name' => $k['name'], 'rolle' => $k['rolle'], 'liestNamen' => (bool) $k['tresor'], 'wartet' => $k['tresor'] === Schluesselwechsel::OHNE_TRESOR, 'seit' => $k['seit']], frage($this->db, 'SELECT * FROM konten ORDER BY rolle, name')->fetchAll());
  }
  /** Bestätigt mit dem eigenen Passwort */
  public function selbst(array $ich, array $d): array { return $this->kontoPruefen($ich['konto'], text($d, 'eigenerBeweis')); }
  /** Den eigenen Tresor gibt es nur mit dem Passwort. Eine offen gelassene Seite allein reicht nicht */
  public function tresor(array $ich, array $d): string { return $this->kontoPruefen($ich['konto'], text($d, 'eigenerBeweis'))['tresor'] ?? nein(404, 'gibt_es_nicht', 'Dieser Zugang hat keinen Schlüssel für Namen.'); }
  /** Neuer Zugang. Die Leitung bestätigt mit dem eigenen Passwort: Damit öffnet ihr Gerät den Tresor und packt ihn für den neuen Zugang um */
  public function kontoNeu(array $ich, array $d): void {
    $this->kontoPruefen($ich['konto'], text($d, 'eigenerBeweis'));
    $rolle = text($d, 'rolle');
    if (!isset(self::RECHTE[$rolle])) nein(400, 'rolle', 'Diese Art von Zugang gibt es nicht.');
    if (($d['tresor'] ?? null) !== null) self::tresorPruefen($d['tresor']);
    schreibend($this->db, fn () => $this->kontoAnlegen(text($d, 'name'), $rolle, text($d, 'beweis'), $d['tresor'] ?? null));
  }
  /** Neues Passwort setzen. Wer Namen lesen durfte, darf es weiter; ein neuer Tresor muss dann dabei sein. Angemeldete Geräte bleiben angemeldet */
  public function passwort(array $ich, array $d): void {
    $this->kontoPruefen($ich['konto'], text($d, 'eigenerBeweis'));
    $k = frage($this->db, 'SELECT * FROM konten WHERE name = ?', [self::kontoName(text($d, 'name'))])->fetch() ?: nein(404, 'gibt_es_nicht', 'Diesen Zugang gibt es nicht.');
    if (!preg_match('/^[a-f0-9]{64}$/', text($d, 'beweis'))) nein(400, 'beweis', 'Das Passwort kam nicht richtig an.');
    if ($k['tresor'] !== null) self::tresorPruefen($d['tresor'] ?? null);
    frage($this->db, 'UPDATE konten SET beweis = ?, tresor = ? WHERE name = ?', [hash('sha256', text($d, 'beweis')), $k['tresor'] === null ? null : $d['tresor'], $k['name']]);
  }
}
