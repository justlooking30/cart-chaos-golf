/* Caddy mode (#116): the Settings toggle persists, the bag appears on Daisy's cart, a club is handed over before a shot and cleaned after it, and any tap skips her.
   Run: node tests/caddy_mode.test.js   Env: SHOTS=dir writes screenshots. Needs Playwright; three.js is vendored. */
const { launch, noRender } = require('./lib'); const fs = require('fs'), path = require('path');
const SHOTS = process.env.SHOTS; let fails = 0;
const check = (ok, msg, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg + (ok || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails++; };
const shot = async (page, n) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await noRender(page, false); await page.waitForTimeout(1200); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); await noRender(page, true); };
const st = page => page.evaluate(() => ({ s: __golf.G.state, beat: !!__golf.caddy.beat, step: __golf.caddy.beat && __golf.caddy.beat.steps[__golf.caddy.beat.i], ...__golf.caddy.stats, loaded: __golf.caddy.loaded, pending: __golf.caddy.pending }));
const until = (page, fn, ms = 120000) => page.waitForFunction(fn, null, { timeout: ms });
(async () => {
  for (const mode of ['chaos', 'family']) {
    console.log('mode ' + mode);
    const { browser, page, log } = await launch({ mode });
    await noRender(page, true);
    await page.evaluate(() => { window.__lines = []; const o = say; say = function (t) { window.__lines.push(t); return o.apply(this, arguments); }; });
    // off by default; the toggle persists across a reload
    check(await page.evaluate(() => __golf.caddy.on === false && document.getElementById('caddyBtn').textContent === 'Off'), 'off by default');
    await page.evaluate(() => document.getElementById('caddyBtn').click());
    check(await page.evaluate(() => __golf.caddy.on && localStorage.getItem('ccg-caddy') === '1' && document.getElementById('caddyBtn').getAttribute('aria-checked') === 'true'), 'toggle turns on and stores ccg-caddy');
    // headless file:// localStorage is flushed lazily, so a reload can lose a fresh write (browser quirk, not game code): seed what the toggle just stored, and check the game reads it back
    const stored = await page.evaluate(() => localStorage.getItem('ccg-caddy')); await page.context().addInitScript(v => { try { localStorage.setItem('ccg-caddy', v); } catch (e) {} }, stored);
    await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__golf); await noRender(page, true);
    check(await page.evaluate(() => __golf.caddy.on && document.getElementById('caddyBtn').textContent === 'On'), 'a stored ccg-caddy=1 is read back on load (toggle persists)');
    await page.evaluate(() => { window.__lines = []; const o = say; say = function (t) { window.__lines.push(t); return o.apply(this, arguments); }; });
    // start a round: Daisy loads the bag
    await page.evaluate(() => document.getElementById('startBtn').click()); await until(page, () => __golf.G.state === 'aim' && __golf.caddy.beat);
    await until(page, () => { const b = __golf.caddy.beat; return b && !b.arrive && b.steps[b.i] === 'load'; });
    await shot(page, mode + '-1-loading');
    await until(page, () => __golf.caddy.stats.loaded === 1);
    check(await page.evaluate(() => __golf.caddy.loaded && __golf.caddy.bag.parent === __golf.cart.group), 'the bag is on the cart after loading');
    await until(page, () => { const b = __golf.caddy.beat; return b && b.steps[b.i] === 'hand' && !b.arrive; }); await shot(page, mode + '-2-handover');
    check(await page.evaluate(() => __golf.cart.group.visible && __golf.caddy.bag.visible), 'cart and bag are visible while she hands the club over');
    await until(page, () => !__golf.caddy.beat);
    let s = await st(page);
    check(s.handed === 1 && s.pending !== null, 'the club was handed over (pending a wipe)', s);
    const club = await page.evaluate(() => CLUBS[G.club].name + '|' + __lines.join('|'));
    check(club.includes(await page.evaluate(() => CADDY_LINES.club[CLUBS[G.club].name])), 'she said the line for the club: ' + club.slice(0, 80));
    // swing: the shot is cleaned before the next one
    await page.evaluate(() => __golf.hit(.75, 0));
    await until(page, () => { const g = __golf.G; return g.state !== 'flight' && g.state !== 'aim'; });
    // let the encounter / ride play out; tap to skip
    const t0 = Date.now(); while (Date.now() - t0 < 150000) { const x = await st(page); if (x.s === 'aim' && (x.beat || x.handed >= 2)) break; if (x.s === 'cart') await page.keyboard.press('Space'); await page.waitForTimeout(250); }
    await until(page, () => __golf.caddy.beat && __golf.caddy.beat.steps.includes('clean'), 30000).catch(() => {});
    s = await st(page); await shot(page, mode + '-3-clean');
    await until(page, () => !__golf.caddy.beat, 30000);
    s = await st(page);
    check(s.cleaned === 1 && s.handed === 2, 'the first club was cleaned and the next one handed over', s);
    check(await page.evaluate(() => __lines.some(t => CADDY_LINES.clean.includes(t))), 'she said a cleaning line');
    // skip: a tap ends her animation at once and does not start the swing
    await page.evaluate(() => __golf.hit(.6, 0));
    const t1 = Date.now(); while (Date.now() - t1 < 150000) { const x = await st(page); if (x.s === 'aim' && x.beat) break; if (x.s === 'cart') await page.keyboard.press('Space'); await page.waitForTimeout(250); }
    const before = await st(page);
    await page.mouse.click(40, 40);
    await page.waitForTimeout(300);
    s = await st(page);
    check(!s.beat && s.skips === before.skips + 1 && s.cleaned === 2 && s.handed === 3, 'a tap skips the animation; the club is still counted as cleaned and handed', { before, s });
    check(await page.evaluate(() => __golf.G.meter.phase === 0 && __golf.G.state === 'aim'), 'the skip tap did not start a swing');
    // classic keeps the chase
    if (mode === 'chaos') {
      await page.evaluate(() => { window.__enc = []; const o = startEncounter; startEncounter = function (type, line) { window.__enc.push(type); return o.apply(this, arguments); }; __golf.hit(.9, -.25); });
      await until(page, () => window.__enc.length > 0, 120000);
      check(await page.evaluate(() => window.__enc[0] === 'bad'), 'Classic: a bad shot still starts the chase');
    }
    check(!log.errors.length && !log.frame.length, 'no JS errors', [...log.errors, ...log.frame].slice(0, 2));
    await browser.close();
  }
  console.log(fails ? 'FAIL ' + fails : 'ok: caddy mode'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e.stack || e)); process.exit(1); });
