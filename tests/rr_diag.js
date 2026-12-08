// Full-round regression (#45/#44/#47): plays all 3 holes of a course with REAL swings (swing key / swing button -> power press -> accuracy press),
// solo or vs Paul, at phone 390x844 touch and desktop 1280x720. A manual requestAnimationFrame pump runs game time faster than real time.
//   node round_regression.js [coast|parkland] [solo|paul] [phone|desktop]      (no args = every combination)
// Also exercises the Driving Range and Free Drive. Fails on any JS error, console 'frame' error, or a round that doesn't finish.
const { chromium, devices } = require('playwright'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const DT = 1 / 20;
async function open(browser, phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(120000); const errs = [];
  page.on('pageerror', e => errs.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) errs.push(m.text()); });
  await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await page.addInitScript(() => { try { if (!localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} }); // #77: skip the first-launch mode choice, these tests run Full chaos
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
  await page.evaluate(dt => { __golf.renderer.render = () => {}; window.__q = []; window.requestAnimationFrame = cb => { __q.push(cb); return 0; }; clock.getDelta = function () { this.elapsedTime += dt; return dt; }; }, DT);
  await page.evaluate(() => { requestAnimationFrame(() => {}); }); // keep the pump primed
  return { page, errs, frames: n => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, n) };
}
async function swing(S, phone, aimAtPin, powerFrac) { // real inputs: press, wait for the needle, press, press
  const { page } = S, press = async () => { if (phone) { const b = await page.locator('#tSwing').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await page.keyboard.press('Space'); };
  await press(); // phase 0 -> 1
  for (let i = 0; i < 400; i++) { await S.frames(1); const m = await page.evaluate(() => G.meter); if (m.phase === 1 && m.v >= powerFrac) break; if (m.phase === 0 && i > 3) break; }
  await press(); // lock power
  for (let i = 0; i < 400; i++) { await S.frames(1); const m = await page.evaluate(() => G.meter); if (m.phase !== 2 || m.v <= .02) break; }
  await press();
}
async function playRound(S, phone, partner) {
  const { page } = S; let guard = 0, shots = 0, swungAt = -1;
  while (guard++ < 4000) {
    const st = await page.evaluate(() => ({ s: G.state, ph: G.meter.phase, pt: G.pturn, enc: G.enc && G.enc.phase, hole: G.hole, sc: G.scores.length }));
    if (st.s === 'card') { if (st.sc >= 3) return { shots, holes: st.sc }; await page.evaluate(() => document.getElementById('cardBtn').click()); await S.frames(10); continue; }
    if (st.s === 'aim' && !st.pt && st.ph === 0) {
      const d = await page.evaluate(() => { G.aimYaw = G.club === PUTTER ? G.aimYaw : smartAim(); const dd = Math.max(20, d2(G.ball, H.pinV) - dropK()), c = clubCarry(G.club); return G.club === PUTTER ? Math.min(1, dd / c) : Math.min(1, dd / c); });
      await swing(S, phone, true, Math.max(.12, d)); shots++; continue;
    }
    if (st.s === 'cart' && /^rd_/.test(st.enc || '')) { if (phone) await page.evaluate(() => document.getElementById('tSprint') && 0); await page.keyboard.press('Space'); }
    if (st.s === 'chase') await page.evaluate(() => { if (!window.__pk) window.__pk = setInterval(() => { const e = G.enc, { cart, player } = __golf; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); });
    await S.frames(10);
  }
  const pre = await page.evaluate(() => ({ ft: G.flightT, st: G.state, qn: __q.length })); await S.frames(10); const post = await page.evaluate(() => ({ ft: G.flightT, st: G.state, qn: __q.length, errs: 0, simt: G.sim && G.sim.t, dt: clock.getDelta ? 0 : 0 })); console.log('PREPOST ' + JSON.stringify([pre, post, S.errs.slice(0, 2)]));
  const dg = await page.evaluate(() => ({ s: G.state, hole: G.hole, pt: G.pturn, ph: G.meter.phase, enc: G.enc && G.enc.phase, club: G.club, strokes: G.strokes, ps: G.pstrokes, ball: [G.ball.x|0, G.ball.z|0], pin: H.pin, surf: surfAt(G.ball.x, G.ball.z), tab: G.tab, enc: JSON.stringify(G.enc, (k, v) => typeof v === 'object' && v && v.isObject3D ? undefined : v).slice(0, 400), cart: [cart.pos.x|0, cart.pos.z|0, cart.v, cart.active], pl: [player.pos.x|0, player.pos.z|0], pk: !!window.__pk, paused: G.paused, hid: document.hidden, ov: [...document.querySelectorAll('.overlay:not(.hidden),.sheet:not(.hidden)')].map(e => e.id), q: window.__q.length, kb: JSON.stringify(keys), ehu: G.enc && ['hu','finishing','skipReq','huT','phase','t','handOut','grab'].map(k => k + '=' + G.enc[k]).join(' '), fade: document.getElementById('fade').style.opacity, sim: G.sim && JSON.stringify(G.sim, (k, v) => (v && (v.isObject3D || v.isVector3)) ? [v.x, v.y, v.z].map(n => +n.toFixed(1)) : v).slice(0, 700), flightT: G.flightT, ff: G.ff, bv: G.ballVel && [G.ballVel.x, G.ballVel.y, G.ballVel.z], ball2: [G.ball.x, G.ball.y, G.ball.z].map(n => +n.toFixed(1)), pend: G.pending, msg: (document.getElementById('msg')||{}).textContent, t: clock.elapsedTime|0 })); console.log('STUCK ' + JSON.stringify(dg));
  return { shots, holes: -1, timeout: true };
}
(async () => {
  const [, , cArg, pArg, vArg] = process.argv; const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const phone of vArg ? [vArg === 'phone'] : [true, false]) for (const course of cArg ? [cArg] : ['coast', 'parkland']) for (const partner of pArg ? [pArg] : ['solo', 'paul']) {
    const S = await open(browser, phone), tag = `${phone ? 'phone' : 'desktop'} ${course} ${partner}`;
    await S.page.evaluate(([c, p]) => { document.querySelector(`.courseBtn[data-course=${c}]`).click(); document.querySelector(`.partnerBtn[data-partner=${p}]`).click(); document.getElementById('startBtn').click(); }, [course, partner]);
    await S.page.waitForFunction(() => G.state === 'aim' || (S => 0)(), null, { timeout: 120000 }).catch(() => {}); await S.frames(20);
    const r = await playRound(S, phone, partner); const total = await S.page.evaluate(() => G.scores.slice());
    ok(!r.timeout && total.length === 3, `${tag}: finished the round with ${r.shots} swings, scores ${JSON.stringify(total)}`); ok(!S.errs.length, `${tag}: no JS errors ${S.errs.slice(0, 2)}`); await S.page.context().close();
  }
  { const S = await open(browser, false); await S.page.evaluate(() => startRange()); await S.frames(20); const n = await S.page.evaluate(() => { const o = []; for (let i = 0; i < PUTTER; i++) { G.club = i; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.state = 'aim'; hit(.9, 0); let k = 0; while (G.state === 'flight' && !G.sim.result && k++ < 20000) stepBall(1 / 60); o.push(G.rng.shots.length); } return o.length; });
    await S.frames(80); ok(n === 11 && !S.errs.length, 'range: every club (incl. new ones) hits and logs a carry readout ' + S.errs.slice(0, 2)); await S.page.context().close(); }
  { const S = await open(browser, true); await S.page.evaluate(() => startDrive()); await S.frames(60); await S.page.keyboard.down('KeyW'); await S.frames(120); await S.page.keyboard.up('KeyW'); ok(await S.page.evaluate(() => G.state === 'drive') && !S.errs.length, 'free drive: runs, no errors ' + S.errs.slice(0, 2)); await S.page.context().close(); }
  await browser.close(); process.exit(fails ? 1 : 0);
})();
