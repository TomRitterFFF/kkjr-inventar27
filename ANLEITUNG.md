# Anleitung

Für Einrichtung und Updates siehe [README.md](README.md).

## Erste Schritte

1. Zahnrad oben rechts → **Start-PIN `1234`**. Danach verlangt die App sofort eine **eigene PIN** (zweimal eintippen).
2. Unter *Einstellungen* den **Leihvertrag** anpassen (Ablage-Fach, Bedingungen).
3. Unter *Mittelgeber* die Fördermittelgeber anlegen (z. B. „Landkreis Musterland“, Jahr 2025).
4. Boxen und Gegenstände anlegen (siehe „Neu anlegen mit dem Assistenten“). Am schnellsten geht es, wenn du in der
   Verwaltung einen **unbekannten Barcode scannst**: Die App fragt, ob daraus eine neue Box oder ein neuer Gegenstand
   werden soll, und startet den Assistenten mit diesem Barcode.
   Zum Ausprobieren gibt es den Knopf **„Beispieldaten laden“** (Barcodes `BOX-0001` … `BOX-0004`, `ART-0001` … `ART-0007`).

## Aussehen (Themen)

Name, Logo, Farben und Texte stecken in **Themen** (`themen.js`). Unter *Einstellungen → Tablet → Aussehen* wählt ihr aus, zum Beispiel
„Neutral“ oder „KKJR“. Die Auswahl gilt sofort und steckt auch in der Sicherung. Ohne Auswahl gilt das Thema aus `einrichtung.js`.
Eigene Eingaben bei Leihvertrag und Etiketten gehen immer vor.

## Bedienung

Die App ist für **Bedienung ohne Einweisung** gebaut (Kiosk / „walk-up and use“):

* **Startseite mit genau zwei Wegen:** große Kacheln **„Etwas ausleihen“** und **„Etwas zurückgeben“**. Darunter
  nur ein kleiner Link „Was ist gerade frei? · Etwas vormerken“ (Kalender). Rechts oben: **?** (Kurzanleitung) und
  **Team** (Verwaltung mit PIN – Einstellungen, Verlauf, Filter usw. sind nur dort).
* **Gleich scannen geht auch:** Wird auf der Startseite gescannt, erkennt die App selbst, was gemeint ist – eine
  ausgeliehene Box führt zur Rückgabe, eine freie zur Ausleihe. Ist ein Gegenstand teils verliehen, teils da, fragt sie kurz nach.
* **Kopfzeile mit fester Struktur:** links Logo und Navigation, in der Mitte die Schritte des Vorgangs (bzw. der Titel),
  rechts Scanner, Uhr, Hilfe und Team. Pro Bildschirm nur das Nötige.
* **Notausgang:** Oben links neben dem Logo steht in jedem Vorgang **„✕ Abbrechen“** (mit Rückfrage, wenn schon
  etwas ausgewählt ist). Nach dem Abschluss sowie in Katalog und Kalender heißt der Knopf „Startseite“.
* **Inaktivität:** Passiert in einem laufenden Vorgang **5 Minuten** nichts, erscheint **„Bist du noch da?“** mit
  25-Sekunden-Countdown und den Knöpfen „Ja, ich brauche noch Zeit“ / „Nein, zur Startseite“. Ohne Antwort geht es
  zur Startseite zurück. Die Minuten sind unter *Team → Einstellungen → Tablet* einstellbar.
  Nach einer abgeschlossenen Rückgabe bzw. Ausleihe ohne Leihvertrag geht es nach 10 Sekunden von selbst zur Startseite.
* **Fehler mit Lösung:** Unbekannte Codes öffnen eine Hilfe mit „Nochmal scannen“, „Code eingeben“ und „Box aus Liste“.
  Ein falsch eingestelltes Scanner-Tastaturlayout (z. B. „ß“ statt „-“, Y/Z vertauscht) wird automatisch korrigiert.
  Alle Meldungen sagen, was als Nächstes zu tun ist. Sie bleiben 8 Sekunden stehen und lassen sich antippen.
* **Touch:** Alle Bedienelemente im öffentlichen Bereich sind mindestens 48 px groß, die Hauptknöpfe 56–72 px.
  Begriffe sind Alltagssprache („Gegenstand“, „Abbrechen“). Vorgangsnummern stehen nur im Team-Bereich.

### Ausleihen

**Datenschutz am Tablet:** Bei „Wer leiht aus?“ erscheinen frühere Namen erst nach den ersten **zwei Buchstaben** und nur,
wenn ein Wort (Vorname, Nachname, Gruppe) genau so anfängt – höchstens 8. Wer vor dem Tablet steht, sieht also nicht die Liste aller Ausleiher.

**Beleg zum Abfotografieren:** Am Ende jeder Ausleihe (auch nach dem Unterschreiben bzw. „Vertrag liegt im Fach“) steht rechts
eine Karte mit dem **Rückgabetag** groß und einem **QR-Code**: Mit der Handy-Kamera gescannt, bietet das Handy „Zum Kalender
hinzufügen“ an (ganztägiger Termin „Verleih: Ausgeliehenes zurückgeben“ mit der Liste der Sachen – ohne Namen). Ohne Rückgabetag
steht dort „bitte bald“ und der Tipp, den Bildschirm zu fotografieren. Der Bildschirm bleibt 45 Sekunden stehen (sonst 10).

Vier Schritte, oben immer die Schrittanzeige:

1. **Gegenstände:** Das ist **ein einziger Bildschirm, der sich beim Auswählen nicht verändert**, aufgebaut wie Schritt 1 der Rückgabe.
   * **Links:** Suchfeld und ein **Umschalter zwischen drei Kategorien**:
     * **„Ganze Boxen“** (Standard): Kacheln für die Boxen mit Foto, Platz, Inhalt und Hinweisen wie „ausgeliehen“
       oder „unvollständig“.
     * **„Einzelne Gegenstände“:** jeder Gegenstand als Kachel, auch die aus Boxen, mit Box und verfügbarer Anzahl.
       Antippen = +1.
     * **„Packlisten“:** gespeicherte Zusammenstellungen für Projekte, Gruppen oder wiederkehrende Anlässe,
       z. B. „Zeltlager Pfadfinder“. Ein Tipp wählt alles auf einmal aus (siehe *Packlisten* unten).
   * Rechts unter der Auswahl: **„Als Packliste speichern“** merkt sich die aktuelle Auswahl als Vorlage.

     Die Zahl am Umschalter zeigt, wie viele Kacheln es dort gibt. Bei einer Suche siehst du so sofort,
     ob die andere Kategorie Treffer hat.
   * **Auswählen:** Box antippen oder scannen. Die **ganze Box** kommt mit allem, was da ist, in die Auswahl, die Kachel wird grün.
     Nochmal antippen wählt sie ab. Gegenstände mit Aufkleber scannen = +1.
   * **Rechts:** **„Deine Auswahl“** zeigt jede Box mit ihren Gegenständen. Mit **−** weniger mitnehmen.
     **„Einzeln“** setzt alles auf 0, dann mit **+** wählen. **„Ganze Box“** nimmt wieder alles, **✕** wählt die Box ab.
     Vormerkungen stehen direkt am Gegenstand. Fehlt in einer ganzen Box schon etwas, steht es dort und kommt in den Leihvertrag.
   * Eine Box gilt als **ganze Box**, solange alles Verfügbare in voller Menge gewählt ist. Mehrere ganze Boxen in einer Ausleihe sind möglich.
2. **Wer leiht aus?** Nur Name und Gruppe/Verein und freiwillig **„Bis wann?“**.
   * **Rechts** steht immer die Liste **„Schon mal ausgeliehen?“** mit den früheren Entleiher*innen, aufgeteilt in **Name** und
     **Gruppe / Verein**. Antippen übernimmt den Namen, ganz ohne Tastatur. Beim Tippen filtert sich die Liste mit, der
     Suchtext ist markiert.
   * Jede Zeile zeigt, **wann zuletzt** und wie oft ausgeliehen wurde. Steht noch etwas aus, erscheint „hat gerade etwas“.
   * Ist die Bildschirmtastatur offen, blendet die App Schrittleiste und Hinweise aus. So bleiben Namensfeld und Liste
     sichtbar.
   * Gleiche Namen in anderer Groß-/Kleinschreibung werden zusammengefasst.
   * Das Datum wählst du über Schnellknöpfe (*Morgen / In 3 Tagen / In 1 Woche / In 2 Wochen / Anderes Datum*).
   * Eine Bemerkung gibt es nur auf Wunsch („+ Bemerkung hinzufügen“).
3. **Einpacken (abhaken & prüfen):**
   * **Rechts** steht die Liste **„Einpacken & abhaken“** mit Fortschrittsbalken. Ganze Boxen sind ein Eintrag, alles andere einzeln.
     Die Liste ist **nach Platz sortiert** (Regal für Regal, Ebene für Ebene), so bleibt der Weg kurz.
   * **Abhaken:** Eintrag antippen (nochmal = Haken weg) oder den Aufkleber **scannen**.
     * Box-Barcode → ganze Box abgehakt.
     * Gegenstand → abgehakt. Bei **mehreren Stück** wird jedes einzeln gescannt: Die Zeile zeigt „1 von 2 gescannt“, erst
       der letzte Scan hakt ab. Verbrauchsmaterial (eine Packung) braucht nur einen Scan. Antippen hakt alle Stück auf einmal ab.
     * Teil einer ganzen Box → Hinweis, die Box zu scannen.
     * Nicht ausgewählt → Hinweis „Auswahl ändern“.
   * **Links** zeigt der Wegweiser **„Als Nächstes holen“** immer den **obersten noch offenen Eintrag** mit seinem Ort,
     z. B. „Liegt in der Box ‚Bastelbox‘ · die Box steht: Regal A · Ebene 2“, und der Regal-Grafik.
     Ein gescanntes Regal-Etikett bestätigt, ob man am richtigen Platz ist.
   * Darunter stehen Name, Datum und Hinweise zu Vormerkungen bzw. fehlenden Teilen, mit „Ändern“-Knöpfen.
   * **„Ausleihe abschließen“:** Ist noch etwas nicht abgehakt, fragt die App einmal nach („Hast du trotzdem alles dabei?“).
   * Ist der Gegenstand **für diese Person vorgemerkt**, erscheint „Das bin ich – Vormerkung abholen“.
   * Kollidiert der Zeitraum mit einer **Vormerkung von jemand anderem**, erscheint eine deutliche Warnung.
4. **Leihvertrag:** Das Druckfenster öffnet sich. Vertrag unterschreiben, in das **Fach** legen und
   **„Erledigt – Vertrag liegt im Fach“** antippen (ohne Vertrag heißt der Schritt „Fertig“).

**Gegenstände ohne Box** (z. B. Pavillon) findest du über den eigenen Barcode, über das Suchfeld oder über die Kachel
**„Einzelne Gegenstände“**.

### Zurückgeben

Ein geführter Ablauf in drei Schritten, ebenfalls mit Schrittanzeige:

1. **Finden:** Das ist **ein einziger Bildschirm, der sich beim Auswählen nicht verändert**.
   * **Links:** die **offenen Ausleihen** als große Kacheln (Person, Gegenstände, „zurück bis“/„überfällig“), darüber ein
     **Suchfeld** für Name, Gruppe oder Gegenstand.
   * **Auswählen:** Kachel antippen oder Box bzw. Gegenstand scannen. Die Kachel wird grün und bekommt den Hinweis „gewählt“.
     Nochmal antippen wählt sie wieder ab.
   * **Rechts:** **„Deine Rückgabe“** listet alles Gewählte mit Mengen. Mit **−** verringern, wenn nicht alles zurückkommt.
     Mit **✕** eine Ausleihe abwählen. Dann geht es weiter mit **„Weiter: Prüfen & einräumen“**.
     „Zurück zu Schritt 1“ kehrt mit der bisherigen Auswahl hierher zurück.
   * Gehört ein Scan zu **mehreren Ausleihen** (z. B. ein Teil der Box ist bei der Kita, eins bei den Pfadfindern),
     fragt die App **„Wessen Rückgabe ist das?“**, statt alles zu vermischen.
   * Kommt per Scan eine Ausleihe einer **anderen Person** dazu, fragt die App vorher nach.
   * Ist nichts ausgeliehen, steht dort „Gerade ist nichts ausgeliehen“. Zum Auswählen werden nie Dinge angeboten,
     die gar nicht ausgeliehen sind.
