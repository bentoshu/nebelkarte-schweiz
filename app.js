import * as maplibregl from './lib/maplibre/maplibre-gl.mjs';
import de from './texte.de.js';
import fr from './texte.fr.js';
import { setupForecast } from './prognose.js';
import { status, clampFog, search, plain, km, readHash, writeHash, chooseLang, chooseDetail, blur, DETAILS, DETAIL_ZOOM, H_MIN, H_MAX, H_STEP, H_START } from './logic.js';

const $ = id => document.getElementById(id);
const SWISS = [[5.93, 45.8], [10.51, 47.83]];
const FONT = ['sans-serif'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const start = readHash(location.hash);
let fog = start.fog ?? H_START, sortBy = 'clear', me = null, here = null, meMarker, sel = null, pin, peaks = [], places = [], ready = false;

// ---------- Texte
const LANGS = { de, fr };
const saved = k => { try { return localStorage.getItem(k); } catch { return null; } };
const stored = () => saved('sprache');
let detail = chooseDetail(saved('details'));
let lang = chooseLang(stored(), navigator.languages), T = LANGS[lang];
const text = (id, s) => { $(id).textContent = s; };
const name = (id, s) => { $(id).setAttribute('aria-label', s); $(id).title = s; };
function fixedTexts() {
  document.documentElement.lang = T.sprache;
  document.title = T.titel;
  document.querySelector('meta[name=description]').content = T.beschreibung;
  document.querySelector('meta[name=apple-mobile-web-app-title]').content = T.kurzname;
  text('foglabel', T.nebelgrenze); text('loading', T.laden); text('incut', T.imAusschnitt);
  text('byclear', T.nachAbstand); text('bydist', T.nachDistanz);
  text('toggletext', $('panel').classList.contains('open') ? T.listeSchliessen : T.listeZeigen);
  $('search').placeholder = T.suche;
  name('search', T.suche); name('fog', T.nebelgrenze); name('down', T.tiefer); name('up', T.hoeher);
  name('home', T.ganzeSchweiz); name('locate', T.standort); name('share', T.teilen); name('layers', T.details);
  text('ltitle', T.details); text('lhint', T.detailsHinweis); for (const d of DETAILS) text(`l${d}`, T.detailsArt[d]); name('cclose', T.schliessen); name('sort', T.sortieren);
  text('lang', T.wechsel); name('lang', T.wechselTitel); $('lang').lang = lang === 'de' ? 'fr' : 'de';
}
function switchLang() {
  lang = lang === 'de' ? 'fr' : 'de'; T = LANGS[lang];
  try { localStorage.setItem('sprache', lang); } catch { /* Wahl gilt dann nur bis zum Neuladen */ }
  fixedTexts();
  $('toast').hidden = true;
  prog.draw();
  if (failed) text('loading', T.ladefehler);
  if (meMarker) meMarker.getElement().title = T.standortDu;
  if (!$('results').hidden) results();
  if (sel) card();
  list();
}
// Länder werden übersetzt, Gemeinden behalten ihren amtlichen Namen
const area = p => T.laender[p.area] || p.area;
let failed = false, prog;

// ---------- Farben
const LIGHT = { land: [[200, '#a9bd86'], [600, '#b9bd7f'], [1100, '#c2a468'], [1700, '#a97f55'], [2400, '#94786a'], [3200, '#84797c'], [4600, '#6d6a74']],
  shadow: '#2f2433', high: '#fff3d6', lake: '#5d9fc4', border: '#8c1c3c', fogA: '#dbe3e9', fogB: '#fbfcfd', fogNah: '#f7fafc', bg: '#eef2f4',
  ink: '#1b1210', halo: '#ffffff', town: '#26343d', frei: '#7a2410', knapp: '#d07a00', nebel: '#66757f' };
const DARK = { land: [[200, '#4d5d3f'], [600, '#5b6040'], [1100, '#6d5a3a'], [1700, '#6b4c36'], [2400, '#5f4a44'], [3200, '#57504f'], [4600, '#4c4a52']],
  shadow: '#07090d', high: '#e8c999', lake: '#2c6485', border: '#ff7d9c', fogA: '#8f9da8', fogB: '#b9c4cc', fogNah: '#96a6b3', bg: '#20303b',
  ink: '#fff6ef', halo: '#1a1412', town: '#13202a', frei: '#ffb59c', knapp: '#ffc040', nebel: '#4a5862' };
const media = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : media.matches; };
let C = isDark() ? DARK : LIGHT;

