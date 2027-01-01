# Licht am Regal

Ein Lichtband am Regal leuchtet genau dort auf, wo etwas liegt oder hingehört: beim Abholen, beim Wegbringen und im Katalog hinter „Wo ist das?“. Ohne eingetragenes Lichtgerät ändert sich an der App nichts.

## Das braucht ihr
* je Regal einen ESP32 mit der freien Software [WLED](https://kno.wled.ge) in einer aktuellen Fassung. Ein Gerät kann auch mehrere Regale versorgen, und an einem Regal dürfen mehrere Geräte hängen
* ein LED-Band, dessen Lampen sich einzeln steuern lassen (WS2812B oder ähnlich), mit passendem Netzteil
* dasselbe WLAN für Tablet und Lichtgeräte, 2,4 GHz. Im Gäste-WLAN sehen sich Geräte oft nicht
* auf dem Tablet Chrome ab Fassung 142

## So legt ihr das Band
An jeder Ebene gleich viele LEDs, am einfachsten in Schlangenlinie: Ebene 1 von links nach rechts, Ebene 2 zurück. Die Fächer einer Ebene sollten gleich breit sein, die App teilt die LEDs gleichmäßig auf. Bei 8 Fächern passen 40 LEDs je Ebene, also 5 je Fach. LEDs, die nur nach oben zur nächsten Ebene führen, tragt ihr als „LEDs zwischen den Ebenen“ ein.

## So richtet ihr es ein
1. Lichtgerät mit der WLED-App ins WLAN bringen und dort die Zahl der LEDs eintragen. Stellt in WLED auch die Strombegrenzung passend zum Netzteil ein.
2. Dem Gerät im Router eine feste Adresse geben.
3. In der Verwaltung *Lager und Plätze → Licht am Regal → Neues Lichtgerät*: Adresse eintippen, „Verbindung testen“. Fragt Chrome nach dem lokalen Netzwerk, erlaubt es.
4. Regal antippen, „Lichtband eintragen“. Mit „Anfang zeigen“ und „Ende zeigen“ seht ihr sofort, ob die Zahlen stimmen.
5. An jedem weiteren Tablet einmal dieselbe Seite öffnen und „Jetzt koppeln“ antippen. Am Kiosk selbst erscheint nie eine Nachfrage.

## Gut zu wissen
* Antwortet ein Lichtgerät nicht, laufen Ausleihe und Rückgabe ohne Licht weiter.
* Danach steht das Band wieder so wie vorher, auch wenn es sonst als Deko läuft. Fällt das Tablet mittendrin aus, schaltet WLED nach 2 Minuten selbst ab.
* Nutzen zwei Tablets dasselbe Band gleichzeitig, zeigt es den letzten Platz.
* Leuchtet das falsche Fach, stimmt meist „Links/Rechts“ oder „Hin und her“ nicht. Ist alles um ein paar LEDs verschoben, prüft „Erste LED“ und „LEDs zwischen den Ebenen“.

Geprüft ist das bisher mit einem nachgebauten WLED, noch nicht mit einem echten.
