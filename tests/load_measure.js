// First-load numbers (#186). Run: node tests/load_measure.js [desktop|phone] [fast3g|none] [chaos|family]
// Serves the repo the way GitHub Pages does (gzip, max-age=600, ETag / 304), loads it cold, then again in the same browser (second visit), and prints one JSON line.
//   paint_ms     first contentful paint
//   title_ms     title usable: the loading screen is gone, the main loop has drawn a frame and the next animation frame has run
//   title_kb     bytes over the wire (compressed, with headers) that had finished by then
//   models_ms    the cart and Daisy are in (LOAD.readyAt)
//   entrance_kb  total bytes once Daisy's voice pack is in too
const { chromium, devices } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..');
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.png': 'image/png' };
const NET = { fast3g: { latency: 562, downloadThroughput: 180000, uploadThroughput: 84375 }, none: null }; // the DevTools "Fast 3G" preset
const gz = new Map();
function serve() {
  return new Promise(r => { const s = http.createServer((q, res) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    let st; try { st = fs.statSync(f); } catch (e) { res.writeHead(404); return res.end(); }
    const tag = `"${st.size}-${+st.mtime}"`, h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600', etag: tag };
    if (q.headers['if-none-match'] === tag) { res.writeHead(304, h); return res.end(); }
    let body = gz.get(f); if (!body) gz.set(f, body = zlib.gzipSync(fs.readFileSync(f), { level: 6 }));
    res.writeHead(200, { ...h, 'content-encoding': 'gzip', 'content-length': body.length }); res.end(body);
  }).listen(0, () => r(s)); });
}
const PROBE = () => { // (rAF callbacks only, so it is judged the same way whatever else the page has queued)
  let drawn = false;
  const tick = () => {
    const el = document.getElementById('loading');
    if (drawn) { window.__titleAt = performance.now(); return; }
    drawn = !!window.__golf && !!el && el.hidden && typeof clock !== 'undefined' && clock.elapsedTime > 0; // the loading screen is gone and the main loop has drawn
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const w = setInterval(() => { if (window.__golf) { window.__golfAt = performance.now(); clearInterval(w); } }, 50);
  if (window.__CSS) document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = window.__CSS; document.head.appendChild(s); });
};
async function visit(ctx, url, net) {
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable');
  if (net) await cdp.send('Network.emulateNetworkConditions', { offline: false, ...net });
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(url, { waitUntil: 'commit', timeout: 600000 });
  await page.waitForFunction(() => window.__titleAt, null, { timeout: 600000, polling: 100 });
  await page.waitForFunction(() => window.DAISY_CLIPS && window.DAISY_CLIPS.heart && LOAD.readyAt, null, { timeout: 600000, polling: 200 });
  const r = await page.evaluate(() => {
    const t = window.__titleAt, all = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')], kb = l => Math.round(l.reduce((a, e) => a + e.transferSize, 0) / 1024);
    const paint = performance.getEntriesByName('first-contentful-paint')[0];
    return { scripts_ms: Math.round(window.__golfAt), paint_ms: paint ? Math.round(paint.startTime) : null, title_ms: Math.round(t), title_kb: kb(all.filter(e => e.responseEnd <= t)), models_ms: Math.round(LOAD.readyAt), entrance_kb: kb(all) };
  });
  if (errors.length) r.errors = errors;
  await page.close(); return r;
}
(async () => {
  const [dev = 'desktop', netName = 'fast3g', mode = 'chaos'] = process.argv.slice(2);
  const srv = await serve(), url = `http://127.0.0.1:${srv.address().port}/index.html`;
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const { defaultBrowserType, ...phone } = devices['iPhone 14'];
  const ctx = await br.newContext(dev === 'phone' ? { ...phone, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-quick-done', '1'); } catch (e) {} }, mode);
  if (process.env.EXTRA_CSS) await ctx.addInitScript(c => { window.__CSS = c; }, process.env.EXTRA_CSS); // (to try the page with a rule added, e.g. the loader's animations off)
  await ctx.addInitScript(PROBE);
  const first = await visit(ctx, url, NET[netName]), second = await visit(ctx, url, NET[netName]);
  console.log(JSON.stringify({ dev, net: netName, mode, first, second }));
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
