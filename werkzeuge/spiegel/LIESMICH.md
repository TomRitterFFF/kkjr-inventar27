# Eigene Online-Sicherung bei Cloudflare

Ein kleiner Dienst in eurem eigenen Cloudflare-Konto. Er nimmt **nur verschlüsselte** Sicherungen an, nur von Geräten, die ihr freigebt.

| Geheimnis | Wofür | Wo aufbewahren |
|---|---|---|
| **Zugangscode** | öffnet die Seite, auf der ihr Geräte freigebt | Passwort-Manager und Cloudflare (`SPIEGEL_CODE`) |
| **Wiederherstellungsschlüssel** | öffnet die Sicherungen; ohne ihn sind sie wertlos | Passwort-Manager und Papier |

Beide nie ins Projekt, in einen Chat oder eine Mail.

## Einrichten

Ihr braucht [Node.js](https://nodejs.org) und ein Cloudflare-Konto. Im Ordner `werkzeuge/spiegel`:

```bash
npx wrangler login
```
```bash
npx wrangler kv namespace create SPIEGEL
```

Die angezeigte `id` und die Adresse eurer App in `wrangler.jsonc` eintragen, dann:

```bash
npx wrangler deploy
```
```bash
npx wrangler secret put SPIEGEL_CODE
```

Als Zugangscode ein zufälliges Passwort mit mindestens 24 Zeichen nehmen. Zum Schluss die Adresse des Dienstes als `spiegel` und die
eurer App als `adresse` in `einrichtung.js` eintragen und die App neu veröffentlichen.

## Benutzen

1. Das Tablet meldet sich selbst: nur Name, Version und Anzahlen. Voraussetzung: Es hat schon Daten und nächtliche Updates sind eingeschaltet.
2. Adresse des Dienstes öffnen, Zugangscode eingeben, „Alle Daten schicken“. Beim ersten Mal den Wiederherstellungsschlüssel aufbewahren.
3. Danach sichert das Tablet nach jeder Änderung selbst. „Sicherung öffnen“ prüft und speichert sie als Datei.

## Grenzen

Die neuesten 20 Stände und je Tag einer für 90 Tage bleiben. Fotos werden noch nicht gelöscht. Für Namen und Unterschriften seid ihr
als Betreiber verantwortlich (Datenschutz, Löschfristen).
