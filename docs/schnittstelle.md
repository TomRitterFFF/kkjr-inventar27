# Schnittstelle

Clients sprechen nur hierüber mit dem Server. Alles liegt unter `https://<Server>/v1/`, Anfragen und Antworten sind JSON.

* **Bereich:** `?bereich=probe` benutzt die Übungsdaten, ohne Angabe gelten die echten. Es sind getrennte Dateien.
* **Anmeldung:** `Authorization: Bearer <zugang>` aus `POST anmelden`. Rollen: `tablet` < `team` < `leitung`, jede darf auch, was die davor dürfen. Ein Tablet mit `X-Freigabe` (aus `POST freigabe`) darf, was `team` darf. Fehlt sie, kommt 403 `pin_noetig`.
* **Auftrag:** Buchungen und Änderungen tragen in `auftrag` eine UUID. Kommt die Antwort nicht an, dieselbe Anfrage mit **derselben** Nummer wiederholen: Sie zählt nur einmal, die Antwort ist dieselbe.
* **Nachtragen:** `&nachtrag=1` in der Adresse heißt: Das ist während eines Ausfalls schon passiert. Der Server bucht dann, auch wenn etwas nicht passt, und legt es unter „Zu klären“ ab. Sonst bleibt der Auftrag gleich, auch seine Nummer.
* **Fassung:** Änderungen nennen in `fassung` den Stand, den das Gerät vor sich hat. Ist er veraltet, kommt 409, und nichts wird überschrieben.
* **Stand:** Antworten mit Listen enthalten `stand`. Mit `?seit=<stand>` kommt nur, was sich geändert hat.
* **Unbekannte Felder** lehnt der Server ab. Namen nimmt er nur verschlüsselt an.

