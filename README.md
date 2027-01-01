# Nebelsund (Arbeitstitel)

Ein eigenes Pixelart-U-Boot-Spiel für Handy und Desktop. Klassische U-Boot-Simulationen der 90er sind das
Vorbild für den Spielablauf. Name, Grafik, Schiffe, Texte und Regeln sind neu, die Küsten der meisten Karten echt.

## Spielen

`index.html` im Browser öffnen. Es gibt keinen Build-Schritt und keine Abhängigkeiten.

- **Karriere:** Acht Einsätze bauen aufeinander auf. Jeder bringt bis zu drei Sterne und Ansehen. Ansehen steigert den Rang
  und bezahlt Ausbauten in der Werft.
  Jeder Einsatz spielt in einem Seegebiet mit echter Küste.
- **Freie Fahrt:** Seegebiet wählen oder dem Zufall überlassen. Strecke, Schiffe, Tageszeit und Wetter sind jedes Mal anders, in drei Schwierigkeiten.
- **Seegebiete:** Zwölf Karten mit echten Küstenlinien, vom Kattegat bis zu den Kykladen, auf 10 × 10 km verkleinert. Es gibt sie in der Karriere,
  in der freien Fahrt, in der Arcade-Lobby und als Vorlage im Karteneditor. Dazu kommt die erfundene Inselwelt.
- **Begleitboote:** Zwei bis vier bewachen fast jeden Geleitzug von allen Seiten, höchstens zwei jagen zugleich. Sie suchen dich nach jedem Treffer mit Wasserbomben, aufgetaucht mit dem Geschütz. Schleichfahrt, Tiefe und
  Köder helfen beim Entkommen. Beschädigte Anlagen repariert die Besatzung, die Reihenfolge bestimmst du in der Übersicht.
- **Zusammenstöße:** Wer ein Schiff berührt, bekommt Schaden, je schneller desto mehr, und wird bemerkt. Nur auf „Tief“ passt das Boot darunter durch.
  Vor einem Zusammenstoß mit einem bemerkten Schiff warnt die Besatzung. In der Arcade-Runde trifft es beide Spieler, Punkte gibt es dafür nicht (`RAM` in `app/sim.js`, `ram` in `app/arena.js`).
- **Schiffe bestimmen:** Aufträge nennen ein bestimmtes Schiff. Beim Entdecken heißt jedes nur „Kontakt 1“, „Kontakt 2“ und so weiter. Im Glas entsteht eine Skizze (nah und von der Seite am besten),
  Eine gemessene Entfernung liefert die ungefähre Länge. Im Erkennungsbuch („Buch“ am Kartentisch) vergleicht man sie mit der Schiffsliste und trägt ein, was man für richtig hält. Ob es stimmt, zeigt sich erst beim Versenken.
  Ähnliche Schiffe fahren oft zusammen (`look` in `app/world.js`, Merkmale in `mark`). Übungen und Arcade nennen die Namen sofort, nur die Übung „Schiffe bestimmen“ nicht.
- **Hafen:** Die Rückkehr in den Hafen beendet einen erfüllten Auftrag. Vorher gibt es dort neue Torpedos, Köder und eine Reparatur.
- **Übersicht:** Boot und Besatzung im Schnittbild. Räume mit Schild betritt man durch Antippen, „Zur Übersicht“ führt zurück.
  Der Kartentisch steht in der Zentrale, Periskop und Brücke sind im Turm, der Funkraum liegt daneben, der Maschinenraum im Heck, der Torpedoraum im Bug.
