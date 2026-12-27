// Seegebiete mit echten Küsten (Umrisse in coasts.js). Jedes ist im Spiel 10 × 10 km groß, in Wirklichkeit 90 bis 190 km.
// Neues Seegebiet: Ausschnitt in tools/make-coasts.js eintragen, coasts.js neu erzeugen und hier beschreiben. Mehr ist nicht nötig.
//   harbour: Hafen und Startplatz, zone: Mitte des Arcade-Reviers, places: Namen auf der Karte [Name, x, y]
//   routes: Rundkurse für Geleitzüge im tiefen Wasser, für freie Fahrten und Einsätze (missions.js)
(function (root) {
  root.REGIONS = {
    kattegat: { name: 'Kattegat', harbour: { name: 'Frederikshavn', x: 2980, y: 3300 }, zone: { x: 3000, y: 6400 },
      places: [['Skagen', 2300, 2300], ['Læsø', 4400, 4500], ['Anholt', 6300, 8200], ['Göteborg', 8100, 1900]],
      routes: [[[3250, 3800], [4900, 3400], [5900, 4300], [5300, 5500], [4000, 5800], [3250, 5000]], [[5000, 7400], [6300, 7200], [7600, 7900], [7300, 9000], [5900, 9300], [4900, 8600]]] },
    belt: { name: { de: 'Kieler Bucht', en: 'Bay of Kiel' }, harbour: { name: 'Kiel', x: 2750, y: 6850 }, zone: { x: 3900, y: 6700 },
      places: [['Fünen', 3500, 1000], ['Ærø', 3000, 3450], ['Langeland', 5100, 3300], ['Lolland', 7900, 4300], ['Fehmarn', 6900, 6950]],
      routes: [[[2400, 4900], [3600, 4700], [4500, 5300], [5600, 5600], [5500, 6900], [4200, 6300], [3000, 5700]], [[7300, 5900], [9300, 6100], [9400, 8800], [7500, 9100], [8400, 7400], [8200, 6600]]] },
    aland: { name: { de: 'Ålandinseln', en: 'Åland Islands' }, harbour: { name: 'Mariehamn', x: 3700, y: 6250 }, zone: { x: 2700, y: 6000 },
      places: [['Eckerö', 2300, 4600], ['Åland', 4500, 4000], ['Föglö', 7100, 6250], ['Kökar', 9150, 7150]],
      routes: [[[2300, 7300], [4200, 7400], [6300, 7600], [7700, 7700], [7500, 8900], [4500, 9100], [2200, 8700]], [[900, 1700], [1200, 5000], [1700, 6300], [900, 7000], [400, 4500]]] },
    kykladen: { name: { de: 'Kykladen', en: 'Cyclades' }, harbour: { name: 'Milos', x: 950, y: 6000 }, zone: { x: 6000, y: 3200 },
      places: [['Syros', 3500, 2150], ['Tinos', 4700, 1000], ['Mykonos', 6000, 2000], ['Paros', 4900, 4500], ['Naxos', 6500, 4500], ['Ios', 5600, 6900], ['Santorin', 6300, 8900], ['Amorgos', 8800, 5900]],
      routes: [[[2700, 1600], [2600, 3000], [4300, 3300], [4900, 2300], [4300, 1700], [3500, 1250]], [[5000, 8000], [6700, 7800], [7200, 8500], [7100, 9600], [5300, 9700], [5000, 8900]]] },
    gibraltar: { name: { de: 'Straße von Gibraltar', en: 'Strait of Gibraltar' }, harbour: { name: 'Tanger', x: 2050, y: 6350 }, zone: { x: 2700, y: 5000 },
      places: [['Tarifa', 3900, 4050], ['Gibraltar', 6400, 2700], ['Ceuta', 6500, 5700]],
      routes: [[[500, 3200], [1800, 3500], [3300, 4800], [2300, 5300], [900, 5300], [400, 4300]], [[7600, 2600], [9300, 1700], [9500, 6200], [8400, 7300], [7700, 6000]]] },
    faeroeer: { name: { de: 'Färöer', en: 'Faroe Islands' }, harbour: { name: 'Tórshavn', x: 6200, y: 4500 }, zone: { x: 3900, y: 5000 },
      places: [['Mykines', 1900, 3400], ['Vágar', 3500, 3500], ['Streymoy', 4500, 2400], ['Sandoy', 5600, 5700], ['Suðuroy', 5300, 8700]],
      routes: [[[1500, 4300], [3900, 4800], [4500, 6700], [3900, 8600], [2300, 8700], [1200, 6500]], [[7300, 4100], [8600, 3100], [9400, 5000], [8900, 7600], [7400, 8000], [7200, 5900]]] },
    orkney: { name: { de: 'Orkney-Inseln', en: 'Orkney Islands' }, harbour: { name: 'Thurso', x: 1700, y: 8850 }, zone: { x: 2700, y: 2700 },
      places: [['Westray', 5200, 1000], ['Sanday', 7800, 1500], ['Mainland', 3700, 4100], ['Hoy', 2900, 6600], ['Scapa Flow', 4500, 6250], ['South Ronaldsay', 5400, 7400]],
      routes: [[[8800, 4300], [9500, 6500], [8300, 8300], [7000, 8000], [7500, 5600]], [[700, 1200], [3300, 1100], [3400, 2200], [1800, 3800], [1500, 5600], [700, 5200]]] },
    lofoten: { name: { de: 'Lofoten', en: 'Lofoten Islands' }, harbour: { name: 'Bodø', x: 5400, y: 9500 }, zone: { x: 5200, y: 5500 },
      places: [['Røst', 850, 8400], ['Værøy', 2100, 7600], ['Moskenesøya', 2850, 5900], ['Vestvågøya', 4500, 4400], ['Svolvær', 6200, 3900], ['Vestfjord', 4500, 7000]],
      routes: [[[3600, 7300], [4700, 5900], [6300, 4950], [6450, 5700], [5700, 7500], [4300, 8400], [3000, 8400]], [[900, 1500], [3500, 1800], [4000, 2900], [2300, 4100], [900, 5800], [500, 3600]]] },
    dover: { name: { de: 'Straße von Dover', en: 'Strait of Dover' }, harbour: { name: 'Dover', x: 4200, y: 4250 }, zone: { x: 5600, y: 5300 },
      places: [['Kent', 2600, 2700], ['Dungeness', 1100, 5500], ['Calais', 7300, 5700], ['Boulogne', 6300, 7700]],
      routes: [[[1500, 7000], [3000, 6300], [4300, 6100], [4500, 8200], [2800, 9000], [1200, 8500]], [[5500, 2600], [6800, 1300], [9000, 1500], [9100, 3300], [7300, 3800], [6000, 3700]]] },
    messina: { name: { de: 'Straße von Messina', en: 'Strait of Messina' }, harbour: { name: 'Milazzo', x: 3000, y: 5250 }, zone: { x: 4100, y: 4200 },
      places: [['Lipari', 1350, 2700], ['Vulcano', 1500, 3700], [{ de: 'Sizilien', en: 'Sicily' }, 2500, 7000], [{ de: 'Kalabrien', en: 'Calabria' }, 8300, 6000]],
      routes: [[[2400, 2300], [4600, 1500], [6500, 1700], [6900, 3300], [4700, 3700], [2800, 3700]], [[5200, 8300], [6800, 8700], [8800, 8900], [8600, 9700], [5000, 9700]]] },
    nordkanal: { name: { de: 'Nordkanal', en: 'North Channel' }, harbour: { name: 'Campbeltown', x: 6200, y: 3500 }, zone: { x: 7300, y: 5800 },
      places: [['Islay', 2600, 700], ['Kintyre', 5300, 2200], ['Arran', 7200, 1800], ['Rathlin', 2500, 4150], ['Antrim', 2500, 6700], ['Galloway', 9200, 6000]],
      routes: [[[4100, 4700], [6300, 4900], [7500, 5700], [6800, 7000], [6100, 8500], [5500, 7600], [4600, 6000]], [[600, 2200], [2600, 2500], [4000, 2200], [3900, 3500], [2100, 3350], [600, 3900]]] },
    bonifacio: { name: { de: 'Straße von Bonifacio', en: 'Strait of Bonifacio' }, harbour: { name: 'Bonifacio', x: 3500, y: 4550 }, zone: { x: 5500, y: 3500 },
      places: [[{ de: 'Korsika', en: 'Corsica' }, 3200, 1600], ['La Maddalena', 6000, 6150], [{ de: 'Sardinien', en: 'Sardinia' }, 4200, 8200]],
      routes: [[[6700, 4400], [7400, 2200], [9100, 1800], [9400, 4500], [8900, 6800], [8100, 6200]], [[700, 3500], [1900, 4100], [2300, 5200], [1900, 6300], [900, 6900], [400, 5200]]] },
  };
  if (typeof module !== 'undefined') module.exports = root.REGIONS;
})(globalThis);
