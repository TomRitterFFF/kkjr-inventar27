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
werkzeuge/    Starten, Packen, Hochladen, Lasttest, Geheimnis-Suche
test/         Abläufe im echten Browser gegen den echten Server
```

* **Der Server entscheidet.** Jede Buchung ist eine Transaktion mit `BEGIN IMMEDIATE`. Clients prüfen nur vorab, dieselben Fälle in `kern/prueffaelle/regeln.json` laufen gegen PHP und TypeScript.
* **Datenbank:** umgebaut wird nur ergänzend, als neuer Eintrag am Ende der Liste `UMBAUTEN`. Vorhandene Einträge nie ändern. So läuft auch die vorige Fassung mit der neuen Datenbank. Vor jedem Umbau und einmal am Tag entsteht eine geprüfte Kopie in `daten/`.
* **Notbetrieb:** Das Tablet speichert jede Buchung erst fest bei sich (`abgleich/warteschlange.ts`), dann sendet es sie. Ohne Antwort wartet sie und wird der Reihe nach nachgetragen, auch nach einem Neustart. Bis dahin rechnet `abgleich/ueberlagern.ts` sie auf den letzten Stand. Was jemand mitgenommen hat, geht vor. `start/sw.js` startet die App ohne Internet. Verwalten, Vormerken und Wünschen brauchen den Server.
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
