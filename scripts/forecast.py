#!/usr/bin/env python3
"""Schätzt die Nebelobergrenze je Region und Stunde aus der Lokalprognose von MeteoSchweiz.

Aufruf: python3 scripts/forecast.py ZIELDATEI [--ordner ORDNER --lauf JJJJMMTTHHMM]
Braucht nur Python, keine Zusatzpakete. Ohne --ordner wird der neuste Lauf geladen (rund 100 MB).

Prinzip: Die «tiefe Bewölkung» gilt für den Himmel über jedem Punkt. Punkte im oder unter dem Nebel melden
fast 1, Punkte darüber fast 0. Die Obergrenze liegt dort, wo der Wert mit der Höhe von hoch auf tief wechselt.
"""
import argparse, csv, datetime as dt, gzip, io, json, math, os, re, sys, time, urllib.request
from collections import defaultdict

STAC = 'https://data.geo.admin.ch/api/stac/v1/collections/ch.meteoschweiz.ogd-local-forecasting'
FILES = 'https://data.geo.admin.ch/ch.meteoschweiz.ogd-local-forecasting'
LOW, MID, HIGH = 'nprolohs', 'npromths', 'nprohihs'
HOURS = 96                      # so weit voraus wird geschätzt
CELL_LON, CELL_LAT = .15, .1    # Raster für hohe und mittlere Wolken, rund 11 km

# Alpenrand von West nach Ost: südlich davon beginnen die Alpentäler. Unteres Rhonetal bis Bex, die Zentralschweizer
# Seen und das Rheintal bis Sargans liegen nördlich der Linie, weil dort meist derselbe Nebel liegt wie im Mittelland.
RIM = [(5.9, 46.1), (6.85, 46.2), (7.05, 46.2), (7.06, 46.45), (7.65, 46.68), (8.05, 46.85), (8.75, 46.9), (9.05, 47.08), (9.4, 47.08), (10.6, 47.08)]


def region(lon, lat):
    if 8.38 < lon < 9.25 and lat < (46.52 if lon < 9.1 else 46.45): return 'sued'
    for (a, b), (c, d) in zip(RIM, RIM[1:]):
        if a <= lon < c:
            if lat < b + (d - b) * (lon - a) / (c - a): return 'alpen'
            return 'west' if lon < 7.1 else 'mitte' if lon < 8.75 else 'ost'
    return None


def estimate(pairs):
    """pairs: (Höhe des Punkts, tiefe Bewölkung 0..1). Gibt [unten, oben] zurück, 0 = kein Nebel, 1 = tiefe Wolken bis in die Höhe, None = unklar."""
    pairs = [(h, v) for h, v in pairs if h == h and v == v]
    prof = []
    for h in range(300, 2501, 50):
        for w in (75, 150, 250):                                # weiter oben gibt es wenige Punkte, dort breiter mitteln
            v = [x for y, x in pairs if h - w <= y < h + w]
            if len(v) >= 5: prof.append((h, sum(v) / len(v))); break
    if len(prof) < 8: return None
    below = [(h, c) for h, c in prof if h <= 1500]
    top_h, top = max(below, key=lambda x: x[1])
    if max(c for _, c in prof) < .3: return 0
    high = [c for h, c in prof if h >= 1500]
    if high and min(high) >= .5 and top >= .5: return 1
    if top < .6: return None                                    # nur stellenweise Nebel
    above = [(h, c) for h, c in prof if h > top_h]
    # Oberhalb muss es über mindestens 500 Höhenmeter klar bleiben, sonst sind es gewöhnliche Wolken
    clear = next((h for i, (h, c) in enumerate(above) if c <= top / 3 and all(d <= .35 for g, d in above[i:] if g <= h + 800)), None)
    if clear is None or not any(h >= clear + 500 for h, _ in above): return None
    lower = max(h for h, c in prof if h < clear and c >= top * 2 / 3)
    inside = [x for y, x in pairs if y < (lower + clear) / 2]
    if not inside: return None                                  # kein Punkt der Region liegt so tief, also keine Aussage
    if sum(inside) / len(inside) < .5: return None              # nur ein kleiner Teil der Region
    if clear - lower > 350 or lower > 1500: return None         # Übergang zu breit oder zu hoch für eine Nebeldecke
    if clear - lower < 100: lower = clear - 100
    return [lower, clear]


def steady(row, need=4):
    """Eine Nebeldecke hält sich über Stunden. Werte, die nicht mindestens `need` Stunden lang ähnlich bleiben, werden «unklar»."""
    out, i = list(row), 0
    while i < len(row):
        j = i + 1
        if isinstance(row[i], list):
            while j < len(row) and isinstance(row[j], list) and abs(sum(row[j]) - sum(row[j - 1])) <= 400: j += 1
            if j - i < need: out[i:j] = [None] * (j - i)
        i = j
    return out


def fetch(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'nebelkarte-schweiz'}), timeout=90) as r: return r.read()
        except Exception:
            if i == tries - 1: raise
            time.sleep(5 * (i + 1))


