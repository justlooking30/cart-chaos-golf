// Daisy on Cliffside Links holes 4-9 (#143): after a forced bad shot (a shank) from the tee, from beside the cliff edge and from near the green, the full encounter runs
// (she drives in, chases, runs the player over, helps up, rides to the ball) with a manual frame pump. Fails if her cart ever sits on water or out of bounds, if the
// encounter does not finish with the player back in 'aim' on dry land, or on any JS error.   node tests/cliffside_daisy.js [firstHole lastHole]
const { chromium } = require('playwright'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const DT = 1 / 20;
(async () => {
  const [, , a, b] = process.argv, from = +(a || 4), to = +(b || 9);
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 }), page = await ctx.newPage(); page.setDefaultTimeout(300000); const errs = [];
  page.on('pageerror', e => errs.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) errs.push(m.text()); });
  await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await page.addInitScript(() => { try { localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} });
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
  await page.evaluate(dt => { __golf.renderer.render = () => {}; window.__q = []; window.requestAnimationFrame = cb => { __q.push(cb); return 0; }; clock.getDelta = function () { this.elapsedTime += dt; return dt; }; }, DT);
  await page.evaluate(() => { requestAnimationFrame(() => {}); });
  const frames = n => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, n);
  for (let n = from; n <= to; n++) {
    const spots = await page.evaluate(n => { G.course = 'coast'; G.len = 'full9'; G.quick = false; G.diff = 'easy'; G.hole = n - 1; G.scores = []; startHole(); $('title').classList.add('hidden'); $('hud').classList.remove('hidden');
      const cz = Math.min(H.pin[1] - 60, 150), cx = coastX(cz) - 14, fz = H.fairway[Math.min(1, H.fairway.length - 1)];
      return [['tee', 0, 0], ['tee (again)', 0, 0], ['tee (third)', 0, 0], ['cliff edge', cx, cz], ['near the green', H.green[0] - 18, H.green[1] - 40]].map(([k, x, z]) => ({ k, x, z })); }, n); // (the cart's side is random, so the tee, where the sea is close, is played three times)
    await frames(30);
    for (const sp of spots) {
      await page.evaluate(sp => { G.state = 'aim'; G.enc = null; cart.active = false; cart.group.visible = false; G.strokes = 0; G.holed = false; G.ball.set(sp.x, heightAt(sp.x, sp.z) + BALL_R, sp.z); G.club = 0; G.aimYaw = yawTo(H.pin[0] - sp.x, H.pin[1] - sp.z); Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); window.__bad = { wet: 0, minY: 1e9, phases: {}, hist: [] };
        hit(.9, 0); G.sim.shank = true; }, sp);
      let guard = 0, st;
      while (guard++ < 400) {
        await frames(10);
        st = await page.evaluate(() => { const s = surfAt(cart.pos.x, cart.pos.z); if (cart.group.visible && (s === 'water' || s === 'ob')) { if (!__bad.wet++) __bad.at = __bad.hist.join(' | ') + ' >> ' + [cart.pos.x.toFixed(0), cart.pos.z.toFixed(0), G.enc && G.enc.phase, G.ball.x.toFixed(0), G.ball.z.toFixed(0), cam.pos.x.toFixed(0), cam.pos.z.toFixed(0)].join(' '); } if (cart.group.visible) __bad.minY = Math.min(__bad.minY, heightAt(cart.pos.x, cart.pos.z) - H.seaY); if (G.enc) __bad.phases[G.enc.phase] = 1; __bad.hist.push(`${G.state}/${G.enc ? G.enc.phase : cart.active} c${cart.pos.x.toFixed(0)},${cart.pos.z.toFixed(0)} p${player.pos.x.toFixed(0)},${player.pos.z.toFixed(0)}`); if (__bad.hist.length > 6) __bad.hist.shift(); if (G.state === 'chase') { player.stamina = 0; }
          return { s: G.state, ph: G.enc && G.enc.phase }; });
        if (st.s === 'cart' || st.s === 'chase') await page.keyboard.press('Space').catch(() => {});
        if (st.s === 'aim' && guard > 3) break;
      }
      const r = await page.evaluate(() => ({ s: G.state, wet: __bad.wet, minY: __bad.minY, phases: Object.keys(__bad.phases).join(',') + (__bad.at ? ' first wet at ' + __bad.at : ''), ball: surfAt(G.ball.x, G.ball.z), strokes: G.strokes, enc: !!G.enc }));
      ok(r.s === 'aim' && r.wet === 0 && r.minY > 1 && r.ball !== 'water' && r.ball !== 'ob', `hole ${n} ${sp.k}: encounter finished back at the ball on dry land, cart never in water (state ${r.s}, wet frames ${r.wet}, lowest cart height over the sea ${r.minY.toFixed(1)}, ball on ${r.ball}, phases ${r.phases})`);
    }
  }
  ok(!errs.length, 'no JS errors ' + errs.slice(0, 2)); await browser.close(); process.exit(fails ? 1 : 0);
})();
