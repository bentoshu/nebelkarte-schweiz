// Prüft die Seite in einem simulierten iPhone. Aufruf: node tests/page.test.cjs  (braucht Playwright)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), type = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split(/[?#]/)[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(f)] || 'text/plain' }); r.end(e ? '' : d); }); });
let bad = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FEHLT', n, x); if (!c) bad++; };
srv.listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${srv.address().port}/`, b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const { defaultBrowserType, ...phone } = devices['iPhone 13'];
  const open = async (hash = '', opt = {}) => {
    const c = await b.newContext({ ...phone, locale: 'de-CH', ...opt }), p = await c.newPage(); p.bytes = 0; p.hosts = new Set(); p.errors = [];
    p.on('response', async r => { p.hosts.add(new URL(r.url()).host); if (r.status() >= 400) p.errors.push(r.url()); try { p.bytes += (await r.body()).length; } catch { } });
    p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => m.type() === 'error' && p.errors.push(m.text()));
    await p.goto(url + hash); await p.waitForFunction(() => window.nebel && nebel.map.loaded() && document.getElementById('loading').hidden, null, { timeout: 40000 }); return p;
  };
  const names = p => p.$$eval('#peaks .row', r => r.map(x => x.children[1].firstChild.textContent + '|' + x.dataset.status));
  const setFog = async (p, v) => { await p.fill('#fognum', String(v)); await p.keyboard.press('Enter'); await p.waitForTimeout(250); };
  const stat = (p, w) => p.waitForFunction(w => document.getElementById('cstat').textContent.startsWith(w), w, { timeout: 8000 }).then(() => true, () => false);
  const near = async (p, q) => { await p.fill('#search', q); await p.keyboard.press('Enter'); await p.waitForTimeout(300); return [await p.textContent('#cname'), await p.textContent('#cinfo'), await p.textContent('#cstat')].join(' | '); };
  try {
    await Promise.all([
      (async () => {
        const p = await open(); await p.waitForTimeout(500);
        ok('Startansicht unter 5 MB', p.bytes < 5e6, (p.bytes / 1e6).toFixed(2) + ' MB unkomprimiert');
        ok('nur eigene Dateien, keine fremden Server', [...p.hosts].every(h => h.startsWith('127.')));
        ok('Start bei 1000 m', await p.inputValue('#fog') === '1000');
        ok('Quellenangabe sichtbar', await p.isVisible('text=© swisstopo'));
        ok('kein seitliches Scrollen', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        for (const [q, h] of [['Säntis', 2502], ['Rigi Kulm', 1797], ['Chasseral', 1607], ['Napf', 1406], ['Hörnli ZH', 1133]]) {
          const r = await near(p, q); ok(`${q} bei 1000 m`, r.includes(h) && r.includes('über dem Nebel') && !r.includes('knapp'), r); }
        await setFog(p, 1100); ok('Hörnli 1100 knapp', await stat(p, 'knapp'));
        await setFog(p, 1200); ok('Hörnli 1200 im Nebel', await stat(p, 'im Nebel'));
        ok('St. Gallen im Nebel', (await near(p, 'St. Gallen')).includes('im Nebel'));
        ok('keine Fehler', !p.errors.length, p.errors.join()); await p.context().close();
      })(),
      (async () => {
        const p = await open('#h=1000&lat=47.28&lon=9.42&z=10'); await p.click('#toggle'); await p.waitForTimeout(300);
        const l = await names(p); ok('Liste nach Abstand', l[0] === 'Säntis|frei', l.slice(0, 3).join(', '));
        ok('Hoher Kasten +794', (await p.textContent('#peaks')).includes('Hoher Kasten') && (await p.textContent('#peaks')).includes('+794 m'));
        await p.click('#bydist'); await p.waitForTimeout(150);
        const d = await p.$$eval('#peaks .val small', e => e.map(x => parseFloat(x.textContent.split(' · ').pop()))); ok('Liste nach Distanz', d.every((x, i) => !i || x >= d[i - 1]), d.slice(0, 4).join());
        const req = p.bytes, t = await p.evaluate(async () => { const s = document.getElementById('fog'), dt = []; let a = performance.now();
          for (let v = 600; v <= 1800; v += 20) { s.value = v; const q = performance.now(); s.dispatchEvent(new Event('input')); await new Promise(requestAnimationFrame); dt.push(performance.now() - a); a = performance.now(); } dt.sort((x, y) => x - y); return [dt[dt.length >> 1], dt[Math.floor(dt.length * .95)]]; });
        console.log('     Regler, Zeit pro Bild (ohne Grafikchip): Median', t[0].toFixed(0), 'ms, 95 %', t[1].toFixed(0), 'ms');
        await p.waitForFunction(() => location.hash.startsWith('#h=1800&'), null, { timeout: 8000 }).catch(() => {}); ok('Regler lädt nichts nach', p.bytes === req, `${p.bytes - req} Bytes`);
        ok('Link enthält Höhe und Ort', /#h=1800&lat=47\.\d+&lon=9\.\d+&z=10/.test(p.url()), p.url().split('/').pop());
        const z = await p.evaluate(() => nebel.map.getZoom()), cd = await p.context().newCDPSession(p), T = (t, k) => cd.send('Input.dispatchTouchEvent', { type: t, touchPoints: t === 'touchEnd' ? [] : [{ x: 170 - k, y: 180, id: 1 }, { x: 200 + k, y: 180, id: 2 }] });
        await T('touchStart', 0); for (let k = 5; k <= 80; k += 5) { await T('touchMove', k); await p.waitForTimeout(16); } await T('touchEnd'); await p.waitForTimeout(500);
        const z2 = await p.evaluate(() => nebel.map.getZoom()); ok('Zoomen mit zwei Fingern', z2 > z + .5, `${z.toFixed(1)} -> ${z2.toFixed(1)}`);
        ok('keine Fehler (2)', !p.errors.length, p.errors.join()); await p.context().close();
      })(),
      (async () => {
        const p = await open('#h=850&lat=47.2&lon=8.5&z=9', { colorScheme: 'dark', geolocation: { latitude: 47.05, longitude: 8.3 }, permissions: ['geolocation'] });
        ok('geteilter Link stellt Höhe her', await p.inputValue('#fognum') === '850');
        await p.click('#locate'); await p.waitForTimeout(1200); await p.click('#toggle');
        ok('Standort: Distanz ab Standort', (await p.textContent('#distnote')).includes('Standort') && await p.isVisible('.me'));
        ok('Standort geht an keinen Server', [...p.hosts].every(h => h.startsWith('127.')));
        await p.emulateMedia({ colorScheme: 'light' }); await p.waitForFunction(() => nebel.map.loaded() && nebel.map.getPaintProperty('bg', 'background-color') === '#eef2f4' && nebel.map.queryRenderedFeatures({ layers: ['up'] }).length > 0, null, { timeout: 15000 }).catch(() => {});
        ok('Wechsel hell/dunkel', await p.evaluate(() => nebel.map.getPaintProperty('bg', 'background-color') === '#eef2f4' && nebel.map.queryRenderedFeatures({ layers: ['up'] }).length > 0));
        ok('keine Fehler (3)', !p.errors.length, p.errors.join()); await p.context().close();
      })(),
      (async () => {
        const p = await open('#h=1100&lat=47.37&lon=8.95&z=10', { locale: 'fr-CH', viewport: { width: 360, height: 640 } });
        ok('Französisches Handy startet französisch', (await p.textContent('#foglabel')).startsWith('Limite') && await p.evaluate(() => document.documentElement.lang) === 'fr-CH');
        await p.click('#toggle'); await near(p, 'Hörnli ZH'); await p.waitForTimeout(1700);
        ok('Karte französisch', (await p.textContent('#cstat')).startsWith('juste au-dessus'), await p.textContent('#cstat'));
        const vis = () => p.evaluate(() => [document.title, document.body.innerText, ...[...document.querySelectorAll('[title],[placeholder],[aria-label]')].filter(e => e.id !== 'lang').flatMap(e => [e.title, e.placeholder, e.getAttribute('aria-label')])].join(' '));
        const t = await vis(); ok('kein Deutsch übrig', !/Nebel|Gipfel|Liste zeigen|schliessen|Standort|Distanz|Abstand|Schweiz|suchen|teilen|tiefer|höher|knapp/.test(t), (t.match(/Nebel\S*|Gipfel\S*|Standort|Distanz|Abstand/) || [''])[0]);
        const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && ['foglabel', 'byclear', 'bydist', 'toggle', 'card'].every(i => { const e = document.getElementById(i), r = e.getBoundingClientRect(); return e.scrollWidth <= e.clientWidth + 1 && r.right <= innerWidth && r.left >= 0; }) && (() => { const c = document.getElementById('card').getBoundingClientRect(), l = document.getElementById('lang').getBoundingClientRect(); return c.top >= l.bottom; })());
        ok('passt auf 360 px', await fits());
        const st = () => p.evaluate(() => [nebel.fog, nebel.map.getZoom().toFixed(2), nebel.map.getCenter().lat.toFixed(3), document.getElementById('cname').textContent, document.getElementById('panel').className].join());
        const a = await st(); await p.click('#lang'); await p.waitForTimeout(300);
        ok('Wechsel auf Deutsch, Zustand bleibt', a === await st() && (await p.textContent('#cstat')).startsWith('knapp über') && (await p.textContent('#toggletext')) === 'Liste schliessen', a);
        const g = await vis(); ok('kein Französisch übrig', !/brouillard|sommet|Fermer|Distance|Marge|Partager|Suisse/.test(g));
        await p.reload(); await p.waitForFunction(() => window.nebel && nebel.map.loaded()); ok('Wahl bleibt nach Neuladen', await p.textContent('#foglabel') === 'Nebelobergrenze');
        await p.click('#lang'); await p.fill('#search', 'pfander allemagne'); const no = await p.textContent('#results'); await p.fill('#search', 'Pfänder Österreich');
        ok('Suche mit Land in beiden Sprachen', no.includes('Aucun') && (await p.textContent('#results')).includes('Autriche'));
        ok('keine Fehler (4)', !p.errors.length, p.errors.join()); await p.context().close();
      })(),
      (async () => {
        const p = await open('', { viewport: { width: 360, height: 640 } });
        const say = async (code, standalone) => { await p.evaluate(([code, sa]) => { Object.defineProperty(navigator, 'standalone', { value: sa, configurable: true });
          Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (_, no) => no({ code }) }, configurable: true }); }, [code, standalone]); await p.click('#locate'); return p.textContent('#toast'); };
        for (const [l, home, browser, lost] of [['de', 'Das iPhone gibt', 'Standort nicht verfügbar', 'Standort nicht gefunden'], ['fr', 'L’iPhone ne donne pas', 'Position indisponible', 'Position introuvable']]) {
          ok(`Standort verweigert, Browser (${l})`, (await say(1, false)).startsWith(browser)); await p.click('#toast');
          ok(`Standort nicht gefunden (${l})`, (await say(2, true)).startsWith(lost)); await p.click('#toast');
          ok(`Standort zu langsam (${l})`, (await say(3, false)).startsWith(lost)); await p.click('#toast');
          ok(`Standort verweigert, Home-Bildschirm (${l})`, (await say(1, true)).startsWith(home));
          ok(`lange Meldung passt auf 360 px (${l})`, await p.evaluate(() => { const e = document.getElementById('toast'), r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth && r.bottom <= document.getElementById('panel').getBoundingClientRect().top; }));
          if (process.env.BILDER) await p.screenshot({ path: `${process.env.BILDER}/standort-${l}.png` });
          await p.waitForTimeout(5500); ok(`lange Meldung bleibt länger (${l})`, await p.isVisible('#toast')); await p.click('#toast'); ok(`Antippen schliesst Meldung (${l})`, !await p.isVisible('#toast'));
          await p.click('#lang');
        }
        ok('keine Fehler (5)', !p.errors.length, p.errors.join()); await p.context().close();
      })()]);
  } catch (e) { bad++; console.log('ABBRUCH', e.message); }
  await b.close(); srv.close(); console.log(bad ? `${bad} Punkte offen` : 'alles in Ordnung'); process.exit(bad ? 1 : 0);
});