// ---------- Kartenausdrücke
const rgba = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
const landColor = () => ['interpolate', ['linear'], ['elevation'], ...C.land.flat()];
// Weiche Kante, die genau auf der eingestellten Höhe endet: knapp darunter schon deutlich, darüber nichts.
const fogColor = h => ['interpolate', ['linear'], ['elevation'],
  h - 220, rgba(C.fogB, .95), h - 45, rgba(C.fogA, .92), h - 12, rgba(C.fogA, .72), h, rgba(C.fogA, .38), h + 6, rgba(C.fogA, 0)];
// Zusätzlicher, fast deckender Nebel über den Kartendetails, sonst heben sich Nebel und Land zu wenig ab.
const nearFogColor = h => ['interpolate', ['linear'], ['elevation'],
  h - 120, rgba(C.fogNah, 1), h - 25, rgba(C.fogNah, .97), h - 6, rgba(C.fogNah, .85), h, rgba(C.fogNah, .3), h + 4, rgba(C.fogNah, 0)];
// Namen erscheinen nach Eigenständigkeit (km bis zum nächsten höheren Gipfel), beim Vergrössern immer mehr.
const byZoom = ['>=', ['get', 'i'], ['step', ['zoom'], 14, 7, 7, 8, 3, 9, 1.5, 10, .6, 11, 0]];
const upFilter = h => ['all', ['>=', ['get', 'h'], h], byZoom];
const lowFilter = h => ['all', ['<', ['get', 'h'], h], byZoom];
const near = h => ['<', ['get', 'h'], h + 100];
const label = ['format', ['get', 'n'], {}, '\n', {}, ['concat', ['to-string', ['get', 'h']], ' m'], { 'font-scale': .88 }];

// Landeskarte und Relief kommen direkt von swisstopo, erst beim Heranzoomen und nur die gewählte Ansicht.
const TILES = window.NEBEL_SWISSTOPO || 'https://wmts.geo.admin.ch/1.0.0/';
const wmts = (layer, ext, maxzoom) => ({ type: 'raster', tiles: [`${TILES}${layer}/default/current/3857/{z}/{x}/{y}.${ext}`], tileSize: 256, minzoom: 8, maxzoom, bounds: [5.9, 45.77, 10.55, 47.85] });
// Zweimal gezeichnet: kräftig unter dem Nebel und nochmals schwach darüber, damit sie durchschimmert
const fadeIn = v => ['interpolate', ['linear'], ['zoom'], DETAIL_ZOOM, 0, DETAIL_ZOOM + .6, v];
const detailLayer = (kind, where, opacity) => ({ id: `${kind}-${where}`, type: 'raster', source: kind, minzoom: DETAIL_ZOOM, layout: { visibility: detail === kind ? 'visible' : 'none' },
  paint: { 'raster-opacity': fadeIn(opacity), 'raster-fade-duration': calm ? 0 : 200,
    // Dunkle Ansicht: Karte umgekehrt, also helle Linien auf dunklem Grund. Das Relief bleibt, nur gedämpft.
    ...(C === DARK ? (kind === 'karte' ? { 'raster-brightness-min': 1, 'raster-brightness-max': 0 } : { 'raster-brightness-max': .7 })
      // Helle Ansicht: weisses Kartenpapier abdunkeln, damit das Land kräftig bleibt und sich vom Nebel abhebt
      : where === 'unten' ? { 'raster-brightness-max': kind === 'karte' ? .72 : .85 } : {}) } });
