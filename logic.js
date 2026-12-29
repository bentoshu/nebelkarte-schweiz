// Reine Rechenregeln, ohne Karte. Getestet in tests/logic.test.mjs.
export const H_MIN = 300, H_MAX = 3000, H_STEP = 10, H_START = 1000, KNAPP = 100;

/** Massgebend ist immer die amtliche Höhe, nie das Geländeraster. */
export function status(hoehe, nebel) {
  const d = hoehe - nebel;
  return d < 0 ? 'nebel' : d < KNAPP ? 'knapp' : 'frei';
}

export function clampFog(v) {
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n)) return null;
  return Math.min(H_MAX, Math.max(H_MIN, Math.round(n / H_STEP) * H_STEP));
}

/** Startsprache: gemerkte Wahl, sonst Gerätesprache, sonst Deutsch. */
export function chooseLang(saved, device = []) {
  if (saved === 'de' || saved === 'fr') return saved;
  for (const l of device) { const k = l.slice(0, 2).toLowerCase(); if (k === 'de' || k === 'fr') return k; }
  return 'de';
}

/** Suchtext vereinheitlichen: Säntis = saentis = santis. */
export const plain = s => s.toLowerCase().replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function search(items, query, max = 12) {
  const q = plain(query);
  if (!q) return [];
  const words = q.split(' '), hits = [];
  for (const p of items) {
    if (!words.every(w => p.key.includes(' ' + w))) continue;
    const names = p.names, exact = names.includes(q), start = names.some(n => n.startsWith(q));
    hits.push([(exact ? 2e6 : start ? 1e6 : 0) + p.rank, p]);
  }
  return hits.sort((a, b) => b[0] - a[0]).slice(0, max).map(h => h[1]);
}

export function km(lon1, lat1, lon2, lat2) {
  const r = Math.PI / 180, a = Math.sin((lat2 - lat1) * r / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

export function readHash(hash) {
  const q = new URLSearchParams(hash.replace(/^#/, '')), n = k => q.has(k) && Number.isFinite(+q.get(k)) ? +q.get(k) : null;
  const o = { fog: clampFog(q.get('h')) };
  const lat = n('lat'), lon = n('lon'), zoom = n('z');
  if (lat !== null && lon !== null && zoom !== null && Math.abs(lat) < 85 && Math.abs(lon) <= 180) o.view = { lat, lon, zoom };
  return o;
}
/** Kartendetails von swisstopo: 'karte' (Vorgabe), 'relief' oder 'aus'. Sie erscheinen erst ab DETAIL_ZOOM. */
export const DETAILS = ['karte', 'relief', 'aus'], DETAIL_ZOOM = 11.5;
export const chooseDetail = saved => (DETAILS.includes(saved) ? saved : 'karte');
/** Standort im Link nur auf rund einen Kilometer genau, solange die Karte noch dort steht. */
export const blur = (c, me) => (me && km(c.lng, c.lat, me.lon, me.lat) < 1 ? { lng: Math.round(c.lng * 100) / 100, lat: Math.round(c.lat * 100) / 100 } : c);
export const writeHash = (fog, c, zoom) => `#h=${fog}&lat=${c.lat.toFixed(4)}&lon=${c.lng.toFixed(4)}&z=${zoom.toFixed(2)}`;

// ---------- Prognose (data/prognose.json, erzeugt mit scripts/forecast.py)
export const REGIONS = ['west', 'mitte', 'ost', 'alpen', 'sued'], MAX_AGE = 6, TOO_OLD = 30;   // Stunden
const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
/** Tag, Stunde und Monat in Schweizer Zeit, unabhängig von der Zeitzone des Geräts. */
export function swiss(ms) {
  const p = Object.fromEntries(parts.formatToParts(ms).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, month: +p.month };
}
/** Prüft die Datei. Gibt null zurück, wenn sie fehlt, unvollständig oder zu alt ist. */
export function readForecast(d, now) {
  if (!d || !Array.isArray(d.zeiten) || !d.zeiten.length || !d.regionen || !d.wolken || !Array.isArray(d.raster)) return null;
  const run = Date.parse(d.lauf), n = d.zeiten.length, age = (now - run) / 36e5;
  if (!Number.isFinite(age) || age > TOO_OLD || REGIONS.some(r => d.regionen[r]?.length !== n)) return null;
  // Auswählbar sind die Stunden von 6 bis 21 Uhr an höchstens vier Tagen
  const slots = d.zeiten.map((z, i) => ({ i, ms: Date.parse(z), ...swiss(Date.parse(z)) })).filter(s => s.ms > now - 36e5 && s.hour >= 6 && s.hour <= 21);
  const days = [...new Set(slots.map(s => s.day))].slice(0, 4);
  const use = slots.filter(s => days.includes(s.day));
  return use.length ? { data: d, run, old: age > MAX_AGE, slots: use, days } : null;
}
/** Erste Auswahl: jetzt, oder am Abend und in der Nacht der nächste Tag um 10 Uhr. */
export const firstSlot = (f, now) => (swiss(now).day === f.slots[0].day ? f.slots[0] : f.slots.find(s => s.hour >= 10) || f.slots[0]);
/** { art: 'nebel', von, bis, mitte } | { art: 'kein' | 'wolken' | 'unklar' } */
export function fogAt(f, region, i) {
  const v = f.data.regionen[region][i];
  if (Array.isArray(v)) return { art: 'nebel', von: v[0], bis: v[1], mitte: clampFog((v[0] + v[1]) / 2) };
  return { art: v === 0 ? 'kein' : v === 1 ? 'wolken' : 'unklar' };
}
/** Hohe und mittelhohe Wolken beim Gipfel: 'viel', 'teils', 'wenig' oder null, wenn es dort keine Prognose gibt. */
export function cloudAt(f, p, i) {
  const [x, y] = f.data.raster, c = f.data.wolken[`${Math.floor(p.lon / x)}_${Math.floor(p.lat / y)}`]?.[i];
  return c == null || c === '-' ? null : +c >= 6 ? 'viel' : +c >= 3 ? 'teils' : 'wenig';
}
