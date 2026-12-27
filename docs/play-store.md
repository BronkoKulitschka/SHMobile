# Nebelsund bei Google Play veröffentlichen

Stand der Regeln: 27. Dezember 2026. Google ändert sie oft, im Zweifel gilt die Play Console.

## Was schon fertig ist

| Was | Wo |
| --- | --- |
| Android-App (Android 8 und neuer, Ziel-API 36) | `android/` |
| Name, Kurztext, Beschreibung, Neuigkeiten | `store/de-DE`, `store/en-US` |
| Symbol, Vorstellungsgrafik, Screenshots | `store/<Sprache>/images` |
| Datenschutzerklärung | <https://bronkokulitschka.github.io/SHMobile/datenschutz.html> (online, sobald sie in `main` ist) |

## Schritte in der Play Console

1. **Konto anlegen:** <https://play.google.com/console/signup>. Einmalige Gebühr, Ausweisprüfung, E-Mail und Telefon bestätigen.
   Bei einem privaten Konto zeigt Google Name, Land und Entwickler-E-Mail öffentlich an. Nutze dafür am besten eine eigene E-Mail-Adresse.
2. **Händler oder nicht:** Google fragt beim Anlegen, ob du als Händler im Sinne des EU-Rechts handelst. Bei Händlern sind auch Adresse und Telefonnummer sichtbar.
   Das ist eine rechtliche Einschätzung, die nur du treffen kannst, und sie kann sich ändern, sobald du mit dem Spiel Geld verdienst.
3. **App erstellen:** Name „Nebelsund“, Standardsprache Deutsch, Spiel, kostenlos. Kostenlos lässt sich später nicht in kostenpflichtig ändern.
4. **App-Inhalte ausfüllen:** Antworten unten.
5. **Store-Eintrag:** Texte und Bilder aus `store/` einfügen, Englisch als Übersetzung hinzufügen. Kategorie: Simulation.
6. **Interner Test:** AAB-Datei hochladen und die App auf dem eigenen Handy prüfen (Liste unten).
7. **Geschlossener Test:** Private Konten, die nach dem 13. November 2023 angelegt wurden, brauchen mindestens 12 Tester,
   die 14 Tage am Stück angemeldet bleiben. Danach „Produktionszugriff beantragen“. Google antwortet meist innerhalb von sieben Tagen.
8. **Veröffentlichen.**

## Antworten für „App-Inhalte“

| Frage | Antwort |
| --- | --- |
| Datenschutzerklärung | Adresse oben |
| Werbung | Nein |
| Zugriff auf die App | Alles ohne Anmeldung zugänglich |
| Zielgruppe | 13 und älter. Jüngere Altersgruppen lösen Googles strengere Familienregeln aus. |
| Altersfreigabe | Spiel. Gewalt: ja, gegen Schiffe, unblutig, Pixelgrafik, keine Menschen als Ziel. Sexualität, Drogen, Glücksspiel, Schimpfwörter: nein. Austausch zwischen Nutzern: Es gibt weder Chat noch Namen. Im Arcade-Modus bekommen Mitspieler im selben Raum aber die selbst gebaute Karte des Gastgebers (nur Inseln und Schiffe, ohne Titel). Fragt Google nach geteilten Inhalten, gib das an. Käufe: nein. |
| Datensicherheit | Vorschlag: keine Daten erhoben oder geteilt. Prüfe dabei den Raumcode: Die Netzadressen laufen kurz über PeerJS, nur um die gewünschte Verbindung herzustellen. |
| Behörden-, Finanz-, Gesundheits-App | Nein |

## Auf dem echten Handy prüfen

- Start im Flugmodus, Tutorial, Ton
- Zurück-Geste in Fahrt (öffnet das Menü) und im Hauptmenü (verlässt die App)
- Anruf oder anderes Programm: Die Fahrt wartet im Pausenmenü. Danach App ganz schließen: „Weiterfahren“ ist da.
- Karteneditor: Karte bauen, spielen, „Zurück“
- Arcade mit zwei Handys, einmal per Raumcode und einmal per QR-Code

## Neue Fassung bauen

Nötig sind JDK 17 oder neuer und das Android SDK 36, am einfachsten über Android Studio (Ordner `android` öffnen).

1. `versionCode` in `android/app/build.gradle` um 1 erhöhen, `versionName` anpassen.
2. `android/keystore.properties` anlegen. Schlüssel und Datei gehören **nie** ins Repository:

   ```
   storeFile=nebelsund-upload.jks
   storePassword=…
   keyAlias=upload
   keyPassword=…
   ```
3. Im Ordner `android`: `./gradlew bundleRelease`. Ergebnis: `app/build/outputs/bundle/release/app-release.aab`.

Der Schlüssel ist nur der Upload-Schlüssel, den endgültigen verwaltet Google (Play App Signing). Geht er verloren, lässt er sich in der Play Console zurücksetzen.

Screenshots neu erzeugen: `node tools/store-shots.js`. Symbole: `node tools/make-icons.js`.

Die Paketkennung `io.github.bronkokulitschka.nebelsund` ist nach dem ersten Hochladen für immer fest. Der sichtbare Name bleibt änderbar.

Ab Ziel-API 37 braucht der Arcade-Modus zusätzlich die Berechtigung `ACCESS_LOCAL_NETWORK`, die beim Öffnen einer Lobby abgefragt werden muss.

## Quellen

[Ziel-API](https://developer.android.com/google/play/requirements/target-sdk) ·
[Testpflicht](https://support.google.com/googleplay/android-developer/answer/14151465) ·
[Händlerstatus](https://support.google.com/googleplay/android-developer/answer/17594752) ·
[Konto](https://support.google.com/googleplay/android-developer/answer/13628312) ·
[Store-Bilder](https://support.google.com/googleplay/android-developer/answer/9866151) ·
[Datenschutz](https://support.google.com/googleplay/android-developer/answer/10144311) ·
[Datensicherheit](https://support.google.com/googleplay/android-developer/answer/10787469) ·
[Lokales Netzwerk](https://developer.android.com/privacy-and-security/local-network-permission)
