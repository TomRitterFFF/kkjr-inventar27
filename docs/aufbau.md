# Aufbau

```
kern/         Regeln und Prüffälle, die Server und Clients gemeinsam erfüllen, dazu die Verschlüsselung
server/       PHP und SQLite: Schnittstelle, Datenbank, Regeln, Anmeldung, Sicherung
abgleich/     Gespräch mit dem Server, Speicher auf dem Gerät
bausteine/    Knopf, Zeile, Fenster … und die Gestaltung. Zum Ansehen: #/baukasten
geraet/       Scanner, Etikettendrucker, Strichcode, Dauerlauf
probe/        Geräteprobe: Taugt das Tablet? Zum Ansehen: #/geraeteprobe
start/        Einstieg, Anmelden, Einrichten
kiosk/        Tablet          verwaltung/   Laptop und Smartphone
werkzeuge/    Starten, Packen, Hochladen, Lasttest, Geheimnis-Suche
test/         Abläufe im echten Browser gegen den echten Server
```

* **Der Server entscheidet.** Jede Buchung ist eine Transaktion mit `BEGIN IMMEDIATE`. Clients prüfen nur vorab, dieselben Fälle in `kern/prueffaelle/regeln.json` laufen gegen PHP und TypeScript.
* **Datenbank:** umgebaut wird nur ergänzend, als neuer Eintrag am Ende der Liste `UMBAUTEN`. Vorhandene Einträge nie ändern. So läuft auch die vorige Fassung mit der neuen Datenbank. Vor jedem Umbau und einmal am Tag entsteht eine geprüfte Kopie in `daten/`.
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
