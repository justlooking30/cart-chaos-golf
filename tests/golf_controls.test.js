/* Golf-round controls (#138), headless Chromium over file://. Run: node tests/golf_controls.test.js   (needs Playwright; three.js is vendored)
   Layout, per viewport (phone portrait 390x844, small phone 375x667, phone landscape 844x390, desktop 1280x720) and per mode (Classic = chaos, Family):
     the ball is clear of the swing meter, its caption, the first-swing tutorial and the HUD; the tutorial shows only the current step at full strength;
     the drink button is at least 8 px from every other touch target; every touch target is at least 44 px.
   Menu: Menu button (and Esc) in a Full round, Quick round and the match vs Paul; the game really pauses (needle, ball in flight); Resume, Restart hole, Quit to title leave nothing behind.
   Swing: cancel in the power phase (CANCEL button on touch, Esc and right-click on desktop; a right-click does not swing); a missed third tap says "Too late!".
   Club: on touch the bag (PR #112) reaches any club in either direction.  Flight: the control hint stays about 8 s on each of the first three flights. */
const { chromium, devices } = require('playwright'); const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '..'), URL = 'file://' + ROOT + '/index.html';
const VPS = { p390: [390, 844, 1], p375: [375, 667, 1], l844: [844, 390, 1], d1280: [1280, 720, 0] };
const SHOTS = process.env.GC_SHOTS || ''; // set to a folder to save screenshots (before / after pairs for the PR)
const results = []; const ok = (name, pass, info) => { results.push({ name, pass: !!pass }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };
const wait = (page, fn, arg, ms = 240000) => page.waitForFunction(fn, arg, { timeout: ms });
const ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'];

async function open(browser, vp, mode, init) {
  const [w, h, t] = VPS[vp];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!t, isMobile: !!t });
  await ctx.addInitScript(([m, i]) => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} if (i) { try { eval(i); } catch (e) {} } }, [mode, init || '']);
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) errors.push(m.text()); });
  await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf);
  return { ctx, page, errors, touch: !!t };
}
const startFull = async page => { await page.evaluate(() => document.getElementById('startBtn').click()); await wait(page, () => G.state === 'aim'); };
const rects = (page, ids) => page.evaluate(ids => { const o = {}; for (const id of ids) { const e = document.getElementById(id); if (!e) { o[id] = null; continue; } const c = e.getBoundingClientRect(); const hid = e.classList.contains('hidden') || getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden' || !c.width; o[id] = hid ? null : { l: c.left, t: c.top, r: c.right, b: c.bottom, w: c.width, h: c.height }; } return o; }, ids);
const gap = (a, b) => Math.max(a.l - b.r, b.l - a.r, a.t - b.b, b.t - a.b); // > 0 when apart
const tap = async (page, id) => { const r = (await rects(page, [id]))[id]; await page.touchscreen.tap(r.l + r.w / 2, r.t + r.h / 2); };
const shot = async (page, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

async function layout(browser, vp, mode) {
  const { ctx, page, errors, touch } = await open(browser, vp, mode); const tag = `${mode}/${vp}`;
  await startFull(page); await page.waitForTimeout(1200);
  const ids = ['meterWrap', 'meter', 'meterHelp', 'swingTut', 'tl', 'tr', 'golfMenuBtn', 'drinkBtn', 'tAimL', 'tAimR', 'tClub', 'tSwing'];
  const R = await rects(page, ids);
  const ball = await page.evaluate(() => { camera.updateMatrixWorld(true); const v = G.ball.clone().project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
  const hit = (r, m = 16) => r && ball.x > r.l - m && ball.x < r.r + m && ball.y > r.t - m && ball.y < r.b + m;
  const covers = ['meter', 'meterHelp', 'swingTut', 'tl', 'tr', 'golfMenuBtn', 'drinkBtn', 'tAimL', 'tAimR', 'tClub', 'tSwing'].filter(k => hit(R[k]));
  ok(`${tag}: the ball is clear of the meter, caption, tutorial and HUD`, covers.length === 0 && R.swingTut, { ball, covers, tut: R.swingTut, wrap: R.meterWrap });
  // the tutorial: one step at a time, at full strength
  const steps = [];
  for (const ph of [0, 1, 2]) { await page.evaluate(p => { G.meter.phase = p; G.meter.v = 0; G.meter.power = .5; }, ph); await page.waitForTimeout(250);
    steps.push(await page.evaluate(() => [...document.querySelectorAll('#swingTut li')].filter(l => getComputedStyle(l).display !== 'none').map(l => ({ p: l.dataset.p, op: getComputedStyle(l).opacity, px: parseFloat(getComputedStyle(l).fontSize), t: l.textContent })))); }
  ok(`${tag}: the tutorial shows only the current step, fully opaque, 13 px or more`, steps.every((s, i) => s.length === 1 && +s[0].p === i && +s[0].op === 1 && s[0].px >= 13), steps);
  await page.evaluate(() => { G.meter.phase = 0; });
  if (touch) {
    const drink = R.drinkBtn, others = ['tAimL', 'tAimR', 'tClub', 'tSwing', 'golfMenuBtn'];
    ok(`${tag}: the drink button is at least 8 px from every other touch target`, drink && others.every(k => R[k] && gap(drink, R[k]) >= 8), { drink, gaps: others.map(k => [k, R[k] && gap(drink, R[k])]) });
    ok(`${tag}: every touch target is at least 44 px`, ['drinkBtn', ...others].every(k => R[k] && R[k].w >= 44 && R[k].h >= 44), ['drinkBtn', ...others].map(k => [k, R[k] && [R[k].w, R[k].h]]));
    ok(`${tag}: the Menu button is clear of the other targets`, others.filter(k => k !== 'golfMenuBtn').every(k => gap(R.golfMenuBtn, R[k]) >= 8) && gap(R.golfMenuBtn, R.tl) >= 4, { m: R.golfMenuBtn });
  }
  await shot(page, `after-${mode}-${vp}`);
  ok(`${tag}: no page errors`, !errors.length, errors); await ctx.close();
}

async function menuTests(browser, vp, mode, kind) { // kind: full | quick | paul
  const { ctx, page, errors, touch } = await open(browser, vp, mode); const tag = `menu ${kind}/${mode}/${vp}`;
  await page.evaluate(() => { const r = __golf.renderer; r.__o = r.render.bind(r); r.render = () => {}; }); // logic only
  if (kind === 'quick') { await page.evaluate(() => { localStorage.setItem('ccg-quick-done', '1'); (setLen('quick'), document.getElementById('startBtn').click()); }); await wait(page, () => G.state === 'aim'); }
  else { if (kind === 'paul') await page.evaluate(() => document.querySelector('.partnerBtn[data-partner=paul]').click()); await startFull(page); }
  await page.waitForTimeout(500);
  const open_ = async () => { if (touch) await tap(page, 'golfMenuBtn'); else await page.click('#golfMenuBtn'); await wait(page, () => G.paused, null, 20000); };
  const btn = (await rects(page, ['golfMenuBtn'])).golfMenuBtn; ok(`${tag}: Menu button is on screen`, !!btn, btn);
  // pause: the needle and the ball in flight stand still
  await page.evaluate(() => swingPress()); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); // cancels the swing first (power phase) ...
  const ph = await page.evaluate(() => G.meter.phase); await page.evaluate(() => swingPress()); await page.waitForTimeout(200);
  await open_(); const v0 = await page.evaluate(() => G.meter.v); await page.waitForTimeout(700); const v1 = await page.evaluate(() => G.meter.v);
  const vis = await page.evaluate(() => !document.getElementById('golfMenu').classList.contains('hidden'));
  ok(`${tag}: Esc cancels a started swing first, the Menu pauses the needle`, ph === 0 && vis && v0 === v1 && v0 > 0, { ph, v0, v1, vis });
  await page.keyboard.press('Space'); await page.waitForTimeout(150); // keys do not reach the game while paused
  ok(`${tag}: swing keys are ignored while paused`, await page.evaluate(() => G.meter.phase === 1 && G.state === 'aim'));
  await page.keyboard.press('Escape'); await wait(page, () => !G.paused, null, 20000); // Esc resumes
  await page.waitForTimeout(500); ok(`${tag}: Esc resumes and the needle moves again`, await page.evaluate(([a]) => G.meter.v !== a || G.meter.phase !== 1, [v1]));
  await page.evaluate(() => { G.meter.phase = 0; hit(.6, 0); }); await page.waitForTimeout(400);
  const b0 = await page.evaluate(() => G.ball.clone()); await page.keyboard.press('Escape'); await page.waitForFunction(() => G.paused || G.state !== 'flight', null, { timeout: 20000 });
  const fl = await page.evaluate(() => G.state === 'flight' && G.paused);
  if (fl) { const p0 = await page.evaluate(() => [G.ball.x, G.ball.y, G.ball.z]); await page.waitForTimeout(900); const p1 = await page.evaluate(() => [G.ball.x, G.ball.y, G.ball.z]); ok(`${tag}: the ball in flight is frozen while paused`, p0.every((v, i) => v === p1[i]), { p0, p1 }); await page.keyboard.press('Escape'); }
  await wait(page, () => !G.paused, null, 20000);
  const strokes = await page.evaluate(() => G.strokes); // restart from wherever the shot has got to (flight, Daisy's cart, a chase ...)
  // Restart hole
  await open_(); await page.click('#gmRestart'); await wait(page, () => !G.paused && G.state === 'aim', null, 30000);
  const rs = await page.evaluate(() => ({ strokes: G.strokes, st: G.state, d: Math.hypot(G.ball.x, G.ball.z), paused: G.paused, enc: G.enc, cart: cart.group.visible }));
  ok(`${tag}: Restart hole puts the ball back on the tee with 0 strokes`, rs.strokes === 0 && rs.st === 'aim' && rs.d < .01 && !rs.paused && rs.enc === null && !rs.cart, { rs, strokes });
  // take a shot and quit while the ball is in the air (an encounter may follow a shot, so it is not waited for)
  await page.evaluate(() => hit(.5, 0)); await wait(page, () => G.state === 'flight', null, 30000);
  await open_(); await page.click('#gmQuit'); const armed = await page.evaluate(() => G.paused && document.getElementById('golfMenu') && !document.getElementById('golfMenu').classList.contains('hidden'));
  await page.click('#gmQuit'); await wait(page, () => G.state === 'title', null, 30000);
  const q = await page.evaluate(() => ({ paused: G.paused, hudHidden: document.getElementById('hud').classList.contains('hidden'), titleShown: !document.getElementById('title').classList.contains('hidden'), menuHidden: document.getElementById('golfMenu').classList.contains('hidden'),
    sim: G.sim, enc: G.enc, pturn: !!G.pturn, holed: G.holed, cart: cart.group.visible, saved: !!localStorage.getItem('ccg-round'), resumeShown: !document.getElementById('resumeBtn').hidden, quick: G.quick, tut: document.getElementById('meterWrap').classList.contains('hidden'), btn: document.getElementById('golfMenuBtn').classList.contains('hidden') }));
  const want = kind === 'quick' ? !q.saved && !q.resumeShown : q.saved && q.resumeShown;
  ok(`${tag}: Quit to title (second tap when strokes were played) leaves nothing behind`, armed && !q.paused && q.hudHidden && q.titleShown && q.menuHidden && !q.sim && !q.enc && !q.pturn && !q.holed && !q.cart && !q.quick && q.btn && want, q);
  // and the game starts again cleanly from the title
  await page.evaluate(() => document.getElementById('startBtn').click()); await wait(page, () => G.state === 'aim', null, 60000);
  ok(`${tag}: a new round starts fine afterwards`, await page.evaluate(() => G.strokes === 0 && G.hole === 0 && !G.paused));
  ok(`${tag}: no page errors`, !errors.length, errors); await ctx.close();
}

async function cancelTests(browser) {
  // desktop: Esc and right-click
  let o = await open(browser, 'd1280', 'chaos'); let { ctx, page, errors } = o;
  await startFull(page); await page.evaluate(() => { const r = __golf.renderer; r.render = () => {}; });
  await page.evaluate(() => swingPress()); const a = await page.evaluate(() => G.meter.phase);
  await page.keyboard.press('Escape'); const b = await page.evaluate(() => ({ ph: G.meter.phase, paused: !!G.paused, st: G.state }));
  ok('cancel: Esc in the power phase cancels the swing (and does not open the menu)', a === 1 && b.ph === 0 && !b.paused && b.st === 'aim', { a, b });
  await page.evaluate(() => swingPress()); await page.mouse.click(640, 300, { button: 'right' }); await page.waitForTimeout(250);
  const c = await page.evaluate(() => ({ ph: G.meter.phase, st: G.state, strokes: G.strokes }));
  ok('cancel: right-click cancels the swing and does not lock the power', c.ph === 0 && c.st === 'aim' && c.strokes === 0, c);
  await page.mouse.click(640, 300, { button: 'right' }); await page.waitForTimeout(200);
  ok('cancel: a right-click when no swing is running does not start one', await page.evaluate(() => G.meter.phase === 0));
  await page.keyboard.press('Escape'); await wait(page, () => G.paused, null, 20000); await page.keyboard.press('Escape'); await wait(page, () => !G.paused, null, 20000);
  ok('cancel: Esc opens the menu when no swing is running, and Esc closes it', true);
  // "Too late!": the third tap is missed
  await page.evaluate(() => { G.meter.phase = 2; G.meter.power = .5; G.meter.v = -.2; }); await wait(page, () => G.state === 'flight', null, 30000);
  const m = await page.evaluate(() => document.getElementById('msg').textContent);
  ok('too late: a missed third tap still fires, and says "Too late!"', /Too late/.test(m), m);
  ok('cancel (desktop): no page errors', !errors.length, errors); await ctx.close();
  // touch: CANCEL replaces CLUB while the needle is in the power phase
  o = await open(browser, 'p390', 'chaos'); ({ ctx, page, errors } = o);
  await startFull(page); await page.evaluate(() => { const r = __golf.renderer; r.render = () => {}; }); await page.waitForTimeout(400);
  const club0 = await page.evaluate(() => G.club); const lbl0 = await page.evaluate(() => document.getElementById('tClub').textContent);
  await tap(page, 'tSwing'); await page.waitForTimeout(300); const lbl1 = await page.evaluate(() => ({ t: document.getElementById('tClub').textContent, ph: G.meter.phase }));
  const rc = (await rects(page, ['tClub'])).tClub;
  await tap(page, 'tClub'); await page.waitForTimeout(250);
  const after = await page.evaluate(() => ({ ph: G.meter.phase, club: G.club, t: document.getElementById('tClub').textContent }));
  ok('cancel (touch): CLUB turns into a 44 px+ CANCEL button in the power phase and a tap cancels without changing club', lbl0 === 'CLUB' && lbl1.t === 'CANCEL' && lbl1.ph === 1 && rc.w >= 44 && rc.h >= 44 && after.ph === 0 && after.club === club0 && after.t === 'CLUB', { lbl0, lbl1, rc, after });
  await tap(page, 'tSwing'); await tap(page, 'tSwing'); await page.waitForTimeout(250); const p2 = await page.evaluate(() => ({ ph: G.meter.phase, t: document.getElementById('tClub').textContent }));
  ok('cancel (touch): once the power is locked the button is CLUB again', p2.ph === 2 && p2.t === 'CLUB', p2);
  ok('cancel (touch): no page errors', !errors.length, errors); await ctx.close();
}

async function bagTest(browser) { // item 4: on touch the club bag reaches any club, forwards and back
  const { ctx, page, errors } = await open(browser, 'p390', 'chaos'); await startFull(page); await page.evaluate(() => { __golf.renderer.render = () => {}; }); await page.waitForTimeout(500);
  const picks = []; for (const want of [6, 2]) {
    if (await page.evaluate(() => document.getElementById('bagPanel').style.display === 'none')) await tap(page, 'bagBtn'); await page.waitForTimeout(300);
    const r = await page.evaluate(i => { const b = document.querySelector(`#bagPanel [data-i="${i}"]`); if (!b) return null; const c = b.getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2, w: c.width, h: c.height }; }, want);
    if (r) await page.touchscreen.tap(r.x, r.y); await page.waitForTimeout(250); picks.push({ want, got: await page.evaluate(() => G.club), h: r && r.h });
  }
  ok('club (touch): the bag picks any club, forward (to 6) and back (to 2)', picks.every(p => p.got === p.want && p.h >= 30), picks);
  ok('club (touch): no page errors', !errors.length, errors); await ctx.close();
}

async function flightHint(browser) {
  const { ctx, page, errors } = await open(browser, 'p390', 'chaos', "localStorage.removeItem('ccg-fly-hints')"); await page.evaluate(() => { __golf.renderer.render = () => {}; });
  await page.evaluate(() => startDrive()); await wait(page, () => G.state === 'drive');
  const seq = [];
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => { flightReset(); flightStart(); }); await page.waitForTimeout(150);
    const on0 = await page.evaluate(() => document.getElementById('flyHint').classList.contains('on'));
    let on5 = null, on9 = null; if (i === 0) { await page.evaluate(() => { window.__heightAt = heightAt; heightAt = () => -5000; }); /* hold the flight up: a real flight touches down after about 5.7 s, which folds the wings and hides the hint, and that raced this check. The hint's own 8 s timer is what is measured */ await page.waitForTimeout(5500); on5 = await page.evaluate(() => document.getElementById('flyHint').classList.contains('on')); await page.waitForTimeout(3300); on9 = await page.evaluate(() => document.getElementById('flyHint').classList.contains('on')); await page.evaluate(() => { heightAt = window.__heightAt; }); }
    seq.push({ on0, on5, on9 });
  }
  ok('flight hint: about 8 s on the first flight (still up at 5.5 s, gone by 9 s), shown again on flights 2 and 3, not on the 4th', seq[0].on0 && seq[0].on5 && !seq[0].on9 && seq[1].on0 && seq[2].on0 && !seq[3].on0, seq);
  ok('flight hint: climb is still forward (stick up / W)', await page.evaluate(() => /Stick forward = climb/.test(document.getElementById('flyHint').innerHTML) || /climb/.test(document.getElementById('flyHint').textContent)));
  ok('flight hint: no page errors', !errors.length, errors); await ctx.close();
}

(async () => {
  const only = process.argv[2]; const browser = await chromium.launch({ args: ARGS });
  try {
    if (!only || only === 'layout') for (const mode of ['chaos', 'family']) for (const vp of Object.keys(VPS)) await layout(browser, vp, mode);
    if (!only || only === 'menu') { for (const [kind, mode, vp] of [['full', 'chaos', 'd1280'], ['full', 'family', 'p390'], ['quick', 'chaos', 'p390'], ['paul', 'chaos', 'd1280']]) await menuTests(browser, vp, mode, kind); }
    if (!only || only === 'cancel') await cancelTests(browser);
    if (!only || only === 'bag') await bagTest(browser);
    if (!only || only === 'flight') await flightHint(browser);
  } finally { await browser.close(); }
  const bad = results.filter(r => !r.pass); console.log(`\n${results.length - bad.length}/${results.length} passed`); process.exit(bad.length ? 1 : 0);
})();
