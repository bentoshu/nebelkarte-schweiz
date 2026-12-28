// Vorschlag für die Nebelgrenze aus der Prognose. Fehlt sie, bleibt die Karte von Hand bedienbar.
import { REGIONS, readForecast, firstSlot, fogAt, cloudAt, swiss, H_START } from './logic.js';

const $ = id => document.getElementById(id);
const URL_ = window.NEBEL_PROGNOSE || 'data/prognose.json';

/** texts: liefert die aktuellen Texte; get/set: Nebelgrenze; changed: Karte und Liste neu zeichnen */
export function setupForecast({ texts, get, set, changed, auto }) {
  let f = null, state = 'laden', slot = null, loaded = 0, touched = !auto, region = 'mitte';
  try { const r = localStorage.getItem('region'); if (REGIONS.includes(r)) region = r; } catch { /* dann Mittelland */ }

  const value = () => (f && slot ? fogAt(f, region, slot.i) : null);
  const option = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; };
  const dayName = d => {
    const now = Date.now(), t = texts();
    return d === swiss(now).day ? t.heute : d === swiss(now + 864e5).day ? t.morgen
      : new Intl.DateTimeFormat(t.sprache, { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(Date.parse(d));
  };

  /** Beim Schieben nur den Knopf nachführen, sonst würde eine offene Auswahl zugehen. */
  function sync() { const v = value(); $('progset').hidden = !(v?.art === 'nebel' && get() !== v.mitte); }
  function draw() {
    const t = texts(), v = value(), p = $('prog');
    p.dataset.state = f ? v.art : state;
    $('progopen').disabled = !f;
    $('progval').textContent = !f ? t.prognoseStatus[state] : v.art === 'nebel' ? t.nebelEtwa(v.von, v.bis) : t.prognoseArt[v.art];
    $('progwhere').textContent = !f ? (state === 'laden' ? '' : t.vonHand) : `${t.regionen[region]}, ${dayName(slot.day)} ${t.uhr(slot.hour)}`;
    sync();
    $('progset').textContent = t.uebernehmen;
    $('progold').hidden = !f?.old;
    if (!f) { $('progopts').hidden = true; $('progopen').setAttribute('aria-expanded', false); return; }
    const stamp = new Intl.DateTimeFormat(t.sprache, { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' }).format(f.run);
    $('progold').textContent = t.veraltet(stamp);
    for (const [id, name] of [['pregion', t.region], ['pday', t.tag], ['phour', t.stunde]]) $(id).setAttribute('aria-label', name);
    $('pregion').replaceChildren(...REGIONS.map(r => option(r, t.regionen[r]))); $('pregion').value = region;
    $('pday').replaceChildren(...f.days.map(d => option(d, dayName(d)))); $('pday').value = slot.day;
    $('phour').replaceChildren(...f.slots.filter(s => s.day === slot.day).map(s => option(s.i, t.uhr(s.hour)))); $('phour').value = slot.i;
    $('progmore').textContent = t.prognoseText[v.art];
    $('prognote').textContent = t.prognoseHinweis(stamp);
  }
  function apply() { const v = value(); if (v?.art === 'nebel') set(v.mitte); draw(); changed(); }

  $('progopen').onclick = () => { const o = $('progopts').hidden; $('progopts').hidden = !o; $('progopen').setAttribute('aria-expanded', o); };
  $('progset').onclick = () => { touched = true; apply(); };
  $('pregion').onchange = e => { touched = true; region = e.target.value; try { localStorage.setItem('region', region); } catch { /* gilt bis zum Neuladen */ } apply(); };
  $('pday').onchange = e => { touched = true; const day = f.slots.filter(s => s.day === e.target.value); slot = day.reduce((a, b) => (Math.abs(b.hour - slot.hour) < Math.abs(a.hour - slot.hour) ? b : a)); apply(); };
  $('phour').onchange = e => { touched = true; slot = f.slots.find(s => s.i === +e.target.value); apply(); };

  async function load() {
    loaded = Date.now(); let d = null;
    try { const r = await fetch(URL_, { cache: 'no-cache' }); if (r.ok) d = await r.json(); } catch { /* ohne Prognose weiter */ }
    const now = Date.now(), next = readForecast(d, now);
    if (next) {
      const keep = f && slot && next.slots.find(s => s.ms === slot.ms);
      f = next; slot = keep || firstSlot(next, now);
      // Nur beim ersten Öffnen ohne geteilten Link stellt der Vorschlag den Regler von selbst ein
      if (!touched && get() === H_START) { touched = true; apply(); return; }
      touched = true;
    } else {
      const m = swiss(now).month;
      f = slot = null; state = m >= 4 && m <= 9 ? 'pause' : d ? 'alt' : 'fehlt';
    }
    draw(); changed();
  }
  const again = () => { if (document.visibilityState === 'visible' && Date.now() - loaded > 30 * 6e4) load(); };
  document.addEventListener('visibilitychange', again); setInterval(again, 5 * 6e4);
  draw(); load();
  return { draw, sync, clouds: p => (f && slot ? cloudAt(f, p, slot.i) : undefined) };
}
