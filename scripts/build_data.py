#!/usr/bin/env python3
"""Erzeugt die verkleinerten Kartendaten in data/ aus offenen swisstopo-Daten.

Aufruf:   pip install -r scripts/requirements.txt
          python scripts/build_data.py            (alles)
          python scripts/build_data.py vector     (nur Gipfel, Orte, Seen, Grenze)
          python scripts/build_data.py terrain    (nur Gelaende)

Rohdaten landen in raw/ (nicht im Git). Quelle: (c) swisstopo.
"""
import collections, csv, glob, io, json, math, os, shutil, sys, urllib.request, warnings, zipfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
import shapely
from pyproj import Transformer
from rasterio.windows import Window

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parent.parent
RAW, OUT = Path(os.environ.get("NEBEL_RAW", ROOT / "raw")), ROOT / "data"
BASE = "https://data.geo.admin.ch/"
NAMES = BASE + "ch.swisstopo.swissnames3d/swissnames3d_2026/swissnames3d_2026_2056.csv.zip"
REGIO = BASE + "ch.swisstopo.swisstlmregio/swisstlmregio_2026/swisstlmregio_2026_2056.gpkg.zip"
BOUNDS = BASE + "ch.swisstopo.swissboundaries3d/swissboundaries3d_2026-01/swissboundaries3d_2026-01_2056_5728.gpkg.zip"
DEM = "/vsicurl/" + BASE + "ch.swisstopo.swissaltiregio/swissaltiregio/swissaltiregio_2056_5728.tif"

ZMIN, ZMAX, STEP = 6, 11, 5          # Zoomstufen, Hoehenstufe in Metern
Z9 = (264, 177, 271, 182)            # Kartenausschnitt: Kacheln x0,y0,x1,y1 auf Stufe 9
to_ll = Transformer.from_crs(2056, 4326, always_xy=True)
to_lv = Transformer.from_crs(4326, 2056, always_xy=True)


def tile_lonlat(x, y, z):
    n = 2 ** z
    return x / n * 360 - 180, np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * np.asarray(y) / n))))


W, N = map(float, tile_lonlat(Z9[0], Z9[1], 9))
E, S = map(float, tile_lonlat(Z9[2] + 1, Z9[3] + 1, 9))