def latest_run():
    """Neuster Lauf, für den alle drei Wolkendateien vorhanden sind."""
    now = dt.datetime.now(dt.timezone.utc)
    for d in (now, now - dt.timedelta(days=1)):
        try: assets = json.loads(fetch(f'{STAC}/items/{d:%Y%m%d}-ch'))['assets']
        except Exception as e: print('Tag fehlt:', f'{d:%Y%m%d}', e, file=sys.stderr); continue
        runs = defaultdict(set)
        for k in assets:
            m = re.fullmatch(r'vnut12\.lssw\.(\d{12})\.(\w+)\.csv', k)
            if m: runs[m[1]].add(m[2])
        full = [r for r, p in runs.items() if {LOW, MID, HIGH} <= p]
        if full: return max(full)
    raise SystemExit('Kein vollständiger Lauf gefunden')


def read_points(raw):
    pts = {}
    for r in csv.DictReader(io.StringIO(raw.decode('latin1')), delimiter=';'):
        try: h, lon, lat = (float(r[k]) for k in ('point_height_masl', 'point_coordinates_wgs84_lon', 'point_coordinates_wgs84_lat'))
        except ValueError: continue
        pts[r['point_id'], r['point_type_id']] = (h, lon, lat)     # erst beide Nummern zusammen sind eindeutig
    return pts


def read_values(raw, par, first, last):
    out = defaultdict(dict); lines = io.StringIO(raw.decode('latin1'))
    head = next(lines).strip().split(';')
    if head != ['point_id', 'point_type_id', 'Date', par]: raise SystemExit(f'Unerwarteter Aufbau von {par}: {head}')
    for l in lines:
        a = l.rstrip().split(';')
        if first <= a[2] <= last and a[3]: out[a[2]][a[0], a[1]] = float(a[3])
    return out


def build(run, points, load):
    start = dt.datetime.strptime(run, '%Y%m%d%H%M')
    # Die Daten beginnen einige Stunden vor dem Lauf. Sie helfen beim Beurteilen der Dauer, werden aber nicht ausgegeben.
    begin, first, last = f'{start - dt.timedelta(hours=6):%Y%m%d%H%M}', f'{start:%Y%m%d%H%M}', f'{start + dt.timedelta(hours=HOURS):%Y%m%d%H%M}'
    low, mid, high = (read_values(load(p), p, begin, last) for p in (LOW, MID, HIGH))
    times = sorted(low)
    if len(times) < 24: raise SystemExit(f'Nur {len(times)} Stunden in den Daten')
    members, cells = defaultdict(list), defaultdict(list)
    for k, (h, lon, lat) in points.items():
        r = region(lon, lat)
        if r: members[r].append((k, h))
        cells[f'{math.floor(lon / CELL_LON)}_{math.floor(lat / CELL_LAT)}'].append(k)
    skip = sum(t < first for t in times)
    regions = {r: steady([estimate([(h, low[t][k]) for k, h in m if k in low[t]]) for t in times])[skip:] for r, m in members.items()}
    times = times[skip:]
    # Je Zelle eine Ziffer pro Stunde: Bewölkung in Zehnteln (höchstens 9), der grössere Wert von mittel und hoch; «-» = keine Angabe
    def digit(t, ks):
        v = [[f[t][k] for k in ks if k in f[t]] for f in (mid, high)]
        return str(min(9, int(max(sum(x) / len(x) for x in v) * 10))) if all(v) else '-'
    clouds = {c: ''.join(digit(t, ks) for t in times) for c, ks in sorted(cells.items())}
    iso = lambda t: f'{t[:4]}-{t[4:6]}-{t[6:8]}T{t[8:10]}:{t[10:]}Z'
    return {'lauf': iso(run), 'zeiten': [iso(t) for t in times], 'regionen': regions, 'raster': [CELL_LON, CELL_LAT], 'wolken': clouds}


def main():
    a = argparse.ArgumentParser(); a.add_argument('ziel'); a.add_argument('--ordner'); a.add_argument('--lauf'); a = a.parse_args()
    if a.ordner:
        run = a.lauf
        def load(p):
            f = os.path.join(a.ordner, f'{run[:10]}.{p}.csv.gz'); return gzip.open(f).read()
        meta = open(os.path.join(a.ordner, 'points.csv'), 'rb').read()
    else:
        run = latest_run(); load = lambda p: fetch(f'{FILES}/{run[:8]}-ch/vnut12.lssw.{run}.{p}.csv')
        meta = fetch(f'{FILES}/ogd-local-forecasting_meta_point.csv')
    d = build(run, read_points(meta), load)
    with open(a.ziel, 'w') as f: json.dump(d, f, separators=(',', ':'))
    print('Lauf', d['lauf'], len(d['zeiten']), 'Stunden,', os.path.getsize(a.ziel) // 1000, 'kB')


if __name__ == '__main__': main()
