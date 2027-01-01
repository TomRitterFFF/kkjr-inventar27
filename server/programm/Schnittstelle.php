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
    header('Access-Control-Allow-Headers: Authorization, Content-Type, X-Freigabe');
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
    $u = fn (): Unterwegs => new Unterwegs($b());
    $seit = is_string($_GET['seit'] ?? null) ? $_GET['seit'] : '';
    $v = fn (): Verwaltung => new Verwaltung($b());
    $w = fn (): Schluesselwechsel => new Schluesselwechsel($z);
    $gegenstand = ['mehr', 'geheim', 'auftrag', 'fassung', 'name', 'code', 'gesamtzahl', 'box', 'platz', 'status', 'beschreibung', 'foto', 'unterwegs', 'gezaehlt'];
    $box = ['auftrag', 'fassung', 'name', 'code', 'platz', 'foto', 'mehr', 'geheim'];
    $eintrag = ['auftrag', 'fassung', 'art', 'inhalt', 'geheim', 'code', 'fotos'];
    $post = new Post($z, $einst); $m = new Mitglieder($ordner, $post);
    $buchung = ['auftrag', 'zeit', 'positionen', 'rueckgabeGeplant', 'geheim', 'unterschrift', 'boxen', 'packlisten', 'vormerkung', 'fsk'];

    switch ($weg) {
      // Für alle mit dem Link
      case 'GET v1/katalog': json(200, $u()->katalog($seit));
      case 'POST v1/reservierungen': $z->bremse('reservieren'); json(201, $u()->reservieren(angaben(['auftrag', 'code', 'von', 'bis', 'positionen', 'geheim', 'schein'])));
      case 'POST v1/reservierung': json(200, $u()->ansehen(angaben(['zeichen'])));
      case 'POST v1/reservierung-absagen': json(200, $u()->absagen(angaben(['auftrag', 'zeichen'])));
      case 'GET v1/fotos/*': $b()->fotoZeigen($ziel);
      // Angemeldete Geräte
      case 'GET v1/bestand': $z->ich('tablet'); json(200, $b()->lesen($seit) + ['mails' => $post->einstellung()['mitglieder']]);
      case 'GET v1/ausleihen': $z->ich('tablet'); json(200, $b()->offeneAusleihen($seit));
      case 'GET v1/namen': $z->ich('tablet'); if (isset($_GET['vor'])) $z->ich('team'); json(200, $b()->namen(datum($_GET['vor'] ?? null)));
      case 'POST v1/ausleihen': $ich = $z->ich('tablet'); json(201, $b()->ausleihen(angaben($buchung), $ich));
      case 'POST v1/rueckgaben': $ich = $z->ich('tablet'); $o = $b()->zurueckgeben(angaben(['auftrag', 'zeit', 'positionen', 'geheim', 'kaputt', 'gemeldet', 'bitten']), $ich); try { $m->aufraeumen($b()); } catch (Throwable $e) { error_log('Verleih: Erinnerung: ' . $e->getMessage()); } json(201, $o);
      case 'POST v1/vormerkungen': $ich = $z->ich('tablet'); json(201, $b()->vormerken(angaben(['auftrag', 'von', 'bis', 'box', 'positionen', 'geheim']), $ich));
      case 'POST v1/wuensche': $ich = $z->ich('tablet'); json(201, $b()->wuenschen(angaben(['auftrag', 'geheim', 'art', 'hex']), $ich));
      case 'POST v1/erinnerung': $z->ich('tablet'); json(201, $m->erinnern($b(), angaben(['auftrag', 'ausleihe', 'an'])));
      case 'POST v1/katalogmail': $z->ich('tablet'); json(201, $m->katalog($b(), angaben(['auftrag', 'an'])));
      case 'POST v1/nachschlagen': $z->ich('tablet'); json(200, ['treffer' => $b()->nachschlagen(angaben(['codes'])['codes'] ?? null)]);
      case 'POST v1/melden': $z->melden($z->ich('tablet'), angaben(['version', 'speicherFrei', 'wartend', 'probe', 'kopie'])); $b()->monatMerken(); $post->anstossen($b(), $z->kopieZuletzt()); $m->anstossen($b()); $u()->aufraeumen(); json(200, ['ok' => true]);
      case 'GET v1/sicherung': $z->ich('tablet'); json(200, (new Sicherung($b()))->holen((string) merker($z->db, 'schloss'), merker($z->db, 'notTresor')));
      case 'GET v1/schluessel': $z->ich('tablet'); json(200, $w()->auskunft());
      case 'POST v1/freigabe': json(200, $z->pinEingeben($z->ich('tablet'), angaben(['pin'])));
      case 'POST v1/freigabe-ende': $z->pinZu($z->ich('tablet')); json(200, ['ok' => true]);
      case 'POST v1/abmelden': $z->abmelden($z->ich('tablet')); json(200, ['ok' => true]);
      // Team
      case 'POST v1/gegenstaende': $ich = $z->ich('team'); json(201, $v()->gegenstandSpeichern(null, angaben($gegenstand), $ich));
      case 'PUT v1/gegenstaende/*': $ich = $z->ich('team'); json(200, $v()->gegenstandSpeichern((int) $ziel, angaben($gegenstand), $ich));
      case 'GET v1/verwaltung': $z->ich('team'); json(200, $v()->lesen($seit, ['tagesstand' => $b()->sicherungZuletzt(), 'kopie' => $z->kopieZuletzt(), 'pin' => $z->pinGesetzt()], $u()->lage()));
      case 'GET v1/verlauf': $z->ich('team'); json(200, $v()->verlauf());
      case 'GET v1/unterschrift': $z->ich('team'); json(200, $v()->unterschrift());
      case 'GET v1/historie': $z->ich('team'); json(200, $v()->historie());
      case 'GET v1/verbrauch': $z->ich('team'); json(200, $v()->verbrauch());
      case 'GET v1/nutzung': $z->ich('team'); json(200, $v()->nutzung());
      case 'GET v1/statistik': $z->ich('team'); json(200, $v()->statistik());
      case 'POST v1/boxen': $ich = $z->ich('team'); json(201, $v()->boxSpeichern(null, angaben($box), $ich));
      case 'PUT v1/boxen/*': $ich = $z->ich('team'); json(200, $v()->boxSpeichern((int) $ziel, angaben($box), $ich));
      case 'POST v1/eintraege': $ich = $z->ich('team'); json(201, $v()->eintragSpeichern(null, angaben($eintrag), $ich));
      case 'PUT v1/eintraege/*': $ich = $z->ich('team'); json(200, $v()->eintragSpeichern((int) $ziel, angaben($eintrag, 900000), $ich));
      case 'POST v1/zaehlen': $ich = $z->ich('team'); json(200, $v()->zaehlen(angaben(['auftrag', 'inventur', 'gezaehlt', 'boxen']), $ich));
      case 'PUT v1/einstellungen': $ich = $z->ich('team'); json(200, $v()->einstellungSpeichern(angaben(['auftrag', 'fassung', 'name', 'inhalt', 'geheim']), $ich));
      case 'POST v1/bilder': $ich = $z->ich('team'); json(201, $v()->bildSpeichern(angaben(['auftrag', 'name', 'foto']), $ich));
      case 'GET v1/inventurbericht': $z->ich('team'); json(200, $v()->inventurbericht());
      case 'POST v1/zuordnen': $ich = $z->ich('team'); json(200, $v()->zuordnen(angaben(['auftrag', 'mittelgeber', 'boxen', 'gegenstaende']), $ich));
      case 'POST v1/oeffentlich': $ich = $z->ich('team'); json(200, $v()->oeffentlich(angaben(['auftrag', 'gegenstaende', 'oeffentlich']), $ich));
      case 'POST v1/umraeumen': $ich = $z->ich('team'); json(200, $v()->umraeumen(angaben(['auftrag', 'platz', 'wie', 'box', 'boxen', 'gegenstaende']), $ich));
      case 'POST v1/zurueckraeumen': $ich = $z->ich('team'); json(200, $v()->zurueckraeumen(angaben(['auftrag', 'teile']), $ich));
      case 'POST v1/loeschen': $ich = $z->ich('team'); json(200, $v()->loeschen(angaben(['auftrag', 'art', 'id', 'fassung']), $ich));
      case 'POST v1/etikettiert': $ich = $z->ich('team'); json(200, $v()->etikettiert(angaben(['auftrag', 'boxen', 'gegenstaende', 'packlisten']), $ich));
      case 'POST v1/druckauftraege': $ich = $z->ich('team'); json(201, $v()->druckauftrag(angaben(['auftrag', 'format', 'kopfzeile', 'praefix', 'name', 'je', 'stuecke'], 900000), $ich));
      case 'POST v1/gedruckt': $ich = $z->ich('tablet'); json(200, $v()->gedruckt(angaben(['auftrag', 'id', 'stuecke', 'verworfen']), $ich)); // auch ohne PIN: Das Tablet druckt von selbst
      case 'POST v1/absagen': $ich = $z->ich('team'); json(200, $v()->absagen(angaben(['auftrag', 'vormerkung', 'grund']), $ich));
      case 'PUT v1/vormerkungen/*': $ich = $z->ich('team'); json(200, $v()->vormerkungAendern((int) $ziel, angaben(['auftrag', 'fassung', 'von', 'bis', 'positionen']), $ich));
      case 'POST v1/gruppen': $ich = $z->ich('team'); json(201, $u()->gruppeSpeichern(null, angaben(['auftrag', 'kennwert', 'geheim']), $ich));
      case 'PUT v1/gruppen/*': $ich = $z->ich('team'); json(200, $u()->gruppeSpeichern((int) $ziel, angaben(['auftrag', 'fassung', 'geheim', 'gesperrt']), $ich));
      case 'POST v1/verlaengern': $ich = $z->ich('team'); json(200, $v()->verlaengern(angaben(['auftrag', 'vorgang', 'bis']), $ich));
      case 'POST v1/erledigt': $ich = $z->ich('team'); json(200, $v()->erledigt(angaben(['auftrag', 'art', 'id', 'offen', 'status', 'fassung', 'ziele', 'geheim']), $ich));
      case 'POST v1/notieren': $ich = $z->ich('team'); json(201, $v()->notieren(angaben(['auftrag', 'typ', 'ziele', 'geheim']), $ich));
      case 'POST v1/auffuellen': $ich = $z->ich('team'); json(200, $v()->auffuellen(angaben(['auftrag', 'gegenstaende']), $ich));
      case 'POST v1/geklaert/*': $ich = $z->ich('team'); json(200, $b()->geklaert((int) $ziel, angaben(['auftrag']), $ich));
      case 'POST v1/fotos': $z->ich('team'); json(201, $b()->fotoAblegen());
      case 'POST v1/probe':
        $z->ich('team');
        if ($bereich !== 'probe') nein(403, 'nur_probe', 'Das geht nur beim Üben.');
        json(200, Probe::neu($b(), text(angaben(['umfang']), 'umfang')));
      case 'GET v1/generalprobe': $z->ich('team'); json(200, Generalprobe::lesen($z->db));
      case 'POST v1/generalprobe': $z->ich('team'); json(200, Generalprobe::eintragen($z->db, angaben(['fall', 'ergebnis'])));
      // Leitung
      case 'POST v1/uebernahme/*': $z->ich('leitung'); json(201, (new Uebernahme($b()))->teilAblegen($ziel));
      case 'POST v1/uebernahme': $ich = $z->ich('leitung'); json(200, (new Uebernahme($b()))->abschliessen(angaben(['auftrag', 'teile']), $ich));
      case 'GET v1/status':
        $ich = $z->ich('leitung');
        json(200, ['geraete' => $z->geraete($ich['id']), 'sicherung' => $b()->sicherungZuletzt(), 'fassung' => basename(__DIR__), 'php' => PHP_VERSION, 'zeit' => date('c')]);
      case 'POST v1/katalog': $ich = $z->ich('leitung'); json(200, $u()->freigeben(angaben(['auftrag', 'fassung', 'offen', 'kontakt']), $ich));
      case 'POST v1/sperren': $ich = $z->ich('leitung'); $z->sperren(zahl(angaben(['geraet'])['geraet'] ?? null) ?? 0, $ich['id']); json(200, ['ok' => true]);
      case 'POST v1/tresor': $ich = $z->ich('leitung'); json(200, ['tresor' => $z->tresor($ich, angaben(['eigenerBeweis']))]);
      case 'POST v1/pin': $z->ich('leitung'); $z->pinSetzen(angaben(['pin'])); json(200, ['ok' => true]);
      case 'GET v1/benachrichtigung': $z->ich('leitung'); json(200, $post->einstellung() + ['protokoll' => $post->protokoll()]);
      case 'POST v1/benachrichtigung': $z->ich('leitung'); json(200, $post->speichern(angaben(['an', 'was', 'zeit', 'mitglieder'])));
      case 'GET v1/benachrichtigung-vorschau': $z->ich('leitung'); json(200, $post->vorschau($b(), is_string($_GET['art'] ?? null) ? $_GET['art'] : ''));
      case 'POST v1/benachrichtigung-probe': $z->ich('leitung'); $post->probe(); json(200, ['ok' => true]);
      case 'GET v1/staende': $z->ich('leitung'); json(200, (new Sicherung($b()))->liste() + ['fremd' => $w()->fremd($b())]);
      case 'POST v1/zurueckholen': $ich = $z->ich('leitung'); json(200, (new Sicherung($b()))->zurueckholen(angaben(['auftrag', 'stand']), $ich));
      case 'GET v1/schluesselteile': $z->ich('leitung'); json(200, $w()->teile($b(), $_GET['tabelle'] ?? null, $_GET['ab'] ?? '0', isset($_GET['fremd'])));
      case 'POST v1/schluesselteile': $z->ich('leitung'); json(200, $w()->ablegen());
      case 'POST v1/schluesselwechsel': $ich = $z->ich('leitung'); json(200, $w()->wechseln($ich, angaben(['schloss', 'tresor', 'notTresor', 'alte', 'ohne', 'eigenerBeweis']), new Bestand($ordner, 'echt', $z->schlossKennung()), new Bestand($ordner, 'probe', $z->schlossKennung())));
      case 'POST v1/nachverschliessen': $z->ich('leitung'); json(200, $w()->nachholen($b(), angaben(['ohne'])));
      case 'GET v1/konten': $z->ich('leitung'); json(200, ['konten' => $z->konten()]);
      case 'POST v1/konten': $z->kontoNeu($z->ich('leitung'), angaben(['name', 'rolle', 'beweis', 'tresor', 'eigenerBeweis'])); json(201, ['ok' => true]);
      case 'POST v1/passwort': $z->passwort($z->ich('leitung'), angaben(['name', 'beweis', 'tresor', 'eigenerBeweis'])); json(200, ['ok' => true]);
      // Nur für die Leitung lesbar und nur zu gebrauchen mit dem Wiederherstellungsschlüssel vom Papier
      case 'GET v1/not-tresor': $z->ich('leitung'); json(200, ['notTresor' => merker($z->db, 'notTresor')]);
    }
    nein(404, 'unbekannt', 'Das gibt es hier nicht.');
  }
}
