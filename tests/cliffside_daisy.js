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
  if (process.env.HIDE) await page.evaluate(() => { // a player who runs for the nearest tree trunk and keeps it between himself and Daisy (the hiding bot)
    const real = window.updateChase; window.updateChase = dt => {
      if (G.state === 'chase' && G.enc && G.enc.phase === 'hunt') {
        let best = null, bd = 1e9; for (const t of trees) { if (t.tr < .3) continue; const d = Math.hypot(t.x - player.pos.x, t.z - player.pos.z); if (d < bd) { bd = d; best = t; } }
        if (best) { const dx = best.x - cart.pos.x, dz = best.z - cart.pos.z, L = Math.hypot(dx, dz) || 1, tx = best.x + dx / L * (best.tr + 1.3), tz = best.z + dz / L * (best.tr + 1.3), mx = tx - player.pos.x, mz = tz - player.pos.z, ML = Math.hypot(mx, mz); if (ML > .3) { const st = Math.min(ML, 7 * dt); player.pos.x += mx / ML * st; player.pos.z += mz / ML * st; } }
      }
      return real(dt); };
  });
  const frames = n => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, n);

// The cover clumps must not sit on anybody's line to the pin, and every spot on the playing corridor must have a trunk within about 35 yd (46 at most) (dense grid).
async function coverCheck(n) {
  const r = await page.evaluate(n => { G.course = 'coast'; G.len = 'full9'; G.quick = false; G.diff = 'easy'; G.hole = n - 1; G.scores = []; startHole(); $('title').classList.add('hidden');
    // (a line over the sea is not an approach anyone plays, so only dry lines count)
    const clumps = (H.cover || []).map(([cx, cz]) => ({ cx, cz, k: trees.filter(t => t.cypress && Math.hypot(t.x - cx, t.z - cz) < 5.5).map(t => [t.x, t.z]) }));
    const starts = [[0, 0]], f = H.fairway; for (let i = 0; i < f.length; i++) { starts.push(f[i]); if (i) for (let u = .25; u < 1; u += .25) starts.push([f[i - 1][0] + (f[i][0] - f[i - 1][0]) * u, f[i - 1][1] + (f[i][1] - f[i - 1][1]) * u]); }
    const crossings = [];
    for (const c of clumps) for (const [sx, sz] of starts) { if (Math.hypot(sx - c.cx, sz - c.cz) < 12 || Math.hypot(H.pin[0] - sx, H.pin[1] - sz) < 25 || waterBetween({ x: sx, z: sz }, { x: H.pin[0], z: H.pin[1] })) continue; const dx = H.pin[0] - sx, dz = H.pin[1] - sz, L2 = dx * dx + dz * dz;
      for (const [x, z] of c.k) { const u = ((x - sx) * dx + (z - sz) * dz) / L2; if (u > .02 && u < .98 && Math.hypot(sx + dx * u - x, sz + dz * u - z) < 6) { crossings.push(`clump (${c.cx},${c.cz}) is on the line from (${sx.toFixed(0)},${sz.toFixed(0)}) to the pin`); break; } } }
    const cov = trees.filter(t => t.tr >= .3); let far = 0, tot = 0, worst = 0;
    for (let z = -10; z <= H.pin[1] + 25; z += 10) for (let x = -130; x <= 130; x += 10) { if (distToPolyline(x, z, [[0, -6], ...H.fairway]) > H.fw + 25) continue; const sf = surfAt(x, z); if (sf === 'water' || sf === 'ob') continue; if (Math.hypot(x - H.green[0], z - H.green[1]) < H.green[2]) continue; tot++; const d = Math.min(...cov.map(t => Math.hypot(t.x - x, t.z - z))); worst = Math.max(worst, d); if (d > 46) far++; }
    return { crossings: [...new Set(crossings)], far, tot, worst: Math.round(worst) }; }, n);
  ok(!r.crossings.length, `hole ${n}: no cover clump is on a line to the pin from the tee or the fairway ${r.crossings.slice(0, 3).join('; ')}`);
  ok(r.far <= r.tot * .03 && r.worst <= 56, `hole ${n}: of ${r.tot} spots on the corridor at most 3% are beyond 46 yd of a trunk and none beyond 56 (farthest ${r.worst} yd, ${r.far} beyond 46)`);
}
  if (process.env.STATIC) { for (let n = from; n <= to; n++) await coverCheck(n); await browser.close(); process.exit(fails ? 1 : 0); }
  const esc = {};
  for (let n = from; n <= to; n++) {
    esc[n] = [0, 0]; await coverCheck(n);
    const spots = await page.evaluate(n => { G.course = 'coast'; G.len = 'full9'; G.quick = false; G.diff = 'easy'; G.hole = n - 1; G.scores = []; startHole(); $('title').classList.add('hidden'); $('hud').classList.remove('hidden');
      const cz = Math.min(H.pin[1] - 60, 150), cx = coastX(cz) - 14, fz = H.fairway[Math.min(1, H.fairway.length - 1)];
      return [['tee', 0, 0], ['tee (again)', 0, 0], ['tee (third)', 0, 0], ['cliff edge', cx, cz], ['near the green', H.green[0] - 18, H.green[1] - 40]].map(([k, x, z]) => ({ k, x, z })); }, n); // (the cart's side is random, so the tee, where the sea is close, is played three times)
    await frames(30);
    for (const sp of spots) {
      if (await page.evaluate(sp => ['water', 'ob'].includes(surfAt(sp.x, sp.z)), sp)) continue; // (a spot that is in the sea, like The Leap's near-the-green one, is not a place to be standing)
      await page.evaluate(sp => { G.state = 'aim'; G.enc = null; cart.active = false; cart.group.visible = false; G.strokes = 0; G.holed = false; G.ball.set(sp.x, heightAt(sp.x, sp.z) + BALL_R, sp.z); G.club = 0; G.aimYaw = yawTo(H.pin[0] - sp.x, H.pin[1] - sp.z); Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); window.__bad = { wet: 0, minY: 1e9, phases: {}, hist: [] };
        hit(.9, 0); G.sim.shank = true; }, sp);
      sp.cover = await page.evaluate(() => Math.min(...trees.filter(t => t.tr >= .3).map(t => Math.hypot(t.x - G.shotFrom.x, t.z - G.shotFrom.z))));
      let guard = 0, st;
      while (guard++ < 400) {
        await frames(10);
        st = await page.evaluate(() => { const s = surfAt(cart.pos.x, cart.pos.z); if (cart.group.visible && (s === 'water' || s === 'ob')) { if (!__bad.wet++) __bad.at = __bad.hist.join(' | ') + ' >> ' + [cart.pos.x.toFixed(0), cart.pos.z.toFixed(0), G.enc && G.enc.phase, G.ball.x.toFixed(0), G.ball.z.toFixed(0), cam.pos.x.toFixed(0), cam.pos.z.toFixed(0)].join(' '); } if (cart.group.visible) __bad.minY = Math.min(__bad.minY, heightAt(cart.pos.x, cart.pos.z) - H.seaY); if (G.enc) __bad.phases[G.enc.phase] = 1; __bad.hist.push(`${G.state}/${G.enc ? G.enc.phase : cart.active} c${cart.pos.x.toFixed(0)},${cart.pos.z.toFixed(0)} p${player.pos.x.toFixed(0)},${player.pos.z.toFixed(0)}`); if (__bad.hist.length > 6) __bad.hist.shift(); if (G.state === 'chase') { player.stamina = 0; }
          return { s: G.state, ph: G.enc && G.enc.phase }; });
        if (st.s === 'cart' || st.s === 'chase') await page.keyboard.press('Space').catch(() => {});
        if (st.s === 'aim' && guard > 3) break;
      }
      const r = await page.evaluate(() => ({ s: G.state, wet: __bad.wet, minY: __bad.minY, phases: Object.keys(__bad.phases).join(',') + (__bad.at ? ' first wet at ' + __bad.at : ''), ball: surfAt(G.ball.x, G.ball.z), strokes: G.strokes, enc: !!G.enc }));
      ok(sp.cover <= 46, `hole ${n} ${sp.k}: a hiding trunk is ${sp.cover.toFixed(0)} yd from where the shot was hit (46 or less)`);
      esc[n][1]++; if (!r.phases.includes('splat')) esc[n][0]++;
      ok(r.s === 'aim' && r.wet === 0 && r.minY > 1 && r.ball !== 'water' && r.ball !== 'ob', `hole ${n} ${sp.k}: encounter finished back at the ball on dry land, cart never in water (state ${r.s}, wet frames ${r.wet}, lowest cart height over the sea ${r.minY.toFixed(1)}, ball on ${r.ball}, phases ${r.phases})`);
    }
  }
  if (process.env.HIDE) { console.log('escapes (hiding bot): ' + Object.entries(esc).map(([n, e]) => `hole ${n}: ${e[0]}/${e[1]}`).join(', ')); for (const n of [4, 7, 8, 9]) if (esc[n]) ok(esc[n][0] >= 2, `hole ${n}: the hiding bot escapes at least 2 of ${esc[n][1]} chases (${esc[n][0]})`); }
  ok(!errs.length, 'no JS errors ' + errs.slice(0, 2)); await browser.close(); process.exit(fails ? 1 : 0);
})();
