#!/usr/bin/env python3
"""Baut eine Vorschau mit wenigen Dateien (Kacheln zu Paketen gebuendelt).
Aufruf: python scripts/build_preview.py ZIELORDNER   (nicht fuer die oeffentliche Seite)"""
import base64, collections, json, shutil, sys
from pathlib import Path
root, out = Path(__file__).resolve().parent.parent, Path(sys.argv[1])
(out / "data").mkdir(parents=True, exist_ok=True)
for f in ("app.js", "logic.js", "texte.de.js", "texte.fr.js", "prognose.js", "info.js", "info.de.js", "info.fr.js", "style.css", "LICENSE.txt"):
    shutil.copy(root / f, out)
shutil.copytree(root / "lib", out / "lib", dirs_exist_ok=True)
for f in (root / "data").glob("*.json"):
    shutil.copy(f, out / "data")
packs = collections.defaultdict(dict)
for f in (root / "data/terrain").rglob("*.webp"):
    z, x, y = int(f.parts[-3]), int(f.parts[-2]), int(f.stem)
    name = "base" if z < 9 else f"{x >> (z - 9)}-{y >> (z - 9)}"
    packs[name][f"{z}/{x}/{y}"] = base64.b64encode(f.read_bytes()).decode()
for n, d in packs.items():
    (out / f"data/t-{n}.json").write_text(json.dumps(d))
(out / "preview.js").write_text("""import { addProtocol } from './lib/maplibre/maplibre-gl.mjs';
const packs = {};
addProtocol('pack', async r => {
  const [z, x, y] = r.url.slice(7).split('/').map(Number), n = z < 9 ? 'base' : `${x >> (z - 9)}-${y >> (z - 9)}`;
  const d = (await (packs[n] ||= fetch(`data/t-${n}.json`).then(q => q.json())))[`${z}/${x}/${y}`];
  if (!d) throw new Error('keine Kachel');
  return { data: Uint8Array.from(atob(d), c => c.charCodeAt(0)).buffer };
});
window.NEBEL_TILES = 'pack://{z}/{x}/{y}';
""")
h = (root / "index.html").read_text()
h = h.replace("</title>\n", """</title>\n<meta name="claude:search" content="Interactive relief map of Switzerland in German and French, with a language button. Set the fog top height with a slider and see which named hills and peaks stick out above a white sea of fog, with a sortable peak list and search. Also: Nebelkarte, Nebelmeer, fog map.">\n""")
plain = lambda t: "\n".join(l for l in t.split("\n") if 'href="icons/' not in l and 'rel="manifest"' not in l)
h = plain(h)
(out / "info.html").write_text(plain((root / "info.html").read_text()))
(out / "index.html").write_text(h.replace('<script type="module" src="app.js">', '<script type="module" src="preview.js"></script>\n<script type="module" src="app.js">'))
