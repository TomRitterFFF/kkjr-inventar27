<?php
declare(strict_types=1);

/** Nimmt Anfragen an und verteilt sie. Jede Zeile der Liste nennt, wer das darf */
final class Schnittstelle {
  public static function antworten(string $ordner, array $einst): never {
    try {
      self::kopf($einst);
      self::verteilen($ordner, $einst);
    } catch (Nein $e) {
      json($e->status, ['art' => $e->art, 'fehler' => $e->getMessage()] + $e->mehr);
    } catch (Throwable $e) {
      error_log('Verleih: ' . $e->getMessage() . ' (' . basename($e->getFile()) . ':' . $e->getLine() . ')');
      $voll = str_contains($e->getMessage(), 'locked');
      json($voll ? 503 : 500, ['art' => $voll ? 'beschaeftigt' : 'server', 'fehler' => $voll ? 'Gerade ist viel los. Bitte gleich noch einmal.' : 'Der Server hat gerade ein Problem.']);
    }
  }

  private static function kopf(array $einst): void {
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header('Strict-Transport-Security: max-age=31536000');
    header('X-Robots-Tag: noindex');
    header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
    header('Vary: Origin');
    header_remove('X-Powered-By');
    // Nur unter der eigenen Adresse. Derselbe Ordner wäre sonst auch über die Internetseite daneben erreichbar
    $host = strtolower((string) preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
    if ($einst['adresse'] === '' || $host !== $einst['adresse']) nein(403, 'adresse', 'Hier nicht erreichbar.');
    $o = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($o === '') return;
    if (!in_array($o, $einst['app_adressen'], true)) nein(403, 'herkunft', 'Von dieser Seite aus nicht erlaubt.');
    header("Access-Control-Allow-Origin: $o");
    header('Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS');
    header('Access-Control-Allow-Headers: Authorization, Content-Type');
    header('Access-Control-Max-Age: 7200');
  }

  private static function verteilen(string $ordner, array $einst): never {
    $m = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($m === 'OPTIONS') { http_response_code(204); exit; }
    $pfad = trim(rawurldecode((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH)), '/');
    $weg = "$m " . preg_replace('#/(\d+|[a-f0-9]{64})$#', '/*', $pfad);
    $ziel = basename($pfad);
    $z = new Zugang($ordner);
    if ($weg === 'GET ' || $weg === 'GET v1') {
      $z->codeBereitlegen();
      json(200, ['dienst' => 'Verleih', 'fassung' => basename(__DIR__), 'bereit' => $z->bereit(), 'salz' => $z->salz()]);
    }
    if ($weg === 'POST v1/einrichten') { $z->einrichten(angaben(['code', 'name', 'beweis', 'schloss', 'tresor', 'notTresor'])); json(201, ['ok' => true]); }
    if (!$z->bereit()) nein(503, 'nicht_eingerichtet', 'Der Server ist noch nicht eingerichtet.');
    if ($weg === 'POST v1/anmelden') json(200, $z->anmelden(angaben(['name', 'beweis', 'geraet', 'version'])));

    $bereich = $_GET['bereich'] ?? 'echt';
    if (!in_array($bereich, ['echt', 'probe'], true)) nein(400, 'bereich', 'Diesen Bereich gibt es nicht.');
    $b = fn (): Bestand => new Bestand($ordner, $bereich, $z->schlossKennung());
    $seit = is_string($_GET['seit'] ?? null) ? $_GET['seit'] : '';
    $gegenstand = ['auftrag', 'fassung', 'name', 'code', 'gesamtzahl', 'box', 'platz', 'status', 'beschreibung', 'foto', 'unterwegs'];
    $buchung = ['auftrag', 'zeit', 'positionen', 'rueckgabeGeplant', 'geheim', 'unterschrift', 'boxen', 'packlisten', 'vormerkung', 'fsk'];

    switch ($weg) {
      // Für alle mit dem Link
      case 'GET v1/katalog': json(200, $b()->katalog($seit));
      case 'GET v1/fotos/*': $b()->fotoZeigen($ziel);
      // Angemeldete Geräte
      case 'GET v1/bestand': $z->ich('tablet'); json(200, $b()->lesen($seit));
      case 'GET v1/ausleihen': $z->ich('tablet'); json(200, $b()->offeneAusleihen($seit));
      case 'GET v1/namen': $z->ich('tablet'); json(200, $b()->namen());
      case 'POST v1/ausleihen': $ich = $z->ich('tablet'); json(201, $b()->ausleihen(angaben($buchung), $ich));
      case 'POST v1/rueckgaben': $ich = $z->ich('tablet'); json(201, $b()->zurueckgeben(angaben(['auftrag', 'zeit', 'positionen', 'geheim', 'kaputt']), $ich));
      case 'POST v1/vormerkungen': $ich = $z->ich('tablet'); json(201, $b()->vormerken(angaben(['auftrag', 'von', 'bis', 'box', 'positionen', 'geheim']), $ich));
      case 'POST v1/wuensche': $ich = $z->ich('tablet'); json(201, $b()->wuenschen(angaben(['auftrag', 'geheim']), $ich));
      case 'POST v1/nachschlagen': $z->ich('tablet'); json(200, ['treffer' => $b()->nachschlagen(angaben(['codes'])['codes'] ?? null)]);
      case 'POST v1/melden': $z->melden($z->ich('tablet'), angaben(['version', 'speicherFrei', 'wartend', 'probe'])); json(200, ['ok' => true]);
      case 'POST v1/abmelden': $z->abmelden($z->ich('tablet')); json(200, ['ok' => true]);
      // Team
      case 'POST v1/gegenstaende': $ich = $z->ich('team'); json(201, $b()->gegenstandSpeichern(null, angaben($gegenstand), $ich));
      case 'PUT v1/gegenstaende/*': $ich = $z->ich('team'); json(200, $b()->gegenstandSpeichern((int) $ziel, angaben($gegenstand), $ich));
      case 'POST v1/geklaert/*': $ich = $z->ich('team'); json(200, $b()->geklaert((int) $ziel, angaben(['auftrag']), $ich));
      case 'POST v1/fotos': $z->ich('team'); json(201, $b()->fotoAblegen());
      case 'POST v1/probe':
        $z->ich('team');
        if ($bereich !== 'probe') nein(403, 'nur_probe', 'Das geht nur beim Üben.');
        json(200, Probe::neu($b(), text(angaben(['umfang']), 'umfang')));
      // Leitung
      case 'POST v1/uebernahme/*': $z->ich('leitung'); json(201, (new Uebernahme($b()))->teilAblegen($ziel));
      case 'POST v1/uebernahme': $ich = $z->ich('leitung'); json(200, (new Uebernahme($b()))->abschliessen(angaben(['auftrag', 'teile']), $ich));
      case 'GET v1/status':
        $ich = $z->ich('leitung');
        json(200, ['geraete' => $z->geraete($ich['id']), 'sicherung' => $b()->sicherungZuletzt(), 'fassung' => basename(__DIR__), 'php' => PHP_VERSION, 'zeit' => date('c')]);
      case 'POST v1/sperren': $ich = $z->ich('leitung'); $z->sperren(zahl(angaben(['geraet'])['geraet'] ?? null) ?? 0, $ich['id']); json(200, ['ok' => true]);
      case 'POST v1/tresor': $ich = $z->ich('leitung'); json(200, ['tresor' => $z->tresor($ich, angaben(['eigenerBeweis']))]);
      case 'GET v1/konten': $z->ich('leitung'); json(200, ['konten' => $z->konten()]);
      case 'POST v1/konten': $z->kontoNeu($z->ich('leitung'), angaben(['name', 'rolle', 'beweis', 'tresor', 'eigenerBeweis'])); json(201, ['ok' => true]);
      case 'POST v1/passwort': $z->passwort($z->ich('leitung'), angaben(['name', 'beweis', 'tresor', 'eigenerBeweis'])); json(200, ['ok' => true]);
      // Nur für die Leitung lesbar und nur zu gebrauchen mit dem Wiederherstellungsschlüssel vom Papier
      case 'GET v1/not-tresor': $z->ich('leitung'); json(200, ['notTresor' => merker($z->db, 'notTresor')]);
    }
    nein(404, 'unbekannt', 'Das gibt es hier nicht.');
  }
}