2. **Prüfen & einräumen, Station für Station:** Jede Box und jeder einzelne Gegenstand erscheint **einzeln**
   mit einem Wegweiser rechts: **„Hierhin gehört die Box“** bzw. **„Hierhin gehört es“**:
   * mit festem Platz: der Platz als Text, z. B. **„Regal A · Ebene 1“**. Darunter steht ein **Regal-Bild**:
     * oben eine kleine Raumansicht aller Regale, das richtige orange markiert
     * darunter die Vorderansicht dieses Regals mit Pfosten, Böden und Füßen
     * im richtigen Fach steht die Box (bzw. der Gegenstand), die sanft hineingleitet, daneben „◀ Hierhin“

     So bleibt der Wegweiser bei beliebig vielen Regalen übersichtlich. Beim Einpacken („Als Nächstes holen“) zeigt dasselbe Bild
     in Grün **„Hier liegt es →“**, und die Kiste rutscht ein Stück aus dem Fach heraus.
   * ohne festen Platz: „Kein fester Platz hinterlegt“. Darunter steht das Regal-Bild zum Antippen, die App merkt sich dann den Platz.
   * Teile einer Box, die gerade woanders verliehen ist: **„Hierhin damit“** mit der Ablage für Rückläufer

   Links stehen, was gerade dran ist, die Anleitung (z. B. „Diese Gegenstände gehören in die **Box ‚Technik & Musik‘**“) und der Inhalt.

   Pro Station: **„Alles da & zurückgelegt“** oder **„Etwas fehlt oder ist kaputt“**. Im zweiten Fall lässt sich die
   zurückgebrachte Anzahl verringern und der Schaden beschreiben. Erst danach kommt die nächste Station.

   **Einräumen per Scan oder per Touch:**
   * **Scannen:** Erst Box bzw. Gegenstand scannen. Die passende Station öffnet sich, und ein grüner Hinweis sagt
     „Jetzt das Etikett am Fach scannen“. Dann das Etikett des Fachs scannen, in das du es stellst.
   * **Touch:** Station unten antippen, dann im Regal-Bild das Fach antippen. Ein anderes Regal oder „Andere Orte“
     wählst du oben in der Raumansicht.
   * **Richtiges Fach** → Station erledigt, weiter zur nächsten.
   * **Anderes Fach** → Rückfrage: *„Ich stelle es nach … (richtiger Platz)“* oder *„Hier lassen – neuer Platz“*.
     Dann wird der neue Platz gespeichert.
   * **Noch kein fester Platz** → Rückfrage *„Platz merken?“*.
   * Gegenstände ohne Regal-Einrichtung und Teile einer gerade verliehenen Box werden wie bisher direkt mit dem Scan bestätigt.

   Die Stationen stehen rechts unten als kompakte Chips (✓ = erledigt). „Schritt 1“ daneben führt zur Auswahl zurück.
3. **Abschluss:** Übersicht aller Stationen. Fehlendes bleibt auf den Namen ausgeliehen.
   Freiwillig kann man dem Team etwas mitteilen. Dafür gibt es vier Kacheln: *Verbrauchsmaterial auffüllen*,
   *Neues Teil gewünscht*, *Reinigung nötig* und *Etwas anderes*. Erst bei „Etwas anderes“ erscheint ein Textfeld.
   Rechts stehen die Zahlen (zurückgelegt, aufgebraucht, noch nicht zurück, kaputt gemeldet), der Name (freiwillig) und
   direkt **„Rückgabe abschließen“**. Einen extra Haken „alles zurückgeräumt“ gibt es nicht, denn jede Station wurde schon
   einzeln als zurückgelegt bestätigt.
   **Passiert 15 Sekunden lang nichts**, wird die Rückgabe automatisch gespeichert, weil die Sachen ja schon zurückgelegt
   sind. Danach geht die App zur Startseite. Ab Sekunde 10 zeigt sie einen Countdown mit „Warte, ich bin noch da“.

Schäden und Fehlteile landen gesammelt als Meldung in der Verwaltung (z. B. „Spielekiste Outdoor: kaputt: … – fehlt: 1× Fußball“).

### Graffiti-Dosen am Kiosk: eine Farbe = eine Kachel

Dosen gehören zur **Farbe**, nicht zu einer Box. Deshalb gilt am Kiosk (Katalog, Ausleihen, Vormerken):

* **Gleiche Farbe in mehreren Boxen** erscheint als **eine** Kachel mit allen Dosen („4 Stück“). Die Karte nennt alle Boxen.
  Beim Antippen oder Scannen nimmt die App eine Dose dieser Farbe, von der noch eine frei ist, egal aus welcher Box.
* **Code nicht eingetragen?** Steht die Farbe im Lager, nur ohne genau diesen Code (z. B. zweite Dose derselben Farbe,
  Loop oder I LOVE GRAFFITI), erkennt die App die Dose über die Farbtabelle an ihrer Farbe.
* **Aufgebraucht** (Bestand 0) heißt „gerade leer“, nicht „verliehen“. Beim Ausleihen werden leere Farben nicht angeboten.
* **Suche** kennt die deutschen Farbwörter: „gelb“, „rot“, „weiss“ … (die Herstellernamen sind oft englisch).
* **Ganze Dosenbox** steht in „Deine Auswahl“ als eine Zeile („46 Graffiti-Dosen“). Weniger mitnehmen: „Einzeln“ tippen.
* **Große Mengen** (z. B. 60 Caps): Die Zahl zwischen **−** und **+** antippen und die Anzahl eintippen.
* Scannt man auf der Startseite eine Box, aus der noch etwas unterwegs ist, geht es zu „Zurückgeben“
  (sind Teile da und Teile unterwegs, fragt die App).

### Graffiti-Dosen zurückgeben: nur die leeren scannen

Bei vielen Dosen (z. B. 120 Dosen in mehreren Boxen) zählt niemand jede einzelne. Deshalb gilt:

* **Schritt 1** zeigt alle Dosen einer Ausleihe als **eine Zeile** („146 Graffiti-Dosen“), nicht jede Farbe einzeln.
* **Schritt 2** beginnt mit der Station **„Leere Dosen“**: Jede **leere** Dose einmal scannen. **Alle anderen gelten als
  zurückgebracht**, volle Dosen werden nicht gescannt. Ist ein Code nicht lesbar, hilft **„Kein Code lesbar? Farbe wählen“**
  (nur Farben aus dieser Ausleihe). **„Doch nicht leer“** nimmt eine Dose wieder heraus.
* **Die Box ist egal:** Dosen gehören zur **Farbe**, nicht zu einer Box. Volle Dosen kommen in irgendeine Dosenbox.
  Gibt es dieselbe Farbe in zwei Boxen, zählt die App beide zusammen.
  Liegt eine leere Dose laut App in einer Box, die gar nicht ausgeliehen war, zählt sie trotzdem: Der Bestand dieser Farbe
  sinkt, in der Historie steht „Leere Dose bei einer Rückgabe“. Kennt die App die Farbe gar nicht, soll die Dose zur Seite,
  das Team trägt sie nach.
* Die Box-Stationen danach zeigen die Dosen nur noch als eine Zeile, dort wird nichts mehr gezählt.
  Anderes Verbrauchsmaterial (Kreide, Klebestifte) zählt man weiter mit **+** und **−**.

### Unvollständige Boxen (Beispiel „Funkgeräte“)

Fehlt etwas in einer Box, zeigt die App das an jeder Stelle **mit Grund**:

| Situation | Was angezeigt wird |
|---|---|
| Ein Teil ist gerade bei jemand anderem | „1× Funkgerät – gerade ausgeliehen, zurück ca. 13.10.“ |
| Ein Teil kam bei einer Rückgabe nicht mit | „1× Ladestation – fehlte bei der Rückgabe am 10.10.“ |
| Ein Teil ist als defekt markiert | „2× Headset – defekt, wird nicht mit ausgegeben“ |
| Die ganze Box ist unterwegs | „Diese Box ist gerade komplett ausgeliehen – zurück ca. …“ |

* **Beim Ausleihen:** oranger Hinweis „Diese Box ist nicht vollständig“ oben in der Box, Grund an jedem Gegenstand und
  noch einmal vor dem Bestätigen.
* **Im Leihvertrag:** eigener Abschnitt „Nicht mit ausgegeben“. Die Person muss diese Teile nicht zurückgeben.
* **Bei der Rückgabe der Box:** „Darf in der Box fehlen – nicht suchen: …“. Man sucht also nicht nach Teilen, die gar nicht mitgegeben wurden.
* **Ein Einzelteil kommt zurück, aber seine Box ist gerade ausgeliehen:** Die App sagt „Bitte leg die Gegenstände in:
  Kiste ‚Rückläufer‘ neben dem Tablet“. Die Ablage ist unter *Einstellungen → Leihvertrag* änderbar. Ist die Box wieder da,
  heißt es „gehört in die Box … (Regal …)“.
* **Ein Box-Scan bei der Rückgabe** findet nur die Ausleihe der ganzen Box. Einzelne Teile derselben Box bei anderen
  Personen bleiben unberührt.
* **In der Verwaltung** tragen unvollständige Boxen eine Markierung („unvollständig (3 fehlen)“). In der geöffneten Box steht, was fehlt.

## Lagerplätze: Regale, Ebenen, weitere Orte

Voreingestellt sind **Regal A** und **Regal B** mit je **5 Ebenen** (Ebene 1 = ganz unten). Unter
*Lager & Plätze → Einrichten* lassen sich Regale umbenennen, hinzufügen und in der Ebenenzahl ändern, die Zählweise
umstellen (Ebene 1 oben/unten) und **weitere Orte** anlegen (z. B. Garage, Keller, Büro). Regale oder Orte, auf denen
noch etwas steht, lassen sich erst nach dem Umräumen entfernen.

**Aussehen der Regale:** Alle Regal-Grafiken zeigen **Lastenregale** – perforierte Stützen mit Fußplatten, Traversen mit
Fachboden und das Ebenen-Etikett vorn am Träger (wie die echten `PLATZ-`-Etiketten). Im Fach steht eine graue **Eurobox**
(mit Griffloch und Etikett), ein Gegenstand ohne Box erscheint als Karton. In der Raumleiste ist jedes Regal ein kleines
Lastenregal mit seiner echten Ebenenzahl, die Ziel-Ebene ist darin markiert. Die Listenansicht in der Verwaltung und in der
Platzauswahl bleibt bewusst schlicht (Ebenen als Zeilen) und deutet das Regal nur mit farbigen Stützen und Traversen an. Unter *Lager & Plätze → Einrichten → Aussehen
der Regale* lässt sich die Farbe an die echten Regale anpassen: **Blau / Orange** (Standard), **Grau / Orange** oder **Verzinkt**.

* **Platz festlegen:** Im Assistenten bzw. Formular einer Box (oder eines Gegenstands ohne Box) die Ebene oder den Ort
  antippen. Jedes Regal ist eine Karte mit den Ebenen von oben nach unten. Jede Ebene zeigt ihre **Belegung**
  („frei“, „2 Boxen“), die gewählte ist **blau mit Häkchen**. Unter „Andere Orte“ lässt sich mit **„+ Neuer Ort“**
  direkt ein Ort anlegen und gleich auswählen. „Kein fester Platz“ ist ebenfalls dort. Optional kommt ein *Zusatz*
  dazu, z. B. „links“ oder „hinter der Tür“.
* **Schneller per Scan:** Unter *Lager & Plätze → Einrichten* gibt es **„Etiketten für Regalplätze“**. Jede Ebene und jeder Ort
  bekommt ein Etikett mit Barcode (`PLATZ-A3` = Regal A, Ebene 3). Die Etiketten ans Regal kleben. Dann in der
  Verwaltung das **Ebenen-Etikett scannen** und anschließend die **Boxen scannen**, die dort stehen. Fertig, sie haben ihren Platz.
* **Lager & Plätze hat drei Unterseiten** (Umschalter oben rechts): **Übersicht · Umräumen · Einrichten**. Alle drei
  passen auf den Bildschirm – es muss **nie gescrollt** werden.
* **Übersicht:** die Regale nebeneinander, rechts „Andere Orte“ und „Ohne festen Platz“. Volle Ebenen bekommen mehr Höhe,
  leere weniger. Passt nicht alles hinein, steht dort **„+N weitere“** – antippen zeigt alles, was in diesem Fach steht.
  **Bei mehr als drei Regalen** werden immer drei gut lesbar gezeigt. Darüber steht eine **Regal-Leiste** mit allen Regalen
  (A, B, C, …) und wie viel jeweils darin steht. Antippen holt ein Regal in die Ansicht, mit den Pfeilen blättert man
  weiter. Das gilt genauso beim Umräumen: Erst die Box wählen, dann in der Leiste das Zielregal antippen.
* **Einrichten:** Jedes Regal ist eine **Karte** mit kleinem Bild, festem Kürzel (steht auf den Etiketten), Name und
  **Ebenen per −/+**, ohne Tastatur. „Regal hinzufügen“ nimmt automatisch das nächste freie Kürzel. Die Karte zeigt, wie
  viel darin steht. Regale mit Inhalt lassen sich nicht entfernen, der Mülleimer ist dann ausgegraut.
  Kisten antippen öffnet sie. Der Regal-Kopf zeigt, wie viel insgesamt darin steht.
* **Umräumen (eigene Seite):** Oben eine Fokus-Leiste mit den zwei Schritten **1. Was?** → **2. Wohin?**
  * **Was:** Box oder Gegenstand antippen, scannen oder suchen. Die Suche findet auch Dinge in Boxen (z. B. die Fußbälle in
    der Spielekiste) – beim Umräumen fragt die App, ob sie aus der Box genommen werden sollen.
  * **Wohin:** bei der Ebene bzw. dem Ort auf **„hierhin“** tippen oder das Regal-Etikett scannen. Wo das Gewählte schon
    steht, steht „steht hier“. „Ohne festen Platz“ nimmt den Platz weg.
  * **„Rückgängig“** nimmt das letzte Umräumen zurück (auch „wieder in die Box“).
* **Einrichten:** Regale (Kürzel, Name, Ebenen), Zählweise, weitere Orte, Aussehen der Regale und
  **„Etiketten für Regalplätze“** – zweispaltig auf einer Seite.
* **Bei der Rückgabe** zeigt jede Station die Regal-Grafik mit der **orange markierten Ziel-Ebene („Hierhin“)**.
  Die übrigen Regale treten blass zurück. Wer nach dem Abstellen
  das Etikett der Ebene scannt, bestätigt den Platz. Ein falsches Fach meldet die App sofort
  („Falscher Platz: Das ist Regal B · Ebene 3 … gehört nach Regal A · Ebene 3“).
