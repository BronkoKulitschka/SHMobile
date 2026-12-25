// Alle sichtbaren Texte in Deutsch und Englisch. Beide Sprachen brauchen dieselben Schlüssel (siehe test/i18n.test.js).
// Platzhalter wie {n} füllt T(). Namen von Orten und Schiffen stehen in world.js.
(function (root) {
  const TEXTS = {
    de: {
      recorded: 'Erfasst', battery: 'Batterie', detection: 'Entdeckung',
      ariaTime: 'Zeitraffer', ariaView: 'Spielansicht', ariaStations: 'Stationen', ariaCourse: 'Kurs', ariaThrottle: 'Fahrt', ariaDepth: 'Tiefe', ariaLanguage: 'Sprache',
      control: 'Zentrale', map: 'Karte', periscope: 'Periskop', bridge: 'Brücke', menu: 'Menü',
      throttle0: 'Zurück', throttle1: 'Stopp', throttle2: 'Klein', throttle3: 'Halbe', throttle4: 'Voll',
      depth0: 'Oben', depth1: 'Periskop', depth2: 'Tief',
      course: 'Kurs {a}', speed: 'Fahrt: {order}, {v} m/s', depth: 'Tiefe: {d} m',
      zoomIn: 'Näher heran', zoomOut: 'Weiter weg', boat: 'Boot', clearWaypoint: 'Ziel löschen', zoom: 'Vergrößerung', toTarget: 'Zum Ziel', bow: 'Bug',
      underKeel: 'Wasser unter dem Kiel: {d} m', tapHint: 'Tippen setzt einen Wegpunkt', bearing: 'Peilung {a}', ship: 'Schiff', done: 'erfasst', tooFar: 'zu weit',
      tooDeep: 'Zu tief für das Periskop',
      noShip: 'Noch kein Schiff bekannt.', noWater: 'Da ist Land oder es ist zu flach.', courseSet: 'Kurs auf den Wegpunkt.', courseBlocked: 'Achtung, der direkte Weg führt über Land!',
      startHint: 'Tippe auf die Karte und fahr Richtung {isle}.',
      evWaypoint: 'Wegpunkt erreicht.', evAground: 'Zu flach! Dreh ab oder fahr zurück.', evBattery: 'Batterie fast leer. Oben lädt sie wieder.',
      evAlert: 'Das Wachboot sucht dich. Tief und langsam weg!', evSeen: 'Schiffe in Sicht!', evHeard: 'Geräusche im Horchgerät.',
      evRecorded: '{ship} erfasst. Noch {n}.', evAllRecorded: '{ship} erfasst. Zurück nach {harbour}!',
      resume: 'Weiterfahren', newTrip: 'Neue Fahrt', guide: 'Anleitung', log: 'Logbuch', install: 'App installieren', back: 'Zurück', cancel: 'Abbrechen',
      iosText: 'Auf iPhone und iPad fügst du das Spiel selbst hinzu, am besten in Safari:',
      ios1: '1. Tippe auf „Teilen“ (Quadrat mit Pfeil nach oben). Fehlt es, tippe erst auf die drei Punkte neben der Adresse.',
      ios2: '2. Wähle weiter unten „Zu Home-Bildschirm hinzufügen“.',
      ios3: '3. Lass „Als Web-App öffnen“ eingeschaltet, falls es erscheint, und tippe auf „Hinzufügen“.',
      iosNote: 'Nach dem ersten Start mit Internet läuft sie offline. Ihr Logbuch beginnt neu.',
      replaceTitle: 'Neue Fahrt?', replaceText: 'Deine laufende Fahrt wird dabei ersetzt.', replaceOk: 'Neu beginnen',
      pause: 'Pause', pauseText: 'Deine Fahrt ist gespeichert.', continue: 'Weiter', mainMenu: 'Hauptmenü',
      guide1: 'Ein Geleitzug umrundet {isle}. Erfasse seine {n} Schiffe und kehr nach {harbour} zurück.',
      guide2: 'Karte: Tippen setzt einen Wegpunkt, Wischen verschiebt sie. Der Zeitraffer oben verkürzt lange Wege.',
      guide3: 'Periskop: Wischen dreht den Blick. Halte das Fadenkreuz aus höchstens {range} m auf ein Schiff, bis der Balken voll ist.',
      guide4: 'Das Wachboot darf dich nicht stellen. Tauche rechtzeitig, fahr langsam und zeig das Periskop nur kurz.',
      guide5: 'Getaucht leert sich die Batterie, aufgetaucht lädt sie wieder.',
      logTrips: 'Beendete Fahrten: {n}', logWins: 'Davon geschafft: {n}', logBest: 'Schnellste Fahrt: {n} Minuten Bordzeit', logNoWin: 'Noch keine Fahrt geschafft.',
      logEmpty: 'Hier stehen deine Fahrten, sobald du die erste beendet hast.',
      wonTitle: 'Geschafft!', wonText: 'Alle {n} Schiffe erfasst und nach {min} Minuten Bordzeit wieder in {harbour}.', wonAgain: 'Noch eine Fahrt',
      lostTitle: 'Gestellt', lostText: 'Das Wachboot hat dich gestellt.', lostAgain: 'Neu versuchen',
      lostTip: 'Erfasst: {have} von {n}. Tipp: Bleib auf Periskoptiefe, warte gestoppt neben der Route und fahr das Periskop nur kurz aus.',
    },
    en: {
      recorded: 'Logged', battery: 'Battery', detection: 'Detection',
      ariaTime: 'Time speed', ariaView: 'Game view', ariaStations: 'Stations', ariaCourse: 'Course', ariaThrottle: 'Speed', ariaDepth: 'Depth', ariaLanguage: 'Language',
      control: 'Control', map: 'Chart', periscope: 'Periscope', bridge: 'Bridge', menu: 'Menu',
      throttle0: 'Astern', throttle1: 'Stop', throttle2: 'Slow', throttle3: 'Half', throttle4: 'Full',
      depth0: 'Surface', depth1: 'Scope', depth2: 'Deep',
      course: 'Course {a}', speed: 'Speed: {order}, {v} m/s', depth: 'Depth: {d} m',
      zoomIn: 'Zoom in', zoomOut: 'Zoom out', boat: 'Boat', clearWaypoint: 'Clear mark', zoom: 'Magnification', toTarget: 'To target', bow: 'Bow',
      underKeel: 'Water under the keel: {d} m', tapHint: 'Tap to set a waypoint', bearing: 'Bearing {a}', ship: 'Ship', done: 'logged', tooFar: 'too far',
      tooDeep: 'Too deep for the periscope',
      noShip: 'No ship located yet.', noWater: 'That is land, or too shallow.', courseSet: 'Heading for the waypoint.', courseBlocked: 'Careful, the direct way crosses land!',
      startHint: 'Tap the chart and head for {isle}.',
      evWaypoint: 'Waypoint reached.', evAground: 'Too shallow! Turn away or go astern.', evBattery: 'Battery almost empty. Surface to recharge.',
      evAlert: 'The patrol boat is looking for you. Go deep, go slow!', evSeen: 'Ships in sight!', evHeard: 'Sounds on the hydrophone.',
      evRecorded: '{ship} logged. {n} to go.', evAllRecorded: '{ship} logged. Back to {harbour}!',
      resume: 'Continue', newTrip: 'New patrol', guide: 'How to play', log: 'Logbook', install: 'Install app', back: 'Back', cancel: 'Cancel',
      iosText: 'On iPhone and iPad you add the game yourself, ideally in Safari:',
      ios1: '1. Tap “Share” (square with an arrow pointing up). If you can’t see it, tap the three dots next to the address first.',
      ios2: '2. Scroll down and choose “Add to Home Screen”.',
      ios3: '3. Leave “Open as Web App” switched on if it appears, then tap “Add”.',
      iosNote: 'Open the app once while online, after that it works offline. It starts with its own logbook.',
      replaceTitle: 'New patrol?', replaceText: 'This replaces your current patrol.', replaceOk: 'Start over',
      pause: 'Paused', pauseText: 'Your patrol is saved.', continue: 'Continue', mainMenu: 'Main menu',
      guide1: 'A convoy is circling {isle}. Log its {n} ships and return to {harbour}.',
      guide2: 'Chart: tap to set a waypoint, swipe to move around. The time buttons at the top shorten long trips.',
      guide3: 'Periscope: swipe to look around. Keep the crosshair on a ship from {range} m or closer until the bar is full.',
      guide4: 'Don’t let the patrol boat catch you. Dive in time, go slow and only show the periscope briefly.',
      guide5: 'The battery drains while submerged and recharges on the surface.',
      logTrips: 'Patrols finished: {n}', logWins: 'Successful: {n}', logBest: 'Fastest patrol: {n} minutes on board', logNoWin: 'No successful patrol yet.',
      logEmpty: 'Your patrols will show up here once you finish the first one.',
      wonTitle: 'Well done!', wonText: 'All {n} ships logged and back in {harbour} after {min} minutes on board.', wonAgain: 'Another patrol',
      lostTitle: 'Caught', lostText: 'The patrol boat caught you.', lostAgain: 'Try again',
      lostTip: 'Logged: {have} of {n}. Tip: stay at periscope depth, wait stopped beside the route and only raise the periscope briefly.',
    },
  };
  const LANGUAGES = [['de', 'Deutsch'], ['en', 'English']];
  const I18N = {
    TEXTS, LANGUAGES, lang: 'de',
    // Gespeicherte Wahl, sonst Gerätesprache, sonst Englisch
    pick(saved, device) {
      if (TEXTS[saved]) return saved;
      return String(device || '').toLowerCase().startsWith('de') ? 'de' : 'en';
    },
    T(key, values = {}) { return TEXTS[I18N.lang][key].replace(/\{(\w+)\}/g, (_, k) => values[k]); },
    // Text aus world.js: entweder für alle Sprachen gleich oder { de, en }
    pickText(value) { return typeof value === 'string' ? value : value[I18N.lang]; },
    number(value, digits = 0) { return value.toLocaleString(I18N.lang === 'de' ? 'de-DE' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits }); },
  };
  root.I18N = I18N;
  if (typeof module !== 'undefined') module.exports = I18N;
})(globalThis);
