// Measures bytes + time until the title is interactive (loading overlay gone) and until Daisy's entrance can start. Run: node tests/fast_start_measure.js [http|file] [chaos|family] [phone|desktop]
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..');
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };
function serve() { return new Promise(r => { const s = http.createServer((q, res) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); }); }).listen(0, () => r(s)); }); }
(async () => {
  const [via = 'http', mode = 'chaos', dev = 'phone'] = process.argv.slice(2);
  const srv = via === 'http' ? await serve() : null, url = via === 'http' ? `http://127.0.0.1:${srv.address().port}/index.html` : 'file://' + ROOT + '/index.html';
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await br.newContext({ viewport: dev === 'phone' ? { width: 390, height: 844 } : { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-quick-done', '1'); } catch (e) {} }, mode);
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); if (process.env.NET_KBPS) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: process.env.NET_KBPS * 125, uploadThroughput: 125000 }); // e.g. NET_KBPS=5000 = 5 Mbit/s
  const files = {}, sizes = {}; let bytes = 0;
  cdp.on('Network.responseReceived', e => { files[e.requestId] = e.response.url; });
  const fin = []; cdp.on('Network.loadingFinished', e => { const n = e.encodedDataLength; bytes += n; sizes[e.requestId] = n; fin.push([Date.now(), n]); });
  const t0 = Date.now(); await page.goto(url, { waitUntil: 'commit' }); const navT = t0;
  const snap = () => ({ ms: Date.now() - t0, bytes, big: Object.entries(sizes).filter(([, n]) => n > 100000).map(([id, n]) => path.basename(files[id] || id) + ':' + (n / 1e6).toFixed(2)).join(' ') });
  await page.waitForFunction(() => window.__golf && document.getElementById('loading').hidden, null, { timeout: 120000, polling: 50 }); const inter = snap(); inter.bytes_before_interactive = fin.filter(([w]) => w <= t0 + inter.ms).reduce((a, [, n]) => a + n, 0);
  // true time-to-interactive: when the overlay hid, in page time (performance.now() ~ ms since navigation start), and the bytes finished by then
  const hid = await page.evaluate(() => (LOAD.finishedAt || LOAD.readyAt)), hidWall = navT + hid; inter.tti_ms = Math.round(hid); inter.models_ready_ms = await page.evaluate(() => Math.round(LOAD.readyAt)); inter.bytes_before_interactive = fin.filter(([w]) => w <= hidWall).reduce((a, [, n]) => a + n, 0);
  await page.waitForFunction(() => typeof ENT !== 'undefined' && (ENT.state === 'drive' || ENT.state === 'park'), null, { timeout: 120000, polling: 100 }); const ent = snap(); ent.models_ready_ms = await page.evaluate(() => Math.round(LOAD.readyAt)); ent.voice = await page.evaluate(() => !!(window.DAISY_CLIPS && window.DAISY_CLIPS.heart));
  await page.waitForTimeout(3000); const settled = snap();
  console.log(JSON.stringify({ via, mode, dev, interactive: inter, entrance: ent, after3s: { ms: settled.ms, bytes: settled.bytes } }));
  await br.close(); if (srv) srv.close();
})();