function setDetail(d) {
  detail = d; try { localStorage.setItem('details', d); } catch { /* gilt bis zum Neuladen */ }
  markDetail(); if (!ready) return;
  for (const k of ['karte', 'relief']) for (const w of ['unten', 'oben']) map.setLayoutProperty(`${k}-${w}`, 'visibility', d === k ? 'visible' : 'none');
  map.setLayoutProperty('fog-nah', 'visibility', d === 'aus' ? 'none' : 'visible');
  map.setLayerZoomRange('towns', 0, townMax());
}
const townMax = () => (detail === 'karte' ? DETAIL_ZOOM + .3 : 24);   // die Landeskarte hat eigene Ortsnamen
function markDetail() { for (const d of DETAILS) $(`l${d}`).setAttribute('aria-pressed', d === detail); }
function style() {
  return {
    version: 8,
    sources: {
      dem: { type: 'raster-dem', tiles: [window.NEBEL_TILES || new URL('data/terrain/', location.href.split('#')[0]).href + '{z}/{x}/{y}.webp'],
        encoding: 'terrarium', tileSize: 256, minzoom: 6, maxzoom: 11, bounds: [5.625, 45.5833, 11.25, 48.4583], attribution: T.quelle },
      lakes: { type: 'geojson', data: 'data/lakes.json' },
      border: { type: 'geojson', data: 'data/border.json' },
      karte: wmts('ch.swisstopo.pixelkarte-grau', 'jpeg', 18), relief: wmts('ch.swisstopo.swissalti3d-reliefschattierung', 'png', 17),
      frame: { type: 'geojson', data: frame() },
      towns: { type: 'geojson', data: fc(places.filter(p => p.rank >= 4)) },
      peaks: { type: 'geojson', data: fc(peaks), tolerance: 0 },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': C.bg } },
      { id: 'land', type: 'color-relief', source: 'dem', paint: { 'color-relief-color': landColor() } },
      { id: 'shade', type: 'hillshade', source: 'dem', paint: { 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 6, .55, 11, .42],
        'hillshade-shadow-color': C.shadow, 'hillshade-highlight-color': C.high, 'hillshade-accent-color': C.shadow, 'hillshade-illumination-anchor': 'map' } },
      detailLayer('karte', 'unten', C === DARK ? .55 : .42), detailLayer('relief', 'unten', C === DARK ? .55 : .4),
      { id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': C.lake } },
      { id: 'fog', type: 'color-relief', source: 'dem', paint: { 'color-relief-color': fogColor(fog) } },
      { id: 'fog-nah', type: 'color-relief', source: 'dem', minzoom: DETAIL_ZOOM, layout: { visibility: detail === 'aus' ? 'none' : 'visible' },
        paint: { 'color-relief-color': nearFogColor(fog), 'color-relief-opacity': fadeIn(1) } },
      // Seen schimmern zur Orientierung durch den Nebel
      { id: 'lakes-hint', type: 'fill', source: 'lakes', paint: { 'fill-color': C.lake, 'fill-opacity': C === DARK ? .3 : .26 } },
      detailLayer('karte', 'oben', .1), detailLayer('relief', 'oben', .1),
      { id: 'border', type: 'line', source: 'border', layout: { 'line-join': 'round' },
        paint: { 'line-color': C.border, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.4, 11, 3], 'line-opacity': .8 } },
      { id: 'frame', type: 'fill', source: 'frame', paint: { 'fill-color': C.bg } },
      { id: 'edge', type: 'line', source: 'frame', paint: { 'line-color': C.bg, 'line-width': 90, 'line-blur': 80 } },
      { id: 'low', type: 'symbol', source: 'peaks', minzoom: 9, filter: lowFilter(fog),
        layout: { ...peakLayout(), 'icon-image': 'nebel', 'text-size': 12 },
        paint: { 'text-color': C.nebel, 'text-halo-color': rgba(C.fogB, .7), 'text-halo-width': 1, 'text-opacity': .85, 'icon-opacity': .8 } },
      { id: 'up', type: 'symbol', source: 'peaks', filter: upFilter(fog),
        layout: { ...peakLayout(), 'icon-image': ['case', near(fog), 'knapp', 'frei'], 'text-size': ['interpolate', ['linear'], ['zoom'], 6, 12.5, 11, 15] },
        paint: { 'text-color': C.ink, 'text-halo-color': C.halo, 'text-halo-width': 1.8 } },
      { id: 'towns', type: 'symbol', source: 'towns', maxzoom: townMax(), filter: ['>=', ['get', 'i'], ['step', ['zoom'], 6, 8, 5, 9, 4]],
        layout: { 'text-field': ['get', 'n'], 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 6, 12, 11, 16],
          'icon-image': 'town', 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': .55, 'text-justify': 'auto',
          'symbol-sort-key': ['-', ['get', 'i']], 'text-padding': 4 },
        paint: { 'text-color': C.town, 'text-halo-color': rgba(C.fogB, .85), 'text-halo-width': 1.6 } },
    ],
  };
}
function peakLayout() {
  return { 'text-field': label, 'text-font': FONT, 'text-line-height': 1.1, 'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
    'text-radial-offset': .75, 'text-justify': 'auto', 'symbol-sort-key': ['-', ['get', 'i']], 'text-padding': 5, 'icon-padding': 2, 'text-max-width': 9 };
}
function fc(list) {
  return { type: 'FeatureCollection', features: list.map(p => ({ type: 'Feature', id: p.id,
    properties: { n: p.n, h: p.h, i: p.rank, id: p.id }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } })) };
}
function frame() {
  const [w, s, e, n] = [5.625, 45.5833, 11.25, 48.4583];
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [
    [[-30, 20], [50, 20], [50, 70], [-30, 70], [-30, 20]], [[w, s], [w, n], [e, n], [e, s], [w, s]]] } };
}

