# Aufbau

```
kern/         Regeln und Prüffälle, die Server und Clients gemeinsam erfüllen, dazu die Verschlüsselung
server/       PHP und SQLite: Schnittstelle, Datenbank, Regeln, Anmeldung, Sicherung
abgleich/     Gespräch mit dem Server, Speicher auf dem Gerät
bausteine/    Knopf, Zeile, Fenster … und die Gestaltung. Zum Ansehen: #/baukasten
geraet/       Scanner, Etikettendrucker, Strichcode, Dauerlauf
importieren/  Übernahme aus der bisherigen App: lesen, umwandeln, verschlüsseln. Mit erfundener Muster-Sicherung
probe/        Geräteprobe: Taugt das Tablet? Zum Ansehen: #/geraeteprobe
start/        Einstieg, Anmelden, Einrichten
kiosk/        Tablet          verwaltung/   Laptop und Smartphone
unterwegs/    Katalog und Reservieren für alle mit dem Link, ohne Anmeldung
werkzeuge/    Starten, Packen, Hochladen, Lasttest, Geheimnis-Suche
test/         Abläufe im echten Browser gegen den echten Server
```

* **Der Server entscheidet.** Jede Buchung ist eine Transaktion mit `BEGIN IMMEDIATE`. Clients prüfen nur vorab, dieselben Fälle in `kern/prueffaelle/regeln.json` laufen gegen PHP und TypeScript.
* **Datenbank:** umgebaut wird nur ergänzend, als neuer Eintrag am Ende der Liste `UMBAUTEN`. Vorhandene Einträge nie ändern. So läuft auch die vorige Fassung mit der neuen Datenbank. Vor jedem Umbau und einmal am Tag entsteht eine geprüfte Kopie in `daten/`.
* **Notbetrieb:** Das Tablet speichert jede Buchung erst fest bei sich (`abgleich/warteschlange.ts`), dann sendet es sie. Ohne Antwort wartet sie und wird der Reihe nach nachgetragen, auch nach einem Neustart. Bis dahin rechnet `abgleich/ueberlagern.ts` sie auf den letzten Stand. Was jemand mitgenommen hat, geht vor. `start/sw.js` startet die App ohne Internet. Verwalten, Vormerken und Wünschen brauchen den Server.
* **Verwaltung am Tablet:** Mit der PIN bekommt das Tablet eine Freigabe, die nur im Arbeitsspeicher liegt. Sie endet beim Schließen, nach gut fünf Minuten Stille am Gerät und spätestens zehn Minuten nach der letzten Anfrage. Bereiche der Leitung gibt es dort nicht.
* **Mehrere Geräte:** Jede Änderung nennt die `fassung`, auf der sie beruht. Ist sie veraltet, führt das Formular beides zusammen (`kern/zusammen.ts`, `useGemeinsam` in `verwaltung/gemeinsam.tsx`): Was nur einer geändert hat, gilt. Dieselbe Angabe wird gezeigt und gefragt, nie still überschrieben. Neue Formulare nutzen denselben Weg. Beim Zählen schickt jedes Gerät nur seine eigenen Zahlen. Geprüft in `test/imhaus.test.ts`.
* **Kamera am Handy:** Kann der Browser Strichcodes nicht selbst lesen (iPhone), liest `geraet/kamera-lesen.ts` sie aus dem Bild. Das Bild verlässt das Gerät nicht.
* **Kopien:** Der Server hält Tagesstände. Dazu holt sich das Tablet täglich alles samt Fotos (`abgleich/kopie.ts`), liest es zurück und ersetzt die alte Kopie erst danach. Als Datei gespeichert lässt sie sich auf jedem Server einlesen, mit dem Wiederherstellungsschlüssel auch auf einem neuen.
* **Schlüsselwechsel:** `abgleich/schluesselwechsel.ts` verschlüsselt alles neu, `Schluesselwechsel.php` tauscht es in einer Transaktion über alle drei Datenbanken. Kam währenddessen etwas dazu, holt das Gerät nur das nach. Neue Spalten oder Tabellen mit `geheim` gehören in `TEILE` dort und in `zuVon` (`importieren/sicherung.ts`).
* **Üben:** Mit `BEREICH=echt` gebaut, arbeitet die App mit echten Daten. Der Übungsmodus gilt nur in diesem Fenster und endet nach 15 Minuten Stille.
* **Licht am Regal:** `kern/regallicht.ts` rechnet aus, welche LEDs zu einem Platz gehören, `geraet/regallicht.ts` schaltet WLED direkt vom Tablet aus im WLAN und stellt danach den vorherigen Zustand wieder her. Der Server kennt nur die Zuordnung, siehe [regallicht.md](regallicht.md).
* **Etiketten:** `geraet/etiketten.ts` zeichnet Punkt für Punkt, was gedruckt wird. Die Vorschau ist genau dieses Bild. Codes bleiben, wie sie sind, auch die der bisherigen App.
* **Übernahme:** Das Gerät liest die Sicherung, verschlüsselt und sendet sie in Teilen. Der Server ersetzt alles in einer Transaktion und vergleicht dabei jeden Code, jeden Platz und jeden Bestand mit dem, was die bisherige App zu dieser Datei sagen würde. Passt etwas nicht, bleibt der alte Stand. Alle Nummern bleiben.
* **Offen oder geheim:** Lesbar für den Server sind bei der Übernahme nur die Felder in `OFFEN` (`importieren/umwandeln.ts`). Alles andere, auch Unbekanntes, wird verschlüsselt. Woran es gebunden ist, steht in `auftrag` oder `zu`, sonst ist es `box:<id>`, `gegenstand:<id>`, `position:<id>`, `bild:<name>`, `einstellung:<name>`.
* **Fassungen des Servers** liegen nebeneinander in `programm/<fassung>/`, `aktuell.txt` nennt die gültige. Alte Ordner dürfen gelöscht werden.
* **Angaben der Installation** (Adressen, Thema) kommen beim Bauen aus GitHub, nie aus dem Programm.

## Auf dem eigenen Rechner

Node.js ab 22 und PHP ab 8.1 mit SQLite:

```bash
npm ci
```

```bash
npm start
```

| Prüfung | Befehl |
|---|---|
| Typen | `npm run typen` |
| Regeln und Server | `npm test` |
| Abläufe und Gestaltung im Browser | `npm run test:ablauf` (Bilder dazu: Variable `BILDER=<Ordner>`) |
| Echter Apache, mit Lasttest (Linux) | `npm run test:apache -- --last 30` |
| Nachgebildetes Android-Tablet | läuft bei GitHub unter „Android-Tablet“, Bilder hängen am Lauf |
| Geheimnisse | `npm run geheimnisse` |
