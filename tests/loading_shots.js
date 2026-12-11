// Captures the loading screen (slow network) and a frame strip of the intro cut scene into docs/shots/loading/.  Run: node tests/loading_shots.js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'docs/shots/loading');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), { defaultBrowserType, ...ip } = devices['iPhone 14'];
  const ctx = await browser.newContext({ ...ip, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 1.6e6 / 8 / 3, uploadThroughput: 1e5 });
  await page.addInitScript(() => { localStorage.setItem('ccg-mode', 'chaos'); localStorage.setItem('ccg-quick-done', '1'); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?intro=1`, { waitUntil: 'commit' });
  let n = 0; const t0 = Date.now(); let introSeen = false;
  while (Date.now() - t0 < 150000) {
    const st = await page.evaluate(() => typeof INTRO === 'undefined' ? null : { a: INTRO.active, t: INTRO.t, p: LOAD.progress, ready: LOAD.ready }).catch(() => null);
    const bar = await page.evaluate(() => (document.getElementById('loadBar') || {}).style && document.getElementById('loadBar').style.width).catch(() => null);
    if (!st || !st.a) { if (n < 3 && (Date.now() - t0) > 1500 * (n + 1)) await page.screenshot({ path: `${OUT}/loader_${++n}.png` }); if (introSeen) break; await page.waitForTimeout(700); continue; }
    introSeen = true; break;
  }
  const frames = []; for (let i = 0; i < 6 && introSeen; i++) { await page.waitForFunction(k => INTRO.t >= k || !INTRO.active, i * 1.3, { timeout: 60000 }).catch(() => {}); const f = `${OUT}/intro_${i + 1}.png`; await page.screenshot({ path: f }); frames.push(f); }
  await page.waitForFunction(() => !INTRO.active, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/title_after_intro.png` });
  await browser.close(); srv.close(); console.log('shots', fs.readdirSync(OUT).join(' '));
})().catch(e => { console.error(e); process.exit(1); });