- **Funkraum:** Über Funk kommen nur Befehle, bis hinunter auf Periskoptiefe. Sie nennen den Sektor (A1 bis E5 auf der Seekarte), in dem das Ziel beim Ablegen ungefähr steht. Peilungen gibt es allein am Horchgerät. Eine rote Lampe am Schild zeigt einen neuen Spruch, Tippen auf das Funkgerät blättert.
  Am Horchgerät sucht man die Schiffe selbst: getaucht und langsam das Handrad drehen, bis es am lautesten ist und das grüne Auge sich schließt, dann „Notieren“.
  Es reicht 4 km weit und hört nicht durch Land. Wer nichts hört, muss näher heran oder um die Insel herum.
  Die Peilung liegt danach auf dem Zettel am Kartentisch. Schnelle Schrauben gehören zu Begleitbooten. Im schnellen Arcade-Stil gibt es den Raum nicht.
- **Maschinenraum:** Nur hier gibt man Fahrt, am Telegrafen. Alles Weitere fährt die Besatzung ohne Eingriff auf „Normal“. Selbst eingestellt werden Drehzahl, Kühlung, der Antrieb (Diesel oder E-Maschine)
  und die Verteilung der Kraft auf Schraube und Batterie. Hohe Drehzahl heizt, zu viel Hitze beschädigt den Motor. Die Kühlung kostet Fahrt und ist im Wasser zu hören.
  Geladen wird aufgetaucht und langsamer am Schnorchel, solange der Diesel läuft. Die E-Maschine ist bis Periskoptiefe leiser. Lecks (Ventil im Kreis ziehen) und Sicherungen (antippen) repariert man selbst schneller als die Besatzung allein.
  Alle Werte stehen in `MACHINE` in `app/sim.js`. Im schnellen Arcade-Stil gibt es den Raum nicht.
- **Torpedoraum:** Die Rohre lädt nur der Spieler selbst, die Besatzung lädt nicht nach. Klappe antippen, Torpedo aus dem Gestell hineinziehen, Handrad drehen, Hebel „Fluten“ ziehen, dann ist das Rohr bereit.
  Schnelle Torpedos laufen weit, verraten nach dem Treffer aber die Richtung. Leise sind langsamer und kürzer, dafür sucht das Geleit an der falschen Stelle. Unter Wasser macht das Laden Geräusche.
  Das kleine Boot hat 2 Rohre, das mittlere 3, das große 4. Welches Rohr feuert, wählt man am Periskop, auf der Brücke oder im Fernglas. Undichte Rohre lassen sich hier von Hand flicken.
- **Kartentisch:** Auf dem Zettel stehen nur Peilungen (eigene Horchpeilungen und Sichtungen) und gemessene Entfernungen, Schiffe stehen nicht auf der Karte. Mit Winkelmesser und Lineal misst du
  den Kurs, liest ihn unter der Lupe ab und setzt ihn mit „Kurs übernehmen“ oder am Kompass. Das Lineal rastet bei jedem vollen Grad ein, langsames Drehen ist untersetzt. Der Bleistift zieht Peillinien, der Zirkel misst Entfernungen.
  Beim Ziehen einer Zirkelspitze zeigt eine zweite Lupe neben dem Finger die Stelle vergrößert, grün heißt eingerastet.
  Spitzen, Winkelmesser und Stift rasten an Punkten und Peillinien ein und halten dort etwas fester, die Linie wird dabei grün. Entlang einer Linie rastet der Zirkel alle 50 m, im Freien rastet seine Öffnung. Der Bleistift setzt dann ein Kreuz mit Uhrzeit an seine Spitze. Zwei Kreuze zeigen Kurs und Fahrt eines Schiffs.
  Im schnellen Arcade-Stil trägt die Besatzung alles selbst ein: Dort setzt Tippen einen Wegpunkt.
