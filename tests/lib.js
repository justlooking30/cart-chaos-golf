// Shared harness: headless Chromium. three.js is vendored (vendor/three), so nothing is routed or downloaded: every http(s) request is aborted and logged in log.aborted.
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..');
exports.ROOT = ROOT;
exports.shot = async (page, name) => { fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true }); await page.screenshot({ path: path.join(__dirname, 'shots', name + '.png') }); };
exports.launch = async (opt = {}) => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ipd = (() => { const { defaultBrowserType, ...ip } = devices['iPhone 14']; return { ...ip, deviceScaleFactor: 1 }; })();
  const named = opt.deviceName ? (() => { const { defaultBrowserType, ...d } = devices[opt.deviceName]; return { ...d, deviceScaleFactor: 1 }; })() : null;
  const ctx = await browser.newContext(named ? named : opt.device === 'iphone' ? ipd : { viewport: { width: +(process.env.VW||640), height: +(process.env.VH||360) }, deviceScaleFactor: 1 });
  // the first-launch mode choice would sit on top of the title screen: the tests start in Full chaos unless CCG_MODE / opt.mode says otherwise
  await ctx.addInitScript(m => { try { if (!localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', m); } catch (e) {} }, opt.mode || process.env.CCG_MODE || 'chaos');
  const page = await ctx.newPage(); page.setDefaultTimeout(300000);
  const log = { errors: [], console: [], aborted: [], failed: [] };
  page.on('response', r => { if (r.status() >= 400) log.failed.push(r.status() + ' ' + r.url().split('/').slice(-2).join('/')); });
  page.on('pageerror', e => log.errors.push(String(e.stack || e)));
  log.frame = [];
  page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) log.frame.push(m.text());
    if (false) {} }); // frame/scorecard console errors are test failures (beta-fixes frame() catches exceptions)
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') log.console.push(m.type() + ': ' + m.text()); });
  await page.route('**/*', r => {
    const u = r.request().url();
    if (/^https?:/.test(u)) { log.aborted.push(u); return r.abort(); } // the game must not need the network
    if ((opt.blockRe ? opt.blockRe.test(u) : (opt.block404 && /\/models\/[^/]*\.glb(\.js)?$/.test(u)))) return r.fulfill({ status: 404, body: 'nf' });
    return r.continue();
  });
  await page.goto('file://' + ROOT + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__golf);
  const _close = browser.close.bind(browser); browser.close = async () => { if (log.frame.length) { console.log('FRAME_ERRORS ' + JSON.stringify(log.frame)); process.exitCode = 3; } return _close(); };
  return { browser, page, log };
};
exports.waitState = (page, st, timeout = 120000) => page.waitForFunction(s => window.__golf.G.state === s, st, { timeout });
// Skip rendering: the game logic keeps running but no frame is drawn, so game time follows wall time even on a CI runner that renders in
// software (about 1 fps). Use it for checks that only read game state; turn it off (on = false) before taking a screenshot.
exports.noRender = (page, on = true) => page.evaluate(on => { const r = __golf.renderer; if (!r.__orig) r.__orig = r.render.bind(r); r.render = on ? () => {} : r.__orig; }, on);
// page.reload() that does not lose localStorage. Headless Chromium drops a file:// page's in-memory localStorage when the old document closes its storage area
// before the new one opens it (measured: 10 of 15 reloads of a tiny page lose it; the heavy game page mostly survives, but not always, and slow CI makes it worse).
// That made the "saved state survives a reload" checks (resume, sound) flaky. This snapshots the keys, restores any that are missing before the page's scripts
// run, then reloads: the game still reads its saved values at start-up, which is what those checks are about. A real browser writes localStorage to disk.
exports.reloadKeepStorage = async (page, opt = { waitUntil: 'load' }) => {
  const snap = await page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
  await page.addInitScript(s => { try { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); } catch (e) {} }, snap);
  await page.reload(opt);
};

// The title's second row: More ways to play (a sheet with Free drive, Time Trial, Range, Daily challenge, Online match) and Round options (Round, Partner, Level).
exports.openMore = async page => { if (await page.evaluate(() => document.getElementById('moreSheet').classList.contains('hidden'))) await page.click('#moreBtn'); };
exports.clickMore = async (page, sel) => { await exports.openMore(page); await page.click(sel); };
exports.openOptions = async page => { if (await page.evaluate(() => document.getElementById('tOptions').hidden)) await page.click('#optBtn'); };
