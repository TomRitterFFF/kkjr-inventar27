<?php
declare(strict_types=1);

/** Was das Team vor der Einführung durchspielt (verwaltung/Generalprobe.tsx). Liegt bei den Zugängen, damit frisches Einlesen es nicht löscht */
final class Generalprobe {
  public static function lesen(PDO $db): array {
    $x = json_decode(merker($db, 'generalprobe') ?? '', true) ?: ['seit' => null, 'fehler' => null, 'faelle' => []];
    return ['faelle' => (object) $x['faelle'], 'heute' => heute()] + $x;
  }
  /** ergebnis: gut, schlecht oder null (noch offen). Die zwei Wochen zählen ab dem ersten Eintrag und nach jedem „klappt nicht“ neu */
  public static function eintragen(PDO $db, array $d): array {
    $fall = text($d, 'fall', 40); $e = $d['ergebnis'] ?? null;
    if (!preg_match('/^[a-z0-9-]{2,40}$/D', $fall) || !in_array($e, ['gut', 'schlecht', null], true)) nein(400, 'fall', 'Diesen Punkt gibt es nicht.');
    schreibend($db, function () use ($db, $fall, $e) {
      $x = json_decode(merker($db, 'generalprobe') ?? '', true) ?: ['seit' => null, 'fehler' => null, 'faelle' => []];
      if ($e === null) unset($x['faelle'][$fall]); else $x['faelle'][$fall] = ['e' => $e, 'am' => heute()];
      if (count($x['faelle']) > 100) nein(400, 'fall', 'Das sind zu viele Punkte.');
      if ($e !== null) $x['seit'] ??= heute();
      if ($e === 'schlecht') $x['fehler'] = heute();
      merken($db, 'generalprobe', json_encode($x));
    });
    return self::lesen($db);
  }
}