| Anfrage | Wer | Wofür |
|---|---|---|
| `GET v1` | alle | Fassung, `bereit`, `salz` |
| `POST einrichten` | mit Einrichtungscode, nur einmal | `code, name, beweis, schloss, tresor, notTresor` |
| `POST anmelden` | alle | `name, beweis, geraet, version` → `zugang`, Rolle, `schloss`, `tresor` |
| `GET katalog` | alle, wenn der Katalog offen ist | Gegenstände, Boxen und wann wie viel weg ist (`weg`, `vor`). Ohne Plätze, Codes, Preise, Schäden und Namen. Überfälliges steht nur als „weg“ da |
| `POST reservierungen` | alle mit Gruppen-Code | `auftrag, code, von, bis, positionen, geheim, schein`. `schein` ist der Prüfwert des Zeichens aus dem eigenen Link. Gebremst je Anschluss |
| `POST reservierung`, `POST reservierung-absagen` | wer den eigenen Link hat | `zeichen` · `auftrag, zeichen`. Antwortet ohne Namen |
| `GET fotos/<Nummer>` | alle | Bild. Die Nummer ist sein Prüfwert |
| `GET bestand` | tablet | Gegenstände, Boxen, `eintraege` (Packlisten, Anleitungen, Vormerkungen, Klärungen, Druckaufträge; `inhalt` ist JSON als Text), Fotos der Anleitungen, verschlüsselter Leihvertrag, `lager`, `niimbot` (Einstellungen des Etikettendruckers) und `regallicht` (WLED-Geräte und Lichtbänder, siehe kern/regallicht.ts) und `wartezeiten` (in Minuten: `nachfrage` 1 bis 30, `ruhe` 0 bis 120, 0 ist aus), wenn neu. Bei Spraydosen steht in `dose` Marke, Linie, Farbnummer und Farbname, in `hex` der Farbton; im Katalog ebenso. Gleiche Farben fasst erst die App zusammen (`kern/farben.ts`). `zusatz` sagt, wo genau etwas liegt („links hinten“); gespeichert in `mehr.platz_zusatz`, sichtbar für alle am Tablet. Beim Umräumen leert der Server ihn. Leer heißt auch: Der verschlüsselte Zusatz aus der früheren App (`lagerort`) gilt nicht mehr |
| `POST nachschlagen` | tablet | `codes` (bis 500) → `treffer`: Platz, Box, Gegenstand oder Packliste, `art: null` = unbekannt |
| `GET ausleihen` | tablet | Was gerade unterwegs ist, mit `seit` nur, wenn sich etwas geändert hat. `boxen`: ganze Boxen, `nicht_dabei`: was darin schon beim Ausleihen fehlte (`gegenstand, name, menge, grund`: verliehen, defekt oder weggelassen) |
| `GET namen` | tablet | Verschlüsselte Namen der letzten 400 Ausleihen, für Vorschläge ab zwei Buchstaben |
| `POST ausleihen` | tablet | `auftrag, positionen: [{ gegenstand, menge }], rueckgabeGeplant, geheim`, dazu `zeit, boxen, packlisten, vormerkung, fsk, unterschrift` (verschlüsselt) |
| `POST rueckgaben` | tablet | `auftrag, positionen: [{ position, menge, verbraucht }]`, dazu `zeit, geheim`, `gemeldet: [{ gegenstand, kaputt, fehlt }]`, `bitten` (auffuellen, reinigen, neu, sonst) und `kaputt` (ältere Geräte). Der Wortlaut steht nur in `geheim`. Eine Rückgabe darf mehrere Ausleihen umfassen, `menge: 0` mit `verbraucht` heißt: alles aufgebraucht. Statt `position` geht `ausleihe` (Auftragsnummer) mit `gegenstand` |
| `POST vormerkungen` | tablet | `auftrag, von, bis, positionen, geheim`, dazu `box` |
| `POST wuensche` | tablet | `auftrag, geheim`, dazu offen `art` (farbe, buch, film, anleitung oder sonst) und `hex`. Was genau gewünscht wird, steht nur in `geheim` |
| `POST geklaert/<id>` | team | Punkt unter „Zu klären“ ist erledigt |
| `POST melden` | tablet | Für die Statusseite: `version, speicherFrei, wartend`, dazu `probe` mit den Ergebnissen der Geräteprobe und `kopie`, der Tag der letzten Kopie |
| `POST abmelden` | tablet | |
| `GET sicherung` | tablet | Alles für eine Kopie, Namen verschlüsselt. Fotos einzeln |
| `POST freigabe`, `POST freigabe-ende` | tablet | `pin` → `freigabe`. Nach fünf falschen Versuchen 15 Minuten Pause |
| `GET verwaltung` | team | Zusätze zum Bestand, Packlisten, Mittelgeber, Inventuren, Wünsche, Meldungen, offene Ausleihen, Einstellungen |
| `GET verlauf`, `GET historie`, `GET statistik`, `GET unterschrift` | team | `vor, gegenstand, nur` (ausleihe, rueckgabe, meldung, verbrauch) · `art, id`, liefert Änderungen, Einträge des Teams und Meldungen bei Rückgaben · `von, bis` · `vorgang` |
| `GET nutzung` | team | `von, bis`. Rohdaten der Auswertung, gerechnet wird auf dem Gerät: `ausleihen`, die den Zeitraum berühren (Namen nur verschlüsselt, `zurueck: [[Tag, Menge]]`), `verbrauch`, `farben` je Dose, `staende` (einmal im Monat festgehaltener Bestand) |
| `GET namen?vor=` | team | Verschlüsselte Namen aller Ausleihen vor diesem Tag, für „zum ersten Mal da“ |
| `GET verbrauch` | team | Was in den letzten 180 Tagen aufgebraucht wurde, je Gegenstand `menge, mal, seit` |
| `POST notieren` | team | Eintrag im Verlauf: `typ` (repariert, schaden, pruefung, notiz), `ziele: [{art, id}]`, `geheim: {text}`. Löschen mit `POST loeschen`, `art: verlauf` |
| `POST auffuellen` | team | `gegenstaende: [{id, dazu}]`. Kommt zur Anzahl dazu, deshalb ohne `fassung` |
| `POST`/`PUT boxen`, `gegenstaende`, `eintraege` | team | Anlegen und ändern, Ändern mit `/<id>` und `fassung`. Den Barcode vergibt der Server, wenn keiner angegeben ist. `gezaehlt: true` heißt: Die neue Anzahl kommt aus einer Inventur. `fotos` bei einer Anleitung: alle Fotos der Papier-Anleitung in ihrer Reihenfolge, was fehlt, ist danach weg |
| `POST zaehlen` | team | `inventur, gezaehlt: [{id, menge, vorher, platz}], boxen: [{id, platz}]`, nur die eigenen Zahlen. `platz` nur, wenn jemand festhält, wo es lag. `vorher` ist die Zahl, die das Gerät kannte (`null` = keine). Steht inzwischen eine andere da, bleibt sie und kommt unter `anders` zurück |
| `GET inventurbericht?id=` | team | `bericht`: was beim Abschließen der Inventur galt, je Gegenstand `name, code, platz, fund, soll, ist, weg`. `null`, wenn es keinen gibt |
| `POST zuordnen` | team | `mittelgeber` (oder `null`) und `boxen, gegenstaende`, höchstens je 500 |
| `POST loeschen` | team | `art, id, fassung`. Geht nur, wenn nichts mehr daran hängt |
| `POST zurueckraeumen` | team | `teile`: genau das, was `umraeumen` als `vorher` geantwortet hat. Geht nur, solange niemand etwas daran geändert hat, sonst 409 `veraltet` |
| `POST umraeumen`, `POST etikettiert` | team | `boxen, gegenstaende` und `platz` oder `box` · `boxen, gegenstaende, packlisten` |
| `POST erinnerung` | tablet | `ausleihe` (Auftragsnummer der Ausleihe, höchstens eine Stunde alt), `an`. Nur auf eigenen Wunsch. Die Adresse liegt in einer eigenen Datei, nie in Tagesständen oder Kopien. Gelöscht wird sie vor dem Versand, bei Rückgabe und wenn es die Ausleihe nicht mehr gibt. Keine Antwort nennt sie |
| `POST katalogmail` | tablet | `an`. Wird nicht gespeichert. Zusammen höchstens 20 Mails in der Stunde |
| `POST druckauftraege` | team | Etiketten ans Tablet schicken: `format, kopfzeile, praefix, name, je, stuecke` (je `key, code`, dazu `titel, foerderung, inhalt`). `key` ist `b3`, `g7`, `p2` oder ein Platz. Höchstens 500 Etiketten und 20 wartende Aufträge. Keine Namen |
| `POST gedruckt` | tablet | `id, stuecke`: diese sind gedruckt und fallen aus dem Auftrag. Mit `verworfen: true` fallen sie heraus, ohne als gedruckt zu gelten. Ist der Auftrag leer, verschwindet er |
| `POST verlaengern`, `POST absagen`, `POST erledigt` | team | `vorgang, bis` · `vormerkung`, dazu `grund` (gebraucht, kaputt, melden) · `art, id, offen`, bei Wünschen auch `status` (offen, geplant, erledigt, abgelehnt) und mit Notiz `fassung, geheim`, bei Meldungen dazu `ziele, geheim: {text}` für „Was wurde gemacht?“ |
| `PUT vormerkungen/<id>` | team | `fassung, von, bis, positionen`. Menge 0 nimmt etwas heraus |
| `POST`/`PUT gruppen` | team | Neu: `kennwert, geheim`. Ändern mit `/<id>` und `fassung`: `geheim` oder `gesperrt`. Der Server kennt vom Code nur den Prüfwert |
| `POST katalog` | leitung | `fassung, offen, kontakt` |
| `PUT einstellungen` | team | `name` (lager, raumplan, etiketten, niimbot, regallicht, vertrag, wartezeiten), `fassung, inhalt` oder `geheim`. Im Lager hat ein Regal `id, name, ebenen` und, wenn die Ebenen unterteilt sind, `faecher` (2 bis 30). Plätze heißen `R:G:3` (Ebene) oder `R:G:3:5` (Ebene 3, Fach 5; unten und links beginnt es mit 1), das Etikett dazu `PLATZ-G3` oder `PLATZ-G3-5`. Ein Gegenstand kann in mehreren Fächern stehen: `platz` ist das erste, `auch` im Bestand sind die übrigen. Ändern nur über `POST umraeumen` mit `wie`: `dazu` (steht auch hier), `weg` (steht nicht mehr hier), ohne Angabe nur noch dort. Wie viel in welchem Fach steht, führt der Server nicht. `ebene1` (`unten` oder `oben`) sagt nur, wie herum Regale gezeichnet werden |
| `POST bilder` | team | `name, foto`: Bilder in Anleitungen |
| `POST pin` | leitung | PIN fürs Tablet |
| `GET`/`POST benachrichtigung`, `POST benachrichtigung-probe` | leitung | `an` (höchstens 5), `was` (meldung, wunsch, reservierung, ausleihe, rueckgabe, taeglich, woche), `zeit` (volle Stunde für Tagesmail und Wochenbericht). `GET` liefert dazu `protokoll`: die letzten 40 Mails ohne Adressen. Mails enthalten nie Namen |
| `GET benachrichtigung-vorschau?art=` | leitung | `betreff, text`, ohne etwas zu verschicken |
| `GET staende`, `POST zurueckholen` | leitung | Tagesstände. `stand` → ersetzt alles oder nichts, vorher entsteht eine Kopie |
| `POST fotos` | team | Bild als Inhalt, höchstens 2 MB |
| `POST probe` | team | Übungsdaten neu anlegen, nur mit `bereich=probe` |
| `POST uebernahme/<Prüfwert>` | leitung | Ein Teil der Übernahme: JSON-Liste aus `[Tabelle, Werte]`, höchstens 4 MB |
| `POST uebernahme` | leitung | `auftrag, teile` → ersetzt alles oder nichts. 422 `abweichung`: Nachprüfen fehlgeschlagen, nichts geändert |
| `GET status` | leitung | Geräte, letzte Sicherung, Fassung |
| `POST sperren` | leitung | `geraet` |
| `GET konten`, `POST konten` | leitung | Zugänge ansehen und anlegen |
| `POST passwort` | leitung | Neues Passwort für einen Zugang |
| `POST tresor` | leitung, mit eigenem Passwort | Eigener Tresor, um weitere Zugänge anzulegen |
| `GET not-tresor` | leitung | Nur mit dem Wiederherstellungsschlüssel zu gebrauchen |

