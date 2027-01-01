# Verleih Inventar

Inventar und Verleih für Jugendarbeit, Vereine und Ehrenamt. Jugendliche leihen an einem Tablet an der Wand selbst aus und geben zurück,
das Team verwaltet am Laptop oder Smartphone und kann dort über „Zur Ausleihe“ auch selbst ausleihen und zurückgeben, die Codes liest dabei die Kamera, alle sehen den Katalog.

> **In Entwicklung.** Gebaut sind das Fundament, die Übernahme der Daten aus der bisherigen App, die Bedienung am Tablet, die Verwaltung und das Reservieren von unterwegs. Jetzt folgt die Generalprobe. Zum echten Arbeiten taugt die App erst ab Version 1.0, bis dahin läuft sie nur mit Übungsdaten.
> Die bisherige App ohne Server bleibt [in der Vorgeschichte](../../tree/70171b14dd6bb7f00ca85c4857231042a5831a28) erhalten (Stand 2.13.29).

* **Ein Server, viele Geräte.** Tablets, Laptops und Smartphones sehen denselben Stand. Das letzte Stück bekommt genau ein Gerät.
* **Euer eigener Server.** Ein einfacher Webspace mit PHP genügt.
* **Namen bleiben geheim.** Eure Geräte verschlüsseln sie, der Server kann sie nicht lesen.
* **Eigenes Aussehen.** Name, Logo, Farben und Texte kommen aus einem Thema.

| Stufe | | Stand |
|---|---|---|
| 1 | Fundament: Server, Anmeldung, Prüfungen, Veröffentlichen, Baukasten | fertig, Lasttest am echten Webspace bestanden |
| 2 | [Geräteprobe](docs/geraeteprobe.md): Drucken, Scanner, Etikettendrucker, Kamera | Testseite gebaut, Probe am echten Tablet steht aus |
| 3 | Import der alten Daten | fertig |
| 4 | Tablet: Ausleihen, Zurückgeben, Katalog, Kalender, Notbetrieb | gebaut, Probe am echten Tablet steht aus |
| 5 | Verwaltung: Bestand, Etiketten, Inventur, Auswertung, Sicherung, auch am Tablet hinter einer PIN | gebaut, Probe mit echtem Etikettendrucker steht aus |
| 6 | Im Haus: Laptop, Smartphone und Tablet gleichzeitig, Scannen mit der Handykamera | gebaut, Probe mit echten Handys steht aus |
| 7 | Von unterwegs: Katalog für alle mit dem Link, reservieren mit Gruppen-Code | gebaut, Probe mit echten Handys steht aus |
| 8 | Generalprobe, danach 1.0 | |

## Weiterlesen

* [Einrichten](docs/einrichten.md): Schritt für Schritt, ohne Vorkenntnisse
* [Licht am Regal](docs/regallicht.md): Lichtbänder mit WLED, die das richtige Fach zeigen
* [Schnittstelle](docs/schnittstelle.md) und [Aufbau](docs/aufbau.md): für alle, die mitentwickeln
* [Mitmachen](CONTRIBUTING.md), [Sicherheit](SECURITY.md), [Bestandteile anderer](DRITTE.md)
* Lizenz: [EUPL 1.2](LICENSE). Das KKJR-Logo gehört nicht dazu.
