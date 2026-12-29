// Infoseite. Die Texte stehen in info.de.js und info.fr.js und dürfen einfache HTML-Auszeichnung enthalten.
import de from './info.de.js';
import fr from './info.fr.js';
import { chooseLang } from './logic.js';
const $ = id => document.getElementById(id), TEXTS = { de, fr };
let saved = null; try { saved = localStorage.getItem('sprache'); } catch { /* dann Gerätesprache */ }
let lang = chooseLang(saved, navigator.languages);
const block = b => Array.isArray(b) ? `<ul>${b.map(x => `<li>${x}</li>`).join('')}</ul>` : `<p>${b}</p>`;
function show() {
  const T = TEXTS[lang];
  document.documentElement.lang = T.sprache; document.title = T.titel;
  $('back').textContent = `‹ ${T.zurueck}`;
  $('lang').textContent = T.wechsel; $('lang').title = T.wechselTitel; $('lang').setAttribute('aria-label', T.wechselTitel);
  $('info').innerHTML = `<h1>${T.titel}</h1><p>${T.einleitung}</p>` + T.teile.map(t => `<section><h2>${t.titel}</h2>${t.inhalt.map(block).join('')}</section>`).join('');
}
$('lang').onclick = () => { lang = lang === 'de' ? 'fr' : 'de'; try { localStorage.setItem('sprache', lang); } catch { /* gilt bis zum Neuladen */ } show(); };
// Zurück zum selben Kartenausschnitt, wenn man von der Karte kommt
$('back').onclick = e => { if (document.referrer.startsWith(new URL('.', location.href).href) && history.length > 1) { e.preventDefault(); history.back(); } };
show();