* Gegenstände **in** einer Box haben **nie einen eigenen Platz**. Sie stehen immer dort, wo die Box steht. Das
  Bearbeiten-Formular blendet die Platzfelder aus, sobald eine Box gewählt ist („Steht dort, wo die Box steht: …“).
  Beim Einräumen in eine Box wird ein vorheriger eigener Platz entfernt. Ältere Daten werden beim Start bereinigt,
  ein alter Freitext landet dabei in den Anmerkungen.
* Alte Freitext-Angaben wie „Lager Regal A1“ oder „Regal B 4“ werden beim Start automatisch dem passenden Platz
  zugeordnet. Andere Freitexte bleiben als Zusatz sichtbar.

### Kurze Aufgaben

Wunsch, Vormerken, „Hier stimmt was nicht“ und die Mail-Fenster enden alle gleich: Haken, ein klarer Satz und „Fertig“. Das Fenster schließt sich nach 6 Sekunden von selbst, man bleibt im Katalog oder Kalender.

### Katalog

Auf der Startseite gibt es neben „Was ist gerade frei? · Etwas vormerken“ den Knopf **„Katalog“**. Damit kann sich
jede und jeder einen Überblick über alle Gegenstände verschaffen:

* Kacheln mit Foto, Name, wo der Gegenstand liegt (Box bzw. „einzeln“) und **wie viele gerade frei sind**. Dazu gibt es
  Kennzeichen für Verbrauchsmaterial und für vorhandene Anleitungen.
