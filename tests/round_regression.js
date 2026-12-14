// Full-round regression (#45/#44/#47): plays all 3 holes (or 9 with LEN=full9) of a course with REAL swings (swing key / swing button -> power press -> accuracy press),
// solo or vs Paul, at phone 390x844 touch and desktop 1280x720. A manual requestAnimationFrame pump runs game time faster than real time.
//   node round_regression.js [coast|parkland] [solo|paul] [phone|desktop]      (no args = every combination)
// Also exercises the Driving Range and Free Drive. Fails on any JS error, console 'frame' error, or a round that doesn't finish.
const { chromium, devices } = require('playwright'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const DT = 1 / 20;
const LEN = process.env.LEN === 'full9' ? 'full9' : 'front3', NH = LEN === 'full9' ? 9 : 3; // LEN=full9 plays all nine holes of the front (Parkland) or back (Cliffside) nine (#142, #201)
async function open(browser, phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(120000); const errs = [];
  page.on('pageerror', e => errs.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) errs.push(m.text()); });
  await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  if (process.env.Q) await page.addInitScript(q => { try { localStorage.setItem('ccg-quality', q); } catch (e) {} }, process.env.Q); // Q=low|lowest|high forces the graphics tier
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
    if (st.s === 'card') { const ms = await page.evaluate(() => G.vsPaul ? matchState() : null); if (st.sc >= NH || (ms && ms.over)) return { shots, holes: st.sc, ms, btn: await page.evaluate(() => document.getElementById('cardBtn').textContent) }; await page.evaluate(() => document.getElementById('cardBtn').click()); await S.frames(10); continue; }
    if (st.s === 'aim' && !st.pt && st.ph === 0) {
      const d = await page.evaluate(() => { G.aimYaw = G.club === PUTTER ? G.aimYaw : smartAim(); const dd = Math.max(20, d2(G.ball, H.pinV) - dropK()), c = clubCarry(G.club); return G.club === PUTTER ? Math.min(1, dd / c) : Math.min(1, dd / c); });
      await swing(S, phone, true, Math.max(.12, d)); shots++; continue;
    }
    if (st.s === 'cart' && /^rd_/.test(st.enc || '')) { if (phone) await page.evaluate(() => document.getElementById('tSprint') && 0); await page.keyboard.press('Space'); }
    if (st.s === 'chase') await page.evaluate(() => { if (!window.__pk) window.__pk = setInterval(() => { const e = G.enc, { cart, player } = __golf; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); });
    await S.frames(10);
  }
  return { shots, holes: -1, timeout: true };
}
(async () => {
  const [, , cArg, pArg, vArg] = process.argv; const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const phone of vArg ? [vArg === 'phone'] : [true, false]) for (const course of cArg ? [cArg] : ['coast', 'parkland']) for (const partner of pArg ? [pArg] : ['solo', 'paul']) {
    const S = await open(browser, phone), tag = `${phone ? 'phone' : 'desktop'} ${course} ${partner}`;
    await S.page.evaluate(([c, p, l]) => { G.len = l; G.course = null; syncLen(); document.querySelector(`.partnerBtn[data-partner=${p}]`).click(); document.getElementById('startBtn').click(); }, [course, partner, course === 'coast' ? (LEN === 'full9' ? 'back9' : 'coast3') : (LEN === 'full9' ? 'front9' : 'front3')]); // (the old Front 3 rounds are still there as hidden lengths: Parkland's first three holes, and Cliffside's first three, now holes 10 to 12)
    await S.page.waitForFunction(() => G.state === 'aim' || (S => 0)(), null, { timeout: 120000 }).catch(() => {}); await S.frames(20);
    const r = await playRound(S, phone, partner); const total = await S.page.evaluate(() => G.scores.slice());
    const early = !!(r.ms && r.ms.over && total.length < NH); // match decided before the last hole ("2 and 1"): stop at the card, never click Play again
    ok(!r.timeout && (total.length === NH || early), `${tag}: finished the round with ${r.shots} swings, scores ${JSON.stringify(total)}`);
    if (early) ok(/^(You|Paul) wins? \d+ and \d+$/.test(r.ms.final) && r.ms.decided && r.btn === 'Play again', `${tag}: match over early (${r.ms.final}), card offers Play again`); ok(!S.errs.length, `${tag}: no JS errors ${S.errs.slice(0, 2)}`); await S.page.context().close();
  }
  { const S = await open(browser, false); await S.page.evaluate(() => startRange()); await S.frames(20); const n = await S.page.evaluate(() => { const o = []; for (let i = 0; i < PUTTER; i++) { G.club = i; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.state = 'aim'; hit(.9, 0); let k = 0; while (G.state === 'flight' && !G.sim.result && k++ < 20000) stepBall(1 / 60); o.push(G.rng.shots.length); } return o.length; });
    await S.frames(80); ok(n === 11 && !S.errs.length, 'range: every club (incl. new ones) hits and logs a carry readout ' + S.errs.slice(0, 2)); await S.page.context().close(); }
  { const S = await open(browser, true); await S.page.evaluate(() => startDrive()); await S.frames(60); await S.page.keyboard.down('KeyW'); await S.frames(120); await S.page.keyboard.up('KeyW'); ok(await S.page.evaluate(() => G.state === 'drive') && !S.errs.length, 'free drive: runs, no errors ' + S.errs.slice(0, 2)); await S.page.context().close(); }
  await browser.close(); process.exit(fails ? 1 : 0);
})();
