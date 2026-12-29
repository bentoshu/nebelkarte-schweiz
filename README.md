# Nebelkarte Schweiz

Nebelobergrenze einstellen und sehen, welche Gipfel aus dem Nebel ragen.

**Zur Karte:** https://bentoshu.github.io/nebelkarte-schweiz/

- `index.html`, `style.css`, `app.js`: die Seite. Sie besteht nur aus Dateien und braucht keinen Server.
- `logic.js`: Rechenregeln (frei, knapp, im Nebel), Suche, Link
- `texte.de.js`, `texte.fr.js`: alle sichtbaren Texte auf Deutsch und Französisch
- `info.html`, `info.js`, `info.de.js`, `info.fr.js`: die Infoseite mit Anleitung, Quellen und Lizenzen
- `prognose.js`: Vorschlag für die Nebelgrenze. `scripts/forecast.py` schätzt ihn aus der Lokalprognose von MeteoSchweiz.
- `data/`: verkleinerte Kartendaten, erzeugt mit `scripts/build_data.py`
- `.github/workflows/publish.yml`: veröffentlicht die Seite, wenn sich `main` ändert, und von Oktober bis März jede Stunde mit neuer Prognose
- `lib/maplibre/`: Kartensoftware MapLibre GL JS 6.23.1 (Lizenz liegt bei)
- `tests/`: `node --test tests/logic.test.mjs`, `node tests/page.test.cjs` und `python3 -m unittest tests/test_forecast.py`

Beim Heranzoomen lädt die Karte Bilder direkt von swisstopo (Landeskarte grau oder Relief, wählbar mit «Kartendetails»).

## Lizenz und Quellen

Programm und Texte: © 2026 Tobias Schürer, MIT-Lizenz, siehe `LICENSE.txt`. Die Lizenz gilt **nicht** für die Karten- und Wetterdaten und nicht für `lib/maplibre/`. Dafür gelten die Bedingungen der jeweiligen Quelle:

- Karten- und Höhendaten: © swisstopo (swissALTIRegio, swissNAMES3D 2026, swissTLMRegio 2026, swissBOUNDARIES3D 2026, Landeskarten grau, swissALTI3D-Relief), für diese Karte vereinfacht. Der volle Quellenhinweis für swissALTIRegio steht auf der Infoseite (`info.de.js`).
- Prognose: Quelle MeteoSchweiz, CC BY 4.0, daraus eigene Schätzung der Nebelgrenze.
- MapLibre GL JS: BSD-Lizenz, siehe `lib/maplibre/LICENSE.txt`.

## Standort geht vom Home-Bildschirm aus nicht

Auf dem iPhone kann der Standort in Safari funktionieren, in der Karte vom Home-Bildschirm aber nicht. Die Seite kann das nicht selbst beheben. Symbol entfernen und neu hinzufügen half in einem Test nicht.

- Für den Standort die Karte in Safari öffnen.
- Noch nicht bestätigt: Symbol entfernen, neu hinzufügen und dabei «Als Web-App öffnen» ausschalten. Es sollte die Karte dann in Safari öffnen.

## Wenn keine Prognose mehr kommt

GitHub schaltet stündliche Läufe ab, wenn sich im Repository 60 Tage lang nichts ändert. Nach dem Sommer ist das wahrscheinlich.

- **Woran man es merkt:** Die Karte meldet «Die Prognose ist veraltet» oder «Keine aktuelle Prognose». Von April bis September steht dort «Prognose pausiert», das ist normal.
- **Neu starten:** Auf GitHub den Reiter «Actions» öffnen, links «Website veröffentlichen» wählen und «Enable workflow» antippen. Danach «Run workflow» antippen, dann ist die Prognose in wenigen Minuten wieder da.

## Zu einer früheren Version zurück

Von Oktober bis März überschreibt der nächste stündliche Lauf eine so wiederhergestellte Version. Dann zuerst unter «Actions» → «Website veröffentlichen» → «…» den Punkt «Disable workflow» wählen und später wieder einschalten.

1. Auf GitHub den Reiter «Actions» öffnen und links «Website veröffentlichen» wählen.
2. Einen früheren erfolgreichen Lauf (grüner Haken) öffnen und «Re-run all jobs» antippen. Die Website zeigt danach wieder diesen Stand.
3. Das geht bis 30 Tage nach dem ersten Lauf und wirkt nur bis zur nächsten Änderung an `main`. Dauerhaft geht es, indem die Änderung in `main` rückgängig gemacht wird.
