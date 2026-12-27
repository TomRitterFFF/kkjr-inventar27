# Sicherheit

**Lücke gefunden?** Bitte nicht öffentlich melden, sondern hier unter *Security → Report a vulnerability*.

## Worauf die App baut

* Die Sicherheit hängt nie davon ab, dass der Code geheim ist. Im Projekt stehen keine Passwörter, Schlüssel oder echten Daten.
* Namen und Freitexte verschlüsselt das Gerät. Wer den Webspace übernimmt, sieht Gegenstände, Mengen und Zeiten, aber keine Namen.
* Passwörter verlassen das Gerät nie. Zu viele falsche Versuche bremst der Server.
* Am Tablet liegt die Verwaltung hinter einer PIN. Der Server prüft sie und sperrt nach fünf falschen Versuchen für 15 Minuten.
* Verlorene Geräte sperrt die Leitung unter *Geräte*. Danach auch das Passwort des Zugangs ändern.

## Was sie nicht kann

* Wer das GitHub-Konto der Installation übernimmt, kann allen Geräten ein verändertes Programm schicken. Deshalb: Anmeldung in zwei Schritten einschalten und den Zweig `main` schützen.
* Wer ein entsperrtes, angemeldetes Gerät in der Hand hat, sieht, was dieses Gerät sehen darf.
* Den Schlüssel für die Namen nach einem Diebstahl zu wechseln, ist noch nicht eingebaut. Das kommt vor der 1.0.