- **Rasten:** Alle Regler rasten spürbar ein (`app/detent.js`), auf Handys mit kurzer Vibration: Kompass, Lineal und Horchgerät je Grad, Entfernungstrommel je 50 m, Räder, Ventile und Hebel in festen Stufen.
- **Periskop oder Brücke:** Wischen dreht den Blick, voraus über das Vorschiff, zurück über das eigene Heck. Das Kielwasser zeigt den gefahrenen Weg, biegt sich also in Kurven, und löst sich nach etwa 75 m auf. Schiffe entdeckt man selbst: Vergrößert reicht der Blick weiter, zeigt aber nur einen schmalen Ausschnitt. Durchs Periskop sieht man sie genauso weit wie von der Brücke und mit dem Fernglas (`RANGE.sight` in `app/sim.js`). Das Periskop hat die Stufen 1×, 2×, 4× und 8×, das Fernglas 4×, 7× und 10×. Am Periskop stellt man mit − und + um. Auf der Brücke steht man im Turm: Das Schanzkleid gehört zum Boot und zieht beim Umsehen vorbei. Tippen auf das Fernglas am Rand nimmt es hoch, das Drehrad am rechten Rohr stellt die Vergrößerung ein (`app/bridge.js`). Zwei Finger und Mausrad gehen überall.
  Auf der Brücke meldet der Ausguck nur, was schon nah ist (`LOOKOUT` in `app/sim.js`). Verfolgt wird ein Schiff im Fadenkreuz bis 1.800 m.
  Die Entfernung misst der Spieler selbst (`app/optics.js`): Am Schiff im Fadenkreuz liegt eine Linie an der Wasserlinie, eine zweite darüber. Er dreht die Trommel am linken Rand, bis die obere die höchste Mastspitze berührt.
  Beim Loslassen steht die Entfernung auf dem Zettel am Kartentisch. Ob sie stimmt, verrät das Spiel nicht. Mehr Vergrößerung macht es genauer, ein beschädigtes Sehrohr lässt die Linie zittern.
  Unbestimmte Schiffe rechnet die Trommel mit einer mittleren Masthöhe, höchstens 11 % daneben. Ist das Schiff richtig bestimmt, stimmt die Höhe.
- **Licht:** Sonne und Mond werfen Strahlen in den Dunst, Wolken, Land und Schiffe werfen Schatten hinein. Unter Wasser fallen Lichtbahnen am Boot vorbei.
  Suchen dich Begleitboote bei Nacht, leuchten ihre Scheinwerfer dorthin, wo sie dich vermuten. Bremst das Licht das Spiel, schaltet es sich von selbst ab (`governor` in `app/beams.js`).
- **Schießen:** Die Trommel am linken Rand stellt mit dem Messen zugleich den Torpedo ein. Der Torpedo zündet nur in ihrer Nähe, mit 15 % Spielraum (`FUSE` in `app/sim.js`).
  Ist das Ziel verfolgt und gemessen, zeigt eine gelbe Marke den Vorhalt: Fadenkreuz darauf und „Feuer“. Im schnellen Arcade-Stil entfallen Messen und Einstellen.
- **Tutorial:** Acht kurze Kapitel in einfacher Sprache, ohne Vorwissen, vom ersten Blick aufs Boot bis zum ersten Einsatz. Bei Erklärungen steht das Spiel still,
  ein gelber Pfeil zeigt das Wichtige, und nach zwölf Sekunden ohne Erfolg macht „Zeig es mir“ den Schritt vor.
- **Hilfe:** Das Fragezeichen erklärt in jedem Raum, was man dort tun kann. Alle Themen samt Wörterverzeichnis und einer größeren Schrift stehen im Hauptmenü und in der Pause.
- **Übungsplatz:** Steuern, Tauchen, Maschinenraum, Torpedoraum, Periskop, Horchen, Messen mit Zirkel, Schießen und Ausweichen einzeln üben, ohne die laufende Fahrt zu gefährden.
- **Arcade:** 2 bis 6 Spieler jagen sich, jeder an seinem eigenen Handy im selben WLAN. Der Gastgeber wählt in der Lobby Karte und Spielstil (`STYLES` in `app/arena.js`):
  - **Schnell:** nur Karte und Periskop. Drei Minuten lang zählt jeder Abschuss, das Boot fährt immer volle Kraft, taucht dreimal so schnell und ist nach drei Sekunden wieder da.
  - **Taktisch:** alle Räume der Karriere mit Kartentisch, Horchgerät, Maschinenraum, Torpedoraum (nur schnelle Torpedos), Befehl über Funk, Schäden und Ködern. Wer zuerst versenkt, gewinnt. Das Sonar zeigt Boote in der Nähe ungefähr und verrät dafür die eigene Richtung.
