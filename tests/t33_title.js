// t33: Daisy's title entrance by eye + geometry. node t33_title.js [chaos|family]. Shots tests/shots/t33_*; checks caption vs menu overlap, cart vs menu, Quick round hit-test.
const { chromium } = require('playwright'); const path = require('path'), ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..');
const VPS = [['phone390x844', 390, 844, 1], ['se320x568', 320, 568, 1], ['se375x667', 375, 667, 1], ['land844x390', 844, 390, 1], ['land568x320', 568, 320, 1], ['desk1280x720', 1280, 720, 0]];
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const mode = process.argv[2] || 'chaos'; const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [nm, w, h, touch] of VPS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touch, isMobile: !!touch }), page = await ctx.newPage(); page.setDefaultTimeout(240000); const errs = [];
    page.on('pageerror', e => errs.push(String(e))); await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
    await page.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-quick-done', '1'); localStorage.setItem('ccg-muted', '1'); } catch (e) {} }, mode);
    await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
    const tag = `${mode} ${nm}`, q = () => page.evaluate(() => { const b = document.getElementById('quickBtn').getBoundingClientRect(), e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!(e && e.closest('#quickBtn')); });
    ok(await q(), `${tag}: Quick round hittable on first frame`);
    await page.waitForFunction(() => ENT.state === 'drive' || ENT.state === 'park', null, { polling: 100 }); ok(await q(), `${tag}: Quick round hittable as the entrance starts`);
    await page.waitForFunction(() => ENT.state === 'drive' && ENT.t > 1.4 || ENT.state === 'park', null, { polling: 50 }); await page.screenshot({ path: path.join(__dirname, 'shots', `t33_${mode}_${nm}_drive.png`) });
    await page.waitForFunction(() => ENT.state === 'park' && !document.getElementById('entCaption').classList.contains('hidden') || ENT.capUntil === 0 && ENT.state === 'park', null, { polling: 50 }); await page.waitForTimeout(400);
    const g = await page.evaluate(() => {
      const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, cap = document.getElementById('entCaption'), tm = R(document.querySelector('#title .tmain')),
        btns = [...document.querySelectorAll('#title button')].filter(b => b.offsetParent).map(R), c = R(cap), vis = !cap.classList.contains('hidden');
      const ov = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t, f = project(cart.pos), tp = project(new V3(cart.pos.x, cart.pos.y + 2.2, cart.pos.z));
      const cr = { l: f.x - 55, r: f.x + 55, t: tp.y, b: f.y }; // rough cart box
      return { vis, capOverMenu: vis && ov(c, tm), capOverBtn: vis && btns.some(b => ov(c, b)), cartOverBtn: btns.some(b => ov(cr, b)), cartX: f.x | 0, cartY: f.y | 0, cartOn: f.x > 0 && f.x < innerWidth && f.y > 0 && f.y < innerHeight, cap: c, text: vis ? cap.textContent : '' };
    });
    console.log(tag, JSON.stringify(g));
    ok(!g.capOverMenu && !g.capOverBtn, `${tag}: caption (${g.vis ? 'shown' : 'hidden: room-less'}) does not overlap the menu`); ok(g.cartOn, `${tag}: parked cart is on screen`); ok(!g.cartOverBtn, `${tag}: parked cart clear of menu buttons (rough box)`);
    await page.screenshot({ path: path.join(__dirname, 'shots', `t33_${mode}_${nm}_parked.png`) });
    ok(await q(), `${tag}: Quick round hittable when parked`); ok(!errs.length, `${tag}: no JS errors ${errs.slice(0, 1)}`); await ctx.close();
  }
  await browser.close(); process.exit(fails ? 1 : 0);
})();
