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
export const writeHash = (fog, c, zoom) => `#h=${fog}&lat=${c.lat.toFixed(4)}&lon=${c.lng.toFixed(4)}&z=${zoom.toFixed(2)}`;
