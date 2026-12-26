<?php
/*
 * Online-Speicher der Einrichtung für den eigenen Webspace (PHP ab 8.0 mit SQLite, z. B. Hetzner Webhosting Level 1).
 *
 * Nimmt NUR verschlüsselte Daten an. Verschlüsselt wird auf dem Tablet, geöffnet im Browser der Leitung (seite.js).
 * Den Wiederherstellungsschlüssel kennt dieser Dienst nie; er bewahrt nur dessen verschlüsselten „Tresor“ auf.
 * Einrichten: siehe ../LIESMICH.md. Eigene, getrennte Datenbank-Datei; die Datenbank der Internetseite wird nicht berührt.
 *
 * Ohne Anmeldung:  GET / (Seite)   GET /v1   PUT /v1/einrichten (einmal, nur mit dem Code aus der Datei auf dem Webspace)
 *                  PUT /v1/leitung (anmelden)   PUT /v1/anmelden (Tablet: Benutzername + Passwort)
 * Tablet:          PUT /v1/melden   PUT /v1/stand   GET /v1/stand/<schlüssel>   PUT /v1/foto/<id>
 * Leitung:         GET /v1/uebersicht   GET /v1/lesen/<gerät>/stand|foto/<x>   PUT /v1/sperren/<gerät>   PUT /v1/passwort   PUT /v1/abmelden
 *
 * Immer nur ein Gerät ist „frei“. Löschen von außen gibt es nicht. Aufgeräumt wird nur hier.
 */
declare(strict_types=1);
ini_set('display_errors', '0');

const MAX_STAND = 20 * 1024 * 1024;
const MAX_FOTO = 8 * 1024 * 1024;
const NEUESTE = 20;
const TAGE = 90;
const MIN_ABSTAND = 20; // Sekunden zwischen zwei Ständen
const SITZUNG = 8 * 3600;
const FEHLVERSUCHE = 10; // je Anschluss in 15 Minuten
const MIN_PASSWORT = 12;
const STAND = '/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d_[a-f0-9]{16}$/';
const FOTO = '/^[a-f0-9]{64}$/';
const GERAET = '/^[a-f0-9]{32}$/';

$ORDNER = getenv('SPEICHER_ORDNER') ?: __DIR__ . '/daten';
$konfig = ['app_adressen' => []];
if (is_file(__DIR__ . '/einstellungen.php')) $konfig = array_merge($konfig, (array) require __DIR__ . '/einstellungen.php');
if (getenv('SPEICHER_APP')) $konfig['app_adressen'] = [getenv('SPEICHER_APP')];

final class Nein extends Exception {}
function nein(int $status, string $text): never { throw new Nein($text, $status); }

