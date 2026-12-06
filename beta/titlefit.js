// Title fit + 2-tap start on several devices. node titlefit.js
const { chromium, devices } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'); const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(8400);
const ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'];
const cfgs = [['desktop', { viewport: { width: 1280, height: 720 } }], ['iphone14', 'iPhone 14'], ['iphone14L', 'iPhone 14 landscape'], ['iphoneSE', 'iPhone SE'], ['iphoneSEL', 'iPhone SE landscape'], ['pixel7', 'Pixel 7'], ['pixel7L', 'Pixel 7 landscape']];
(async () => { const browser = await chromium.launch({ args: ARGS });
  for (const [name, c] of cfgs) {
    let opts = typeof c === 'string' ? { ...devices[c] } : c; delete opts.defaultBrowserType;
    const ctx = await browser.newContext(opts); const page = await ctx.newPage(); page.setDefaultTimeout(120000); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('http://localhost:8400/'); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
    const fit = await page.evaluate(() => { const o = document.getElementById('title'), p = document.querySelector('#title .tmain'), r = p.getBoundingClientRect(); const bs = [...document.querySelectorAll('#title .goRow button')].map(b => { const q = b.getBoundingClientRect(); return [b.id, Math.round(q.width), Math.round(q.height), b.scrollWidth > b.clientWidth + 1]; }); return { overlayScroll: o.scrollHeight > o.clientHeight + 1, panelScroll: p.scrollHeight > p.clientHeight + 1, panelH: Math.round(r.height), vh: innerHeight, top: Math.round(r.top), bottom: Math.round(r.bottom), bs }; });
    await page.screenshot({ path: `shots/trialnav_title_${name}.png` });
    const links = await page.evaluate(() => { const r = document.querySelector('#title .tLinks').getBoundingClientRect(), p = document.querySelector('#title .tmain').getBoundingClientRect(); return { linksW: Math.round(r.width), panelW: Math.round(p.width), inside: r.right <= p.right + 1 && r.left >= p.left - 1, h: Math.round(r.height) }; });
    // leaderboard: seed local times, open, switch tab, race
    await page.evaluate(() => { CHS.tt.fairway = [{ t: 61.2, name: 'Tester', date: '2026-12-06', splits: [] }, { t: 64.8, name: 'Ace', date: '2026-12-05', splits: [] }]; });
    const tap0 = async sel => { const e = page.locator(sel).first(); await (opts.hasTouch ? e.tap() : e.click()); };
    await tap0('#lbBtn'); await page.waitForTimeout(400); await page.screenshot({ path: `shots/trialnav_lb_${name}.png` });
    const lb = await page.evaluate(() => { const s = document.querySelector('#lbSheet .panel'); return { rows: document.querySelectorAll('#lbSheet tr').length, scroll: s.scrollHeight > s.clientHeight + 1, ph: Math.round(s.getBoundingClientRect().height), vh: innerHeight }; });
    await tap0('#lbSheet .lbTabs button:nth-child(2)'); await page.waitForTimeout(200); const tab2 = await page.evaluate(() => document.querySelector('#lbSheet .go').textContent);
    await tap0('#lbSheet .lbBtns .alt'); await page.waitForTimeout(200);
    console.log(name, 'LINKS', JSON.stringify(links), 'LB', JSON.stringify(lb), tab2);
    // tap 1: Time Trial, tap 2: Start on the first card
    const tap = async sel => { const e = page.locator(sel).first(); await (opts.hasTouch ? e.tap() : e.click()); };
    await tap('#ttBtn'); await page.waitForTimeout(500); await page.screenshot({ path: `shots/trialnav_picker_${name}.png` });
    const pick = await page.evaluate(() => { const s = document.querySelector('#ttSheet .panel'), c = document.querySelectorAll('.ttCard .st'), b = c[0].getBoundingClientRect(), b2 = c[1].getBoundingClientRect(); return { scroll: s.scrollHeight > s.clientHeight + 1, ph: Math.round(s.getBoundingClientRect().height), vh: innerHeight, st1: [Math.round(b.top), Math.round(b.bottom)], st2: [Math.round(b2.top), Math.round(b2.bottom)] }; });
    await tap('.ttCard .st'); await page.waitForTimeout(1500); const st = await page.evaluate(() => ({ state: __golf.G.state, hold: CH.hold, trial: !!(TT && TT.run), title: document.getElementById('title').classList.contains('hidden') }));
    console.log(name, JSON.stringify(fit), '| picker', JSON.stringify(pick), '| started', JSON.stringify(st), errs.length ? errs : '');
    await ctx.close(); }
  await browser.close(); srv.close(); })();
