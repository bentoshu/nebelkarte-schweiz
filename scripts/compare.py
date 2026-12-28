#!/usr/bin/env python3
"""Vergleicht die Schätzung mit dem publizierten Wetterbericht und mit Messungen. Für VERGLEICH.md.

Aufruf: python3 -I scripts/compare.py JJJJ-MM-TT      (höchstens etwa drei Tage zurück)
Zeigt die Schätzung für 12 Uhr aus dem Lauf von 9 UTC, die Sätze zum Nebel aus dem Bericht und die Sonne an Messstationen.
"""
import csv, html, io, json, os, re, sys, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from zoneinfo import ZoneInfo
import datetime as dt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import forecast as F

SMN = 'https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn'
NAMES = {'west': 'Westschweiz', 'mitte': 'Mittelland', 'ost': 'Ostschweiz', 'alpen': 'Alpentäler', 'sued': 'Tessin'}


def estimates(day):
    run, pts = f'{day:%Y%m%d}0900', F.read_points(F.fetch(f'{F.FILES}/ogd-local-forecasting_meta_point.csv'))
    d = F.build(run, pts, lambda p: F.fetch(f'{F.FILES}/{run[:8]}-ch/vnut12.lssw.{run}.{p}.csv'))
    noon = dt.datetime(day.year, day.month, day.day, 12, tzinfo=ZoneInfo('Europe/Zurich')).astimezone(dt.timezone.utc)
    i = d['zeiten'].index(f'{noon:%Y-%m-%dT%H:%M}Z')
    show = lambda v: 'unklar' if v is None else 'kein Nebel' if v == 0 else 'tiefe Wolken überall' if v == 1 else f'{v[0]}–{v[1]} m, Mitte {sum(v) // 2}'
    print('\nSchätzung für 12 Uhr, Lauf 9 UTC')
    for r in NAMES: print(f'  {NAMES[r]:12} {show(d["regionen"][r][i])}')


def report(day):
    print('\nPublizierter Bericht')
    q = urllib.parse.urlencode({'search': f'Wetter am {day:%d.%m.%Y}', 'per_page': 20, '_fields': 'link,title,content'})
    posts = [p for p in json.loads(F.fetch(f'https://polizei.news/wp-json/wp/v2/posts?{q}')) if f'{day:%d.%m.%Y}' in p['title']['rendered']]
    if not posts: print('  Kein Bericht gefunden'); return
    text = re.sub(r'</(p|h\d|li|div)>|<br ?/?>', '\n', re.sub(r'(?s)<(script|style).*?</\1>', '', posts[0]['content']['rendered']))
    print(' ', posts[0]['link'])
    for l in html.unescape(re.sub(r'<[^>]+>', ' ', text)).split('\n'):
        l = re.sub(r'\s+', ' ', l).strip()
        if l and (len(l) < 60 or re.search('[Nn]ebel|Obergrenze|sonnig|Sonnig|bewölkt', l)): print('  -', l[:400])


def stations(day):
    print('\nMessungen 10–14 UTC: Höhe, Station, Sonne in Minuten pro Stunde')
    meta = list(csv.DictReader(io.StringIO(F.fetch(f'{SMN}/ogd-smn_meta_stations.csv').decode('latin1')), delimiter=';'))
    def one(s):
        a, sun = s['station_abbr'].lower(), []
        for part in ('recent', 'now'):
            try: rows = csv.DictReader(io.StringIO(F.fetch(f'{SMN}/{a}/ogd-smn_{a}_h_{part}.csv', 1).decode('latin1')), delimiter=';')
            except Exception: continue
            got = [float(r['sre000h0']) for r in rows if r['reference_timestamp'][:10] == f'{day:%d.%m.%Y}' and 10 <= int(r['reference_timestamp'][11:13]) <= 14 and r.get('sre000h0')]
            if len(got) > len(sun): sun = got
        return (float(s['station_height_masl']), s['station_name'], round(sum(sun) / len(sun)), F.region(float(s['station_coordinates_wgs84_lon']), float(s['station_coordinates_wgs84_lat']))) if sun else None
    with ThreadPoolExecutor(12) as ex: res = sorted(x for x in ex.map(one, meta) if x)
    for r in NAMES: print(f'  {NAMES[r]}:', ', '.join(f'{h:.0f} {n} {m}' for h, n, m, g in res if g == r and h < 1700))


if __name__ == '__main__':
    day = date.fromisoformat(sys.argv[1]); print(day)
    for part in (estimates, report, stations):
        try: part(day)
        except Exception as e: print(f'  FEHLER in {part.__name__}: {e}')