// ---------- Zeichen: Dreieck = frei, Raute = knapp, leerer Kreis = im Nebel
const SHAPE = { frei: 'M8 1L15.5 15H.5z', knapp: 'M8 .5L15.5 8 8 15.5.5 8z', nebel: 'M8 3a5 5 0 1 0 .01 0z' };
function icon(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 40;
  const x = c.getContext('2d'); x.scale(2, 2); x.translate(2, 2);
  if (kind === 'town') { x.beginPath(); x.arc(8, 8, 2.6, 0, 7); x.fillStyle = C.town; x.strokeStyle = C.halo === '#ffffff' ? '#fff' : C.fogB; x.lineWidth = 2.4; x.stroke(); x.fill(); }
  else { const p = new Path2D(SHAPE[kind]); x.lineJoin = 'round'; x.lineWidth = kind === 'nebel' ? 2 : 3; x.strokeStyle = kind === 'nebel' ? C.nebel : C.halo; x.stroke(p); if (kind !== 'nebel') { x.fillStyle = C[kind]; x.fill(p); } }
  return x.getImageData(0, 0, 40, 40);
}
function symbol(kind) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', `sym ${kind}`); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', SHAPE[kind]); s.append(p); return s;
}

// ---------- Daten laden
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
async function load(file, kind) {
  const r = await fetch(`data/${file}`);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return (await r.json()).daten.map(([n, h, lon, lat, rank, area, alt], id) => {
    const lands = Object.values(LANGS).map(t => t.laender[area] || area).join(' '), names = [...n.split(' / '), ...alt.split(', ')].filter(Boolean).map(plain);
    return { id, kind, n, h, lon, lat, rank, area, names, key: ' ' + names.join(' ') + ' ' + plain(lands) };
  });
}

