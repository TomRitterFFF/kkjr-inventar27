# Regeln für die Arbeit an diesem Projekt

Inventar und Verleih für Jugendarbeit: Server (PHP, SQLite) und eine Web-App (TypeScript, Preact) für Tablet, Laptop und Smartphone.
[Aufbau und Befehle](docs/aufbau.md), [Schnittstelle](docs/schnittstelle.md), [Einrichten](docs/einrichten.md).

Oberfläche, Kommentare, Commit-Texte und Antworten sind **deutsch**, in Alltagssprache. Wer die App betreibt, entwickelt meist nicht selbst.

## Harte Regeln
* **Dieses Projekt ist öffentlich.** Nie hinein: Passwörter, Schlüssel, Codes, echte Sicherungen, Namen und Adressen von Menschen. Vor jedem Commit `npm run geheimnisse`. Passwörter trägt immer ein Mensch selbst ein.
* **Daten nie zerstören.** Datenbank-Umbauten nur ergänzend, `daten/` nie beim Veröffentlichen anfassen.
* **Namen und Freitexte** gehen nur verschlüsselt an den Server. Keine Namen in Benachrichtigungen, keine Empfänger-Adresse fest im Programm, nie Mails an Händler.
* **Übernahme:** `importieren/muster/` enthält nur Erfundenes und muss genau `muster-ergebnis.json` ergeben. Echte Sicherungen liest der Inhaber selbst am Gerät ein, nie hier.
* **Jede Änderung an Daten** trägt eine Auftragsnummer, Änderungen an Vorhandenem auch die Fassung. „Gespeichert“ erscheint erst nach der Antwort des Servers.
* **Neue Regel der Ausleihe:** erst den Prüffall in `kern/prueffaelle/regeln.json`, dann PHP und TypeScript.
* Den Namen der Einrichtung nie fest schreiben, sondern `THEMA` benutzen.
* Neue Bausteine anderer nur, wenn es sich wirklich lohnt, fest gepinnt und in `DRITTE.md` eingetragen. GitHub-Abläufe auf den Commit festlegen.

## Oberfläche
* Nur Bausteine aus `bausteine/`, Farben nur über die Variablen in `gestaltung.css`. Neues Muster zuerst im Baukasten zeigen.
* Kiosk: passt ohne Scrollen auf 1280×800, nur Listen scrollen. Tippflächen ab 44 px, Felder nie per Programm fokussieren. Fremde Namen sind nicht sichtbar.
* Kiosk sagt „du“, Verwaltung „ihr“. Am Kiosk: kaputt, Platz, Code, zurückgeben. In der Verwaltung: Schaden, Platz, Barcode, Rückgabe.
* Jeder Ablauf: Wählen, Angeben, Prüfen, Fertig. Haupt-Knopf unten rechts, „Zurück“ unten links. Der Knopf nennt die Tat, zwei Knöpfe heißen nie gleich.
* Rot nur für Löschen, Verwerfen, Ausmustern und Ersetzen.
* Meldungen sagen erst, was los ist, dann, was zu tun ist.

## Arbeiten
* Eigener Zweig, kleine Änderungen, alle Prüfungen grün. Neue Funktion heißt neuer Test. Keine Prüfung überspringen.
* Veröffentlichen nur nach ausdrücklichem Ja des Inhabers. Bis zur 1.0 läuft die App nur mit Übungsdaten (Angabe `BEREICH` beim Bauen, siehe `docs/einfuehrung.md`).
* Nichts behaupten, was nicht getestet wurde. Drucken, Scanner, Bluetooth und Tastatur zeigen sich erst am Gerät.