function kopf(array $konfig): void {
  header('Cache-Control: no-store');
  header('X-Content-Type-Options: nosniff');
  header('Referrer-Policy: no-referrer');
  header('Strict-Transport-Security: max-age=31536000');
  header('X-Robots-Tag: noindex');
  header('Vary: Origin');
  header_remove('X-Powered-By');
  $o = $_SERVER['HTTP_ORIGIN'] ?? '';
  if ($o !== '' && in_array($o, $konfig['app_adressen'], true)) {
    header("Access-Control-Allow-Origin: $o");
    header('Access-Control-Allow-Methods: GET, PUT, OPTIONS');
    header('Access-Control-Allow-Headers: Authorization, Content-Type, X-Version');
    header('Access-Control-Max-Age: 600');
  }
}
function json(int $status, array $d): never {
  http_response_code($status);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
function datei(string $pfad): never {
  if (!is_file($pfad)) nein(404, 'Nicht gefunden.');
  header('Content-Type: application/octet-stream');
  header('Content-Length: ' . filesize($pfad));
  readfile($pfad);
  exit;
}
/** Anfrage lesen, höchstens $max Bytes */
function rumpf(int $max): string {
  $t = file_get_contents('php://input', false, null, 0, $max + 1);
  if ($t === false || strlen($t) > $max) nein(413, 'Zu groß.');
  return $t;
}
function angaben(): array {
  $d = json_decode(rumpf(8000), true);
  if (!is_array($d)) nein(400, 'Anfrage nicht lesbar.');
  return $d;
}
function feld(array $d, string $k): string { return is_string($d[$k] ?? null) ? $d[$k] : ''; }
function zugang(): string {
  $a = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  return is_string($a) && preg_match('/^Bearer ([a-f0-9]{64})$/', $a, $m) ? $m[1] : '';
}
function kurz(mixed $v, int $n): string { return mb_substr((string) preg_replace('/[^\p{L}\p{N}_ .:()+-]/u', '', is_scalar($v) ? (string) $v : ''), 0, $n); }
function zahl(mixed $v): int { return max(0, min(1000000, is_numeric($v) ? (int) $v : 0)); }

/** Ordner und Datenbank anlegen bzw. öffnen */
function db(string $ordner): PDO {
  if (!is_dir($ordner) && !mkdir($ordner, 0700, true) && !is_dir($ordner)) throw new RuntimeException('Ordner für die Daten lässt sich nicht anlegen.');
  // Von außen gesperrt; zusätzlich hat die Datenbank einen zufälligen Namen
  if (!is_file("$ordner/.htaccess")) file_put_contents("$ordner/.htaccess", "Require all denied\n");
  $da = glob("$ordner/speicher-*.sqlite") ?: [];
  if (!$da) {
    $sperre = fopen("$ordner/anlegen.lock", 'c');
    flock($sperre, LOCK_EX);
    $da = glob("$ordner/speicher-*.sqlite") ?: [];
    if (!$da) { $da = ["$ordner/speicher-" . bin2hex(random_bytes(12)) . '.sqlite']; touch($da[0]); chmod($da[0], 0600); }
    flock($sperre, LOCK_UN);
  }
  $db = new PDO('sqlite:' . $da[0], null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
  $db->exec('PRAGMA busy_timeout = 8000');
  $db->exec('CREATE TABLE IF NOT EXISTS konten (name TEXT PRIMARY KEY, rolle TEXT NOT NULL, passwort TEXT NOT NULL, seit TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sitzungen (kennung TEXT PRIMARY KEY, konto TEXT NOT NULL, bis INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS versuche (anschluss TEXT NOT NULL, zeit INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS geraete (id TEXT PRIMARY KEY, zustand TEXT NOT NULL, name TEXT, version TEXT, boxen INTEGER, gegenstaende INTEGER, vorgaenge INTEGER, seit TEXT, gesehen TEXT);
    CREATE TABLE IF NOT EXISTS staende (geraet TEXT NOT NULL, schluessel TEXT NOT NULL, zeit TEXT NOT NULL, sek INTEGER NOT NULL, groesse INTEGER, version TEXT, PRIMARY KEY (geraet, schluessel));
    CREATE TABLE IF NOT EXISTS merker (name TEXT PRIMARY KEY, wert TEXT NOT NULL)');
  return $db;
}
function frage(PDO $db, string $sql, array $w = []): PDOStatement { $s = $db->prepare($sql); $s->execute($w); return $s; }
function merker(PDO $db, string $name): ?string { $v = frage($db, 'SELECT wert FROM merker WHERE name = ?', [$name])->fetchColumn(); return $v === false ? null : $v; }
function jetzt(): string { return gmdate('Y-m-d\TH:i:s\Z'); }

/** Bremse gegen Ausprobieren: je Anschluss, dazu eine Obergrenze für alle zusammen. Zählt VOR der Prüfung. */
function versuchZaehlen(PDO $db): string {
  $ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . merkerSalz($db));
  $seit = time() - 900;
  $db->exec('BEGIN IMMEDIATE');
  frage($db, 'DELETE FROM versuche WHERE zeit < ?', [$seit]);
  $ich = (int) frage($db, 'SELECT COUNT(*) FROM versuche WHERE anschluss = ?', [$ip])->fetchColumn();
  $alle = (int) frage($db, 'SELECT COUNT(*) FROM versuche')->fetchColumn();
  $zuViel = $ich >= FEHLVERSUCHE || $alle >= 200;
  if (!$zuViel) frage($db, 'INSERT INTO versuche VALUES (?, ?)', [$ip, time()]);
  $db->exec('COMMIT');
  if ($zuViel) nein(429, 'Zu viele Versuche. Bitte 15 Minuten warten.');
  return $ip;
}
function merkerSalz(PDO $db): string {
  frage($db, 'INSERT OR IGNORE INTO merker VALUES (?, ?)', ['salz', bin2hex(random_bytes(16))]);
  return (string) merker($db, 'salz');
}
/** Benutzername + Passwort prüfen; dauert bei unbekanntem Namen gleich lang */
function kontoPruefen(PDO $db, string $name, string $passwort, string $rolle): string {
  $ip = versuchZaehlen($db);
  $k = frage($db, 'SELECT name, passwort FROM konten WHERE name = ? AND rolle = ?', [mb_strtolower(trim($name)), $rolle])->fetch();
  $ok = password_verify($passwort, $k ? $k['passwort'] : '$2y$12$C6UzMDM.H6dfI/f/IKcEeO7ZBYV3zZ0r0o0bZ1n5Q0m1o5n0u5n1W');
  if (!$k || !$ok) nein(401, 'Benutzername oder Passwort stimmt nicht.');
  frage($db, 'DELETE FROM versuche WHERE anschluss = ?', [$ip]);
  return $k['name'];
}
function kontoAnlegen(PDO $db, string $name, string $passwort, string $rolle): void {
  $name = mb_strtolower(trim($name));
  if (!preg_match('/^[\p{L}\p{N}._-]{3,40}$/u', $name)) nein(400, 'Der Benutzername braucht 3 bis 40 Zeichen ohne Leerzeichen.');
  passwortPruefen($passwort);
  frage($db, 'INSERT INTO konten VALUES (?, ?, ?, ?)', [$name, $rolle, password_hash($passwort, PASSWORD_BCRYPT, ['cost' => 12]), jetzt()]);
}
function passwortPruefen(string $p): void {
  if (mb_strlen($p) < MIN_PASSWORT) nein(400, 'Das Passwort braucht mindestens ' . MIN_PASSWORT . ' Zeichen.');
  if (strlen($p) > 72) nein(400, 'Das Passwort ist zu lang (höchstens 72 Zeichen).');
}
function leitung(PDO $db): string {
  $k = zugang() === '' ? false : frage($db, 'SELECT konto FROM sitzungen WHERE kennung = ? AND bis > ?', [hash('sha256', zugang()), time()])->fetchColumn();
  if ($k === false) nein(401, 'Bitte neu anmelden.');
  return (string) $k;
}
/** Neueste 20 Stände und je Tag der letzte der vergangenen 90 Tage bleiben; Fotos bleiben alle */
function aufraeumen(PDO $db, string $ordner, string $id): void {
  $bleibt = []; $tage = []; $grenze = gmdate('Y-m-d', time() - TAGE * 86400);
  $alle = frage($db, 'SELECT schluessel FROM staende WHERE geraet = ? ORDER BY sek DESC, schluessel DESC', [$id])->fetchAll(PDO::FETCH_COLUMN);
  foreach ($alle as $i => $s) {
    $tag = substr($s, 0, 10);
    if ($i < NEUESTE) $bleibt[$s] = true;
    if ($tag >= $grenze && !isset($tage[$tag])) { $tage[$tag] = true; $bleibt[$s] = true; }
  }
  foreach ($alle as $s) {
    if (isset($bleibt[$s])) continue;
    frage($db, 'DELETE FROM staende WHERE geraet = ? AND schluessel = ?', [$id, $s]);
    @unlink("$ordner/$id/$s.bin");
  }
}
/** Erst vollständig schreiben, dann umbenennen: nie eine halbe Datei */
function ablegen(string $pfad, string $inhalt): void {
  if (!is_dir(dirname($pfad)) && !mkdir(dirname($pfad), 0700, true) && !is_dir(dirname($pfad))) throw new RuntimeException('Ordner fehlt.');
  $neu = $pfad . '.' . bin2hex(random_bytes(4)) . '.neu';
  if (file_put_contents($neu, $inhalt) !== strlen($inhalt)) { @unlink($neu); nein(507, 'Der Speicherplatz auf dem Webspace ist voll.'); }
  chmod($neu, 0600);
  if (!rename($neu, $pfad)) { @unlink($neu); throw new RuntimeException('Umbenennen fehlgeschlagen.'); }
}

function bearbeiten(string $ordner): never {
  $m = $_SERVER['REQUEST_METHOD'] ?? 'GET';
  $basis = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
  $pfad = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
  if ($basis !== '' && str_starts_with($pfad, $basis . '/')) $pfad = substr($pfad, strlen($basis));
  if ($m === 'OPTIONS') { http_response_code(204); exit; }
  $GET = $m === 'GET'; $PUT = $m === 'PUT';
  if ($GET && in_array($pfad, ['/', '/index.php'], true)) seite();
  $t = array_values(array_filter(explode('/', $pfad), fn ($x) => $x !== ''));
  if (($t[0] ?? '') !== 'v1') nein(404, 'Unbekannt.');
  [$was, $a, $b, $c] = [$t[1] ?? '', $t[2] ?? '', $t[3] ?? '', $t[4] ?? ''];
  $db = db($ordner);
  $bereit = merker($db, 'schloss') !== null;
  $codeDatei = "$ordner/EINRICHTUNGSCODE.txt";

  if ($GET && $was === '') {
    if (!$bereit && !is_file($codeDatei)) { file_put_contents($codeDatei, implode('-', str_split(strtoupper(bin2hex(random_bytes(10))), 4)) . "\n"); chmod($codeDatei, 0600); }
    json(200, ['dienst' => 'Inventar – Online-Speicher', 'bereit' => $bereit]);
  }
  if ($PUT && $was === 'einrichten') {
    if ($bereit) nein(409, 'Der Online-Speicher ist schon eingerichtet.');
    versuchZaehlen($db);
    $d = angaben();
    $norm = fn (string $x) => preg_replace('/[^A-Z0-9]/', '', strtoupper($x));
    $soll = is_file($codeDatei) ? $norm((string) file_get_contents($codeDatei)) : '';
    if (strlen($soll) < 20 || !hash_equals($soll, $norm(feld($d, 'code')))) nein(401, 'Der Einrichtungscode stimmt nicht. Er steht auf dem Webspace in daten/EINRICHTUNGSCODE.txt.');
    if (!preg_match('#^[A-Za-z0-9+/=]{80,100}$#', feld($d, 'schloss')) || !preg_match('#^[A-Za-z0-9+/=]{100,1000}$#', feld($d, 'tresor'))) nein(400, 'Es fehlt der Schlüssel.');
    if (mb_strtolower(trim(feld($d, 'leitung'))) === mb_strtolower(trim(feld($d, 'tablet')))) nein(400, 'Leitung und Tablet brauchen verschiedene Benutzernamen.');
    if (hash_equals(feld($d, 'leitungPasswort'), feld($d, 'tabletPasswort'))) nein(400, 'Leitung und Tablet brauchen verschiedene Passwörter.');
    $db->exec('BEGIN IMMEDIATE');
    try {
      if (merker($db, 'schloss') !== null) nein(409, 'Der Online-Speicher ist schon eingerichtet.');
      kontoAnlegen($db, feld($d, 'leitung'), feld($d, 'leitungPasswort'), 'leitung');
      kontoAnlegen($db, feld($d, 'tablet'), feld($d, 'tabletPasswort'), 'tablet');
      frage($db, 'INSERT INTO merker VALUES (?, ?), (?, ?)', ['schloss', $d['schloss'], 'tresor', $d['tresor']]);
      $db->exec('COMMIT');
    } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
    @unlink($codeDatei);
    json(201, ['ok' => true]);
  }
  if (!$bereit) nein(503, 'Der Online-Speicher ist noch nicht eingerichtet.');

  // ---------- Leitung ----------
  if ($PUT && $was === 'leitung') {
    $d = angaben();
    $konto = kontoPruefen($db, feld($d, 'benutzer'), feld($d, 'passwort'), 'leitung');
    $k = bin2hex(random_bytes(32));
    frage($db, 'DELETE FROM sitzungen WHERE bis < ?', [time()]);
    frage($db, 'INSERT INTO sitzungen VALUES (?, ?, ?)', [hash('sha256', $k), $konto, time() + SITZUNG]);
    json(200, ['sitzung' => $k]);
  }
  if (in_array($was, ['uebersicht', 'lesen', 'sperren', 'passwort', 'abmelden'], true)) {
    $konto = leitung($db);
    if ($GET && $was === 'uebersicht') {
      $g = frage($db, 'SELECT * FROM geraete ORDER BY gesehen DESC')->fetchAll();
      foreach ($g as &$x) $x['staende'] = frage($db, 'SELECT schluessel, zeit, groesse, version FROM staende WHERE geraet = ? ORDER BY sek DESC, schluessel DESC LIMIT 120', [$x['id']])->fetchAll();
      unset($x);
      json(200, ['geraete' => $g, 'tresor' => merker($db, 'tresor'), 'schloss' => merker($db, 'schloss'),
        'konten' => frage($db, 'SELECT name, rolle FROM konten ORDER BY rolle, name')->fetchAll()]);
    }
    if ($GET && $was === 'lesen' && preg_match(GERAET, $a)) {
      if ($b === 'stand' && preg_match(STAND, $c)) datei("$ordner/$a/$c.bin");
      if ($b === 'foto' && preg_match(FOTO, $c)) datei("$ordner/$a/fotos/$c.bin");
    }
    if ($PUT && $was === 'sperren' && preg_match(GERAET, $a)) {
      frage($db, "UPDATE geraete SET zustand = 'gesperrt' WHERE id = ?", [$a]);
      json(200, ['ok' => true]);
    }
    if ($PUT && $was === 'abmelden') {
      frage($db, 'DELETE FROM sitzungen WHERE kennung = ?', [hash('sha256', zugang())]);
      json(200, ['ok' => true]);
    }
    if ($PUT && $was === 'passwort') {
      $d = angaben();
      kontoPruefen($db, $konto, feld($d, 'eigenes'), 'leitung');
      passwortPruefen(feld($d, 'neu'));
      $wer = mb_strtolower(trim(feld($d, 'konto')));
      $n = frage($db, 'UPDATE konten SET passwort = ? WHERE name = ?', [password_hash(feld($d, 'neu'), PASSWORD_BCRYPT, ['cost' => 12]), $wer])->rowCount();
      if (!$n) nein(404, 'Dieses Konto gibt es nicht.');
      frage($db, 'DELETE FROM sitzungen WHERE konto = ? AND kennung <> ?', [$wer, hash('sha256', zugang())]);
      json(200, ['ok' => true]);
    }
    nein(404, 'Unbekannt.');
  }

  // ---------- Tablet ----------
  if (zugang() === '') nein(401, 'Unbekanntes Gerät.');
  $id = substr(hash('sha256', zugang()), 0, 32);
  $lage = function (array $d) use ($db, $id): void {
    frage($db, 'UPDATE geraete SET name = ?, version = ?, boxen = ?, gegenstaende = ?, vorgaenge = ?, gesehen = ? WHERE id = ?',
      [kurz($d['geraet'] ?? '', 40), kurz($d['version'] ?? '', 20), zahl($d['boxen'] ?? 0), zahl($d['gegenstaende'] ?? 0), zahl($d['vorgaenge'] ?? 0), jetzt(), $id]);
  };
  if ($PUT && $was === 'anmelden') {
    $d = angaben();
    kontoPruefen($db, feld($d, 'benutzer'), feld($d, 'passwort'), 'tablet');
    $db->exec('BEGIN IMMEDIATE');
    frage($db, "UPDATE geraete SET zustand = 'ersetzt' WHERE zustand = 'frei' AND id <> ?", [$id]);
    frage($db, "INSERT INTO geraete (id, zustand, seit) VALUES (?, 'frei', ?) ON CONFLICT(id) DO UPDATE SET zustand = 'frei'", [$id, jetzt()]);
    $lage($d);
    $db->exec('COMMIT');
    json(200, ['zustand' => 'frei', 'schloss' => merker($db, 'schloss')]);
  }
  $ich = frage($db, 'SELECT * FROM geraete WHERE id = ?', [$id])->fetch();
  if (!$ich) nein(401, 'Das Tablet ist nicht mehr angemeldet.');
  if ($PUT && $was === 'melden') {
    $lage(angaben());
    json(200, $ich['zustand'] === 'frei' ? ['zustand' => 'frei', 'schloss' => merker($db, 'schloss')] : ['zustand' => $ich['zustand']]);
  }
  if ($ich['zustand'] !== 'frei') nein($ich['zustand'] === 'ersetzt' ? 409 : 403, 'Dieses Gerät darf nichts mehr ablegen.');
  if ($GET && $was === 'stand' && preg_match(STAND, $a)) datei("$ordner/$id/$a.bin");
  $istStand = $was === 'stand' && $a === '';
  if (!$PUT || !($istStand || ($was === 'foto' && preg_match(FOTO, $a)))) nein(404, 'Unbekannt.');
  $bytes = rumpf($istStand ? MAX_STAND : MAX_FOTO);
  if (strlen($bytes) < 100 || !str_starts_with($bytes, 'KKJR2')) nein(400, 'Nur verschlüsselte Daten.');
  if (!$istStand) {
    $ziel = "$ordner/$id/fotos/$a.bin";
    if (is_file($ziel)) json(200, ['schon' => true]); // nie überschreiben
    ablegen($ziel, $bytes);
    json(201, ['ok' => true]);
  }
  $letzter = frage($db, 'SELECT MAX(sek) FROM staende WHERE geraet = ?', [$id])->fetchColumn();
  if ($letzter && time() - (int) $letzter < MIN_ABSTAND) nein(429, 'Gerade erst gesichert. Bitte kurz warten.');
  $schluessel = gmdate('Y-m-d\TH-i-s') . '_' . bin2hex(random_bytes(8));
  ablegen("$ordner/$id/$schluessel.bin", $bytes);
  $zeit = jetzt();
  frage($db, 'INSERT INTO staende VALUES (?, ?, ?, ?, ?, ?)', [$id, $schluessel, $zeit, time(), strlen($bytes), kurz($_SERVER['HTTP_X_VERSION'] ?? '', 20)]);
  aufraeumen($db, $ordner, $id);
  json(201, ['schluessel' => $schluessel, 'zeit' => $zeit]);
}

function seite(): never {
  header('Content-Type: text/html; charset=utf-8');
  header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
  readfile(__DIR__ . '/seite.html');
  exit;
}

if (PHP_SAPI === 'cli-server' && in_array(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), ['/seite.js', '/seite.css'], true)) return false; // nur beim Testen
kopf($konfig);
try {
  bearbeiten($ORDNER);
} catch (Nein $e) {
  json($e->getCode(), ['fehler' => $e->getMessage()]);
} catch (Throwable $e) {
  error_log('Online-Speicher: ' . $e->getMessage() . ' (' . basename($e->getFile()) . ':' . $e->getLine() . ')');
  json(500, ['fehler' => 'Der Online-Speicher hat gerade ein Problem.']);
}
