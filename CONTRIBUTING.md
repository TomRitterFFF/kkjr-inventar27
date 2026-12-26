# Mitmachen

Fehler und Ideen gern als *Issue*, Änderungen als *Pull Request*. Oberfläche, Kommentare und Texte sind deutsch.

```bash
node werkzeuge/testserver.js 3000
```

Dann <http://localhost:3000> öffnen (Start-PIN `1234`). Vor jedem Pull Request muss der Selbsttest grün sein. Er braucht einmalig
Playwright (`npm install --no-save playwright`, dann `npx playwright install chromium`):

```bash
node werkzeuge/selbsttest-linux.js
```

Unter Windows geht auch ein Doppelklick auf `Selbsttest.cmd`.

## Regeln

* **Updates dürfen nie Daten zerstören.** Datenbank-Umbauten nur ergänzend, neue Felder beim Lesen mit Standardwert.
* **Keine Geheimnisse und keine echten Daten**, auch nicht in Tests oder Bildern.
* Alles passt ohne Scrollen auf 1280 × 800. Alltagssprache, keine Fachbegriffe.
* Fremde Namen sind am Kiosk nicht sichtbar.
* Texte der Einrichtung kommen aus `THEMA` (siehe `themen.js`), nie fest ins Programm.
* Neue Funktion = neuer Prüfschritt in `werkzeuge/selbsttest.js` und `werkzeuge/selbsttest.ps1`.
* Neue ausgelieferte Datei in `sw.js` (`DATEIEN`) und `werkzeuge/testserver.js` (`erlaubt`) eintragen.
