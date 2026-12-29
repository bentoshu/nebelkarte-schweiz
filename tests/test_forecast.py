# python3 -m unittest tests/test_forecast.py
import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))
from forecast import estimate, steady, region, read_points

H = [h for h in range(300, 2600, 20)]
layer = lambda top: [(h, 1. if h < top else 0.) for h in H]


class Test(unittest.TestCase):
    def test_boundary(self):
        for top in (600, 800, 1000, 1300):
            lo, hi = estimate(layer(top)); self.assertLessEqual(lo, top); self.assertGreaterEqual(hi, top - 50); self.assertLessEqual(hi - lo, 200)

    def test_no_fog(self): self.assertEqual(estimate([(h, .05) for h in H]), 0)

    def test_overcast(self): self.assertEqual(estimate([(h, 1.) for h in H]), 1)

    def test_unclear(self):
        self.assertIsNone(estimate([(h, .45 if h < 900 else 0.) for h in H]))                     # nur stellenweise
        self.assertIsNone(estimate([(h, max(0, 1 - (h - 400) / 1500)) for h in H]))               # kein klarer Übergang
        self.assertIsNone(estimate([(h, 1. if h < 800 or 1300 < h < 1900 else 0.) for h in H]))   # Wolken darüber
        self.assertIsNone(estimate([])); self.assertIsNone(estimate(layer(800)[:30]))              # zu wenig Punkte oben

    def test_layer_below_all_points(self):
        # 29.12.2026: Die berechnete Schicht lag tiefer als der tiefste Punkt der Region, das brach die ganze Prognose ab
        self.assertIsNone(estimate([(h, 1.) for h in (353, 360, 361, 370, 374)] + [(h, 0.) for h in range(376, 2600, 2)]))

    def test_steady(self):
        f = [700, 900]
        self.assertEqual(steady([0, f, 0, f, f, f, f, 1]), [0, None, 0, f, f, f, f, 1])
        self.assertEqual(steady([f, f, [1500, 1700], f]), [None] * 4)

    def test_regions(self):
        for name, lon, lat, r in [('Zürich', 8.54, 47.37, 'mitte'), ('Bern', 7.44, 46.95, 'mitte'), ('Luzern', 8.31, 47.05, 'mitte'), ('Genf', 6.14, 46.2, 'west'),
                                  ('Lausanne', 6.63, 46.52, 'west'), ('St. Gallen', 9.38, 47.42, 'ost'), ('Buchs SG', 9.48, 47.17, 'ost'), ('Chur', 9.53, 46.85, 'alpen'),
                                  ('Sitten', 7.36, 46.23, 'alpen'), ('Andermatt', 8.59, 46.64, 'alpen'), ('Davos', 9.84, 46.8, 'alpen'), ('Lugano', 8.95, 46.01, 'sued'), ('Bellinzona', 9.02, 46.19, 'sued')]:
            self.assertEqual(region(lon, lat), r, name)

    def test_points_need_both_numbers(self):
        p = read_points('point_id;point_type_id;point_height_masl;point_coordinates_wgs84_lat;point_coordinates_wgs84_lon\n1;1;500;47;8\n1;2;900;47;8\n2;1;;47;8\n'.encode())
        self.assertEqual({k: v[0] for k, v in p.items()}, {('1', '1'): 500, ('1', '2'): 900})
