// Prüft die Seite in einem simulierten iPhone. Aufruf: node tests/page.test.cjs [karte|prognose]  (braucht Playwright)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), type = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split(/[?#]/)[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(f)] || 'text/plain' }); r.end(e ? '' : d); }); });
let bad = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FEHLT', n, x); if (!c) bad++; };
srv.listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${srv.address().port}/`, b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const { defaultBrowserType, ...phone } = devices['iPhone 13'];
  // Prognose für die Tests: `row` gilt für jede Stunde, `age` ist das Alter in Stunden
  const forecast = (row = {}, age = 1, cloud = '8') => { const run = Math.floor(Date.now() / 36e5) * 36e5 - age * 36e5, n = 97, iso = i => new Date(run + i * 36e5).toISOString().slice(0, 16) + 'Z', wolken = {};
    for (let x = 39; x < 71; x++) for (let y = 457; y < 479; y++) wolken[`${x}_${y}`] = cloud.repeat(n);
    return { lauf: iso(0), zeiten: [...Array(n).keys()].map(iso), raster: [.15, .1], wolken, regionen: Object.fromEntries(['west', 'mitte', 'ost', 'alpen', 'sued'].map(r => [r, Array(n).fill(r in row ? row[r] : 0)])) }; };
  const PIC = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const open = async (hash = '', { data = forecast(), topo = true, ...opt } = {}) => {
    const c = await b.newContext({ ...phone, locale: 'de-CH', ...opt }), p = await c.newPage();
    await p.route('**/data/prognose.json', r => data === 'fehlt' ? r.fulfill({ status: 200, contentType: 'application/json', body: '<html>kaputt' }) : data === 'offline' ? r.abort() : r.fulfill({ json: data })); p.bytes = 0; p.hosts = new Set(); p.errors = []; p.topo = [];
    // swisstopo wird nachgestellt, damit die Tests dort nichts laden
    await p.route('https://wmts.geo.admin.ch/**', r => { p.topo.push(r.request().url()); return topo ? r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PIC }) : r.abort(); });
    p.on('response', async r => { p.hosts.add(new URL(r.url()).host); if (r.status() >= 400) p.errors.push(r.url()); try { p.bytes += (await r.body()).length; } catch { } });
    p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => m.type() === 'error' && p.errors.push(m.text()));
    await p.goto(url + hash); await p.waitForFunction(() => window.nebel && nebel.map.loaded() && document.getElementById('loading').hidden, null, { timeout: 40000 }); return p;
  };
  const names = p => p.$$eval('#peaks .row', r => r.map(x => x.children[1].firstChild.textContent + '|' + x.dataset.status));
  const setFog = async (p, v) => { await p.fill('#fognum', String(v)); await p.keyboard.press('Enter'); await p.waitForTimeout(250); };
  const stat = (p, w) => p.waitForFunction(w => document.getElementById('cstat').textContent.startsWith(w), w, { timeout: 8000 }).then(() => true, () => false);
  const near = async (p, q) => { await p.fill('#search', q); await p.keyboard.press('Enter'); await p.waitForTimeout(300); return [await p.textContent('#cname'), await p.textContent('#cinfo'), await p.textContent('#cstat')].join(' | '); };
  const only = process.argv[2];
  try {
    if (only !== 'prognose') await Promise.all([
      (async () => {
        const p = await open(); await p.waitForTimeout(500);
        ok('Startansicht unter 5 MB', p.bytes < 5e6, (p.bytes / 1e6).toFixed(2) + ' MB unkomprimiert');
        ok('Übersicht: nur eigene Dateien, keine fremden Server', [...p.hosts].every(h => h.startsWith('127.')) && !p.topo.length);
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
        ok('Standort geht an keinen Server', [...p.hosts].every(h => h.startsWith('127.')) && !p.topo.length);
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
      })(),
      (async () => {
        const p = await open('#h=750&lat=47.35&lon=8.49&z=13'), vis = () => p.evaluate(() => ['karte-unten', 'karte-oben', 'relief-unten', 'relief-oben'].filter(l => nebel.map.getLayoutProperty(l, 'visibility') !== 'none').join());
        const pick = async id => { p.topo.length = 0; await p.click('#layers'); await p.click('#' + id); await p.waitForTimeout(700); };
        ok('Nahe: Landeskarte ist Vorgabe', await vis() === 'karte-unten,karte-oben' && p.topo.length && p.topo.every(u => /pixelkarte-grau\/default\/current\/3857\/\d+\/\d+\/\d+\.jpeg$/.test(u)), p.topo.length + ' Kacheln');
        const dense = () => p.evaluate(() => { const m = nebel.map, l = m.getLayer('fog-nah'); return [m.getLayoutProperty('fog-nah', 'visibility') !== 'none' && m.getZoom() >= l.minzoom, m.getPaintProperty('fog-nah', 'color-relief-color').at(-2)].join(); });
        ok('Nahe: dichter Nebel bis zur Nebelgrenze', await dense() === 'true,754', await dense()); await setFog(p, 900); ok('Dichter Nebel folgt dem Regler', await dense() === 'true,904', await dense());
        const z = await p.evaluate(() => { const m = nebel.map, at = m.getZoom(); m.jumpTo({ zoom: 10 }); const r = m.getZoom() >= m.getLayer('fog-nah').minzoom; m.jumpTo({ zoom: at }); return r; }); ok('Übersicht: kein dichter Nebel', !z);
        await pick('lrelief'); ok('Relief: dichter Nebel bleibt', (await dense()).startsWith('true')); ok('Relief wählbar', await vis() === 'relief-unten,relief-oben' && p.topo.length && p.topo.every(u => u.includes('swissalti3d-reliefschattierung/')) && !await p.isVisible('#layerbox'), p.topo.length + ' Kacheln');
        await pick('laus'); await p.evaluate(() => nebel.map.jumpTo({ center: [7.45, 46.95], zoom: 13 })); await p.waitForTimeout(700); ok('Aus: nichts von swisstopo, kein dichter Nebel', await vis() === '' && !p.topo.length && (await dense()).startsWith('false'));
        await p.reload(); await p.waitForFunction(() => window.nebel && nebel.map.loaded()); ok('Wahl der Details bleibt nach Neuladen', await vis() === '' && !p.topo.length);
        await p.click('#layers'); ok('Auswahl zeigt die Wahl', await p.getAttribute('#laus', 'aria-pressed') === 'true' && await p.getAttribute('#lkarte', 'aria-pressed') === 'false'); await p.keyboard.press('Escape'); ok('Escape schliesst Auswahl', !await p.isVisible('#layerbox'));
        ok('keine Fehler (6)', !p.errors.length, p.errors.join()); await p.context().close();
      })(),
      (async () => {
        const at = { latitude: 47.05123, longitude: 8.30456 }, p = await open('#h=750&lat=47.35&lon=8.49&z=13', { geolocation: at, permissions: ['geolocation'] }); await p.waitForTimeout(500); p.topo.length = 0;
        const link = () => p.evaluate(() => location.hash);
        await p.click('#locate'); await p.waitForTimeout(1500); ok('Standort aus der Nähe: keine Kachel vom Standort', !p.topo.length && await p.evaluate(() => nebel.map.getZoom()) < 11.5, p.topo.length + ' Kacheln');
        ok('Link verrät den Standort nur grob', /lat=47\.0500&lon=8\.3000/.test(await link()), await link());
        await p.click('#locate'); await setFog(p, 800); await p.waitForFunction(() => location.hash.startsWith('#h=800&'), null, { timeout: 8000 }).catch(() => {}); ok('auch nach dem Ausschalten', /h=800&lat=47\.0500&lon=8\.3000/.test(await link()), await link()); await p.context().close();
      })(),
      (async () => {
        const p = await open('#h=750&lat=47.35&lon=8.49&z=13', { topo: false }); await p.waitForTimeout(800); await near(p, 'Uetliberg');
        ok('swisstopo nicht erreichbar: Karte läuft', p.topo.length && await stat(p, 'über dem Nebel') && !await p.isVisible('#loading') && await p.evaluate(() => nebel.map.queryRenderedFeatures({ layers: ['up'] }).length > 0)); await p.context().close();
      })(),
      (async () => {
        const p = await open('#h=870&lat=47.2&lon=8.5&z=9', { viewport: { width: 360, height: 640 } }); await setFog(p, 910); await p.waitForTimeout(700);
        const box = await p.locator('a.info').boundingBox(); await p.click('a.info'); await p.waitForSelector('#info h1');
        ok('Info-Link führt zur Infoseite', p.url().endsWith('/info.html') && box.height >= 24, `${Math.round(box.width)}×${Math.round(box.height)} px`);
        const links = async () => p.$$eval('#info a', a => a.map(x => x.href)), own = (await links()).filter(h => h.startsWith(url)), codes = await Promise.all(own.map(h => p.request.get(h).then(r => r.status())));
        ok('eigene Links der Infoseite gehen', own.length === 2 && codes.every(c => c === 200), codes.join());
        const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), body = () => p.evaluate(() => document.title + document.body.innerText);
        ok('Infoseite passt auf 360 px (de)', await fits()); const g = await body(), n = (await links()).length;
        for (const w of ['© 2026 Tobias Schürer', 'MIT-Lizenz', '© swisstopo', 'Quelle MeteoSchweiz', 'CC BY 4.0', 'TINITALY', 'geoland.at', 'dl-de/by-2-0', 'RGEAlti', 'MapLibre']) if (!g.includes(w)) ok('Infoseite nennt ' + w, false);
        if (process.env.BILDER) await p.screenshot({ path: `${process.env.BILDER}/info-de.png`, fullPage: true });
        await p.click('#lang'); const f = await body(); if (process.env.BILDER) await p.screenshot({ path: `${process.env.BILDER}/info-fr.png`, fullPage: true });
        ok('Infoseite französisch', await fits() && f.includes('licence MIT') && !/Nebel|Gipfel|Lizenz|Karte /.test(f) && (await links()).length === n && await p.evaluate(() => document.documentElement.lang) === 'fr-CH');
        await p.click('#back'); await p.waitForFunction(() => window.nebel && document.getElementById('foglabel').textContent.startsWith('Limite'), null, { timeout: 20000 }).catch(() => {});
        ok('Zurück: gleicher Ausschnitt, neue Sprache', /#h=910&lat=47\.2000&lon=8\.5000&z=9/.test(p.url()) && await p.inputValue('#fognum') === '910' && (await p.textContent('#foglabel')).startsWith('Limite'), p.url().split('/').pop());
        ok('keine Fehler (7)', !p.errors.length, p.errors.join()); await p.context().close();
      })()]);
    if (only === 'karte') return;
    const shot = async (p, n) => { if (process.env.BILDER) await p.screenshot({ path: `${process.env.BILDER}/prognose-${n}.png` }); };
    const txt = (p, i) => p.textContent('#' + i);
    await Promise.all([
      (async () => {
        const p = await open('', { data: forecast({ mitte: [750, 900], ost: 1, alpen: null }), viewport: { width: 375, height: 667 } }); await p.waitForTimeout(500);
        ok('Prognose stellt den Regler ein', await p.inputValue('#fog') === '830' && (await txt(p, 'progval')).includes('750–900 m'), await txt(p, 'progval') + ' / ' + await txt(p, 'progwhere'));
        await near(p, 'Hörnli ZH'); await p.waitForTimeout(1700);
        ok('Gipfel: Nebel und Wolken getrennt', (await txt(p, 'cstat')).startsWith('über dem Nebel') && await txt(p, 'ccloud') === 'hohe oder mittelhohe Wolken', await txt(p, 'cstat') + ' / ' + await txt(p, 'ccloud')); await shot(p, 'de');
        ok('Kein Knopf, solange der Vorschlag gilt', !await p.isVisible('#progset'));
        await setFog(p, 1200); ok('Von Hand überschreiben', await p.inputValue('#fog') === '1200' && await p.isVisible('#progset'));
        await p.click('#progset'); ok('Vorschlag wieder einstellen', await p.inputValue('#fog') === '830');
        await p.click('#progopen'); await shot(p, 'offen');
        ok('Quelle und Stand sichtbar', /Lokalprognose vom .*Quelle: MeteoSchweiz/.test(await txt(p, 'prognote')) && await p.isVisible('#prognote'));
        const days = await p.$$eval('#pday option', o => o.map(x => x.value)); await p.selectOption('#pday', days[1]); await p.selectOption('#phour', { label: '15\u00a0Uhr' });
        ok('Tag und Stunde wählbar', days.length >= 3 && (await txt(p, 'progwhere')).endsWith('15\u00a0Uhr'), await txt(p, 'progwhere'));
        for (const [r, t] of [['sued', 'Kein Nebel erwartet'], ['ost', 'Tiefe Wolken auf allen Höhen'], ['alpen', 'Nebelgrenze unklar']]) { await p.selectOption('#pregion', r); ok(`Region ${r}: ${t}, Regler bleibt`, await txt(p, 'progval') === t && await p.inputValue('#fog') === '830' && !await p.isVisible('#progset')); }
        await p.selectOption('#pregion', 'mitte'); await p.click('#lang'); await p.waitForTimeout(200); await shot(p, 'fr');
        ok('Prognose französisch', (await txt(p, 'prog')).includes('MétéoSuisse') && !/Nebel|Prognose|Regler|Uhr|Wolken/.test(await txt(p, 'prog')));
        ok('keine Fehler (8)', !p.errors.length, p.errors.join()); await p.context().close();
      })(),
      (async () => {
        const p = await open('#h=1300&lat=47.2&lon=8.5&z=9', { data: forecast({ mitte: [750, 900] }, 9, '1'), viewport: { width: 360, height: 640 } }); await p.waitForTimeout(300);
        ok('Geteilter Link gewinnt', await p.inputValue('#fog') === '1300' && await p.isVisible('#progset'));
        ok('Veraltete Prognose wird gemeldet', (await txt(p, 'progold')).startsWith('Die Prognose ist veraltet') && await p.isVisible('#progold')); await shot(p, 'alt');
        ok('Prognose passt auf 360 px', await p.evaluate(() => ['prog', 'progbar', 'progopen'].every(i => { const e = document.getElementById(i), r = e.getBoundingClientRect(); return e.scrollWidth <= e.clientWidth + 1 && r.right <= innerWidth; })));
        await near(p, 'Napf'); ok('Gipfel ohne hohe Wolken', (await txt(p, 'ccloud')).startsWith('kaum')); await p.context().close();
      })(),
      ...[['fehlt', 'fehlt', /^(Keine Prognose verfügbar|Prognose pausiert)/], ['offline', 'offline', /^(Keine Prognose verfügbar|Prognose pausiert)/], ['zu alt', forecast({ mitte: [750, 900] }, 40), /^(Keine aktuelle Prognose|Prognose pausiert)/], ['unvollständig', { lauf: 'x', zeiten: [1] }, /^(Keine aktuelle Prognose|Prognose pausiert)/]].map(async ([n, data, want]) => {
        const p = await open('', { data }); await p.waitForTimeout(300); const t = await txt(p, 'progval'); await shot(p, 'ohne');
        await setFog(p, 1200); await near(p, 'Säntis');
        ok(`Daten ${n}: Hinweis und Karte läuft`, want.test(t) && await p.isDisabled('#progopen') && await p.inputValue('#fog') === '1200' && (await txt(p, 'cstat')).startsWith('über') && await p.isHidden('#ccloud'), t); await p.context().close();
      })]);
  } catch (e) { bad++; console.log('ABBRUCH', e.message); }
  finally { await b.close(); srv.close(); console.log(bad ? `${bad} Punkte offen` : 'alles in Ordnung'); process.exit(bad ? 1 : 0); }
});