- **Karteneditor:** Inseln setzen, verschieben und verformen, Frachter und Begleitboote mit eigenen Wegen, Hafen, Arcade-Revier, Tageszeit und Nebel.
  Start mit Zufallskarte, echter Küste, leerem Meer oder der erfundenen Inselwelt als Vorlage. Eigene Karten spielt man solo oder wählt sie als Gastgeber in der Arcade-Lobby.
  Dort zählen dann Punkte (`points` in `app/arena.js`), und Begleitboote jagen U-Boote. Fahrten auf eigenen Karten zählen nicht für Logbuch und Karriere.
- **Fahrzeuge:** Vor jeder Fahrt wählst du Küstenboot, Standardboot oder U-Kreuzer. In der Arcade-Lobby kommen
  Schnellboot, Korvette und Fischkutter dazu. Sie tauchen nicht und haben Wasserbomben.
  Korvette und Kutter schicken außerdem ein Suchflugzeug los, das U-Boote ungefähr meldet.
- **Kompass, Tiefe:** in jeder Ansicht bedienbar. Die Fahrt gibt man nur im Maschinenraum am Telegrafen. Im schnellen Arcade-Stil fährt das Boot immer volle Kraft. Auf „Tief“ leert sich die Batterie, oben lädt sie.
  Auf Periskoptiefe läuft der Diesel über den Schnorchel weiter und lädt, langsamer als aufgetaucht.

Die Sprache (Deutsch oder Englisch) folgt der Gerätesprache und lässt sich im Hauptmenü umstellen.

## Als App installieren

Das Spiel ist eine PWA: Über eine `https`-Adresse geöffnet, lässt es sich installieren und läuft danach
auch offline. In Chrome auf Android erscheint dafür „App installieren“ im Hauptmenü.
Auf iPhone und iPad zeigt derselbe Knopf eine Anleitung, weil iOS Webseiten keinen Installationsdialog erlaubt.

## Android-App