let map;
async function init() {
  [peaks, places] = await Promise.all([load('peaks.json', 'peak'), load('places.json', 'place')]);
  const view = start.view;
  map = new maplibregl.Map({
    container: 'map', style: style(), attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    renderWorldCopies: false, maxZoom: 15, fadeDuration: calm ? 0 : 150,
    ...(view ? { center: [view.lon, view.lat], zoom: view.zoom } : { bounds: SWISS, fitBoundsOptions: { padding: 12 } }),
    // Karte darf nicht aus der Schweiz hinausgeschoben werden
    transformConstrain: (c, z) => ({ center: new maplibregl.LngLat(Math.min(10.9, Math.max(5.8, c.lng)), Math.min(48.2, Math.max(45.75, c.lat))), zoom: Math.min(15, Math.max(5, z)) }),
  });
  map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
  map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-right');
  const icons = () => ['frei', 'knapp', 'nebel', 'town'].forEach(k => map.hasImage(k) || map.addImage(k, icon(k), { pixelRatio: 2 }));
  map.on('style.load', () => { icons(); ready = true; applyFog(); });
  map.on('load', () => { $('loading').hidden = true; });
  map.on('moveend', () => { list(); saveUrl(); });
  map.on('click', e => {
    const b = [[e.point.x - 12, e.point.y - 12], [e.point.x + 12, e.point.y + 12]];
    const f = map.queryRenderedFeatures(b, { layers: ['up', 'low', 'towns'] })[0];
    if (f) select((f.layer.id === 'towns' ? places : peaks)[f.properties.id]);
    else { select(null); document.activeElement?.blur?.(); }
  });
  const recolor = () => { const n = isDark() ? DARK : LIGHT; if (n === C) return; C = n; ready = false; map.setStyle(style(), { diff: false }); };
  media.addEventListener('change', recolor);
  new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.nebel = { map, get fog() { return fog; } };
  list();
}

// ---------- Nebel: Fläche bei jedem Bild, Namen und Liste etwas gedrosselt
let frameId = 0, slow = 0, shown = null;
function setFog(v) {
  fog = v;
  $('fog').value = v; $('fog').style.setProperty('--p', `${(v - H_MIN) / (H_MAX - H_MIN) * 100}%`);
  $('fog').setAttribute('aria-valuetext', T.hoehe(v));
  if (document.activeElement !== $('fognum')) $('fognum').value = v;
  frameId ||= requestAnimationFrame(applyFog); prog?.sync();
}
function applyFog() {
  frameId = 0;
  if (ready) for (const [l, c] of [['fog', fogColor], ['fog-nah', nearFogColor]]) map.setPaintProperty(l, 'color-relief-color', c(fog), { validate: false });
  if (sel) card();
  slow ||= setTimeout(applyNames, 110);
}
function applyNames() {
  slow = 0;
  if (ready && shown !== map.style) shown = map.style;
  if (ready) {
    map.setFilter('up', upFilter(fog), { validate: false });
    map.setFilter('low', lowFilter(fog), { validate: false });
    map.setLayoutProperty('up', 'icon-image', ['case', near(fog), 'knapp', 'frei'], { validate: false });
  }
  list(); saveUrl();
}
function saveUrl() {
  if (!map) return;
  try { history.replaceState(null, '', writeHash(fog, blur(map.getCenter(), here), map.getZoom())); } catch { /* Vorschau ohne Adresszeile */ }
}