* **Suche** und die Filter *Alle · Gerade frei · Verbrauchsmaterial · Bücher · Graffiti · Filme* (die letzten drei nur, wenn es
  Bücher, Spraydosen bzw. Filme gibt – siehe [Bücher, Spraydosen & Filme](#bücher-spraydosen--filme)).
* **Antippen** öffnet eine Karte mit großem Foto, Bestand, Platz, anstehenden Vormerkungen (nur Datum, keine Namen)
  und Anleitungen. Von dort geht es direkt zu **„Ausleihen“** (der Gegenstand liegt dann schon in der Auswahl) oder
  **„Wann ist es frei?“** (Kalender, nach dem Gegenstand gefiltert).
* Einen Gegenstand **scannen** öffnet im Katalog direkt seine Karte. Eine Box scannen zeigt ihren Inhalt.
* Interne Angaben wie Notizen und Mittelgeber erscheinen im Katalog nicht.

### Kalender & Vormerkungen

* Der **Kalender** (Link „Was ist gerade frei?“ unten auf der Startseite) ist ein **Belegungsplan**: Je Gegenstand,
  gruppiert nach Box, und je Tag (14 Tage, blätterbar) zeigt eine Zahl, wie viele Stück **noch frei** sind.
  Farben: blau = ausgeliehen, gestreift = ausgeliehen ohne bekanntes Rückgabedatum, lila = vorgemerkt, rot = überfällig.
  Leere Felder heißen: alles da.
* **Es werden keine Namen angezeigt.** Ein Tipp auf ein Feld zeigt nur Zahlen, geplante Rückgaben und Vormerkzeiträume.
* Filter: Box, Suche und „Nur, was unterwegs oder vorgemerkt ist“.
* **„Etwas vormerken“** (oder „Ab diesem Tag vormerken“ aus einem Feld): Name, Zeitraum, dann ganze Boxen oder
  einzelne Gegenstände wählen. Zu jedem Gegenstand steht, wie viele Stück **im Zeitraum frei** sind. Reicht es nicht,
  fragt die App nach, ob trotzdem vorgemerkt werden soll.
* Vormerkungen mit Namen sieht und löscht die Verwaltung (Tab *Ausgeliehen* → „Anstehende Vormerkungen“).

Jeder Scan gibt Rückmeldung mit Ton, grünem oder rotem Bildschirmrand und einer Meldung.
Ein Scan im Kalender startet direkt eine Ausleihe.

**Kleine Animationen zeigen, was zu tun ist:** ein Scanner, der einen Barcode scannt (Startseiten, Barcode-Schritt im
Assistenten), ein Gegenstand, der in die Box fällt, und eine Box, die ins Regalfach gleitet (Rückgabe-Stationen), sowie
Unterschreiben und „ins Fach legen“ beim Leihvertrag. Ist am Tablet „Bewegung reduzieren“ eingestellt,
erscheinen sie als ruhige Bilder.

### Verwaltung

Zahnrad „Team“ + PIN. Die Verwaltung sperrt sich nach 5 Minuten Inaktivität. „Sperren & schließen“ steht unten
in der Seitenleiste.

**Aufbau – auf jeder Seite gleich:**

* **Seitenleiste links** mit allen Seiten in Gruppen – passt auf dem Tablet ohne Scrollen. Unten fest: **Einstellungen** und
  **Sperren & schließen**. Hinweise an den Einträgen:
  * Zahlen bei *Ausgeliehen*, *Vormerkungen*, *Schäden & Wünsche* (rot = offene Meldungen),
  * orange bei *Lager & Plätze*: so viele Boxen/Gegenstände haben noch keinen festen Platz,
  * „läuft“ bei *Inventur*, wenn eine begonnen ist,
  * bei *Einstellungen*: „Update“ (neue Version bereit) bzw. „!“ (Sicherung ist älter als 7 Tage oder fehlt).
  Langes Drücken bzw. Darüberfahren zeigt, wofür eine Seite da ist. Im Hochformat wird die Leiste waagerecht;
  Einstellungen und Sperren stehen dann als Symbole rechts.
* **Scanner-Leiste oben:** Sie sagt immer, was ein Scan gerade bewirkt:
  * normal: die gescannte Box, den Gegenstand oder die Packliste öffnen
  * im Modus „Platz zuweisen …“ oder „Einräumen in …“: grün, mit Knopf **Beenden**
  * im Reiter Inventur: zählen
* **Seitenkopf:** Titel, ein Satz Erklärung und rechts **eine** Hauptaktion (z. B. „+ Neue Box“).
* **Werkzeugleiste:** Suchfeld und **Filter-Chips** mit Anzahl (z. B. *Alle 4 · Unvollständig 1 · Ohne Platz 0*).
* **Liste links, Details rechts:** Antippen einer Zeile zeigt rechts alles zu diesem Eintrag.
  * Oben im Detail stehen die Aktionen mit Text (*Bearbeiten · Etikett drucken · …*).
  * Darunter liegen **Reiter** (z. B. *Steckbrief · Inhalt · Anleitungen · Prüfungen · Schäden · Verlauf*), damit nichts
    gescrollt werden muss. Reiter ohne Einträge zeigen keine Zahl. Die Mülltonne ganz rechts öffnet **Löschen**.
  * Jede Verwaltungsseite passt auf dem Tablet (1280×800) auf einen Bildschirm. Nur lange Listen scrollen in ihrem
    eigenen Kasten.
  * Verweise führen direkt weiter, z. B. von der Box zum Gegenstand oder vom Gegenstand zur Ausleihe.
* **Neu anlegen** läuft immer über den Schritt-für-Schritt-**Assistenten**: Box, Gegenstand, Packliste, Mittelgeber.
  **Bearbeiten** nutzt immer das gleiche Formular.
* **Farben** haben überall dieselbe Bedeutung:

  | Farbe | Bedeutung |
  |---|---|
  | grün | in Ordnung |
  | blau | Info, unterwegs |
  | orange | Achtung |
  | rot | Problem |
  | grau | inaktiv |
  | lila | Vormerkung, Packliste |

* **Begriffe** wie am Tablet: *Box* und *Gegenstand*. In gedruckten Inventarlisten heißt es weiterhin *Eurobox*.

**Die Seiten:**

| Gruppe | Seite | Inhalt |
|---|---|---|
| | **Start** | Liste **„Zu erledigen“**, z. B. Standard-PIN, Sicherung fällig, überfällige Ausleihen, offene Meldungen, defekte Gegenstände, unvollständige Boxen, Dinge ohne Platz, laufende Inventur. Jeweils mit Direktknopf. Dazu Kennzahlen und „Neu anlegen“. |
| Bestand | **Boxen** | Filter: unvollständig, ausgeliehen, ohne Platz. Im Detail stehen Inhalt, „Neuer Gegenstand in dieser Box“, „Vorhandene einräumen …“, „Per Scan einräumen“ und „Inhalt prüfen“ (Inventur). |
| | **Gegenstände** | Filter: in Boxen, ohne Box, verliehen, defekt, ohne Mittelgeber, ausgemustert. Im Detail lässt sich die Box per Auswahlfeld wechseln. Es zeigt, wo der Gegenstand gerade ausgeliehen ist, und bietet **Ausmustern** statt Löschen. |
| | **Packlisten** | Inhalt, Verfügbarkeit, Karte drucken |
| | **Anleitungen** | Anleitungen & Hinweise (Text und/oder Fotos), Boxen und Gegenständen zuordnen, auf A4 drucken |
| | **Lager & Plätze** | Übersicht (Regale, Orte, ohne Platz – ohne Scrollen), Umräumen (eigene Seite mit Rückgängig), Einrichten (Regale, Orte, Aussehen, Etiketten für Regalplätze) |
| Verleih | **Ausgeliehen** | Filter: überfällig, teilweise zurück. Rückgabe erfassen, Vertrag nachdrucken |
| | **Vormerkungen** | anstehende Reservierungen, löschbar |
| | **Schäden & Wünsche** | Meldungen aus Rückgaben abhaken |
| | **Verlauf** | alle Vorgänge durchsuchen, Filter Ausleihen und Rückgaben |
| Prüfen & Berichte | **Inventur**, **Statistik** | siehe unten |
| | **Listen & Export** | Inventarlisten je Mittelgeber und gesamt, Tabellen für Excel, Inventurberichte, Statistikbericht, Sicherung |
| Werkzeuge | **Etiketten** | auswählen und drucken (siehe unten) |
| | **Mittelgeber** | Angaben, geförderter Bestand mit Wert, Zweckbindung (orange bei weniger als 6 Monaten) |
| | **Einstellungen** | Unterseiten *Tablet · Leihvertrag · E-Mail · PIN · Sicherung & Tagesstände*. Unter *Tablet* außerdem **Testdaten** (siehe unten) und das Tastatur-Protokoll |

**Testdaten zum Ausprobieren** (*Einstellungen → Testen → Testdaten → Laden*):
* Die App legt zuerst automatisch eine Sicherung an.
* Danach fügt sie neben den echten Daten Test-Boxen und Test-Gegenstände hinzu, alle mit **„TEST ·“** im Namen. Dazu
  kommen eine offene und eine überfällige Ausleihe, eine Rückgabe mit Schadensmeldung, eine Vormerkung und eine Packliste.
  Die Ausleihen laufen auf „Testperson …“.
* Für Testvorgänge werden keine E-Mails verschickt. In Statistik, Berichten und Tagesbericht erscheinen sie aber.
* **„Entfernen“** löscht genau diese Testeinträge wieder. Echte Daten bleiben unverändert.

## Packlisten (Vorlagen für Projekte, Gruppen und Anlässe)

Eine **Packliste** merkt sich eine Zusammenstellung, die immer wieder gebraucht wird. Beispiele sind „Sommerfest“
(Spielekiste, Musikbox, Pavillon, 2 Bierzeltgarnituren), „Zeltlager Pfadfinder“ oder „Kita-Sportfest“.
Früher hießen sie *Pakete*. Vorhandene Pakete sind automatisch Packlisten.

* **Am Tablet speichern (ohne PIN):** Bei der Ausleihe zusammenstellen, was gebraucht wird. Dann rechts
  **„Als Packliste speichern“** tippen, einen Namen und freiwillig „Wofür oder für wen?“ eingeben und speichern.
  * Ganze Boxen werden als Box gespeichert, alles andere als Gegenstand mit Anzahl.
  * Gibt es den Namen schon, fragt die App, ob die Packliste mit der neuen Auswahl **überschrieben** werden soll.
  * Ist eine Packliste gewählt und wird geändert, ist ihr Name beim Speichern schon vorbelegt. So lässt sie sich leicht aktualisieren.
* **In der Verwaltung:** *Verwaltung → Packlisten → Neue Packliste*. Der Barcode `PAKET-0001` wird automatisch vorgeschlagen.
  Den Inhalt wählst du aus den Listen, oder du scannst Boxen und Gegenstände einfach bei offenem Formular.
  Hier werden Packlisten auch bearbeitet und gelöscht.
* **Packlisten-Karte:** Über das Drucker-Symbol druckst du ein Etikett mit dem Barcode. Es kommt z. B. laminiert an die Pinnwand.
* **Ausleihen:** Am Tablet unter „Etwas ausleihen“ die Kategorie **„Packlisten“** wählen und die Kachel antippen.
  Oder die Packlisten-Karte scannen. Nochmal antippen wählt die Packliste wieder ab.
  * Jede Kachel zeigt, ob gerade **„alles da“** (grün), **„nicht alles da“** (orange) oder **„gerade nichts da“** (grau,
    abgeblendet) ist. Was fehlt, ist auf der Kachel durchgestrichen.
  * Danach ist alles auf einmal ausgewählt. Ist etwas gerade verliehen, sagt die App, was fehlt, und nimmt den Rest.
  * Rechts lässt sich die Auswahl wie gewohnt anpassen.
  * Der Leihvertrag nennt die Packliste und alle ganzen Boxen.
* **Zurückgeben:** Die Packlisten-Karte scannen lädt die ganze Ausleihe. Danach geht es wie gewohnt Station für Station weiter.
* Eine Ausleihe kann **mehrere ganze Boxen** enthalten, auch ohne Packliste.

## Fotos

In *Bearbeiten* einer Box oder eines Artikels gibt es **„Foto aufnehmen“**. Die App öffnet dafür ihre **eigene Kamera-Ansicht**
mit Live-Bild und **„Auslösen“**.
Nötig ist nur die **Kamera-Berechtigung**, in Android unter *Einstellungen → Apps → Chrome → Berechtigungen → Kamera*.
Wird sie verweigert, kommt ein Hinweis. Gibt es keine Kamera (z. B. am PC), öffnet sich wie bisher die Dateiauswahl.
Dasselbe gilt für „Seite hinzufügen“ bei den Anleitungen.
Das Bild wird auf 800 Pixel verkleinert (meist 50–150 KB) und erscheint:

* bei der Ausleihe **groß links in der Kachel** (Ganze Boxen und Einzelne Gegenstände; die Lupe vergrößert es, die
  Kachel antippen wählt aus) und klein in „Deine Auswahl“,
* bei der Rückgabe in jeder Station, z. B. um zu sehen, wie die Box vollständig aussieht.

Antippen vergrößert das Foto. Fotos sind Teil der **Sicherung (JSON)**, aber nicht der internen Tagesstände.

## Anleitungen & Hinweise

Verwaltung → **Anleitungen** (oder im Detail einer Box / eines Gegenstands → *Anleitungen & Hinweise* → „Neue Anleitung“).
Das Anlegen läuft in drei Schritten: **1 Worum geht es?** (Name, wofür, wie anfangen: selbst schreiben, mit Gemini oder mit einer Vorlage) · **2 Inhalt** · **3 Aussehen** und Speichern.
Weniger Gebrauchtes liegt hinter „Mehr …“. Vorhandene Anleitungen öffnen direkt beim Inhalt und lassen sich jederzeit speichern.

Eine Anleitung hat:

* einen **Titel** (z. B. „Pavillon aufbauen“),
* die **Zuordnung** zu einer oder mehreren Boxen bzw. Gegenständen: suchen oder einfach den Barcode scannen,
* einen **Text** (freiwillig), rechts als **Bausteine** (Schritt, Achtung, Tipp, Überschrift, Liste, Abhaken, Absatz,
  Linie – Enter legt den nächsten an) oder **Als Text**. Zeichen am Zeilenanfang: `1.` = nummerierter Schritt,
  `-` = Aufzählung, `!` = gelber Achtung-Kasten, `Tipp:` = Tipp-Kasten, `[ ]` = Kästchen zum Abhaken,
  `#` = Zwischenüberschrift, `---` = Trennlinie, `**fett**`.
* **Verkabelung** (Baustein, z. B. für Ton- und Lichttechnik): je Zeile eine Verbindung
  `Gerät (Anschluss) -> Gerät (Anschluss): Kabel`, Ketten wie `Lichtpult -> Scheinwerfer 1 -> Scheinwerfer 2: DMX` gehen auch.
  Daraus zeichnet die App einen Plan: Geräte als Kästen von links nach rechts, Kabel als Pfeile mit eigener Farbe und
  Strichart (Strom, XLR, Klinke, Cinch, Speakon, DMX, Netzwerk, USB, HDMI, Funk – auch schwarz-weiß unterscheidbar),
  Steckdosen unten, Legende darunter. Im Text steht der Plan zwischen `[Verkabelung]` und `[/Verkabelung]`;
  Gemini liefert ihn mit dem Auftrag gleich mit (auch ` ```verkabelung `-Blöcke und lose „A -> B: XLR“-Zeilen werden erkannt).
* **Aussehen** (Schritt 3): das Druckblatt wie auf Papier, abgestimmt auf die Sachen eurer Einrichtung.
  **Thema** (Zelt & Aufbau, Ton, Licht & Technik, Küche & Feuer, Spiel & Sport, Basteln & Graffiti, Werkzeug & Geräte, Erste Hilfe & Sicherheit) setzt Farbe und passende
  **Hinweise** (z. B. Zu zweit, Nicht bei Wind, Strom, Feuer, Atemschutz; keine amtlichen Sicherheitszeichen). Passt ein Thema zu Name oder Zuordnung, wird es bei neuen Anleitungen gleich gesetzt.
  **Personen, Dauer, Alter** erscheinen als Steckbrief oben, auch am Bildschirm. **Layout:** Liste, Bildkarten (Schritte mit Fotos nebeneinander) oder Kompakt (zwei Spalten, z. B. für den Box-Deckel).
  Unter „Mehr Einstellungen“: Hinweise einzeln, Farbe (Türkis/Rot/Lila/Schwarz), Schrift Normal oder Groß, auf Wunsch der Strichcode der Box (scannen öffnet sie) und ein Foto der Box im Kopf. Gedruckt wird nach DIN 5008:
  Ränder links 25 mm, sonst 20 mm, Fließtext 12 pt, einzeilig, „Seite x von y“ unten rechts.
* **Gemini** (Schritt 1 oder unter „Mehr …“): „Auftrag kopieren“ (mit Titel, zugeordneten Boxen samt Inhalt und dem passenden Format),
  in Gemini einfügen – gern mit Foto der Papier-Anleitung –, die Antwort zurück ins Feld und „Übernehmen“. Markdown,
  „Schritt 1:“, „⚠️ Wichtig:“ usw. werden zu Bausteinen, Floskeln wie „Hier ist deine Anleitung:“ fallen weg.
  **Vom PC aus:** `Text zum Tablet.html` öffnen, Text einfügen → „QR-Code erzeugen“ → im offenen Anleitungs-Editor am
  Tablet scannen. Der Text liegt dafür einen Tag bei dpaste.com (zufällige Adresse, keine persönlichen Daten hineinschreiben).
* **Foto am Schritt** (freiwillig): Jeder Schritt kann ein Foto bekommen – Kamera-Knopf im Schritt, am PC Dateiauswahl, Bild auf den Schritt ziehen oder einfügen.
  Es erscheint direkt beim Schritt, am Bildschirm und im Druck. Kopien einer Anleitung teilen sich ihre Fotos.
* **Fotos der Papier-Anleitung** (freiwillig): Jede Seite abfotografieren oder Bilder auswählen. Die Reihenfolge lässt sich ändern.
  Gespeichert wird in höherer Auflösung (1800 px), damit der Text gedruckt lesbar bleibt.

**Am besten am PC schreiben.** Über die [Fernverwaltung](#fernverwaltung-laptop) ist der Editor am Laptop derselbe, nur mit echter Tastatur: Enter legt den nächsten Schritt an,
eingefügter Text (z. B. eine Gemini-Antwort direkt in einen Schritt) wird sofort in Bausteine aufgeteilt, Fotos lassen sich hineinziehen, Strg+S speichert.
Am Laptop sperrt die Verwaltung nicht, solange der Editor offen ist. Die Fernverwaltung braucht die Android-App ab 1.5.0 auf dem Tablet.

**Schneller anfangen:** Eine neue Anleitung bietet Vorlagen an (Aufbauen & Abbauen, Technik anschließen, Sicherheit, Kochen & Feuer, Spielregeln, Checkliste); sie setzen auch das Thema. **Kopieren** im Detail startet mit einer vorhandenen Anleitung.
**Ohne Anleitung** oben in der Liste zeigt Boxen und einzelne Gegenstände ohne Anleitung; was keine braucht, lässt sich abhaken.

**Entwurf:** Der Editor merkt sich laufend den Stand. Sperrt die Verwaltung oder schließt das Fenster, steht oben in der Liste „Nicht gespeicherter Entwurf“. Lädt die App zwischendurch neu, bleibt der Text erhalten, neue Fotos nicht.

**Drucken** (A4, Netzwerkdrucker): Kopf mit Logo, Titel, Zuordnung und Strichcode, dann der Text, dann jedes Foto auf
einer eigenen Seite. In der Android-App öffnet „Drucken“ den Android-Druckdialog (ab App 1.3.0; `window.print()` geht dort nicht).
Im Detail einer Box druckt **„Alle drucken“** auch die Anleitungen der Gegenstände darin.

Beim **Ausleihen** steht im Schritt *Einpacken* unten die passende Anleitung mit **Ansehen oder drucken**.
**Schritt für Schritt** zeigt jede Anleitung mit mehreren Schritten am Tablet groß, eine Seite je Schritt; Punkte zum Abhaken lassen sich antippen.
Bei der **Rückgabe** erscheinen die Punkte zum Abhaken der Anleitungen als „Kurz prüfen“ (höchstens 6, nichts ist Pflicht).
**Hier stimmt was nicht** schickt eine Rückmeldung ohne Namen: Sie steht unter *Schäden & Wünsche → Wünsche aus dem Katalog* und im Tagesbericht, unter „Mehr“ öffnet sich die Anleitung.

Anleitungen sind Teil der Sicherung (Fotos inklusive). Wird eine Box oder ein Gegenstand gelöscht, bleibt die Anleitung erhalten
und verliert nur die Zuordnung. PDF-Dateien werden nicht unterstützt – bitte die Seiten als Fotos bzw. Bilder hinzufügen.
So bleiben die Tagesstände klein.

## Prüf- und Ablauftermine

Im Detail jeder Box und jedes Gegenstands gibt es **„Prüfungen & Ablauf“** → „Termin hinzufügen“: Was (z. B. Elektroprüfung
DGUV V3, Verbandsmaterial, Feuerlöscher), Art (Prüfung/Wartung oder Ablaufdatum), fällig am, „wiederholen alle … Monate“ und
**„Bei Überfälligkeit sperren“**.

* In den 30 Tagen vor dem Termin erscheint er in der Verwaltung unter *Start → Zu erledigen* (orange), danach rot.
  „Ansehen“ zeigt alle Termine, fällige zuerst.
* **Sperre:** Ist ein sperrender Termin überfällig, kann das Ding am Tablet nicht ausgeliehen werden („gesperrt – Prüfung
  fällig“). Liegt der Termin an einer Box, gilt er für alles darin. In *Gegenstände* zeigt der Filter „Gesperrt“ alle betroffenen.
* **„Erledigt“ bzw. „Erneuert“:** Mit Intervall wird der nächste Termin automatisch gesetzt (oder selbst gewählt), dazu eine
  Bemerkung (z. B. „Prüfplakette 2026“). Der Eintrag landet in der Historie, die Sperre ist sofort aufgehoben.

## Schäden & Reparaturen (Historie)

Jede Box und jeder Gegenstand hat im Detail den Abschnitt **„Schäden & Reparaturen“** – neueste Einträge zuerst:

* **Schäden und fehlende Teile aus Rückgaben** – mit Datum, wer es zurückgegeben hat, und ob die Meldung erledigt ist.
  Seit dieser Version wird bei der Rückgabe je Box bzw. Gegenstand festgehalten, was kaputt war und was fehlte; ältere
  Meldungen werden über den Namen zugeordnet. In *Schäden & Wünsche* steht bei jeder Meldung, welche Dinge betroffen sind.
* **Reparaturen:** Beim Abhaken eines Schadens („Erledigt“) fragt die App „Was wurde gemacht?“ – das steht dann bei allen
  betroffenen Dingen. Statuswechsel (z. B. defekt → verfügbar = „Repariert“), erledigte Prüfungen und Auffüllungen werden
  automatisch eingetragen.
* **Eigener Eintrag:** „Eintrag (Reparatur, Schaden, Notiz)“.

## Verbrauchsmaterial & Einkaufsliste

Beim Bearbeiten eines Gegenstands: **„Verbrauchsmaterial? Ja“** und ein **Mindestbestand** (z. B. Kreide, Klebestifte).

* **Kennzeichen:** Verbrauchsartikel tragen überall das türkise Badge **„Verbrauch“** (Ausleihe, Rückgabe, Verwaltung).
* **Rückgabe:** In Schritt 1 (*Finden*) wird Verbrauchsmaterial nicht gezählt – es kommt automatisch mit seiner Box mit
  (ohne Box: mit der Ausleihe). Erst in Schritt 2 stellt man ein, wie viel **übrig** ist – Verbrauchtes muss nicht zurück und gilt
  nicht als „fehlt“. Der Bestand sinkt automatisch. Auch **„0 übrig“** (alles aufgebraucht) ist eine normale Rückgabe:
  Die Ausleihe wird abgeschlossen, im Verlauf steht z. B. „3× Kreide aufgebraucht“.
  Nicht zurückgebrachtes Verbrauchsmaterial gilt automatisch als **aufgebraucht** (nicht mehr offen, Bestand sinkt), wenn
  es bei der Rückgabe dabei war (z. B. 5 von 8 Klebestiften), seine Box zurückkommt oder von der Ausleihe sonst nichts
  mehr offen ist. Fehlen andere Gegenstände, bleiben nur diese offen.
  Ältere Ausleihen bereinigt die App beim Start und nachdem ein Gegenstand zum Verbrauchsmaterial gemacht wurde
  (Vermerk im Verlauf: „Verbrauchsmaterial automatisch als aufgebraucht verbucht“).
* **Einkaufsliste:** Liegt der Bestand unter dem Mindestbestand, erscheint unter *Start → Zu erledigen* „… nachkaufen“.
  Die Einkaufsliste lässt sich drucken; nach dem Einkauf die Anzahl eintragen und **„Aufgefüllt“** tippen (auch direkt im
  Gegenstand). In *Gegenstände* zeigt der Filter „Verbrauch“ alles Verbrauchsmaterial.

**Mindestbestand prüfen** (Inventur oder Einkaufsliste): Die App rechnet aus den letzten 6 Monaten, wie viel gebraucht wurde –
Aufgebrauchtes bei Rückgaben und Schwund beim „Verbrauch zählen“ – und schlägt für die gewählte Reichweite (2 Wochen bis 3 Monate)
einen Mindestbestand vor. Vorschläge gibt es ab 2 Verbrauchs-Ereignissen je Gegenstand. Geändert wird nur, was du übernimmst
(mit Eintrag in der Historie).

**Dosen nachbestellen** (Einkaufsliste): Dosen unter dem Mindestbestand nach Marke und Linie, mit Farbcode, Artikelnummer bzw. Strichcode
und Menge – zum Drucken oder als Tabelle (CSV) für den Händler. Artikelnummern gibt es für Montana; bei anderen Marken steht dort der Strichcode, falls bekannt.

## Bücher, Spraydosen & Filme

Bücher, Graffiti-Dosen und Filme (DVD, Blu-ray …) sind normale Gegenstände mit ein paar Zusatzangaben. Die App erkennt sie am **Strichcode**, der
schon auf dem Buch bzw. der Dose ist – ein eigener Aufkleber ist nicht nötig (der Strichcode ist dann der Barcode des Gegenstands).

**Neu anlegen:** In der Verwaltung einfach scannen. Bei einer ISBN erscheint „Buch erkannt“, bei einer Montana-, Loop- oder
Molotow-Dose „Spraydose erkannt“ – „Buch anlegen“ bzw. „Dose anlegen“ startet den Assistenten schon ausgefüllt.
Im Assistenten kann man oben auch selbst *Gegenstand · Buch · Spraydose* wählen und dort scannen oder eintippen.

* **Bücher:** Titel, Untertitel, Autor, Verlag, Jahr, Seiten und Sprache kommen aus dem Internet
  (Deutsche Nationalbibliothek, Open Library, Google Books – übertragen wird nur die ISBN), dazu – wenn vorhanden –
  **Cover** (wird das Foto des Gegenstands) und **Klappentext**. Cover und Klappentext sind nur für den internen Gebrauch.
  Ohne Internet oder ohne Treffer: Titel einfach selbst eintragen.
* **Spraydosen:** Die Farbtabelle (`farbtabellen.js`) kennt **Montana** (GOLD, BLACK, BLUE, Effektlacke … – rund 580 Farben,
  fast alle mit Strichcode), **Loop** (LOOP 400 ml, Hydro, Maxi 600 ml, Fluo, Heavy Metal … – rund 310 Farben) und **Molotow**
  (Premium 400 ml mit 232 Farben, davon 193 mit Strichcode; Premium Transparent; I LOVE GRAFFITI Subway Series mit 24 Farben).
  Erkannt werden Marke, Linie, Farbcode, Farbname und Farbe. Montana-Dosen stehen mit ihrem Strichcode in der Tabelle;
  Loop-Strichcodes enthalten die LP-Nummer (`802102500` + Nummer = 400 ml, `802102508…` = Maxi 600 ml).
  Molotow-Daten stammen von Händlerseiten (molotow.com sperrt automatische Abrufe). Für I LOVE GRAFFITI gibt es keine
  veröffentlichten Strichcodes je Farbe: Die App erkennt am Code nur die Marke. Schon erfasste Dosen ohne Farbwert ergänzt das Werkzeug „Erkennen“, sobald die Farbtabelle den Wert kennt.
  Ist eine Dose von Montana/Loop/Molotow, aber die Farbe unbekannt (z. B. Montana BLUE, Loop Hydro, I LOVE GRAFFITI), erkennt die App die Marke –
  die Farbe tippt man einmal in der Farbliste an (Suche nach Code/Name, Linie, Farbfamilie). Ab dann findet der Scan die Dose.
  Andere Marken: „Andere“ – Marke, Code, Name und Farbe selbst eintragen.
  Dosen werden automatisch **Verbrauchsmaterial** (Mindestbestand 1 – leere Dosen landen auf der Einkaufsliste).
* **Filme:** Einen kostenlosen Dienst „Strichcode → Film“ gibt es nicht. Deshalb: Hülle scannen → bei „Unbekannter Barcode“
  **„Film (DVD/Blu-ray)“** → Titel suchen und den richtigen Treffer antippen. Jahr, Laufzeit, Regie, Genre und die
  **FSK-Freigabe** kommen von Wikidata, eine Kurzbeschreibung aus Wikipedia (übertragen wird nur der Suchtitel).
  Medium (DVD, Blu-ray, 4K, VHS) und FSK lassen sich antippen bzw. korrigieren. Der Strichcode der Hülle wird der Barcode –
  ab dann findet der Scan den Film. Ein Cover-Foto am besten mit der Kamera aufnehmen.
  Im Katalog gibt es **Filme** mit FSK-Filter (*FSK 0 · bis 6 · bis 12 · bis 16*); ab FSK 16 weist die Karte auf das Alter hin.
  **Ausleihen ab FSK 12:** Beim Auswählen fragt die App einmal je Ausleihe „Bist du mindestens 12/16/18 Jahre alt?“ (Selbstauskunft).
  Bei „Nein“ kommt der Film nicht in die Auswahl; bei „Ja“ steht im Vorgang nur die bestätigte Stufe (z. B. 16) – kein Alter, kein Geburtsdatum.
* **Bearbeiten:** Reiter **„Buch · Dose · Film“** im Gegenstand: Art umstellen, ISBN „Nachschlagen“ (füllt leere Felder),
  Farbe „Aus der Farbliste“ oder „Eigene Farbe“.
* **Schon erfasst?** *Gegenstände → „Bücher, Dosen & Filme erkennen“* sucht Gegenstände, deren Barcode eine ISBN oder ein
  Montana-/Loop-Strichcode ist, deren Name einen Farbcode nennt (z. B. „Loop LP-100“, „Montana BLK 6045“) oder „DVD“/„Blu-ray“
  enthält. Filme sind nur angehakt, wenn der Titel genau passt – sonst „Ändern“ und den richtigen Treffer wählen.
  Bücher werden nacheinander nachgeschlagen. Angehakte werden gekennzeichnet – **eure Namen bleiben**, außer man hakt
  „Namen ersetzen“ an. Vorher legt die App eine Sicherung an. Cover kommen nur dorthin, wo noch kein Foto ist.
* **Katalog (Kiosk):** *Bücher* als Cover-Kacheln mit Autor; Karte mit Verlag und Klappentext.
  *Graffiti* als Farbkacheln, sortiert wie ein Farbfächer: oben die **Farbfamilien** (Rot, Orange, Gelb, Grün, Türkis,
  Blau, Lila, Pink, Braun & Beige, Schwarz & Grau, Weiß) und die Marken. Die Karte einer Dose zeigt **„Ähnliche Farben“**,
  die gerade da sind (nach Farbabstand) – antippen springt zur nächsten Dose.
* **Verwaltung:** Filter *Bücher* und *Spraydosen*, Suche auch nach Autor, ISBN, Marke, Farbcode und Farbname.
  Im Detail einer Dose stehen ähnliche Farben aus dem Bestand. Die Einkaufsliste zeigt Farbfeld, Marke und Code (auch gedruckt).

Farbwerte sind die Bildschirm-Angaben der Hersteller – zur Orientierung, nicht exakt die Lackfarbe. Neue Farben der
Hersteller: `python werkzeuge\farbtabellen-erzeugen.py <Arbeitsordner>` lädt die Produktseiten neu und schreibt
`farbtabellen.js` (danach neue Version veröffentlichen).

## Verbrauch zählen

Für Dosen und anderes Verbrauchsmaterial gibt es eine schnelle Zählung statt der großen Inventur:
*Inventur → „Verbrauch zählen“* (oben rechts) oder in der *Einkaufsliste → „Bestand zählen“*.

* Jedes Stück im Regal **einmal scannen** – oder mit **+ / −** zählen. Oben umschalten: *Spraydosen · Anderes Verbrauchsmaterial · Alles*.
  Spraydosen stehen nach Farbe sortiert, die Farbleiste grenzt auf eine Farbe ein. Noch nicht Gezähltes zeigt ein blasses „?“.
* Jede Zeile zeigt, was im Regal sein sollte (Gesamtzahl minus gerade verliehen), und färbt sich bei Abweichungen.
* **„Übernehmen“** setzt den Bestand: Gesamtzahl = gezählt + gerade verliehen. Vorher legt die App eine Sicherung an;
  in der Historie des Gegenstands steht z. B. „Bestand gezählt: 4 → 2“. Was unter den Mindestbestand fällt, steht danach
  auf der Einkaufsliste. **Nicht gezählte** Gegenstände bleiben, wie sie sind.

## Wünsche aus dem Katalog

Im Katalog gibt es den Knopf **„Etwas wünschen“** (auch, wenn die Suche nichts findet: „Das wünsche ich mir“).
Kinder und Jugendliche wählen *Farbe / Dose · Buch · Film · Sonstiges* (bei Farben auch eine Farbfamilie) und schreiben
kurz ihren Wunsch – **ohne Namen**. Schon beim Tippen zeigt das Fenster passende Gegenstände aus dem Katalog („Das haben wir vielleicht schon“).
Ist derselbe Wunsch schon offen, wird er **mitgezählt** statt doppelt angelegt. Fremde Wunschtexte sieht am Kiosk niemand. Nach einem Wunsch ist 20 Sekunden Pause.

In der Verwaltung: *Schäden & Wünsche → „Wünsche aus dem Katalog“*, die gefragtesten zuerst. Status: **Offen, Geplant, Erledigt, Abgelehnt**.
Unter **Mehr** gibt es Status, eine Notiz fürs Team und **Als Gegenstand anlegen**: Der Assistent startet mit Art und Titel, nach dem Speichern ist der Wunsch erledigt.
**Liste drucken** nimmt alles, was offen oder geplant ist. Offene Wünsche stehen auf der Startseite, im Zähler der Seitenleiste und im Tagesbericht; Geplante zählen dort nicht mehr.
Am Laptop/Handy (Fernverwaltung) lassen sie sich ebenfalls bearbeiten.

## Inventur

*Verwaltung → Inventur*

1. **Bereich wählen:** das ganze Lager, ein Regal mit allen Ebenen oder eine einzelne Ebene bzw. einen Ort. Danach auf **„Inventur starten“** tippen.
2. Am Regal das **Etikett der Ebene scannen** (`PLATZ-A3`). Danach alles scannen, was dort steht: Boxen und Gegenstände ohne Box.
   Was in einer Box liegt, zählt über die Box. Gegenstände ohne Aufkleber tippst du in der Liste auf „Gefunden“.
   Die Liste ist nach Regalplätzen gruppiert, der aktuelle Platz ist grün umrandet.
3. **„Inventur abschließen“:** Die App zeigt für jede Box und jeden Gegenstand eines von fünf Ergebnissen:
   * *gefunden*
   * *am falschen Platz* (mit Fundort)
   * *ohne festen Platz*
   * *gerade verliehen* (zählt nicht als fehlend)
   * *fehlt*
4. **„Gefundene Plätze übernehmen“** trägt die Fundorte als neue Plätze ein.
5. **„Bericht drucken“** erstellt einen A4-Inventurbericht im Querformat mit Unterschriftsfeld. Er eignet sich z. B. als Nachweis für Mittelgeber.

Die Inventur bleibt gespeichert. Du kannst sie unterbrechen und später fortsetzen. Alte Inventuren lassen sich ansehen und erneut drucken.

### Inhalt von Boxen prüfen

Der **Inhalt einer Box** lässt sich Stück für Stück nachzählen.

* **Einzelne Box:** Unter *Boxen* die Box antippen und rechts **„Inhalt prüfen“** tippen. Oder im Reiter *Inventur*
  einfach den Box-Barcode scannen. Das Ergebnis wird als eigene Inventur „Inhalt der Box …“ gespeichert, mit Bericht.
* **In einer Regal-Inventur:** Beim Start den Haken **„Bei jeder Box auch den Inhalt nachzählen“** setzen. Nach jedem Box-Scan
  öffnet sich dann die Zählliste. Ohne Haken lässt sich der Inhalt bei jeder gefundenen Box über **„Inhalt zählen“** prüfen.
* **Zählliste:** Für jeden Gegenstand steht das **Soll in der Box**, also der Bestand ohne die gerade verliehenen Stück. Zum Zählen gibt es drei Wege:
  * **„✓ stimmt“** antippen,
  * die Anzahl mit **− / +** einstellen,
  * Gegenstände mit Aufkleber **scannen**, jeder Scan zählt +1.

  „Rest stimmt“ übernimmt das Soll für alle noch nicht gezählten Zeilen.
  Liegt ein Gegenstand aus einer anderen Box darin, sagt die App, wohin er gehört.
* **Ergebnis:** Boxen mit zu wenig Inhalt erscheinen als **„Inhalt fehlt“**, mit Soll/Gezählt/Differenz je Gegenstand.
  Auch im A4-Bericht steht unter jeder gezählten Box ihr Inhalt.
* **„Bestand anpassen“:** Bleibt es nach dem Suchen bei der Differenz, korrigiert dieser Knopf die Gesamtzahl der betroffenen Gegenstände.
  Ein Vermerk kommt in die Anmerkungen, z. B. „Inventur 11.10.2026: Bestand 8 → 6“. Danach zeigt die Ausleihe wieder den richtigen Bestand.

## Statistik

*Verwaltung → Statistik* wertet die Ausleihen für einen Zeitraum aus: dieses Jahr, letztes Jahr, die letzten 12 Monate, alles oder einen eigenen Zeitraum.
Die Auswertung ist auf Unterseiten verteilt, damit jede ohne Scrollen passt: *Überblick* (Kennzahlen, Verlauf pro
Monat) · *Dosen & Farben* · *Gegenstände* (häufigste, Ausleihtage, Auslastung) · *Verbände & Boxen* (inkl. Mittelgeber, Packlisten) ·
*Zeiten & Ungenutztes* (Abholtage, nie ausgeliehen).

* **Kennzahlen:**
  * Ausleihen und Stück
  * **Ausleihtage**
  * **Ø Dauer** pro Ausleihe
  * **Verbände**, davon neue im Zeitraum
  * **Pünktlich zurück** in %: Anteil der Ausleihen mit vereinbartem Rückgabedatum, die rechtzeitig zurückkamen
  * Schadensmeldungen
* **Verlauf pro Monat** als Liniendiagramm, umschaltbar zwischen *Ausleihen · Stück · Ausleihtage*. Leere Monate werden mitgezeigt.
* **Am häufigsten ausgeliehen:** Gegenstände nach Anzahl der Ausleihen, mit Stück und Ø Dauer.
* **Die meisten Ausleihtage:** Gegenstände danach, wie lange sie unterwegs waren.
* **Verbände & Gruppen:** Ausleihen, Stück, Ausleihtage und Anzahl der Personen. Neue Verbände sind markiert.
  Der Verband wird aus dem Namensfeld gelesen. Aus „Max Muster – Jugendfeuerwehr Musterdorf“ wird *Jugendfeuerwehr Musterdorf*.
* **Auslastung:** Anteil der Zeit, in der der Bestand unterwegs war. Ein hoher Wert heißt oft knapp, ggf. nachkaufen.
* **Boxen** (davon als ganze Box), **Mittelgeber** und **Packlisten**
* **Abholtage:** Ausleihen je Wochentag, hilfreich für Ausgabezeiten.
* **Im Zeitraum nie ausgeliehen:** Kandidaten zum Ausmustern oder Bekanntmachen

**Dosen & Farben:** Farben übers Jahr als Liniendiagramm je Farbfamilie (umschaltbar: ausgeliehen oder verbraucht), Farbkalender, Farbe des Zeitraums,
Top-Dosen, „Bald leer“ (aus dem Verbrauch der letzten 6 Monate, ab 2 Ereignissen), Farben, die oft zusammen ausgeliehen werden, Marken und Bestand nach Farbe.
Verbraucht zählt Rückgaben und „Verbrauch zählen“. Personen tauchen dort nicht auf.

**Daten für später:** Bei jeder Ausleihe merkt sich die App Art und Farbe, so bleibt die Statistik richtig, wenn ein Gegenstand später geändert wird. Einmal im Monat hält sie den Bestand
fest (`statistik:JJJJ-MM`) und sie zählt, wie oft eine Anleitung am Tablet geöffnet wird. Suchbegriffe werden nicht gesammelt.

**Wie Ausleihtage gezählt werden:** Gezählt werden Kalendertage, an denen ein Gegenstand bei einer Ausleihe unterwegs war.
Abhol- und Rückgabetag zählen mit, im Zeitraum werden nur die Tage innerhalb des Zeitraums gezählt.
Beispiel: abgeholt am 1., zurück am 3. ergibt 3 Ausleihtage. Für die Auslastung zählt zusätzlich die Stückzahl („Stück-Tage“).

**„Drucken“** liefert eine A4-Auswertung mit Liniendiagramm und allen Tabellen, gedacht für Förderanträge und
Verwendungsnachweise. **„Tabelle speichern“** liefert die Rohdaten inkl. Ausleihtage, Dauer und Auslastung.
Ohne den Haken „Verbände im Bericht namentlich“ erscheinen die Verbände anonym als „Verband 1, 2, …“.

## Neu anlegen mit dem Assistenten

„Neue Eurobox“ und „Neuer Artikel“ starten einen **Schritt-für-Schritt-Assistenten**: pro Bildschirm eine Frage,
große Auswahlkacheln, oben die Fortschrittspunkte, am Ende eine Zusammenfassung mit „Ändern“ (danach geht es direkt
zurück zur Zusammenfassung). So lässt sich das Anlegen in zwei Sätzen erklären und von jeder Person erledigen.

**Neue Eurobox:** Name → Barcode (*Aufkleber scannen* oder *neuen Barcode erzeugen*) → Platz (Regal-Ebene antippen
oder Regal-Etikett scannen) → Mittelgeber (Kacheln, auch „Neuer Mittelgeber“) → Notiz (überspringbar) → Prüfen & Speichern.
Danach: **„Gegenstände in die Box legen“** (startet den Gegenstands-Assistenten für diese Box) oder **„Etikett drucken“**.

**Neuer Gegenstand:** Name → Anzahl (große Knöpfe, Schnellwahl 1/2/5/10/20) → Wohin (*In eine Box*: Box antippen
oder Box-Barcode scannen; *Ohne Box*: Platz wählen) → Eigener Barcode (mit Empfehlung: in einer Box meist nicht nötig,
ohne Box „Barcode erzeugen“) → Mittelgeber (übernimmt den der Box) → Anschaffung/Preis (überspringbar) → Prüfen & Speichern.
Danach: **„Noch einen Gegenstand“** (wieder in dieselbe Box) oder **„Etikett drucken“**.

Bereits gescannte Barcodes werden geprüft: Ist der Barcode schon vergeben, sagt der Assistent sofort, wem er gehört.
Zum **Bearbeiten** vorhandener Einträge gibt es weiterhin das kompakte Formular (Stift-Symbol).

## Leihvertrag & Netzwerkdrucker

**Unterschrift am Tablet (Standard):** Nach der Ausleihe unterschreibt die Person direkt auf dem Bildschirm mit dem Finger
(Name vorausgefüllt, „Bedingungen lesen“ öffnet die Leihbedingungen). Die Unterschrift wird mit dem Vertrag im Tablet
gespeichert (auch in der Sicherung) und erscheint im Vertrag, wenn er gedruckt wird. „Kopie drucken“ ist optional,
„Lieber auf Papier unterschreiben“ führt zum klassischen Ausdruck. In der Verwaltung steht bei jeder Ausleihe, ob und
wann am Tablet unterschrieben wurde; „Vertrag ansehen / drucken“ zeigt ihn mit Unterschrift.
Umstellen auf „immer Papier“: *Einstellungen → Leihvertrag → Unterschrift*.

Auf Papier wird ein **A4-Leihvertrag** gedruckt. Er enthält Vertragsnummer, Entleiher/in, Datum, Rückgabe bis ca.,
die Liste der Gegenstände mit Inventarnummer und Box sowie eine Spalte „zurück ✓“. Dazu kommen Bedingungen, Unterschriftsfelder,
ein Rückgabevermerk für eure Einrichtung und der Hinweis, in welches Fach der Vertrag gehört.

**Druckerwahl:** Ein Browser darf aus Sicherheitsgründen nicht selbst einen Drucker ansprechen. Gedruckt wird deshalb über
das **Druckfenster des Tablets**. Dort wählst du einmalig den Netzwerkdrucker, Android schlägt ihn danach automatisch wieder vor.
Damit der Netzwerkdrucker im Druckfenster erscheint:

1. Tablet und Drucker im selben WLAN.
2. Unter *Android-Einstellungen → Verbundene Geräte → Drucken* den **Standard-Druckdienst** oder den Dienst des
   Herstellers (z. B. *HP Print Service*, *Brother Print Service*, *Canon Print Service* oder *Mopria*) aktivieren.
3. In der App unter *Einstellungen → Leihvertrag → Probedruck* testen und im Druckfenster den Drucker auswählen.

In *Einstellungen → Leihvertrag* lässt sich einstellen: Vertrag an/aus, Druckfenster automatisch öffnen, Ablage-Fach
(z. B. „Fach ‚Leihverträge‘ neben dem Tablet“), Organisation und Anschrift, Bedingungen und ein zusätzliches Unterschriftsfeld der Einrichtung.
Die Standard-Bedingungen sind ein Vorschlag. Bitte von eurer Einrichtung prüfen und anpassen lassen.

## Mittelgeber & Inventarlisten

Unter **Mittelgeber** legst du für jeden Fördermittelgeber ein Profil an: Name, Jahr, Projekt/Programm,
Förderkennzeichen, Zweckbindung bis, Ansprechpartner/in und Notizen. **Name + Jahr** ergeben den Text auf dem Etikett,
z. B. „Landkreis Musterland 2025“.

* Neue Mittelgeber legst du unter **Mittelgeber → „+ Neuer Mittelgeber“** per Assistent an.
* Boxen und Gegenstände wählen ihr Profil im Assistenten bzw. im Formular (Knopf **„Neu“** legt direkt eines an). Für viele Einträge auf einmal
  geht das unter *Etiketten* mit **„Mittelgeber für Auswahl setzen …“**.
* Gegenstände haben zusätzlich **Anschaffungsdatum** und **Einzelpreis** (optional). Beides erscheint in den Inventarlisten.
* **Inventarlisten** stehen gesammelt unter **Listen & Export** (und im Detail jedes Mittelgebers).
* **Inventarliste je Mittelgeber** (A4): Kopf mit Profilangaben, Tabelle mit Inventar-Nr., Bezeichnung, Standort, Anzahl,
  Anschaffung, Einzelpreis, Gesamtwert und Zustand (inkl. „x ausgeliehen“), Summen und Unterschriftenfeld.
* **Gesamt-Inventarliste:** alle Mittelgeber nacheinander mit Zwischensummen, dazu „Ohne Mittelgeber“ und eine Zusammenfassung.
* Optionen: Boxen mit aufführen, Ausgemusterte einschließen, Unterschriftenfeld.
* Jede Liste gibt es auch als **Tabelle für Excel** („Tabelle speichern“). Drucken geht auf Papier oder über „Als PDF speichern“ im Druckfenster.

Alte Freitext-Angaben zur Mittelherkunft (aus früheren Versionen bzw. Sicherungen) werden beim Start automatisch in Profile umgewandelt.

## Etiketten drucken

Ein Etikett enthält:

```
┌──────────────────────────────────────┐
│ EIGENTUM DES VERLEIHS          (Kopfzeile)
│ Spielekiste Outdoor          (Bezeichnung)
│ ║│║║│║│║║│║│║║│║║│║│║║│║     (Barcode Code 128)
│            BOX-0001
│ Gefördert durch: Landkreis Musterland 2025
└──────────────────────────────────────┘
```

* **Einzeln:** Unter *Boxen*, *Gegenstände* oder *Packlisten* den Eintrag antippen und rechts **„Etikett drucken“** wählen.
* **Mehrere:** Im Tab **Etiketten** auswählen. Filter gibt es z. B. für „Ohne Barcode“, „Ohne Box“ oder „Ohne Mittelgeber“.
  Die Anzahl pro Eintrag lässt sich erhöhen, z. B. 4 Etiketten für 4 Bierzeltgarnituren mit demselben Barcode.
* **Was hat schon ein Etikett?** Nach dem Drucken (auch „Teilen“ oder „Bilder speichern“) steht beim Eintrag **✓ Etikett**.
  Der Filter **„Noch ohne Etikett“** zeigt, was noch fehlt – praktisch beim ersten Erfassen. Wird der Barcode geändert,
  verschwindet das Häkchen wieder (das alte Etikett passt dann nicht mehr).
* **Artikel ohne Barcode** bekommen beim Drucken auf Wunsch automatisch einen (`ART-0001`, `ART-0002` …).
  In den Formularen gibt es dafür auch den Knopf **„Neu erzeugen“**.

### Mit dem Niimbot B1 (Standard)

**Direkt drucken (ab 2.12.0):** Die App spricht den B1 selbst per Bluetooth an (Web Bluetooth in Chrome, Bibliothek
`niimbluelib.min.js`, MIT-Lizenz, liegt im Projekt). Drucker einschalten, im Etiketten-Fenster **„Verbinden & drucken“**
tippen und beim ersten Mal den B1 in der Geräteauswahl antippen – danach bleibt er verbunden, solange die App läuft.
Oben im Fenster stehen Verbindung, Akku und die eingelegte Rolle (der B1 meldet sie per Chip); passt sie nicht zum Format,
fragt die App nach. Das Bild ist so breit wie der Druckkopf (48 mm = 384 Punkte) und wird vor dem Senden in reines
Schwarz-Weiß umgewandelt. Neu: **50 × 80 mm** – großer Name, Barcode und bei Boxen die Inhaltsliste.

Einstellungen → **Drucker**: verbinden/trennen, **Testdruck** 50 × 30 und 50 × 80,
Druckstärke, Druckrichtung, Druckverfahren, Etikettenart, seitlicher Versatz, Schwarz-Schwelle – zum Nachjustieren ohne
neue Version – und ein **Protokoll** mit allen Meldungen des Druckers (zum Abschreiben, falls etwas nicht klappt).

Notlösung über die **Niimbot-App** (die Etiketten sind Bilder in Druckerauflösung, 203 dpi, ganzzahlige Strichbreiten):

1. Format *Niimbot B1 – 50 × 30 mm* (oder 40 × 30, 50 × 40, 50 × 25, 50 × 80 mm) wählen. Es muss zur eingelegten Etikettenrolle passen.
2. **„Teilen (Niimbot-App)“** antippen und im Teilen-Menü die Niimbot-App wählen.
   Alternativ **„Bilder speichern“** und in der Niimbot-App ein neues Etikett in derselben Größe anlegen, *Bild* einfügen
   und auf volle Größe ziehen.
3. In der Niimbot-App die Anzahl einstellen (der Dateiname enthält z. B. `-4x`) und drucken.

Ob die Niimbot-App als Ziel im Teilen-Menü erscheint, hängt von der installierten App-Version ab. Der Weg über
„Bilder speichern“ funktioniert immer. Die erzeugten Barcodes wurden mit einem unabhängigen Decoder (ZXing) erfolgreich gelesen.

### Mit normalen Druckern

Formate: Etikettendrucker 57 × 32 mm, Brother DK 62 × 29 mm, 102 × 51 mm sowie A4-Bögen 3 × 8 (70 × 37 mm),
2 × 6 (105 × 48 mm) und 4 × 10 (48,5 × 25,4 mm). Bei A4-Bögen kannst du angeben, ab welchem Feld gedruckt wird.
Im Druckfenster **Skalierung 100 % / „Tatsächliche Größe“** wählen und Kopf-/Fußzeilen abschalten.

## E-Mail-Benachrichtigungen

Das Tablet verschickt im Hintergrund Mails an **eure Adresse**, über euer eigenes Postfach. Was davon kommt, stellst du in
*Verwaltung → Einstellungen → E-Mail* ein:

| Mail | Wann | Inhalt |
|---|---|---|
| Ausleihe | sofort | Vorgangsnummer, was und wie viel, Rückgabedatum, Unterschrift ja/nein |
| Rückgabe | sofort; wahlweise **nur bei Meldung** (Schaden, Fehlteil, Wunsch) | was zurück ist, was aufgebraucht wurde, Schäden, was noch fehlt |
| Täglicher Bericht | zur eingestellten Uhrzeit; wahlweise nur, wenn etwas anliegt | nachkaufen, Defekte, offene Meldungen, Wünsche aus dem Katalog, überfällige Ausleihen, Prüftermine |
| Wochenbericht (optional) | montags | Ausleihen der letzten Woche, häufigste Gegenstände |
| Warnung „Sicherung fällig“ (optional) | höchstens einmal pro Woche | wenn die letzte Sicherung älter als 7 Tage ist |

Die Mails enthalten **keine Namen** von Ausleihenden, nur Vorgangsnummern und Gegenstände.

### So funktioniert es

Die Webseite kann keine Mails schicken, die **Android-App ab Version 1.7.0** schon. Sie meldet sich verschlüsselt beim Mail-Server eures Postfachs an (Port 587 mit STARTTLS oder 465).
Ohne diese App gehen keine Mails raus.

* Empfänger ist die Adresse unter „Benachrichtigungen gehen an“, sonst das Postfach selbst. Fest im Programm steht keine Adresse.
* Die App lässt höchstens 30 Mails pro Stunde und 100 pro Tag zu. Was darüber hinausgeht, wartet.
* Die Mails gehen raus, solange die App läuft. Ohne Internet merkt sich das Tablet bis zu 100 Mails für 3 Tage. War das
  Tablet zur Berichtszeit aus, kommt der Bericht, sobald es am selben Tag wieder läuft.

### Sicherheit

* Das Passwort speichert nur die Android-App, verschlüsselt im Android-Schlüsselspeicher. Es steht in keiner Sicherung und lässt sich nicht wieder anzeigen.
* Das Passwort geht nie unverschlüsselt raus: Bietet der Server keine Verschlüsselung oder passt das Zertifikat nicht, bricht die App ab.
* Einrichten geht nur in der PIN-geschützten Verwaltung. Die Mails enthalten keine Namen von Ausleihenden.
* Passwort nicht mehr sicher: beim Mail-Anbieter ändern und unter „Postfach ändern“ neu eintragen.

### Einrichten

1. Android-App ab 1.7.0 aufs Tablet bringen.
2. *Verwaltung → Einstellungen → E-Mail → Postfach einrichten*: Mail-Server, Port, Adresse, Passwort.
3. **Test-Mail** schicken. Kommt sie nicht an, steht der Grund im **Protokoll**.

## Zusatz-Module

Zusatz-Module sind eigene Dateien, die **nur geladen werden, wenn sie eingeschaltet sind** – ausgeschaltet verhält sich
die App genau wie ohne Modul. Ein- und ausschalten: *Verwaltung → Einstellungen → Testen → Zusatz-Module*
(Standard: aus).

**Abschalten in drei Stufen:**
1. **Schalter** am Tablet – wirkt sofort.
2. **Notschalter aus der Ferne:** In `MODULE-NOTSCHALTER.json` den Eintrag auf `false` setzen (z. B. `{ "fern": false }`)
   und veröffentlichen. Das Tablet liest das bei der Update-Prüfung (spätestens nach 30 Minuten, auch ohne neue
   Version) und schaltet das Modul ab – vor Ort muss niemand etwas tun. Der Schalter am Tablet ist dann gesperrt.
   Wieder freigeben: `true` eintragen und veröffentlichen.
3. **Selbstschutz:** Ein Fehler im Modul schaltet es ab (rote Meldung in der Karte). Einschalten hebt das wieder auf.

### Mail-Versand an Mitglieder

Mitglieder können am Tablet auf eigenen Wunsch zwei Dinge bekommen: eine **Erinnerung** einen Tag vor der Rückgabe (Knopf „Per Mail erinnern“ auf dem
Beleg nach der Ausleihe, gleich danach kommt eine kurze Bestätigung) und den **aktuellen Katalog** (Knopf „Katalog per Mail“ im Katalog).
Andere Empfänger gibt es nicht. Beides geht über dasselbe Postfach wie die Benachrichtigungen.

Einrichten (*Einstellungen → E-Mail → Mails an Mitglieder*, auch unter *Testen*): Android-App ab 1.7.0, Modul einschalten, Postfach einrichten, **Test-Mail** schicken (siehe [E-Mail-Benachrichtigungen](#e-mail-benachrichtigungen)).
Ohne eingerichtetes Postfach erscheinen am Kiosk keine Knöpfe.

* Adressen liegen nur im Browser-Speicher des Tablets, in keiner Sicherung und keinem Export. Die Adresse einer Erinnerung wird nach der Rückgabe gelöscht, die Katalog-Adresse wird nie gespeichert. Ist das Modul aus, passiert das Löschen erst beim nächsten Einschalten.
* Die Mails enthalten keine Namen. Am Kiosk gehen höchstens 10 Mails pro Stunde raus, die App lässt insgesamt 30 pro Stunde und 100 pro Tag zu.
* Erinnerungen gehen zwischen 8 und 20 Uhr raus, solange die App läuft und online ist; sonst werden sie nachgeholt.

### Raumplan

Zeigt die Räume von oben: Küche, Raum, Lager, Klo mit Regalen, Tischen und anderen Plätzen. Einschalten unter
*Einstellungen → Testen & Fehlersuche → Zusatz-Module*, gezeichnet wird am besten am Laptop über die Fernverwaltung.

1. *Lager & Plätze → Raumplan* öffnen und die vier Räume anlegen.
2. Räume ziehen; das Quadrat an der Ecke ändert die Größe. Maße sind ungefähr, das Raster sind 10 cm.
3. Rechts unter „Noch nicht im Plan“ ein Regal oder einen Ort antippen und an die richtige Stelle ziehen.
4. Tische oder Boden: „Neuer Ort“ legt einen normalen Platz an, auf den Boxen und Gegenstände gestellt werden können.
5. Türen, Fenster und Möbel zeigen nur, wo was ist.

Ist der Plan gezeichnet, öffnet der Reiter die **Ansicht**: Die Zahlen im Plan zeigen, wie viele Teile dort stehen. Ein Raum,
ein Regal oder ein Ort zeigt rechts seinen Inhalt, die Suche findet Boxen und Gegenstände und hebt ihren Platz hervor. In der
Ansicht lässt sich nichts verschieben; zum Ändern **„Plan bearbeiten“** antippen, danach „Fertig“.

**Am Kiosk:** Bei der Ausleihe („Als Nächstes holen“) und bei der Rückgabe zeigt der Wegweiser den Plan von oben: Das Ziel
leuchtet, der Raum steht darunter, bei Regalen bleibt daneben die Ansicht mit der richtigen Ebene. Bei der Rückgabe lässt sich im
Plan ein anderes Regal antippen. Mit „Tablet (Du bist hier)“ zeichnest du ein, wo das Tablet hängt. Steht ein Platz nicht im Plan,
zeigt der Wegweiser die Regale wie bisher.

Alles speichert sich sofort, „Rückgängig“ nimmt Schritte zurück. Der Plan sagt nur, wo ein Regal oder Ort steht:
Boxen und Gegenstände behalten ihren Platz, Etiketten bleiben gültig. Der Plan kommt in die Sicherung.

### Fernverwaltung (Laptop)

Laptops im **selben WLAN** verwalten Boxen, Gegenstände, Packlisten, Anleitungen, Lager, Mittelgeber und Etiketten und sehen die Statistik –
die Daten bleiben **nur auf dem Tablet**. Braucht die **Android-App ab Version 1.5.0** (kleiner Server, Port 8080).

1. Am Tablet das Modul einschalten. In der Karte steht dann „bereit unter http://192.168.…:8080“.
2. **„Laptop koppeln“** tippen – das Tablet zeigt Adresse und einen **6-stelligen Code** (2 Minuten gültig, einmalig).
3. Am Laptop die Adresse im Browser öffnen, Code und einen Gerätenamen eingeben → die Verwaltung öffnet sich (ohne PIN).

* **Auch mit dem Handy:** Auf schmalen Bildschirmen zeigt die Verwaltung Liste ODER Detail („← Zur Liste“), Fenster
  füllen den Bildschirm, Filter lassen sich zur Seite wischen. Es gilt die normale Handy-Tastatur; Fotos macht die
  Handy-Kamera direkt (Foto aufnehmen → Kamera).
* Höchstens **4 Geräte** gleichzeitig; jedes lässt sich am Tablet einzeln **trennen**. Unten links am Tablet steht,
  wie viele verbunden sind. Änderungen erscheinen sofort auf allen Geräten.
* **Statistik am Laptop:** alle Unterseiten, Drucken und „Tabelle speichern“, nur ohne Verbände: Die stammen aus dem Namensfeld und stehen deshalb nur am Tablet.
* **Kopieren:** Am Laptop und Handy lässt sich Text wie ein Barcode markieren (Doppelklick) und kopieren (Strg+C). Am Tablet bleibt das gesperrt.
* **Nicht am Laptop:** Ausleihe, Rückgabe, Vormerkungen, Schäden, Verlauf, Inventur, Einstellungen, PIN,
  E-Mail, Sicherung/Wiederherstellen. Namen von Ausleihenden und Unterschriften werden **nie** übertragen
  (am Laptop steht „—“). Geprüft wird das am Tablet (Erlaubt-Liste), nicht am Laptop.
* **Etiketten vom Laptop:** Der Niimbot hängt am Tablet. Am Laptop im Etiketten-Fenster **„Ans Tablet schicken“** –
  am Tablet erscheint eine Meldung, „Etiketten“ in der Seitenleiste zeigt die Anzahl, und oben auf der Etiketten-Seite
  steht „Vom Laptop: … Etiketten“ mit **„Jetzt drucken“**. Nach dem Druck verschwindet der Auftrag überall. A4-Bögen
  druckt der Laptop auf seinem eigenen Drucker.
* **Automatisch drucken:** *Einstellungen → Drucker → „Aufträge vom Laptop: Automatisch drucken“*. Dann druckt
  das Tablet ankommende Aufträge sofort, ohne Antippen. Ist der Drucker nicht verbunden, versucht die App den bekannten
  Drucker selbst zu verbinden; klappt das nicht (oder passt die Rolle nicht), kommt ein Hinweis und der Auftrag wartet
  unter „Etiketten“ – sobald der Drucker wieder verbunden ist, wird nachgeholt.
* **Vor der ersten Änderung** je Gerät legt das Tablet eine Sicherung an („vor Fernverwaltung …“).
* **Gleichzeitig bearbeitet?** Wurde ein Datensatz anderswo geändert, während das Fenster offen war, lehnt das
  Speichern ab („inzwischen auf einem anderen Gerät geändert“) – Fenster neu öffnen, dann speichern. Nichts wird still
  überschrieben.
* Das Tablet muss **wach** sein und die App **vorne** haben (Ruhebildschirm ist ok; ausgeschalteter Bildschirm nicht).
* Die Verbindung im WLAN ist **nicht verschlüsselt** (http). Übertragen wird nur die Inventarliste – keine Personen.
* Manche Gäste-WLANs verbieten Verbindungen zwischen Geräten – dann geht es dort nicht (Modul einfach aus lassen).

**Am PC ausprobieren** (ohne Tablet): `node werkzeuge/fern-testbruecke.js` spielt den Server der App. Im Browser-Tab
mit der App (Testserver, `node werkzeuge/testserver.js 3000`) `localStorage['kkjr-fern-testbruecke'] = 'http://localhost:8091'`
setzen und das Modul einschalten; der „Laptop“ ist dann `http://localhost:8080`.

## Datensicherheit – bitte lesen

* Jede Buchung wird als einzelne Datenbank-Transaktion mit `durability: "strict"` geschrieben.
  Erst wenn sie auf dem Speicher des Tablets steht, zeigt die App „gespeichert“. Ein Absturz oder Ausschalten
  führt deshalb nicht zu Datenverlust oder halben Buchungen.
* Die App bittet den Browser, die Daten **dauerhaft** zu speichern (`navigator.storage.persist`).
  Bei installierten Apps wird das in der Regel gewährt. Den Status siehst du unter *Einstellungen*.
  Die Daten liegen im Speicher von Chrome und bleiben erhalten, solange niemand die Chrome-Daten löscht.
  Die Adresse nicht ändern und **regelmäßig sichern**.
* Einmal täglich legt die App automatisch einen **internen Tagesstand** ab (die letzten 14).
  Damit lassen sich Fehlbedienungen rückgängig machen.
* **Aber:** Ohne Online-Sicherung liegen alle Daten nur auf diesem einen Gerät. Wenn es kaputtgeht, zurückgesetzt wird oder jemand
  die Browserdaten löscht, sind sie weg. Deshalb die **Online-Sicherung** einschalten (siehe unten) und zusätzlich ab und zu
  unter *Einstellungen → Sicherung speichern* eine JSON-Datei erzeugen und auf PC, USB-Stick oder Cloud kopieren.
  Die Übersicht erinnert daran, wenn die letzte Sicherung älter als 7 Tage ist.

### Eigener Online-Speicher (in Vorbereitung)

Statt über Cloudflare kann das Tablet auf dem **eigenen Webspace** sichern. Das Team meldet es einmal unter *Einstellungen → Sicherung → „Anmelden“*
mit Benutzername und Passwort an. Die Leitung sieht am Computer, was ausgeliehen ist, und holt die Daten bei Bedarf zurück.
Einrichten: [werkzeuge/speicher/LIESMICH.md](werkzeuge/speicher/LIESMICH.md). Bis dahin läuft die Online-Sicherung unten weiter.

### Schutz bei Updates

Ein Update darf den vorhandenen Bestand nie beschädigen. Dafür sorgt die App selbst:

* **Geprüfte Sicherung vor jedem Update:** Startet eine neue Version zum ersten Mal, kopiert die App vorher **alle** Daten
  (inkl. Fotos und Einstellungen) in einen eigenen, getrennten Speicher, liest die Kopie zurück und vergleicht sie.
  Erst dann wird umgebaut bzw. weitergearbeitet. Die letzten 5 dieser Sicherungen bleiben erhalten:
  *Einstellungen → Sicherung → Sicherungen vor Updates* (als Datei speichern oder wiederherstellen).
  Jedes Foto liegt darin nur einmal. Wird eine Sicherung unterbrochen, macht der nächste Start dort weiter; nach drei
  Unterbrechungen hält die App an und erklärt, was zu tun ist.
* **Klappt die Sicherung nicht,** startet die neue Version nicht. Ein Hinweis erklärt das, die Daten bleiben unverändert.
  Von dort lassen sich die Daten als Notfall-Datei sichern; erst danach ist „Ohne Update-Sicherung fortfahren“ möglich.
* **Datenbank-Umbauten sind nur ergänzend** (neue Bereiche, nie löschen oder umschreiben) und laufen in einer einzigen
  Transaktion – scheitert der Umbau, bleibt die alte Datenbank unverändert. Danach prüft die App, ob jeder Datensatz noch
  da ist; fehlt etwas, schaltet sie auf **Schreibschutz** und bietet die Sicherung von vor dem Update an.
* **Ältere Version trifft neuere Daten** (z. B. nach dem Zurückrollen eines Updates): Die App zeigt alles an, verändert aber
  nichts (roter Hinweis „Schreibschutz aktiv“), bis wieder die aktuelle Version geladen ist.
* **Nie leerer Demo-Modus mit vorhandenem Bestand:** Lässt sich der Speicher nicht öffnen, hält die App mit einem Hinweis an,
  statt mit leerer Datenbank weiterzuarbeiten. Das gilt auch, wenn der Browser die Daten gelöscht hat: Dann erscheint
  „Die Inventar-Daten sind auf diesem Gerät nicht zu finden“. Erst Hilfe holen, dann „Leer starten“ und eine Sicherung wiederherstellen.
* **Gerätespeicher voll:** Bei jedem Start und einmal am Tag prüft die App, ob noch mindestens 20 MB frei sind. Ist es zu voll, sagt sie das
  mit einem roten Balken oder startet nicht, statt weiterzuschreiben. Weiterschreiben auf einem vollen Gerät kann den Browser
  dazu bringen, alle Daten zu löschen. Abhilfe: Apps, Videos oder Downloads löschen, **nie** die Browser- oder App-Daten.
* Auch vor jedem **Wiederherstellen** (Datei, Tagesstand, Update-Sicherung) wird der aktuelle Stand automatisch gesichert.

**Für neue Versionen (Entwicklung):** `APP_VERSION` in `index.html` und `CACHE` in `sw.js` erhöhen. Datenbank-Änderungen
nur ergänzend vornehmen (neuer Speicherbereich bzw. neues, optionales Feld) – nie Bereiche löschen oder vorhandene
Datensätze beim Umbau umschreiben. Vor dem Veröffentlichen mit einer echten Sicherung vom Tablet testen.

## Scanner einrichten

* Den Bluetooth-Scanner im **HID-/Tastatur-Modus** koppeln, Suffix **Enter** (Standard bei fast allen Scannern).
* **Tastatur-Layout des Scanners auf Deutsch (QWERTZ)** stellen, sonst werden z. B. `Y`/`Z` vertauscht oder `-` als `ß` gesendet.
  Die App gleicht diese beiden Fehler zur Not selbst aus (am Kiosk und in der Verwaltung).
* Oben rechts zeigt ein grüner Punkt an, dass der Scanner bereit ist. Ein unsichtbares Eingabefeld hat dauerhaft den Fokus
  und öffnet keine Bildschirmtastatur.
* **Scannen klappt auch, während ein Textfeld aktiv ist** (Suche, Name, Notiz …): Die App erkennt den Scanner daran, dass er
  viel schneller „tippt“ als ein Mensch und sofort Enter schickt. Der Code wird dann aus dem Feld wieder herausgenommen und
  ganz normal verarbeitet; das Feld behält seinen vorherigen Inhalt. Ausnahme: Barcode-Felder in Formularen – dort soll der
  Code ja hinein.
* Ist ein Fenster mit angefangener Eingabe offen (z. B. Name einer neuen Packliste), verwirft ein Scan es nicht, sondern
  bittet, das Fenster erst fertig auszufüllen oder zu schließen.
* Browser spielen Töne erst nach der ersten Berührung ab. Nach dem Start also einmal auf den Bildschirm tippen.
* Am Tablet den Bildschirm-Timeout abschalten bzw. „Bildschirm anlassen“ aktivieren.

### Bildschirmtastatur

Android behandelt den Bluetooth-Scanner wie eine **Hardware-Tastatur** und zeigt dann keine Bildschirmtastatur. Deshalb hat die App auf dem
Tablet **eine eigene Tastatur** für alle Textfelder und einen Ziffernblock für Zahlen. Es gibt dafür nichts einzustellen.

**Was die App selbst tut:**
* Die Tastatur geht nur auf, wenn du in ein Textfeld tippst, auch bei „Wer leiht aus?“. Einzige Ausnahme ist
  „Code eintippen“, denn den Knopf tippt man ja genau zum Eintippen.
* In Suchfeldern bleibt die Tastatur beim Tippen offen. Die Ergebnisse aktualisieren sich, ohne dass das Feld neu
  aufgebaut wird.
* Das unsichtbare Scanner-Feld öffnet nie eine Tastatur.

**Fehlersuche:** Unter *Verwaltung → Einstellungen → Testen* steht das **Tastatur-Protokoll**. Es zeigt, wann welches Feld
aktiv wurde, ob durch **Antippen** (grün) oder **von der App** (orange), und wann die Tastatur **auf** bzw. **zu** ging.
Wenn die Tastatur unerwartet aufklappt: direkt danach dort nachsehen und die Einträge um diese Uhrzeit notieren bzw.
abfotografieren.

## Wand-Display (10,1", 1920×1200, Querformat)

Die Oberfläche ist für ein 10,1"-Tablet mit 1920×1200 Pixeln im **Querformat** an der Wand ausgelegt.
Alle Bildschirme passen ohne Scrollen auf die Seite, die Hauptknöpfe sind immer sichtbar. Nur lange Listen
scrollen innerhalb ihres Kastens, zum Beispiel Ausleihen, Box-Inhalt und Kalender.

* Android stellt 1920×1200 normalerweise mit Skalierung 1,5 dar. Für die Seite sind das 1280×800 Punkte, und genau darauf ist das Layout abgestimmt.
* Meldet der Browser die vollen 1920×1200 Punkte (Skalierung 1, z. B. in manchen Kiosk-Browsern), vergrößert
  die App alles automatisch um den Faktor 1,5. Der Browser-Zoom sollte auf **100 %** stehen.
* Bei der Rückgabe steht links, was gerade dran ist. Die Knöpfe „Alles da & zurückgelegt“ bzw.
  „Etwas fehlt oder ist kaputt“ sind dort unten fest verankert. Rechts zeigt der Wegweiser „Hierhin gehört …“ den Platz
  (mit Regal-Grafik, oder einen Hinweis, wenn es keinen festen Platz gibt), darunter folgt die Liste „Deine Rückgabe“.
* Hochformat und kleinere Geräte funktionieren weiterhin. Unter 1000 Punkten Breite stapeln sich die Spalten.
* Tipp: Im Vollbild bzw. als installierte App starten (siehe oben), dann fallen die Adress- und Statusleisten weg.

## Datenmodell

| Tabelle (Object Store) | Inhalt |
|---|---|
| `euroboxen` | id, barcode (eindeutig), name, platz (`R:A:3` = Regal A Ebene 3, `O:o1` = sonstiger Ort), lagerort (Zusatz), foerderer_id, anmerkungen |
| `artikel` | id, barcode (optional, eindeutig), name, gesamtzahl, eurobox_id (leer = ohne Box), platz + lagerort (nur für Gegenstände ohne Box), status (`verfuegbar`/`defekt`/`ausgemustert`), foerderer_id, anschaffung, preis, anmerkungen; optional art (`buch`/`spray`), buch {isbn, autoren, verlag, jahr, seiten, sprache, beschreibung}, farbe {marke, linie, code, name, hex, deckkraft, effekt}, film {jahr, fsk, medium, dauer, regie, genres, beschreibung, serie, wikidata} |
| `foerderer` | Mittelgeber-Profile: id, name, jahr, projekt, aktenzeichen, zweckbindung_bis, ansprechpartner, anmerkungen |
| `vorgaenge` | id, typ (`ausleihe`/`rueckgabe`), person, datum, status, bemerkung, rueckgabe_geplant, vormerkung_id, defekt, zustand_rueckgabe, wunsch, ganze_box_ids (als Ganzes ausgeliehene Boxen; `ganze_box_id` = erste, für ältere Daten), pakete [{id, name}], schaden_erledigt, wunsch_erledigt |
| `vorgang_positionen` | Artikel und Menge je Vorgang. `menge_zurueck` bei Ausleihen, `bezug_position_id` bei Rückgaben |
| `vormerkungen` | id, person, von, bis, bemerkung, box_id, positionen [{artikel_id, artikel_name, menge}], status (`aktiv`/`abgeholt`/`storniert`), vorgang_id |
| `pakete` (Packlisten) | id, name, barcode (`PAKET-0001`), beschreibung, eintraege [{typ: `box`/`artikel`, id, menge}] |
| `inventuren` | id, bereich (`alle`, `R:A`, `R:A:3`, `O:…`, `B:<boxId>` = Inhalt einer Box), mit_inhalt, status (`laufend`/`abgeschlossen`), start, ende, funde [{typ, id, platz, zeit, inhalt [{artikel_id, name, soll, ist, verliehen, angepasst}]}], ergebnis (eingefroren beim Abschluss) |
| `fotos` | id (`box:3` / `artikel:5`), data (JPEG als Data-URL). Teil der Sicherung, nicht der Tagesstände |
| `einstellungen` | Admin-PIN (gesalzener SHA-256-Hash), letzte Sicherung, Etiketten-, Vertrags- und Lager-Einstellungen (Regale, Ebenen, Orte) |
| `snapshots` | interne Tagesstände |

Verfügbar = Gesamtzahl − (ausgeliehen − zurückgegeben). Der Wert wird bei jedem Zugriff aus den Vorgängen berechnet.

## Grenzen

* Die PIN schützt die Oberfläche vor versehentlicher Bedienung. Wer Zugriff auf die Entwicklerwerkzeuge des
  Browsers hat, könnte sie umgehen. Im Kiosk-Betrieb ist das nicht erreichbar.
* Vormerkungen kann jede Person am Tablet anlegen. Löschen geht nur in der Verwaltung.
* Der Belegungsplan zeigt laufende Ausleihen und Vormerkungen. Bereits zurückgegebene Ausleihen aus der Vergangenheit
  stehen im *Verlauf* der Verwaltung, nicht im Kalender.
* Es gibt nur ein Gerät und damit keinen Abgleich zwischen mehreren Tablets. Für einen zweiten Standort müsste man
  Sicherungen manuell übertragen.
* Der Drucker wird immer im Druckfenster des Tablets gewählt. Völlig stilles Drucken ohne Dialog ist aus einem Browser
  heraus nicht möglich.
