# Nebelsund (Arbeitstitel)

Ein eigenes Pixelart-U-Boot-Spiel fürs Handy. Klassische U-Boot-Simulationen der 90er sind das
Vorbild für den Spielablauf. Name, Welt, Grafik, Texte und Regeln sind neu.

## Spielen

`index.html` im Browser öffnen. Es gibt keinen Build-Schritt und keine Abhängigkeiten.

Ziel: die drei Schiffe des Geleitzugs durch das Periskop erfassen, unentdeckt bleiben und in den
Hafen zurückkehren.

- **Zentrale:** Boot und Besatzung im Schnittbild.
- **Karte:** Tippen setzt einen Wegpunkt, Wischen verschiebt den Ausschnitt.
- **Periskop oder Brücke:** Wischen dreht den Blick. Erfasst wird ein Schiff im Fadenkreuz bis 1.800 m.
- **Kompass, Fahrt, Tiefe:** in jeder Ansicht bedienbar. Getaucht leert sich die Batterie, oben lädt sie.

Die Sprache (Deutsch oder Englisch) folgt der Gerätesprache und lässt sich im Hauptmenü umstellen.

## Als App installieren

Das Spiel ist eine PWA: Über eine `https`-Adresse geöffnet, lässt es sich installieren und läuft danach
auch offline. In Chrome auf Android erscheint dafür „App installieren“ im Hauptmenü.
Auf iPhone und iPad zeigt derselbe Knopf eine Anleitung, weil iOS Webseiten keinen Installationsdialog erlaubt.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `js/i18n.js` | Alle Texte auf Deutsch und Englisch |
| `js/world.js` | Alle Namen, Orte, Schiffe und die Route |
| `js/sim.js` | Spielregeln ohne Darstellung |
| `js/art.js` | Palette und im Code gezeichnete Pixelgrafik |
| `js/views.js` | Zentrale, Karte, Periskop |
| `js/main.js` | Eingabe, Anzeige, Spielstand, Spielschleife |
| `sw.js`, `manifest.webmanifest` | Installation und Offline-Betrieb |
| `tools/make-icons.js` | Erzeugt das App-Symbol |

Neue Dateien müssen auch in die Liste in `sw.js`, sonst fehlen sie offline. Die Schriften VT323 und
Pixelify Sans stehen unter der SIL Open Font License (`fonts/`).

Alle Zahlen sind erfundene Spielwerte.

Tests: `npm test` (Node 18 oder neuer)