## Fehler

`{ "art": "…", "fehler": "Satz für Menschen" }`

| Status | Bedeutung | Client |
|---|---|---|
| 400 | Angaben falsch | Satz zeigen |
| 401 | nicht (mehr) angemeldet oder gesperrt | zur Anmeldung |
| 403, 404 | nicht erlaubt, gibt es nicht | Satz zeigen |
| 409 | jemand war schneller | neuen Stand holen, Satz zeigen |
| 429 | zu viele Versuche | warten |
| 5xx, keine Antwort | Server gestört | mit derselben Auftragsnummer wiederholen |

## Schlüssel

Rechnung in [`kern/schluessel.ts`](../kern/schluessel.ts). Aus dem Passwort entstehen auf dem Gerät zwei Werte: der `beweis` zum Anmelden und ein Schlüssel, der den `tresor` öffnet. Darin liegt der private Schlüssel für die Namen.
Der Server kennt nur den Prüfwert des Beweises und den verschlossenen Tresor. `geheim` ist mit dem öffentlichen Schlüssel (`schloss`) verschlüsselt und an die Auftragsnummer gebunden.

## Schlüsselwechsel und Generalprobe

| Anfrage | Wer | Was |
|---|---|---|
| `GET v1/schluessel` | Tablet | öffentlicher Schlüssel und frühere Schlüssel, mit dem heutigen verschlossen |
| `GET v1/schluesselteile?bereich=…&tabelle=…&ab=…[&fremd=1]` | Leitung | verschlüsselte Teile, stückweise |
| `POST v1/schluesselteile` | Leitung | neu verschlüsselte Teile, abgelegt unter dem Prüfwert des alten |
| `POST v1/schluesselwechsel` | Leitung, mit Passwort | tauscht alles auf einmal und meldet alle Geräte ab. 409 `zwischendurch`: Es kam Neues dazu, nichts geändert |
| `POST v1/nachverschliessen` | Leitung | dasselbe für einen zurückgeholten älteren Tagesstand |
| `GET`, `POST v1/generalprobe` | Team | Liste der Generalprobe: `fall`, `ergebnis` (`gut`, `schlecht`, `null`) |