# ---------------------------------------------------------------- Gelaende
def load_dem():
    """Liest die 40-m-Uebersicht des 10-m-Rasters fuer den Ausschnitt."""
    cache = RAW / "dem40.npz"
    if cache.exists():
        d = np.load(cache)
        return d["a"], float(d["e0"]), float(d["n0"])
    edge = np.linspace(0, 1, 50)
    lon = np.r_[W + (E - W) * edge, W + (E - W) * edge, W + 0 * edge, E + 0 * edge]
    lat = np.r_[S + 0 * edge, N + 0 * edge, S + (N - S) * edge, S + (N - S) * edge]
    e, n = to_lv.transform(lon, lat)
    opts = dict(OVERVIEW_LEVEL=0)
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="5", GDAL_HTTP_RETRY_DELAY="2")
    with rasterio.open(DEM, **opts) as r:
        res, ox, oy = r.transform.a, r.transform.c, r.transform.f
        c0, c1 = max(0, int((min(e) - ox) / res) // 256 * 256 - 256), min(r.width, int((max(e) - ox) / res) + 256)
        r0, r1 = max(0, int((oy - max(n)) / res) // 256 * 256 - 256), min(r.height, int((oy - min(n)) / res) + 256)
    a = np.zeros((r1 - r0, c1 - c0), np.float32)

    def strip(y):
        with rasterio.open(DEM, **opts) as q:
            h = min(256, r1 - y)
            a[y - r0:y - r0 + h] = q.read(1, window=Window(c0, y, c1 - c0, h))
    with ThreadPoolExecutor(8) as x:
        list(x.map(strip, range(r0, r1, 256)))
    a[(a > 9000) | (a < -500)] = 0
    # Die Uebersicht enthaelt jeweils das linke obere 10-m-Pixel eines 40-m-Blocks.
    # Der Messpunkt liegt darum 5 m (nicht 20 m) neben der Blockecke.
    e0, n0 = ox + c0 * res + 5, oy - r0 * res - 5
    np.savez(cache, a=a, e0=e0, n0=n0)
    return a, e0, n0


def bilinear(a, x, y):
    x, y = np.clip(x, 0, a.shape[1] - 1.001), np.clip(y, 0, a.shape[0] - 1.001)
    i, j = x.astype(int), y.astype(int)
    u, v = x - i, y - j
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v


def write_tile(job):
    from PIL import Image
    path, h = job
    v = np.round(np.clip(h, 0, 5000) / STEP).astype(np.int32) * STEP + 32768   # Terrarium-Format
    rgb = np.zeros((256, 256, 3), np.uint8)
    rgb[..., 0], rgb[..., 1] = v >> 8, v & 255
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(rgb).save(path, "WEBP", lossless=True, quality=90, method=5)
    return os.path.getsize(path)


def terrain():
    a, e0, n0 = load_dem()
    k = 2 ** (ZMAX - 9)
    x0, y0, x1, y1 = Z9[0] * k, Z9[1] * k, (Z9[2] + 1) * k, (Z9[3] + 1) * k
    w, h = (x1 - x0) * 256, (y1 - y0) * 256
    lon, _ = tile_lonlat(x0 + (np.arange(w) + .5) / 256, 0, ZMAX)
    _, lat = tile_lonlat(0, y0 + (np.arange(h) + .5) / 256, ZMAX)
    g = np.zeros((h, w), np.float32)

    def rows(s):
        lo, la = np.meshgrid(lon, lat[s:s + 256])
        e, n = to_lv.transform(lo, la)
        g[s:s + 256] = bilinear(a, (e - e0) / 40, (n0 - n) / 40)
    with ThreadPoolExecutor(4) as x:
        list(x.map(rows, range(0, h, 256)))
    out = OUT / "terrain"
    shutil.rmtree(out, ignore_errors=True)
    with ProcessPoolExecutor() as pool:
        for z in range(ZMAX, ZMIN - 1, -1):
            tx, ty = x0 >> (ZMAX - z), y0 >> (ZMAX - z)
            ox, oy = (x0 << 8 >> (ZMAX - z)) - tx * 256, (y0 << 8 >> (ZMAX - z)) - ty * 256
            nx, ny = math.ceil((ox + g.shape[1]) / 256), math.ceil((oy + g.shape[0]) / 256)
            full = np.zeros((ny * 256, nx * 256), np.float32)
            full[oy:oy + g.shape[0], ox:ox + g.shape[1]] = g
            jobs = [(str(out / f"{z}/{tx + i}/{ty + j}.webp"), full[j * 256:j * 256 + 256, i * 256:i * 256 + 256])
                    for i in range(nx) for j in range(ny)]
            s = list(pool.map(write_tile, jobs, chunksize=8))
            print(f"Stufe {z}: {len(s)} Kacheln, {sum(s) / 1e6:.2f} MB")
            if z == ZMIN:
                break
            g = g.reshape(g.shape[0] // 2, 2, g.shape[1] // 2, 2).mean((1, 3))


# ---------------------------------------------------------------- Vektordaten
def fetch(url):
    d = RAW / url.split("/")[-1].removesuffix(".zip")
    if not d.exists():
        print("lade", url)
        z = RAW / "tmp.zip"
        urllib.request.urlretrieve(url, z)
        zipfile.ZipFile(z).extractall(d)
        z.unlink()
    return d


def layer(path, name, cols):
    import pyogrio.raw as R
    meta, _, g, v = R.read(path, layer=name, columns=cols)
    return shapely.force_2d(shapely.from_wkb(g)), dict(zip(meta["fields"], v))


def rows_csv(d, kind):
    f = glob.glob(f"{d}/**/*{kind}.csv", recursive=True)[0]
    return csv.DictReader(open(f, encoding="utf-8-sig"), delimiter=";")


def dump(name, obj):
    p = OUT / name
    p.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{name}: {p.stat().st_size / 1e3:.0f} kB")


def geojson(geoms, tol):
    """Vereinfacht in Metern, rechnet in Laenge/Breite um, rundet auf ca. 10 m."""
    feats = []
    for g in shapely.simplify(np.asarray(geoms, object), tol):
        g = shapely.transform(g, lambda c: np.round(np.c_[to_ll.transform(c[:, 0], c[:, 1])], 4))
        feats.append({"type": "Feature", "properties": {}, "geometry": json.loads(shapely.to_geojson(g))})
    return {"type": "FeatureCollection", "features": feats}


def vector():
    names, regio, bnd = fetch(NAMES), fetch(REGIO), fetch(BOUNDS)
    bnd = glob.glob(f"{bnd}/**/*.gpkg", recursive=True)[0]
    prod = glob.glob(f"{regio}/**/*Product*.gpkg", recursive=True)[0]
    adm = glob.glob(f"{regio}/**/*BOUNDARIES*.gpkg", recursive=True)[0]

    # Gebiete fuer die Ortsangabe ("Fischenthal ZH")
    KT = "ZH BE LU UR SZ OW NW GL ZG FR SO BS BL SH AR AI SG GR AG TG TI VD VS NE GE JU".split()
    gg, gv = layer(bnd, "tlm_hoheitsgebiet", ["name", "kantonsnummer", "icc", "objektart"])
    gname = []
    for nm, kt, icc in zip(gv["name"], gv["kantonsnummer"], gv["icc"]):
        k = KT[int(kt) - 1] if icc == "CH" and kt == kt and kt else icc
        gname.append(nm if nm.endswith(f" ({k})") else f"{nm} {k}")
    gname = [n.replace(" (", " ").replace(")", "") if n.endswith(")") else n for n in gname]
    ok = np.isin(gv["icc"], ["CH", "LI"])
    gtree, gname = shapely.STRtree(gg[ok]), np.array(gname, object)[ok]
    lg, lv = layer(adm, "swisstlmregio_landesgebiet", ["icc"])
    ltree = shapely.STRtree(lg)

    def areas(e, n):
        out = np.full(len(e), "", object)
        p = shapely.points(e, n)
        for t, lab in ((ltree, lv["icc"]), (gtree, gname)):
            i, j = t.query(p, predicate="intersects")
            out[i] = lab[j]
        return out

    def inside(lon, lat):
        return (lon > W) & (lon < E) & (lat > S) & (lat < N)

    # Gipfel: mehrere Sprachnamen desselben Gipfels zusammenfassen
    PEAK = {"Alpiner Gipfel", "Hauptgipfel", "Gipfel", "Felskopf", "Haupthuegel", "Huegel"}
    POP = {"100 bis 999": 1, "1'000 bis 1'999": 2, "2'000 bis 9'999": 3, "10'000 bis 49'999": 4,
           "50'000 bis 100'000": 5, "> 100'000": 6}
    peaks, places = collections.OrderedDict(), collections.OrderedDict()
    for r in rows_csv(names, "PKT"):
        if r["OBJEKTART"] in PEAK:
            q = peaks.setdefault(r["UUID"], [{}, int(r["HOEHE"]), int(r["E"]), int(r["N"])])
        elif r["OBJEKTART"] == "Ort" and r["EINWOHNERKATEGORIE"] in POP:
            q = places.setdefault(r["UUID"], [{}, int(float(r["Z"])), int(r["E"]), int(r["N"]), POP[r["EINWOHNERKATEGORIE"]]])
        else:
            continue
        q[0][r["NAME"]] = q[0].get(r["NAME"]) or r["STATUS"] == "offiziell"

    def label(n):
        """(offizieller Name, weitere Namen fuer die Suche)"""
        main = [k for k, o in n.items() if o] or list(n)[:1]
        return " / ".join(main), ", ".join(k for k in n if k not in main)
    P = [[label(p[0])] + p[1:] for p in peaks.values()]
    print("Gipfel swissNAMES3D:", len(P))

    # Gipfel jenseits der Grenze aus swissTLMRegio
    home = shapely.buffer(shapely.union_all(gg[ok]), 400)
    shapely.prepare(home)
    ng, nv = layer(prod, "tlmregio_names_namedlocation", ["objval", "namn1", "altitude"])
    far = np.isin(nv["objval"], ["HGipfel", "GGipfel", "KGipfel", "Huegel"]) & (nv["altitude"] > 100) & ~shapely.contains(home, ng)
    P += [[(nv["namn1"][i], ""), int(nv["altitude"][i]), round(ng[i].x), round(ng[i].y)] for i in np.where(far)[0]]
    far = np.isin(nv["objval"], ["HOrtschaft1", "HOrtschaft2", "HOrtschaft3", "HOrtschaft4"]) & ~shapely.contains(home, ng)
    pop = {"HOrtschaft1": 4, "HOrtschaft2": 5, "HOrtschaft3": 6, "HOrtschaft4": 6}
    O = [[label(p[0])] + p[1:] for p in places.values()]
    O += [[(nv["namn1"][i], ""), int(nv["altitude"][i]), round(ng[i].x), round(ng[i].y), pop[nv["objval"][i]]] for i in np.where(far)[0]]

    def finish(L, extra):
        e, n = (np.array([p[k] for p in L], float) for k in (2, 3))
        lon, lat = to_ll.transform(e, n)
        ar, ex, m = areas(e, n), extra(L, e, n), inside(lon, lat)
        return [[p[0][0], p[1], round(lon[i], 5), round(lat[i], 5), ex[i], ar[i], p[0][1]] for i, p in enumerate(L) if m[i]]

    def isolation(L, e, n):
        """Abstand in km zum naechsten hoeheren Gipfel: steuert, welche Namen zuerst erscheinen."""
        h = np.array([p[1] for p in L])
        r = []
        for i in range(len(L)):
            m = h > h[i]
            r.append(round(float(np.hypot(e[m] - e[i], n[m] - n[i]).min()) / 1000, 1) if m.any() else 300)
        return r
    P = sorted(finish(P, isolation), key=lambda p: -p[4])
    O = sorted(finish(O, lambda L, e, n: [p[4] for p in L]), key=lambda p: -p[4])
    print("Gipfel total:", len(P), "| Orte:", len(O))
    note = "Quelle: (c) swisstopo"
    dump("peaks.json", {"quelle": note, "felder": ["name", "hoehe", "lon", "lat", "isolation_km", "gebiet", "weitere_namen"], "grenzen": [W, S, E, N], "daten": P})
    dump("places.json", {"quelle": note, "felder": ["name", "hoehe", "lon", "lat", "groesse", "gebiet", "weitere_namen"], "daten": O})

    c = np.array(to_lv.transform([W, W, E, E], [S, N, S, N]))
    box = shapely.box(c[0].min(), c[1].min(), c[0].max(), c[1].max())
    lk, _ = layer(prod, "tlmregio_hydrography_lake", ["objval"])
    lk = [g for g in shapely.intersection(shapely.make_valid(lk), box) if g.area > 1.5e5]
    dump("lakes.json", geojson(lk, 40))
    cg, cv = layer(bnd, "tlm_landesgebiet", ["icc"])
    dump("border.json", geojson([g.boundary for g, i in zip(cg, cv["icc"]) if i in ("CH", "LI")], 50))


if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(exist_ok=True)
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    print(f"Ausschnitt: {W:.3f} {S:.3f} {E:.3f} {N:.3f}")
    if what in ("all", "vector"):
        vector()
    if what in ("all", "terrain"):
        terrain()
