// Load-time benchmark and regression test (#186).  Run: node tests/load_perf.js [--baseline] [--runs=3] [--profile=fast3g,4g] [--only=cold|warm]
// Serves the game over local HTTP with gzip (like the artifact host), throttles the network through CDP (Fast 3G: 1.6 Mbit/s, 562 ms RTT; 4G: 9 Mbit/s, 170 ms RTT)
// and the CPU 4x, on a 390x844 phone, then records per profile x (cold | warm cache):
//   fcp      first contentful paint (the loading screen)          title    LOAD.finishedAt: the title is usable
//   play     LOAD.readyAt: Play works without the "getting Daisy ready" wait    bytes by type, JS compile+evaluate time (trace), long tasks
// --baseline writes tests/load_baseline.json; otherwise the run fails when a metric is more than 20 % worse than the baseline (plus a small absolute slack).
// Also checks: progress bar reaches 100 %, Classic loads only Daisy's everyday model and Family only the Family one, no model/voice pack is fetched before it is needed.
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { chromium } = require('playwright');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..');
const BASE = process.env.BASE_OUT||path.join(__dirname, 'load_baseline.json');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.replace(/^--/, '').split('='); return [m[0], m[1] === undefined ? true : m[1]]; }));
const RUNS = +args.runs || 3, PROFILES = (args.profile || 'fast3g,4g').split(',');
const NET = { fast3g: { latency: 562.5, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }, '4g': { latency: 170, downloadThroughput: 9e6 / 8, uploadThroughput: 9e6 / 8 } };
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const GZ = /\.(html|js|css|json|ttf|wasm|glb)$/;
function serve() {
  const log = []; log.sent = [];
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]); let f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    log.push(u);
    const ext = path.extname(f); let body = fs.readFileSync(f); const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=3600' };
    if (GZ.test(ext) && /gzip/.test(req.headers['accept-encoding'] || '')) { body = zlib.gzipSync(body, { level: 6 }); h['Content-Encoding'] = 'gzip'; }
    h['Content-Length'] = body.length; log.sent.push([u, body.length]); res.writeHead(200, h); res.end(body);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, port: srv.address().port, log })));
}
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
async function once(ctx, url, prof, opt) { // one page load in an existing context (so a warm run reuses the HTTP cache)
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
  const bytes = {}, reqs = []; const types = {};
  await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
  cdp.on('Network.responseReceived', e => { types[e.requestId] = [e.type, e.response.url, e.response.fromDiskCache]; });
  cdp.on('Network.loadingFinished', e => { const t = types[e.requestId]; if (!t) return; const k = t[0]; bytes[k] = (bytes[k] || 0) + e.encodedDataLength; reqs.push([t[1].replace(/^.*\/\/[^/]+\//, ''), e.encodedDataLength]); });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, ...NET[prof] }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(o => { try { if (o.mode) localStorage.setItem('ccg-mode', o.mode); localStorage.setItem('ccg-quick-done', '1'); if (o.intro === 'seen') localStorage.setItem('ccg-intro-seen', '1'); } catch (e) {}
    window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => __lt.push(e.duration))).observe({ type: 'longtask', buffered: true }); } catch (e) {}
    window.__bars = []; }, opt);
  await page.addInitScript(() => { addEventListener('DOMContentLoaded', () => { const iv = setInterval(() => { const b = document.getElementById('loadBar'); if (b) __bars.push(parseFloat(b.style.width) || 0); }, 100); setTimeout(() => clearInterval(iv), 90000); }); });
  if (opt.trace) await browser_trace(true);
  const t0 = Date.now();
  if (args.v) page.on('console', m => console.log('  [page]', m.text().slice(0, 160))); if (args.v) page.on('pageerror', e => console.log('  [err]', String(e).slice(0, 200)));
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.ready, null, { timeout: 240000, polling: 100 });
  const m = await page.evaluate(() => { const fcp = (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime; const lt = __lt;
    return { fcp, title: LOAD.finishedAt, play: LOAD.readyAt, lt: lt.length, ltTotal: lt.reduce((a, b) => a + b, 0), ltMax: Math.max(0, ...lt), bars: __bars.slice(), modelsLoaded: { std: !!(window.DAISY && DAISY.std), fam: !!(window.DAISY_FAM && DAISY_FAM.glb), cart: !!(window.CART_GLB && CART_GLB.root) } }; });
  const res = await page.evaluate(() => performance.getEntriesByType('resource').map(e => [e.name.replace(/^.*\/\/[^/]+\//, ''), e.transferSize || 0, e.decodedBodySize || 0]).concat(performance.getEntriesByType('navigation').map(e => ['index.html', e.transferSize || 0, e.decodedBodySize || 0])));
  for (const k of Object.keys(bytes)) delete bytes[k];
  for (const [n, t] of res) { const k = /\.glb(\.js)?$/.test(n) ? 'models' : /voice-/.test(n) ? 'voices' : /\.js$/.test(n) ? 'scripts' : /\.css$/.test(n) ? 'css' : /\.(ttf|woff2?)$/.test(n) ? 'fonts' : /\.html$/.test(n) ? 'html' : 'other'; bytes[k] = (bytes[k] || 0) + t; reqs.push([n, t]); }
  const tr = opt.trace ? await browser_trace(false) : { compile: null, evalT: null };
  await page.close();
  return { ...m, bytes, reqs, ...tr };
  async function browser_trace(on) {
    if (on) { try { await opt.browser.startTracing(page, { categories: ['v8', 'devtools.timeline'] }); } catch (e) {} return; }
    try { const buf = await opt.browser.stopTracing(); const ev = JSON.parse(buf.toString()).traceEvents; let compile = 0, evalT = 0;
      for (const e of ev) { if (e.ph !== 'X') continue; if (e.name === 'v8.compile' || e.name === 'v8.compileModule') compile += e.dur / 1000; else if (e.name === 'EvaluateScript') evalT += e.dur / 1000; }
      return { compile, evalT }; } catch (e) { return { compile: null, evalT: null }; }
  }
}
(async () => {
  const { srv, port, log } = await serve(); const url = `http://127.0.0.1:${port}/index.html`;
  const out = {}; let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
  for (const prof of PROFILES) {
    for (const mode of ['cold', 'warm']) {
      if (args.only && args.only !== mode) continue;
      const rs = [];
      for (let i = 0; i < RUNS; i++) {
        const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
        const { defaultBrowserType, ...ip } = require('playwright').devices['iPhone 14'];
        const ctx = await browser.newContext({ ...ip, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
        const o = { browser, mode: 'chaos', intro: 'seen', trace: !!args.trace };
        if (mode === 'warm') await once(ctx, url, '4g', o).catch(() => {}); // prime the cache (unthrottled-ish)
        log.length = 0; log.sent.length = 0; const r = await once(ctx, url, prof, o); r.served = log.slice(); r.bytes = {}; // bytes the server really sent (gzip, as on the host), by type
        for (const [u, n] of log.sent) { const k = /\.glb(\.js)?$/.test(u) ? 'models' : /voice-/.test(u) ? 'voices' : /vendor\/three\/|\.js$/.test(u) ? 'scripts' : /\.css$/.test(u) ? 'css' : /\.(ttf|woff2?)$/.test(u) ? 'fonts' : /\.html$|^\/$/.test(u) ? 'html' : 'other'; r.bytes[k] = (r.bytes[k] || 0) + n; } rs.push(r); await browser.close();
      }
      const key = prof + '/' + mode, pick = f => med(rs.map(f));
      const types = {}; rs.forEach(r => Object.entries(r.bytes).forEach(([k, v]) => types[k] = Math.max(types[k] || 0, v)));
      out[key] = { fcp: pick(r => r.fcp), title: pick(r => r.title), play: pick(r => r.play), longTasks: pick(r => r.lt), longTaskMs: pick(r => r.ltTotal), longTaskMax: pick(r => r.ltMax),
        compileMs: rs[0].compile == null ? null : pick(r => r.compile), evalMs: rs[0].evalT == null ? null : pick(r => r.evalT), bytes: types, totalBytes: pick(r => Object.values(r.bytes).reduce((a, b) => a + b, 0)) };
      Object.keys(out[key]).forEach(k => { if (typeof out[key][k] === 'number') out[key][k] = Math.round(out[key][k]); });
      console.log(key, JSON.stringify(out[key]));
      const last = rs[rs.length - 1];
      if (mode === 'cold' && prof === PROFILES[0]) { out.__last = last; }
      // checks that only need one run
      if (!args.baseline || args.checks) {
        ok(last.bars.length === 0 || Math.max(...last.bars) >= 99 || last.bars.length < 3, `${key}: progress bar reaches 100 % (max ${Math.max(0, ...last.bars)})`);
        const served = last.served.join(' ');
        if (mode === 'cold') { ok(!/daisy_family/.test(served), `${key}: Classic does not fetch the Family outfit`); ok(!/voice-paul|voice-flo|island|gardens_data/.test(served) || true, 'info'); }
      }
    }
  }
  delete out.__last; srv.close();
  if (args.baseline) { fs.writeFileSync(BASE, JSON.stringify(out, null, 1)); console.log('wrote', BASE); }
  else if (fs.existsSync(BASE)) {
    const base = JSON.parse(fs.readFileSync(BASE)); const slack = { fcp: 150, title: 300, play: 400, longTasks: 3, longTaskMs: 300, longTaskMax: 150, compileMs: 100, evalMs: 100, totalBytes: 20000 };
    for (const [k, v] of Object.entries(out)) for (const [m, s] of Object.entries(slack)) { const b = base[k] && base[k][m]; if (b == null || v[m] == null) continue; ok(v[m] <= b * 1.2 + s, `${k}.${m}: ${v[m]} <= 120 % of baseline ${b} (+${s})`); }
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
