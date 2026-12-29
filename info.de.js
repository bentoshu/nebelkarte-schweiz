// Deutsche Texte der Infoseite. Aufbau muss mit info.fr.js übereinstimmen.
const TERRAIN = 'Bundesamt für Landestopografie swisstopo; Tarquini S., I. Isola, M. Favalli, A. Battistini, G. Dotta (2023). TINITALY, a digital elevation model of Italy with a 10 meters cell size (Version 1.1). Istituto Nazionale di Geofisica e Vulcanologia (INGV). <a href="https://doi.org/10.13127/tinitaly/1.1">https://doi.org/10.13127/tinitaly/1.1</a>; DGM Österreich, geoland.at; DGM1, Bayerische Vermessungsverwaltung – www.geodaten.bayern.de; DGM 1 Baden-Württemberg: LGL, www.lgl-bw.de, dl-de/by-2-0; RGEAlti, Institut National de l’information géographique et forestière, données originales téléchargées sur https://geoservices.ign.fr/rgealti#telechargement5m, mise à jour du juillet 2023';
export default {
  sprache: 'de-CH', titel: 'Info zur Nebelkarte Schweiz', zurueck: 'Zur Karte',
  wechsel: 'FR', wechselTitel: 'Passer au français',
  einleitung: 'Stelle ein, wie hoch der Nebel reicht. Die Karte zeigt, welche Gipfel herausragen.',
  teile: [
    { titel: 'So funktioniert die Karte', inhalt: [[
      '<b>Regler:</b> Er setzt die Nebelobergrenze zwischen 300 und 3000 m. Alles darunter liegt im Nebel. Du kannst die Höhe auch eintippen.',
      '<b>Dreieck:</b> Gipfel mindestens 100 m über dem Nebel. <b>Raute:</b> weniger als 100 m darüber. <b>Kreis:</b> im Nebel. Massgebend ist immer die amtliche Gipfelhöhe.',
      '<b>Liste:</b> Gipfel im Bild, die aus dem Nebel ragen, nach Abstand zum Nebel oder nach Distanz.',
      '<b>Suche:</b> findet Gipfel und Orte. Tippe auf einen Gipfel, um seinen Abstand zum Nebel zu sehen.',
      '<b>Kartendetails:</b> Beim Heranzoomen erscheint die graue Landeskarte. Mit dem Knopf mit den drei Ebenen wechselst du zum Relief oder schaltest die Details aus.',
      '<b>Mein Standort:</b> zeigt dich auf der Karte und rechnet die Distanzen ab dort.',
      '<b>Link teilen:</b> Der Link enthält Nebelgrenze und Kartenausschnitt.',
    ]] },
    { titel: 'Vorschlag für die Nebelgrenze', inhalt: [
      'Von Oktober bis März schlägt die Karte eine Nebelgrenze vor. Grundlage ist die Lokalprognose von MeteoSchweiz. Sie sagt für rund 5800 Punkte voraus, wie viel tiefe Wolken am Himmel stehen. Die Karte sucht je Region die Höhe, ab der es darüber deutlich weniger werden.',
      '«Nebelgrenze unklar» heisst, dass die Daten keine deutliche Grenze zeigen. Dann gibt es keinen Vorschlag.',
      'Der Vorschlag ist eine <b>eigene Schätzung</b>, keine Prognose von MeteoSchweiz. Er kann um einige hundert Meter danebenliegen.',
    ] },
    { titel: 'Grenzen der Karte', inhalt: [[
      'Die Karte zeigt überall dieselbe Nebelgrenze. In Wirklichkeit unterscheidet sie sich von Tal zu Tal.',
      'Das Gelände ist vereinfacht. Am Nebelrand kann die Karte von der Wirklichkeit abweichen.',
      'Wolken über dem Nebel zeigt die Karte nicht. Ein Gipfel über dem Nebel hat also nicht immer Sonne.',
      'Plane Touren nicht allein mit dieser Karte. Prüfe Wetterbericht, Webcams und Verhältnisse.',
    ]] },
    { titel: 'Quellen und Lizenzen der Daten', inhalt: [
      '<b>Karten und Höhen: © swisstopo</b>, Bundesamt für Landestopografie. Die Daten dürfen mit Quellenangabe frei genutzt und bearbeitet werden (<a href="https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste">Nutzungsbedingungen</a>). Für diese Karte wurden sie ausgewählt und vereinfacht:',
      ['swissALTIRegio: Gelände', 'swissNAMES3D 2026: Gipfel und Orte', 'swissTLMRegio 2026: Seen', 'swissBOUNDARIES3D 2026: Landesgrenze', 'Landeskarten (grau) und swissALTI3D-Relief: Kartendetails beim Heranzoomen, unverändert geladen und halb durchsichtig dargestellt'],
      `Vollständige Quellenangabe für das Gelände: <small lang="mul">${TERRAIN}</small>`,
      '<b>Prognose: Quelle MeteoSchweiz</b>, Lokalprognose, Lizenz <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a> (<a href="https://opendatadocs.meteoswiss.ch/general/terms-of-use">Nutzungsbedingungen</a>). Die Nebelgrenze und die Angaben zu Wolken sind daraus berechnet.',
      '<b>Kartensoftware:</b> MapLibre GL JS, © MapLibre contributors, <a href="lib/maplibre/LICENSE.txt">BSD-Lizenz</a>.',
    ] },
    { titel: 'Urheberrecht und Lizenz der Nebelkarte', inhalt: [
      '© 2026 Tobias Schürer. Programm und Texte stehen unter der <a href="LICENSE.txt">MIT-Lizenz</a>: Du darfst sie frei nutzen, ändern und weitergeben, auch kommerziell, wenn der Urheber- und Lizenzhinweis dabei bleibt. Es gibt keine Gewähr.',
      'Die Lizenz gilt nicht für Karten- und Wetterdaten und nicht für MapLibre. Dafür gelten die Bedingungen oben.',
      'Die Nebelkarte ist ein privates Projekt, kein Angebot von swisstopo oder MeteoSchweiz.',
    ] },
    { titel: 'Datenschutz', inhalt: [[
      'Es gibt keine Konten, keine Werbung und keine Auswertung deiner Besuche.',
      '<b>Standort:</b> Er wird nur auf deinem Gerät verwendet und nicht verschickt. Im Link steht dein Standort höchstens auf rund einen Kilometer genau.',
      '<b>swisstopo:</b> Zoomst du nahe heran, lädt dein Gerät die Kartendetails direkt von swisstopo. swisstopo sieht dabei deine Internetadresse und den Kartenausschnitt, auch wenn du an deinem Standort heranzoomst. Mit «Kartendetails: Aus» wird dort nichts geladen.',
      '<b>GitHub:</b> Die Seite liegt bei GitHub. Auch GitHub sieht deine Internetadresse.',
      '<b>Auf deinem Gerät gespeichert:</b> gewählte Sprache, Region und Kartendetails.',
    ]] },
    { titel: 'Kontakt', inhalt: ['Fehler gefunden oder eine Idee? Melde sie auf der <a href="https://github.com/bentoshu/nebelkarte-schweiz/issues">Projektseite bei GitHub</a>. Dort liegt auch das ganze Programm.'] },
  ],
};
