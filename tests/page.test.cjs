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
    const c = await b.newContext({ ...phone, ...opt }), p = await c.newPage(); p.bytes = 0; p.hosts = new Set(); p.errors = [];
    p.on('response', async r => { p.hosts.add(new URL(r.url()).host); if (r.status() >= 400) p.errors.push(r.url()); try { p.bytes += (await r.body()).length; } catch { } });
    p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => m.type() === 'error' && p.errors.push(m.text()));
    await p.goto(url + hash); await p.waitForFunction(() => window.nebel && nebel.map.loaded() && document.getElementById('loading').hidden, null, { timeout: 40000 }); return p;
  };
  const names = p => p.$$eval('#peaks .row', r => r.map(x => x.children[1].firstChild.textContent + '|' + x.dataset.status));
  const setFog = async (p, v) => { await p.fill('#fognum', String(v)); await p.keyboard.press('Enter'); await p.waitForTimeout(250); };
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
        await setFog(p, 1100); ok('Hörnli 1100 knapp', (await p.textContent('#cstat')).startsWith('knapp'));
        await setFog(p, 1200); ok('Hörnli 1200 im Nebel', (await p.textContent('#cstat')).startsWith('im Nebel'));
        ok('St. Gallen im Nebel', (await near(p, 'St. Gallen')).includes('im Nebel'));
        ok('keine Fehler', !p.errors.length, p.errors.join()); await p.context().close();
      })(),
      (async () => {
        const p = await open('#h=1000&lat=47.28&lon=9.42&z=10'); await p.click('#toggle'); await p.waitForTimeout(300);
        const l = await names(p); ok('Liste nach Abstand', l[0] === 'Säntis|frei', l.slice(0, 3).join(', '));
        ok('Hoher Kasten +794', (await p.textContent('#peaks')).includes('Hoher Kasten') && (await p.textContent('#peaks')).includes('+794 m'));
        await p.click('#bydist'); await p.waitForTimeout(150);
        const d = await p.$$eval('#peaks .val small', e => e.map(x => parseFloat(x.textContent.split(', ').pop()))); ok('Liste nach Distanz', d.every((x, i) => !i || x >= d[i - 1]), d.slice(0, 4).join());
        const req = p.bytes, t = await p.evaluate(async () => { const s = document.getElementById('fog'), dt = []; let a = performance.now();
          for (let v = 600; v <= 1800; v += 20) { s.value = v; const q = performance.now(); s.dispatchEvent(new Event('input')); await new Promise(requestAnimationFrame); dt.push(performance.now() - a); a = performance.now(); } dt.sort((x, y) => x - y); return [dt[dt.length >> 1], dt[Math.floor(dt.length * .95)]]; });
        console.log('     Regler, Zeit pro Bild (ohne Grafikchip): Median', t[0].toFixed(0), 'ms, 95 %', t[1].toFixed(0), 'ms');
        await p.waitForTimeout(400); ok('Regler lädt nichts nach', p.bytes === req, `${p.bytes - req} Bytes`);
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
        await p.emulateMedia({ colorScheme: 'light' }); await p.waitForTimeout(1500);
        ok('Wechsel hell/dunkel', await p.evaluate(() => nebel.map.getPaintProperty('bg', 'background-color') === '#eef2f4' && nebel.map.queryRenderedFeatures({ layers: ['up'] }).length > 0));
        ok('keine Fehler (3)', !p.errors.length, p.errors.join()); await p.context().close();
      })()]);
  } catch (e) { bad++; console.log('ABBRUCH', e.message); }
  await b.close(); srv.close(); console.log(bad ? `${bad} Punkte offen` : 'alles in Ordnung'); process.exit(bad ? 1 : 0);
});
