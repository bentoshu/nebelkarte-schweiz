# Nebelkarte Schweiz

Nebelobergrenze einstellen und sehen, welche Gipfel aus dem Nebel ragen.

**Zur Karte:** https://bentoshu.github.io/nebelkarte-schweiz/

- `index.html`, `style.css`, `app.js`: die Seite. Sie besteht nur aus Dateien und braucht keinen Server.
- `logic.js`: Rechenregeln (frei, knapp, im Nebel), Suche, Link
- `texte.de.js`: alle sichtbaren Texte
- `data/`: verkleinerte Kartendaten, erzeugt mit `scripts/build_data.py`
- `.github/workflows/publish.yml`: veröffentlicht die Seite, wenn sich `main` ändert
- `lib/maplibre/`: Kartensoftware MapLibre GL JS 6.23.1 (Lizenz liegt bei)
- `tests/`: `node --test tests/logic.test.mjs` und `node tests/page.test.cjs`

Daten: © swisstopo (swissALTIRegio, swissNAMES3D 2026, swissTLMRegio 2026, swissBOUNDARIES3D 2026).
