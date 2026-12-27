// node --test tests/logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { status, clampFog, search, plain, readHash, writeHash, km, chooseLang } from '../logic.js';
import de from '../texte.de.js';
import fr from '../texte.fr.js';
const read = f => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url))).daten.map(([n, h, lon, lat, rank, area, alt]) => {
  const names = [...n.split(' / '), ...alt.split(', ')].filter(Boolean).map(plain);
  return { n, h, lon, lat, rank, area, names, key: ' ' + names.join(' ') + ' ' + plain(area) };
});
const peaks = read('peaks.json'), places = read('places.json');
const five = { 'Säntis': [2502, 'AI'], 'Rigi Kulm': [1798, 'SZ'], 'Chasseral': [1606, 'BE'], 'Napf': [1406, 'BE'], 'Hörnli': [1133, 'Fischenthal ZH'] };
const get = n => peaks.find(p => p.n === n && p.area.endsWith(five[n][1]));

test('fünf Testgipfel: Höhe ±10 m und bei 1000 m frei', () => {
  for (const n in five) { assert.ok(Math.abs(get(n).h - five[n][0]) <= 10, n); assert.equal(status(get(n).h, 1000), 'frei', n); }
});
test('Hörnli: 1000 frei, 1100 knapp, 1200 im Nebel', () => {
  assert.deepEqual([1000, 1100, 1200].map(f => status(get('Hörnli').h, f)), ['frei', 'knapp', 'nebel']);
});
test('Grenzfälle der Regel', () => {
  assert.deepEqual([999, 1000, 1099, 1100].map(h => status(h, 1000)), ['nebel', 'knapp', 'knapp', 'frei']);
});
test('St. Gallen und Rheintal liegen bei 1000 m im Nebel', () => {
  for (const n of ['St. Gallen', 'Altstätten SG', 'Buchs SG', 'Widnau']) { const p = places.find(p => p.n === n); assert.ok(p, n); assert.equal(status(p.h, 1000), 'nebel', n); }
});
test('Suche: Umlaute, Fremdnamen, Kanton', () => {
  for (const q of ['santis', 'Saentis', 'SÄNTIS']) assert.equal(search(peaks, q)[0].h, 2502, q);
  assert.equal(search(places, 'Genf')[0].n, 'Genève');
  assert.equal(search(peaks, 'hörnli zh')[0].h, 1133);
  assert.equal(search(peaks, 'Pfänder')[0].h, 1062);
  assert.equal(search(peaks, 'xyzxyz').length, 0);
});
test('Zahlenfeld und Link', () => {
  assert.deepEqual([clampFog('1234'), clampFog('100'), clampFog(9999), clampFog(''), clampFog('x')], [1230, 300, 3000, null, null]);
  const h = readHash(writeHash(1150, { lat: 47.1, lng: 9.2 }, 9.5));
  assert.deepEqual(h, { fog: 1150, view: { lat: 47.1, lon: 9.2, zoom: 9.5 } });
  assert.deepEqual(readHash('#h=abc&lat=&lon=900&z=4'), { fog: null });
  assert.ok(Math.abs(km(9.34324, 47.24942, 8.48529, 47.05679) - 68.2) < 1.5);
});
test('Startsprache: gemerkt, sonst Gerät, sonst Deutsch', () => {
  assert.equal(chooseLang('fr', ['de-CH']), 'fr'); assert.equal(chooseLang(null, ['fr-CH', 'de']), 'fr');
  assert.equal(chooseLang(null, ['en-US', 'fr-FR']), 'fr'); assert.equal(chooseLang('xx', ['en']), 'de'); assert.equal(chooseLang(null), 'de');
});
test('Deutsch und Französisch haben dieselben Einträge, keiner ist leer', () => {
  const walk = (a, b, at = '') => { assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), at);
    for (const k in a) { assert.equal(typeof a[k], typeof b[k], at + k); if (typeof a[k] === 'object') walk(a[k], b[k], k + '.'); else for (const t of [a, b]) assert.ok(typeof t[k] === 'function' ? t[k](1234) && t[k](1) : t[k].trim(), at + k); } };
  walk(de, fr);
  assert.ok(!/ß/.test(JSON.stringify(de)));
});
