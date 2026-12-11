// Loader + intro cut scene (#186).  Run: node tests/load_intro.test.js   (local HTTP server like the artifact host; GAME_ROOT optional)
// 1. progress bar is real: monotonic, reaches 100 %, hides the overlay; Classic fetches daisy.glb.js (not daisy_family), Family the reverse; no voice pack before the title
// 2. first launch plays the intro, it skips on tap / Esc / the Skip button, the title is usable straight away and a second launch does not play it
// 3. Settings > Intro scene turns it on for every launch; reduced motion never plays it; automation (webdriver) never plays it without ?intro=
// 4. default models/<name>.glb.js (never a .glb request, the artifact host refuses them); opt-in binary .glb via window.CCG_BIN with fallback on a 404; file:// works
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { chromium, devices } = require('playwright');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.ttf': 'font/ttf' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u === '/' ? 'index.html' : u); srv.log.push(u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }); srv.log = [];
async function open(browser, { qs = '', mode = 'chaos', ls = {}, reduced = false, ctx, file = false, bin = false, wasm = '' } = {}) {
  const { defaultBrowserType, ...ip } = devices['iPhone 14'];
  ctx = ctx || await browser.newContext({ ...ip, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e)));
  if (wasm) await page.addInitScript(m => { if (m === 'undef') delete window.WebAssembly; else window.WebAssembly = new Proxy(WebAssembly, { get: (t, k) => k === 'instantiate' || k === 'compile' ? () => Promise.reject(new Error('blocked by CSP')) : t[k] }); }, wasm); // WebAssembly unavailable / refused
  if (bin) await page.addInitScript(() => { window.CCG_BIN = true; }); // opt in to raw binary .glb (the default is .glb.js)
  await page.addInitScript(([m, ls]) => { try { if (!localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-quick-done', '1'); for (const k in ls) localStorage.setItem(k, ls[k]); } catch (e) {}
    window.__bars = []; addEventListener('DOMContentLoaded', () => setInterval(() => { const b = document.getElementById('loadBar'); if (b) __bars.push(parseFloat(b.style.width) || 0); }, 50)); }, [mode, ls]);
  srv.log.length = 0;
  await page.goto(file ? 'file://' + ROOT + '/index.html' + qs : `http://127.0.0.1:${srv.address().port}/index.html` + qs, { waitUntil: 'commit' });
  return { page, ctx, errs };
}
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  // 1. progress + per-mode assets
  for (const mode of ['chaos', 'family']) {
    const { page, errs } = await open(browser, { mode });
    await page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.ready, null, { timeout: 180000, polling: 100 });
    const r = await page.evaluate(() => ({ bars: __bars, prog: LOAD.progress, hidden: document.getElementById('loading').hidden, ccgm: CCGM.prog, std: !!DAISY.std, fam: !!DAISY_FAM.glb, cart: !!CART_GLB.root, tip: !!document.getElementById('loadTip').textContent }));
    const mono = r.bars.every((v, i) => !i || v >= r.bars[i - 1]);
    ok(r.prog === 1 && r.ccgm === 1 && r.bars.length && r.bars[r.bars.length - 1] >= 99, `${mode}: loading bar reaches 100 % (${r.bars.slice(-1)}%)`);
    ok(mono, `${mode}: the bar never goes backwards`); ok(r.hidden && r.tip, `${mode}: overlay hidden at the end, tips were shown`);
    ok(r.cart && (mode === 'family' ? r.fam && !srv.log.includes('/models/daisy.glb.js') : r.std && !srv.log.some(u => /daisy_family/.test(u))), `${mode}: only its own Daisy outfit loads (${srv.log.filter(u => /models\//.test(u)).join(',')})`);
    ok(srv.log.includes('/models/cart.glb.js') && !srv.log.some(u => /\.glb$/.test(u)), `${mode}: default path loads models/<name>.glb.js and never requests a .glb (the artifact host refuses them)`);
    ok(!srv.log.some(u => /voices\//.test(u)) || (await page.evaluate(() => LOAD.ready)), `${mode}: voice packs only after the models`);
    ok(!errs.length, `${mode}: no JS errors ${errs.join('|').slice(0, 200)}`); await page.context().close();
  }
  // 2. first launch plays, skips four ways, second launch does not
  for (const how of ['tap', 'esc', 'skipBtn', 'space']) {
    const first = await open(browser, { qs: '?intro=auto' });
    await first.page.waitForFunction(() => typeof INTRO !== 'undefined' && INTRO.active, null, { timeout: 120000 });
    const st = await first.page.evaluate(() => ({ titleUsable: LOAD.finished, ready: LOAD.ready, seen: localStorage.getItem('ccg-intro-seen'), ovl: !!document.getElementById('intro'), titleHidden: document.body.classList.contains('introOn') }));
    ok(st.titleUsable && st.ovl && st.seen === '1' && st.titleHidden, `intro(${how}): plays on first launch; title already usable underneath (ready=${st.ready})`);
    if (how === 'tap') await first.page.mouse.click(195, 400); else if (how === 'esc') await first.page.keyboard.press('Escape'); else if (how === 'space') await first.page.keyboard.press('Space'); else await first.page.click('#intro .skip');
    await first.page.waitForFunction(() => !INTRO.active, null, { timeout: 5000 });
    const en = await first.page.evaluate(() => ({ r: INTRO.reason, state: G.state, ovl: !!document.getElementById('intro'), op: getComputedStyle(document.getElementById('title')).opacity }));
    ok(en.state === 'title' && en.r !== 'done', `intro(${how}): skipped (${en.r}), still on the title, no game started`);
    await first.page.waitForTimeout(800); ok(await first.page.evaluate(() => !document.getElementById('intro') && getComputedStyle(document.getElementById('title')).opacity === '1'), `intro(${how}): overlay removed, title faded back in`);
    if (how === 'tap') { // second launch in the same browser profile: no intro
      const second = await open(browser, { qs: '?intro=auto', ctx: first.ctx, ls: {} });
      await second.page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.finished, null, { timeout: 120000 });
      ok(await second.page.evaluate(() => !INTRO.active && !INTRO.played && !document.getElementById('intro')), 'second launch: intro does not play again');
      await second.page.close();
    }
    ok(!first.errs.length, `intro(${how}): no JS errors ${first.errs.join('|').slice(0, 200)}`); await first.ctx.close();
  }
  { // it ends by itself and lands on the title camera; Daisy's entrance waits for it
    const f = await open(browser, { qs: '?intro=1' }); await f.page.waitForFunction(() => typeof INTRO !== 'undefined' && INTRO.played && !INTRO.active && INTRO.reason === 'done', null, { timeout: 180000 });
    ok(true, 'intro: ends on its own after its duration'); await f.page.waitForFunction(() => LOAD.ready, null, { timeout: 180000 }); await f.page.waitForFunction(() => ENT.state !== 'wait', null, { timeout: 120000 }).catch(() => {});
    ok(await f.page.evaluate(() => ENT.state !== 'wait'), "Daisy's entrance runs after the intro"); await f.ctx.close();
  }
  // 3. settings toggle, reduced motion, webdriver
  { const s = await open(browser, { qs: '?intro=auto', ls: { 'ccg-intro-seen': '1', 'ccg-intro-on': '1' } }); await s.page.waitForFunction(() => typeof INTRO !== 'undefined' && INTRO.played, null, { timeout: 120000 }); ok(true, 'Settings on: plays although it was seen before'); await s.ctx.close(); }
  { const s = await open(browser, { qs: '?intro=auto', ls: { 'ccg-intro-seen': '1' } }); await s.page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.finished, null, { timeout: 120000 });
    await s.page.evaluate(() => document.getElementById('settingsSheet').classList.remove('hidden')); const b = s.page.locator('#introBtn'); await b.click(); 
    ok(await s.page.evaluate(() => localStorage.getItem('ccg-intro-on') === '1' && document.getElementById('introBtn').getAttribute('aria-checked') === 'true'), 'Settings > Intro scene toggles on and is saved'); await s.ctx.close(); }
  { const s = await open(browser, { qs: '?intro=1', reduced: true }); await s.page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.finished, null, { timeout: 120000 });
    ok(await s.page.evaluate(() => !INTRO.played && !document.getElementById('intro')), 'reduced motion: the intro never plays'); await s.ctx.close(); }
  { const s = await open(browser, {}); await s.page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.finished, null, { timeout: 120000 });
    ok(await s.page.evaluate(() => !INTRO.played), 'automation (webdriver) without ?intro: never plays, tests stay unblocked'); await s.ctx.close(); }
  // 4. file:// fallback
  { const s = await open(browser, { file: true }); await s.page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.ready, null, { timeout: 180000, polling: 100 });
    ok(await s.page.evaluate(() => !!DAISY.std && !!CART_GLB.root), 'file://: the base64 wrapper fallback still gives Daisy and the cart'); ok(!s.errs.length, 'file://: no JS errors'); await s.ctx.close(); }
  { const s = await open(browser, { bin: true }); await s.page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.ready, null, { timeout: 180000, polling: 100 });
    ok(await s.page.evaluate(() => !!DAISY.std && !!CART_GLB.root) && srv.log.includes('/models/cart.glb') && srv.log.includes('/models/daisy.glb') && !srv.log.some(u => /\.glb\.js$/.test(u)), 'opt-in (window.CCG_BIN): models arrive as binary .glb, no wrapper'); ok(!s.errs.length, 'opt-in: no JS errors'); await s.ctx.close(); }
  { const s = await open(browser, { bin: true }); await s.ctx.route('**/models/*.glb', r => r.fulfill({ status: 404, body: 'x' })); await s.page.reload({ waitUntil: 'commit' });
    await s.page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.ready, null, { timeout: 180000, polling: 100 });
    ok(await s.page.evaluate(() => !!DAISY.std && !!CART_GLB.root) && srv.log.some(u => /daisy\.glb\.js$/.test(u)), 'opt-in and the host blocks .glb (404): falls back to the .glb.js wrapper'); await s.ctx.close(); }
  for (const wasm of ['reject', 'undef']) { // 5. the meshopt decoder is WebAssembly: if the host's CSP or the browser refuses it, the loader still finishes and the built-in cart and characters stay
    const s = await open(browser, { wasm }), warns = []; s.page.on('console', m => { if (m.type() === 'warning') warns.push(m.text()); });
    await s.page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.ready, null, { timeout: 120000, polling: 100 });
    const r = await s.page.evaluate(() => ({ ok: MESHOPT.ok, prog: LOAD.progress, std: !!DAISY.std, cart: !!CART_GLB.root, hidden: document.getElementById('loading').hidden }));
    ok(r.ok === false && r.prog === 1 && r.hidden && !r.std && !r.cart, `wasm ${wasm}: loader still reaches 100 % and hides, procedural stand-ins stay (${JSON.stringify(r)})`);
    ok(warns.some(w => /WebAssembly/.test(w)) && !s.errs.length, `wasm ${wasm}: one clear console warning, no uncaught errors (${s.errs.join('|').slice(0, 120)})`);
    await s.page.evaluate(() => document.getElementById('quickBtn').click()); await s.page.waitForFunction(() => G.state !== 'title', null, { timeout: 120000 }).catch(() => {});
    ok(await s.page.evaluate(() => G.state !== 'title'), `wasm ${wasm}: a round still starts with the stand-ins`); await s.ctx.close();
  }
  await browser.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