`android/` packt dieselben Spieldateien in eine App für Google Play. Bauen und veröffentlichen: [docs/play-store.md](docs/play-store.md).
Zurzeit steht die Web-Version im Vordergrund. App-Dateien werden nur auf ausdrückliche Anweisung gebaut.
Texte und Bilder für den Store liegen in `store/`, die Datenschutzerklärung in `datenschutz.html`.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `app/screen.js` | Anordnung und Vergrößerung für Desktop-Größen |
| `app/i18n.js` | Alle Texte auf Deutsch und Englisch |
| `app/world.js` | Alle Schiffe, die erfundene Inselwelt und ihre Route |
| `app/regions.js` | Seegebiete mit echter Küste: Häfen, Ortsnamen, Rundkurse |
| `app/coasts.js` | Küstenlinien dazu, erzeugt von `tools/make-coasts.js` |
| `app/coast.js` | Rechnet Küstenlinien in Abstände zum Ufer um |
| `app/craft.js` | Alle steuerbaren Boote und Schiffe mit ihren Spielwerten |
| `app/drills.js` | Übungen für den Übungsplatz und Kapitel des Tutorials |
| `app/help.js` | Hilfe im Spiel: alle Themen in beiden Sprachen |
| `app/sim.js` | Spielregeln ohne Darstellung |
| `app/charts.js` | Eigene Karten: Aufbau, Prüfung, Zufallskarten |
| `app/editor.js` | Karteneditor und Liste der eigenen Karten |
| `app/missions.js` | Einsätze der Karriere und zufällige freie Fahrten |
| `app/career.js` | Sterne, Ansehen, Ränge und Ausbauten |
| `app/board.js` | Tafeln für Karriere, Werft, Besprechung und Ergebnis |
| `app/art.js` | Palette und im Code gezeichnete Pixelgrafik |
| `app/kit.js` | Baukasten für die Schiffe: gemeinsame Bauteile und je Schiff eine Teileliste |
| `app/solid.js` | Schiffe in 3D (WebGL 2), zurzeit nur der Frachter in Periskop und Fernglas |
| `app/relief.js` | Normal Maps und Licht für Schiffe, Boote, Wolken, Küste, Räume, Tisch und Menü (WebGL 2) |
| `app/fine.js` | Verdoppelt Pixelgrafik für die feinere Desktop-Ansicht |
| `app/fleet.js` | Schnittbilder und Modelle aller spielbaren Boote und Schiffe |
| `app/scenes.js` | Szenenbilder, Porträts, Abzeichen und Symbole |
| `app/normals.js` | Wasser mit Normal Maps auf der Grafikkarte (WebGL 2) |
| `app/water.js` | Bewegte Wasseroberfläche, Ersatz ohne WebGL 2 |
| `app/beams.js` | Volumetrisches Licht: Strahlen von Sonne und Mond, Lichtbahnen unter Wasser, Scheinwerfer (WebGL 2) |
| `app/detent.js` | Rasten für alle Regler und Messwerkzeuge |
| `app/table.js` | Kartentisch: Tisch, Werkzeuge, Bleistiftlinien, Meldezettel |
| `app/shipbook.js` | Erkennungsbuch: Skizzen, Schiffsliste, Namen der Kontakte |
| `app/stations.js` | Räume, die man von der Übersicht aus betritt, und ihre Schilder. Neue Räume hier eintragen |
| `app/bridge.js` | Turm von innen, Fernglas auf dem Rand und sein Drehrad |
| `app/optics.js` | Zoomstufen, Entfernungsmesser und Einstelltrommel für Torpedos an Periskop und Fernglas |
| `app/swell.js` | Seegang: Schwanken von Blick und Horizont |
| `app/views.js` | Übersicht, Karte, Periskop |
| `app/radio.js` | Funkraum: Funksprüche, Horchgerät mit Handrad |
| `app/engine.js` | Maschinenraum: Anzeigen, Diesel und E-Maschine, Bedienung, Lecks und Sicherungen |
| `app/tubes.js` | Torpedoraum: Rohre, Gestell, Kettenzug, Handrad und Fluthebel |
| `app/sound.js` | Alle Geräusche, im Code erzeugt, ohne Tondateien |
| `app/net.js` | Direkte Verbindung zwischen Handys, Inhalt der QR-Codes |
| `app/meet.js` | Raumcode: Vermittlung über PeerJS |
| `app/arena.js` | Regeln der Arcade-Runde |
| `app/arcade.js`, `app/arcade.css` | Arcade: QR-Codes, Lobby, Abgleich der Runde |
| `vendor/` | Fremde Bibliotheken: QR-Codes lesen und zeichnen |
| `app/soundscape.js` | Was wann zu hören ist, abgeleitet aus dem Spielzustand |
| `app/picker.js` | Auswahl des Fahrzeugs |
| `app/main.js` | Eingabe, Anzeige, Spielstand, Spielschleife |
| `sw.js`, `manifest.webmanifest` | Installation und Offline-Betrieb |
| `tools/autoplay.js` | Spielt Einsätze ohne Oberfläche durch, zum Testen und Abstimmen |
| `tools/stamp.js` | Vergibt die Versionskennung |
| `tools/make-coasts.js` | Erzeugt die Küstenlinien aus Natural Earth |
| `tools/make-icons.js` | Erzeugt das App-Symbol, auch für Android und den Store |
| `tools/store-shots.js` | Erzeugt Screenshots und Grafik für den Store |

