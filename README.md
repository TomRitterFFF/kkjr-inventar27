# Verleih Inventar

Inventar und Verleih für Jugendarbeit, Vereine und Ehrenamt: ein Tablet an der Wand, ein Barcode-Scanner, fertig.
Jugendliche leihen ohne Einweisung selbst aus und geben zurück. Das Team verwaltet alles hinter einer PIN.

* **Läuft ohne Internet.** Alle Daten liegen auf dem Tablet, nicht bei uns und nicht bei GitHub.
* **Eigene Installation.** Jede Einrichtung betreibt ihre eigene. Es gibt keinen gemeinsamen Server.
* **Eigenes Aussehen.** Name, Logo, Farben und Texte kommen aus einem auswählbaren Thema.
* **Auf Wunsch online gesichert:** verschlüsselt, bei eurem eigenen Cloudflare-Konto.

Was die App alles kann, steht in der [Anleitung](ANLEITUNG.md).

## Eigene Installation einrichten

1. Dieses Projekt auf GitHub kopieren („Fork“).
2. In der Kopie: *Settings → Pages → Source:* **GitHub Actions** wählen. Unter *Actions* die Abläufe einmal erlauben.
3. `einrichtung.js` anpassen (Thema, Adresse).
4. *Actions → Veröffentlichen → Run workflow*. GitHub testet die App und stellt sie nur online, wenn alles grün ist.
5. Die angezeigte Adresse am Tablet in Chrome öffnen und über das Menü **installieren**.
6. Oben rechts den Team-Bereich öffnen: Start-PIN `1234`, danach legt ihr eure eigene PIN fest.

> **Die Adresse danach nie mehr ändern.** Die Daten im Browser hängen an ihr. Am besten gleich eine eigene Adresse verwenden
> (*Settings → Pages → Custom domain*). Und regelmäßig sichern: *Einstellungen → Sicherung & Tagesstände*.

## Updates

Neue Fassung übernehmen (*Sync fork*), dann wieder *Actions → Veröffentlichen*. Das Tablet lädt sie im Hintergrund und
installiert sie nach „Jetzt aktualisieren“ oder nachts von selbst (*Einstellungen → Tablet → Version & Updates*).

## Eigenes Thema

In `themen.js` einen Abschnitt kopieren und anpassen. Was die Felder bedeuten, steht dort oben.

## Online-Sicherung (freiwillig)

Beide Wege nehmen nur verschlüsselte Daten an:

* auf eurem eigenen Webspace mit PHP: [Einrichten](werkzeuge/speicher/LIESMICH.md)
* bei Cloudflare: [Einrichten](werkzeuge/spiegel/LIESMICH.md)

## Android-App (freiwillig, für Fortgeschrittene)

Mail-Versand, Netzwerkdruck, Scanner-Anzeige und Fernverwaltung brauchen eine eigene Android-App. Der Java-Code liegt in
`werkzeuge/twa/eigener-code`. Er ist noch **nicht** fertig vorbereitet: Adresse, Paketname und Signatur müsst ihr selbst anpassen.
Alles andere läuft ohne sie.

## Mitmachen, Sicherheit, Lizenz

* [Mitmachen](CONTRIBUTING.md)
* [Sicherheitslücke melden](SECURITY.md)
* Lizenz: [EUPL 1.2](LICENSE). Ihr dürft die App nutzen, ändern und weitergeben; geänderte Fassungen stehen wieder unter dieser Lizenz.
  Bestandteile anderer: [DRITTE.md](DRITTE.md). Das KKJR-Logo ist nicht Teil der Lizenz.