// ---------- Liste
function list() {
  if (!map) return;
  const b = map.getBounds(), c = me || { lon: map.getCenter().lng, lat: map.getCenter().lat }, rows = [];
  for (const p of peaks) if (p.h >= fog && p.lon >= b.getWest() && p.lon <= b.getEast() && p.lat >= b.getSouth() && p.lat <= b.getNorth()) rows.push(p);
  text('count', T.gipfelImBild(rows.length));
  $('byclear').setAttribute('aria-pressed', sortBy === 'clear'); $('bydist').setAttribute('aria-pressed', sortBy === 'dist');
  if (!$('list').offsetParent) return;
  const d = new Map(rows.map(p => [p, km(c.lon, c.lat, p.lon, p.lat)]));
  rows.sort(sortBy === 'dist' ? (p, q) => d.get(p) - d.get(q) : (p, q) => q.h - p.h || q.rank - p.rank);
  text('distnote', me ? T.distanzVonHier : T.distanzVonMitte); $('distnote').hidden = sortBy !== 'dist';
  const max = 100;
  $('peaks').replaceChildren(...rows.slice(0, max).map(p => { const li = el('li'); li.append(row(p, T.km(d.get(p)))); return li; }));
  text('more', rows.length ? (rows.length > max ? T.mehr(rows.length - max) : '') : T.keine);
}
function row(p, extra) {
  const s = status(p.h, fog), r = el('button', 'row'), a = el('span'), v = el('span', `val ${s}`);
  r.type = 'button'; r.dataset.status = s;
  a.append(el('span', '', p.n), el('small', '', `${T.hoehe(p.h)}, ${area(p)}`));
  v.append(s === 'nebel' ? T.status.nebel : T.plus(p.h - fog));
  v.append(el('small', '', [s === 'knapp' ? T.knappKurz : '', p.kind === 'peak' && prog?.clouds(p) === 'viel' ? T.wolkenKurz : '', extra].filter(Boolean).join(' · ')));
  r.append(symbol(s), a, v);
  r.onclick = () => jump(p);
  return r;
}

// ---------- Auswahl
function jump(p) {
  $('search').blur(); $('results').hidden = true;
  select(p);
  map[calm ? 'jumpTo' : 'flyTo']({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 12.2), ...(calm ? {} : { duration: 1400 }) });
}
function select(p) {
  sel = p; pin?.remove(); $('card').hidden = !p;
  if (!p) return;
  pin = new maplibregl.Marker({ element: el('div', 'pin') }).setLngLat([p.lon, p.lat]).addTo(map);
  card();
}
function card() {
  const s = status(sel.h, fog);
  text('cname', sel.n); text('cinfo', `${T.hoehe(sel.h)}, ${area(sel)}`);
  text('cstat', `${T.status[s]}, ${T.abstand(sel.h - fog)}`); $('cstat').className = s;
  const c = sel.kind === 'peak' ? prog?.clouds(sel) : undefined;
  $('ccloud').hidden = c === undefined; if (c !== undefined) text('ccloud', T.wolken[c] || T.wolken.keine);
}

// ---------- Suche
function results() {
  const q = $('search').value, box = $('results');
  if (!q.trim() || !map) { box.hidden = true; return []; }
  const all = search([...peaks, ...places.map(p => (p.rank < 10 ? { ...p, rank: p.rank * 6 } : p))], q);
  box.replaceChildren(...(all.length ? all.map(p => { const li = el('li'); li.append(row(p)); return li; }) : [el('p', '', T.nichtsGefunden)]));
  box.hidden = false;
  return all;
}
$('search').addEventListener('input', results);
$('search').addEventListener('focus', results);
$('searchform').addEventListener('submit', e => { e.preventDefault(); const r = results(); if (r[0]) jump(r[0]); });
document.addEventListener('pointerdown', e => { if (!$('searchform').contains(e.target)) $('results').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { openLayers(false); $('results').hidden = true; select(null); } });

