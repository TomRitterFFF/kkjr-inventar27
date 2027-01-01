# Geräteprobe

Damit findet ihr heraus, ob euer Tablet taugt. Das Ausprobieren dauert etwa eine halbe Stunde, danach läuft das Tablet eine Woche durch.

## Das braucht ihr

* das Tablet mit Ladegerät, WLAN und Chrome
* den Scanner und drei Boxen, auf denen schon Etiketten kleben
* den Etikettendrucker Niimbot B1 mit einer Rolle 50 × 30 mm
* den Drucker, auf dem ihr sonst Listen druckt

**Löscht auf dem Tablet nichts.** Eine frühere App bleibt, wie sie ist, auch ihre Daten. Setzt das Tablet nicht zurück und löscht in Chrome keine Browserdaten.

## So geht es

1. Öffnet in Chrome die Adresse eurer App und meldet das Tablet an. Dann sieht die Leitung das Ergebnis auch am Laptop.
2. Tippt auf der Startseite auf „Geräteprobe“.
   Fragt Chrome nach Bluetooth, „Geräten in der Nähe“ oder der Kamera, erlaubt es. Steht im Fenster „Berechtigungen aktualisieren“, tippt darauf.
3. Geht die Liste von oben nach unten durch. Antwortet ehrlich: Ein „Nein“ hilft genauso weiter wie ein „Ja“.
   Öffnet ihr die App zum ersten Mal vom Startbildschirm, meldet Android den Vollbildmodus. Tippt dort auf „Ok“.
4. Tippt am Ende auf „Dauerlauf starten“. Lasst das Tablet eine Woche an, am Strom, mit der App vorn. Ihr dürft es dabei normal benutzen.
5. Fragt die App „Was ist passiert?“, war sie zwischendurch aus. Wählt aus, was stimmt.

## Ergebnis ablesen

Am Tablet steht es unter „Eine Woche Dauerlauf“. Die Leitung findet es in der Verwaltung unter „Geräte“: links das Tablet antippen, rechts stehen „Geräteprobe“, „Dauerlauf“ und „Ausgefallen“. Die Zahlen kommen alle fünf Minuten.

## Was das Ergebnis bedeutet

| Ergebnis | Folge |
|---|---|
| Alles klappt, eine Woche ohne Ausfall | Das Tablet bleibt, die App läuft in Chrome |
| Bildschirmtastatur geht nicht auf | Kein Hindernis, die App bekommt eine eigene |
| Nach dem Neustart muss jemand die App antippen, oder man kommt aus der App heraus | Den Verleih-Starter installieren, siehe unten |
| Drucken oder Etikettendrucker klappt nicht | Eine Android-Hülle wird nötig, oder gedruckt wird vom Laptop |
| Das Tablet geht immer wieder von selbst aus | Ein anderes Tablet nehmen, das kann keine App beheben |

## Verleih-Starter: Das Tablet wird zum Kiosk

Der Starter ist eine winzige Android-App. Er kennt keine Daten aus dem Verleih und hat keinen Zugriff auf das Internet. Er macht drei Dinge:

* Er öffnet den Verleih von selbst: nach dem Einschalten und wenn die App zugeht.
* Er zeigt ihn im Vollbild, ohne Adresszeile.
* Er hält das Tablet darin fest. Die Home-Taste, die Übersicht und das Wischen von oben führen nicht hinaus, und eine angefangene Ausleihe bleibt stehen.

### Einrichten

Ist das Tablet neu oder zurückgesetzt, öffnet Chrome zuerst einmal selbst und tippt die Begrüßung weg. Im Kiosk kann Chrome sie nicht zeigen.

1. Am Tablet in Chrome `starter.apk` an der Adresse der App öffnen, zum Beispiel `https://verleih.kkjr-tf.de/starter.apk`. Den Knopf dafür gibt es auch in der Geräteprobe unter „Neustart“.
2. Die Datei installieren. Android warnt vor einer unbekannten App und fragt, ob Chrome Apps installieren darf. Danach könnt ihr das wieder verbieten.
3. Android-Einstellungen, „Apps“, „Standard-Apps“, „Startbildschirm“: „Verleih-Starter“ wählen.
4. Auf Home drücken. Android fragt, ob es die App anpinnen soll: „Ok“.
5. Das Tablet neu starten und nachsehen.

Anmeldung und Daten bleiben erhalten, es ist derselbe Chrome.

### Hinaus kommt nur das Team

Auf der Startseite „Team“ antippen, dann „Kiosk verlassen“ und die PIN eingeben. Dort geht es zu den Android-Einstellungen. Der Kiosk bleibt aus, bis ihr auf „Zurück in den Kiosk“ tippt oder das Tablet neu startet.

### Zwei Stufen

| | Angepinnt | Fest gesperrt |
|---|---|---|
| Einrichten | nur am Tablet, wie oben | zusätzlich einmal am Computer |
| Nach dem Einschalten | jemand tippt einmal auf „Ok“ | ganz von selbst |
| Wer den Griff kennt (zwei Tasten lange halten oder von unten wischen und halten) | kommt ohne PIN hinaus | kommt nicht hinaus |

Fangt mit „Angepinnt“ an. In den Android-Einstellungen unter „Sicherheit“, „App-Pinning“ könnt ihr zusätzlich verlangen, dass nach dem Lösen die Bildschirmsperre kommt.

**Fest sperren:** Das Tablet mit USB-Debugging an einen Computer mit `adb` anschließen und einmal eingeben:

```
adb shell dpm set-device-owner de.verleih.starter/.Recht
```

Android erlaubt das nur, wenn auf dem Tablet kein Konto angemeldet ist, auch kein Google-Konto. **Liegen auf dem Tablet noch Daten einer früheren App, meldet dort kein Konto ab und setzt es nicht zurück**, bevor eine Sicherung davon woanders liegt und geprüft ist. Lasst USB-Debugging an: Geht der Verleih einmal gar nicht auf, kommt ihr so hinaus:

```
adb shell am start -n de.verleih.starter/.Ausgang
```

### Entfernen oder erneuern

Erst den Kiosk verlassen. Ist das Tablet fest gesperrt, dort auf „Starter entfernen vorbereiten“ tippen. Danach lässt er sich wie jede App entfernen. Einen neuen Starter braucht es nur, wenn sich an ihm selbst etwas geändert hat.

Google will im Lauf des Jahres 2027 auch hier verlangen, dass sich Entwickler von selbst installierten Apps ausweisen. Dann kann Android die Installation ablehnen. Ein schon installierter Starter und die App selbst sind davon voraussichtlich nicht betroffen, sicher ist das nicht. Ohne Starter tippt nach dem Einschalten jemand auf das Symbol.
