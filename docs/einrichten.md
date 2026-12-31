# Einrichten

Ihr braucht ein GitHub-Konto und einen Webspace mit PHP ab 8.1 (mit SQLite und mbstring), zum Beispiel bei Hetzner. Passwörter tippt ihr immer selbst ein, sie gehören in keinen Chat und in keine Datei.

Die Beispiele benutzen `verleih.example.org` für die App und `verleih-server.example.org` für den Server. **Beide Adressen danach nicht mehr ändern.**

## 1. Zwei Adressen anlegen

| Adresse | Zeigt auf | Wo |
|---|---|---|
| `verleih.example.org` (App) | CNAME auf `<GitHub-Name>.github.io` | DNS eurer Domain |
| `verleih-server.example.org` (Server) | einen **neuen, leeren Ordner** auf dem Webspace, nicht den Ordner der Internetseite selbst. Er darf darin liegen | Verwaltung des Webspace (Subdomain) |

Für die Server-Adresse in der Verwaltung des Webspace auch das kostenlose Zertifikat (https) und eine PHP-Version ab 8.1 einschalten.

## 2. FTP-Zugang nur für diesen Ordner

In der Verwaltung des Webspace einen zusätzlichen FTP-Benutzer anlegen, dessen Startordner genau der neue Ordner ist. So kommt GitHub nie an die Internetseite.

## 3. GitHub Pages

Im Projekt: *Settings → Pages*
1. *Source:* **GitHub Actions**
2. *Custom domain:* `verleih.example.org`, danach *Enforce HTTPS* einschalten (geht manchmal erst nach einigen Minuten)

## 4. Angaben eintragen

*Settings → Secrets and variables → Actions*

| Reiter | Name | Inhalt |
|---|---|---|
| Variables | `APP_ADRESSE` | `https://verleih.example.org` |
| Variables | `SERVER_ADRESSE` | `https://verleih-server.example.org` |
| Variables | `THEMA` | `neutral` oder ein eigenes |
| Variables | `SCHLOSS` | erst nach Schritt 5, siehe „Von unterwegs reservieren“ |
| Variables | `BEREICH` | fehlt bis zur Einführung, danach `echt`, siehe [Einführung](einfuehrung.md) |
| Secrets | `FTP_SERVER` | Name des FTP-Servers, ohne `ftp://` |
| Secrets | `FTP_BENUTZER` | der Benutzer aus Schritt 2 |
| Secrets | `FTP_PASSWORT` | sein Passwort |

Adressen immer mit `https://` und ohne Schrägstrich am Ende.

Empfohlen: Unter *Settings → Rules* den Zweig `main` schützen und unter *Settings → Advanced Security* „Private vulnerability reporting“ einschalten.

## 5. Veröffentlichen und einrichten

1. *Actions → Veröffentlichen → Run workflow*. GitHub prüft alles, lädt dann den Server und zuletzt die App hoch. Ist etwas nicht in Ordnung, bleibt die bisherige Fassung.
2. Die App-Adresse am Laptop öffnen. Sie fragt nach dem **Einrichtungscode**. Er liegt auf dem Webspace in `daten/EINRICHTUNGSCODE.txt` (in der Dateiverwaltung des Webspace öffnen).
3. Zugang der Leitung anlegen und den **Wiederherstellungsschlüssel** auf Papier schreiben. Er wird nur einmal gezeigt.
4. Unter *Zugänge* je einen Zugang für Tablet und Team anlegen.

## Von unterwegs reservieren

Ansehen lässt sich der Katalog auch ohne diesen Schritt. Zum Reservieren braucht die App euren **öffentlichen Schlüssel**: Damit verschlüsseln fremde Handys die Namen, lesen könnt sie nur ihr. Er ist nicht geheim, steckt aber fest in der App, damit ihn auf dem Webspace niemand austauschen kann.

1. In der App als Leitung *Von unterwegs → Freigabe* öffnen und auf „Schlüssel kopieren“ tippen.
2. Bei GitHub unter *Variables* als `SCHLOSS` eintragen und einmal *Veröffentlichen* starten.
3. Unter *Gruppen-Codes* je Gruppe einen Code anlegen und den Link weitergeben. Nach einer Übernahme ist der Katalog geschlossen, bis ihn die Leitung freigibt.

Gruppen-Codes stehen nicht in den Kopien. Zieht ihr auf einen neuen Server um, legt ihr sie dort neu an, und auch `SCHLOSS` ändert sich.

## 6. Lasttest

Zeigt, ob der Webspace schnell genug ist. Er benutzt nur Übungsdaten, ersetzt diese aber.

1. In der App unter *Zugänge* einen Team-Zugang nur für den Lasttest anlegen, der **keine Namen lesen** darf.
2. Seinen Namen und sein Passwort bei GitHub als Secrets `LASTTEST_NAME` und `LASTTEST_PASSWORT` eintragen.
3. *Actions → Lasttest am echten Server → Run workflow*. Nach etwa zwei Minuten steht das Ergebnis auf der Seite des Laufs.

## Zurück zur vorigen Fassung

Jeder Lauf von „Veröffentlichen“ nennt in seinem Bericht eine Kennung. *Run workflow* mit der Kennung des älteren Laufs stellt ihn wieder her. Die Daten bleiben, wie sie sind.

## Wenn etwas nicht geht

| Meldung | Ursache |
|---|---|
| „Hier nicht erreichbar.“ | Die Server-Adresse im Browser ist eine andere als `SERVER_ADRESSE` |
| „Von dieser Seite aus nicht erlaubt.“ | `APP_ADRESSE` stimmt nicht genau, zum Beispiel mit Schrägstrich am Ende |
| „Der Server ist noch nicht fertig eingerichtet.“ | Falsche PHP-Version oder das Hochladen brach ab |
| „Dem Webspace fehlt die PHP-Erweiterung …“ | In der PHP-Einstellung des Webspace einschalten |
| „… ist von außen erreichbar!“ | Der Webspace beachtet `.htaccess` nicht. Den Server so nicht benutzen |