Nach jeder Änderung `git fetch origin main` und `npm run stamp` aufrufen. Das vergibt die Versionskennung, damit installierte Apps
die neue Fassung als Ganzes laden. Dabei steigt auch die Versionsnummer, die unten im Hauptmenü steht: Sie ist
immer eins höher als auf `main`. Läuft beim Spieler noch die alte Fassung, zeigt das Hauptmenü „Neue Version verfügbar“ mit dem Knopf „Aktualisieren“. Bei Konflikten nach dem Zusammenführen einfach neu stempeln. Neue Dateien gehören zusätzlich in die Liste in `sw.js`.
`js/main.js` repariert nur noch sehr alte Installationen. Die Schriften VT323 und
Pixelify Sans stehen unter der SIL Open Font License (`fonts/`).

## Arcade: So verbinden sich die Handys

Ein Handy ist Gastgeber und rechnet die Runde. Die anderen verbinden sich direkt mit ihm (WebRTC).
Dafür müssen sie einmal Verbindungsdaten austauschen. Das geht auf zwei Wegen:

- **Raumcode:** Der öffentliche Vermittler von [PeerJS](https://peerjs.com) reicht die Daten weiter. Er sieht Raumcode und
  Netzadressen, aber nichts vom Spiel. Er ist kostenlos und ohne Zusage zur Verfügbarkeit. Austauschen lässt er sich in `app/meet.js`.
- **QR-Code:** ganz ohne Dienst. Jedes Handy scannt die Einladung des Gastgebers und dieser die Antwort zurück.

Ändern sich Nachrichten oder
QR-Inhalt, muss `PROTOCOL` in `app/net.js` erhöht werden. Die Kamera funktioniert nur über `https` oder `localhost`.

Zum Lesen und Zeichnen der QR-Codes dienen [jsQR](https://github.com/cozmo/jsQR) 1.4.0 (Apache-2.0, `vendor/LICENSE-jsqr.txt`) und
[qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 (MIT, `vendor/LICENSE-qrcode.txt`).

Die Ansichten sind etwa 360 Bildpunkte breit. Jeder Bildpunkt ist eine ganze Zahl echter Bildschirmpixel groß,
damit alle Kanten scharf bleiben (`pixelSize` in `app/screen.js`).

Am Desktop sind es etwa 760, das Menü etwa 860. Was für das gröbere Raster gezeichnet ist, wird mit `SCREEN.unit` größer angelegt, das Schnittbild verdoppelt `app/fine.js`.
Läuft das 4 Sekunden lang unter 24 Bildern pro Sekunde, schaltet das Spiel bis zum nächsten Start auf gröbere Bildpunkte.

Im Spiel zeichnet `frame` in `app/main.js` bis zu 60 bis 90 Bilder pro Sekunde, im Menü 30 und hinter offenen Tafeln etwa 15 (`spacing`). Das schont den Akku.
In jedem Bild schreibt `refresh` nur Änderungen in die Seite, über `style`, `attr` und `flag`. Direkte Zuweisungen an dieser Stelle lassen den Browser alles neu anordnen.

Ab 800 × 561 Pixeln im Querformat gilt die Desktop-Anordnung: Bild links, Bedienung rechts, Tafeln als Fenster in der Mitte. Die ganze Oberfläche
wächst mit dem Fenster. Mausposition und Maße in `#game` deshalb immer über `SCREEN.at` und `SCREEN.box` holen. Die Tasten stehen in der Hilfe unter „Tastatur und Maus“.

Alle Zahlen sind erfundene Spielwerte. Die Küstenlinien stammen aus [Natural Earth](https://www.naturalearthdata.com) 1:10 Mio. und sind gemeinfrei.

Tests: `npm test` (Node 18 oder neuer)