// ---------- Bedienung
$('fog').addEventListener('input', e => { $('fognum').blur(); setFog(+e.target.value); });
$('down').onclick = () => setFog(clampFog(fog - H_STEP));
$('up').onclick = () => setFog(clampFog(fog + H_STEP));
$('fognum').addEventListener('input', e => { const v = +e.target.value; if (v >= H_MIN && v <= H_MAX) setFog(clampFog(v)); });
$('fognum').addEventListener('change', e => { setFog(clampFog(e.target.value) ?? fog); $('fognum').value = fog; });
$('fognum').addEventListener('focus', e => e.target.select());
$('fognum').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('byclear').onclick = () => { sortBy = 'clear'; list(); $('list').scrollTop = 0; };
$('bydist').onclick = () => { sortBy = 'dist'; list(); $('list').scrollTop = 0; };
$('toggle').onclick = () => {
  const o = $('panel').classList.toggle('open');
  $('toggle').setAttribute('aria-expanded', o); text('toggletext', o ? T.listeSchliessen : T.listeZeigen); list();
};
$('cclose').onclick = () => select(null);
$('home').onclick = () => map?.fitBounds(SWISS, { padding: 12, animate: !calm });
let toastId;
function toast(s) { text('toast', s); $('toast').hidden = false; clearTimeout(toastId); toastId = setTimeout(() => { $('toast').hidden = true; }, s.length > 80 ? 9000 : 4500); }
$('toast').onclick = () => { $('toast').hidden = true; };

// Der Standort bleibt im Gerät: er wird nur für die Distanzen gebraucht, nie gesendet und nur grob in den Link geschrieben.
// Darum geht es dabei nie so nah heran, dass Kacheln von swisstopo für den Ort geladen würden.
// Vom Home-Bildschirm geöffnet, verweigert das iPhone den Standort teils ohne Rückfrage (code 1). Die Seite kann das nicht aufheben, nur erklären.
$('locate').setAttribute('aria-pressed', false);
$('locate').onclick = () => {
  if (!map) return;
  if (me) { me = null; meMarker.remove(); $('locate').setAttribute('aria-pressed', false); list(); return; }
  if (!navigator.geolocation) return toast(T.standortFehler);
  navigator.geolocation.getCurrentPosition(p => {
    const { longitude: lon, latitude: lat } = p.coords;
    if (lon < 5.625 || lon > 11.25 || lat < 45.58 || lat > 48.46) return toast(T.standortAusserhalb);
    me = here = { lon, lat }; sortBy = 'dist';
    const dot = el('div', 'me'); dot.title = T.standortDu;
    meMarker = new maplibregl.Marker({ element: dot }).setLngLat([lon, lat]).addTo(map);
    $('locate').setAttribute('aria-pressed', true);
    const z = map.getZoom(), near = z >= DETAIL_ZOOM - .5;
    map.easeTo({ center: [lon, lat], zoom: Math.min(DETAIL_ZOOM - .5, Math.max(z, 9)), animate: !calm && !near }); list();
  }, e => toast(e.code !== 1 ? T.standortNichtGefunden : navigator.standalone ? T.standortHomeBildschirm : T.standortFehler), { timeout: 12000, maximumAge: 60000 });
};
$('share').onclick = async () => {
  saveUrl();
  const url = location.href;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: T.titel, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast(T.kopiert); } catch { toast(T.kopierFehler); }
};
addEventListener('hashchange', () => {
  const h = readHash(location.hash);
  if (h.fog !== null) setFog(h.fog);
  if (h.view && map) map.jumpTo({ center: [h.view.lon, h.view.lat], zoom: h.view.zoom });
});

$('lang').onclick = switchLang;
const openLayers = o => { $('layerbox').hidden = !o; $('layers').setAttribute('aria-expanded', o); };
$('layers').onclick = () => openLayers($('layerbox').hidden);
for (const d of DETAILS) $(`l${d}`).onclick = () => { setDetail(d); openLayers(false); };
document.addEventListener('pointerdown', e => { if (!$('layerbox').contains(e.target) && !$('layers').contains(e.target)) openLayers(false); });
// Zurück von der Infoseite: dort gewählte Sprache übernehmen
addEventListener('pageshow', () => { const s = stored(); if ((s === 'de' || s === 'fr') && s !== lang) switchLang(); });
markDetail();

fixedTexts();
setFog(fog);
prog = setupForecast({ texts: () => T, get: () => fog, set: setFog, changed: () => { if (sel) card(); list(); }, auto: start.fog === null });
init().catch(e => { console.error(e); failed = true; text('loading', T.ladefehler); });
