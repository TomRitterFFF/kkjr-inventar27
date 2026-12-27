# Schnittstelle

Clients sprechen nur hierüber mit dem Server. Alles liegt unter `https://<Server>/v1/`, Anfragen und Antworten sind JSON.

* **Bereich:** `?bereich=probe` benutzt die Übungsdaten, ohne Angabe gelten die echten. Es sind getrennte Dateien.
* **Anmeldung:** `Authorization: Bearer <zugang>` aus `POST anmelden`. Rollen: `tablet` < `team` < `leitung`, jede darf auch, was die davor dürfen.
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
| `GET katalog` | alle, wenn der Katalog offen ist | Ohne Plätze, Codes, Zustand und Namen |
| `GET fotos/<Nummer>` | alle | Bild. Die Nummer ist sein Prüfwert |
| `GET bestand` | tablet | Gegenstände, Boxen, `eintraege` (Packlisten, Anleitungen, Vormerkungen, Klärungen; `inhalt` ist JSON als Text), Fotos der Anleitungen, verschlüsselter Leihvertrag, `lager`, wenn neu |
| `POST nachschlagen` | tablet | `codes` (bis 500) → `treffer`: Platz, Box, Gegenstand oder Packliste, `art: null` = unbekannt |
| `GET ausleihen` | tablet | Was gerade unterwegs ist, mit `seit` nur, wenn sich etwas geändert hat |
| `GET namen` | tablet | Verschlüsselte Namen der letzten 400 Ausleihen, für Vorschläge ab zwei Buchstaben |
| `POST ausleihen` | tablet | `auftrag, positionen: [{ gegenstand, menge }], rueckgabeGeplant, geheim`, dazu `zeit, boxen, packlisten, vormerkung, fsk, unterschrift` (verschlüsselt) |
| `POST rueckgaben` | tablet | `auftrag, positionen: [{ position, menge, verbraucht }]`, dazu `zeit, kaputt, geheim`. Statt `position` geht `ausleihe` (Auftragsnummer) mit `gegenstand` |
| `POST vormerkungen` | tablet | `auftrag, von, bis, positionen, geheim`, dazu `box` |
| `POST wuensche` | tablet | `auftrag, geheim` |
| `POST geklaert/<id>` | team | Punkt unter „Zu klären“ ist erledigt |
| `POST melden` | tablet | Für die Statusseite: `version, speicherFrei, wartend`, dazu `probe` mit den Ergebnissen der Geräteprobe |
| `POST abmelden` | tablet | |
| `POST gegenstaende` | team | Neu. Den Barcode vergibt der Server |
| `PUT gegenstaende/<id>` | team | Ändern, mit `fassung` |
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
