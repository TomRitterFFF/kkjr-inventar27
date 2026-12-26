# Eigener Online-Speicher auf eurem Webspace

Das Tablet legt hier nach jeder Änderung eine **verschlüsselte** Kopie ab. Die Leitung kann die Daten am Computer ansehen und zurückholen.
Läuft auf normalem Webspace mit PHP ab 8.0, zum Beispiel Hetzner Webhosting Level 1. Die Datenbank eurer Internetseite wird nicht berührt:
Das Programm legt eine eigene Datei an.

## Einmal einrichten (Hetzner, etwa 15 Minuten)

Die Namen der Menüpunkte können bei Hetzner etwas anders lauten.

1. **Unteradresse anlegen:** in der Hetzner-Verwaltung (konsoleH) eine Subdomain anlegen, z. B. `inventar.eure-seite.de`, mit einem **eigenen, leeren Ordner**.
2. **SSL einschalten:** für diese Unteradresse ein kostenloses Zertifikat (Let's Encrypt) anlegen. Ohne `https` geht es nicht.
3. **Hochladen:** alle Dateien aus dem Ordner `hochladen` in diesen Ordner laden (WebFTP oder FTP-Programm). Die Datei `.htaccess` muss dabei sein; manche Programme verstecken sie.
4. **Adresse der App prüfen:** In `einstellungen.php` steht, welche App den Speicher benutzen darf.
5. **Seite öffnen:** `https://inventar.eure-seite.de`. Dabei entsteht auf dem Webspace `daten/EINRICHTUNGSCODE.txt`. Den Code daraus eintippen.
   Meldet die Seite, dass der Ordner „daten“ lesbar ist, fehlt meist die `.htaccess`. Dann nicht weitermachen.
6. **Zwei Zugänge festlegen:** einen für die Leitung, einen für das Tablet. Verschiedene Passwörter, mindestens 12 Zeichen, am besten vom Passwort-Manager erzeugt.
7. **Wiederherstellungsschlüssel aufbewahren:** im Passwort-Manager und auf Papier. Ohne ihn sind die Daten verloren, auch für euch.
8. **App vorbereiten:** Adresse in `einrichtung.js` bei `speicher` und in `_headers` hinter `connect-src` eintragen, dann die App veröffentlichen.
9. **Tablet anmelden:** Team → Einstellungen → Sicherung → „Anmelden“, Benutzername und Passwort des Tablets eintippen. Das ist nur einmal nötig.

Passwörter, Einrichtungscode und Wiederherstellungsschlüssel gehören nie ins Projekt, in einen Chat oder eine Mail.

## Wenn etwas ist

| Was | Was tun |
|---|---|
| Tablet kaputt oder neu | Neues Gerät mit dem Tablet-Zugang anmelden, vorher am Computer „Als Datei speichern“ und am neuen Gerät wiederherstellen |
| Tablet gestohlen | „Gerät sperren“ und das Passwort des Tablets ändern |
| Passwort der Leitung vergessen | Lässt sich nur über den Webspace neu setzen, bitte Hilfe holen. Die Daten bleiben |
| Wiederherstellungsschlüssel weg | Neu einrichten, solange das Tablet noch läuft. Alte Stände sind nicht mehr lesbar |

## Was geschützt ist und was nicht

* Auf dem Webspace liegen nur verschlüsselte Daten. Lesbar sind dort Gerätename, Version, Anzahlen und Uhrzeiten.
* Passwörter werden nur als Prüfwert gespeichert. Nach 10 Fehlversuchen ist 15 Minuten Pause.
* Wer den Webspace übernimmt, kann die Seite verändern und beim nächsten Öffnen den Schlüssel abgreifen. Haltet das Hetzner-Passwort geheim, schaltet dort die Anmeldung in zwei Schritten ein und haltet eure Internetseite aktuell: Sie liegt auf demselben Webspace.
* Es bleiben die neuesten 20 Stände und je Tag einer für 90 Tage. Fotos werden noch nicht gelöscht.
* Mit dem Hoster einen Vertrag zur Auftragsverarbeitung (AVV) abschließen. Löschfristen legt ihr fest.

## Testen

`node werkzeuge/speicher/test.js` spielt alles mit echtem PHP durch: einrichten, anmelden, sichern, ansehen, wiederherstellen und Angriffe von außen.
