/* After-swing feedback line, Easy aids (aim-snap, one-tap swing) and colour-blind-safe cues (js/swingaid.js). Headless Chromium over file://.
   Run: node tests/swing_feedback.js   (needs Playwright; three.js is vendored)
   Checks: the feedback line (words, club, carry vs intended, miss type on Medium+, Family wording with no fault words, off switch, gone after ~2 s, no always-visible element);
   aim-snap and one-tap swing (on / off, the defaults on Easy / Medium / Pro in Classic and Family, nothing changes from Medium up); the meter's pattern + word cues; the colour-blind palette. */
const { chromium } = require('playwright'); const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..') + '/index.html';
const results = []; const ok = (n, p, i) => { results.push(p); console.log((p ? 'PASS ' : 'FAIL ') + n + (p ? '' : ' ' + JSON.stringify(i))); };
const wait = (page, fn, arg, ms = 240000) => page.waitForFunction(fn, arg, { timeout: ms });
async function open(browser, mode, diff, extra) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }); const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e)));
  await page.addInitScript(([m, d, x]) => { try { localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-diff', d); for (const k in x) localStorage.setItem(k, x[k]); } catch (e) {} }, [mode, diff, extra || {}]);
  await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf);
  return { ctx, page, errors };
}
const start = async page => { await page.evaluate(() => document.getElementById('startBtn').click()); await wait(page, () => G.state === 'aim'); };
const fbText = page => page.evaluate(() => { const e = document.querySelector('#msg .shotFb'); return e ? e.textContent : null; });
const shoot = async (page, p, a) => { await page.evaluate(([p, a]) => __golf.hit(p, a), [p, a]); await wait(page, () => G.state !== 'flight', null, 120000); await page.waitForTimeout(150); };
const FAULT = /\b(too|miss|pull|push|fat|thin|shank|bad|wrong|fail|late!?\b(?! ,))/i;

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });

  // ---- the pure wording ----
  { const { ctx, page, errors } = await open(browser, 'chaos', 'normal'); await page.waitForTimeout(500);
    const W = await page.evaluate(() => { const b = { acc: 0, err: 0, power: .9, club: '7 Iron', putt: false, diff: 'normal', fam: false, intended: 150, carry: 148 };
      return { spot: saFeedback(b), early: saFeedback({ ...b, acc: .08, err: .3 }), late: saFeedback({ ...b, acc: -.2, err: -.8 }), hard: saFeedback({ ...b, carry: 190 }), soft: saFeedback({ ...b, carry: 100 }),
        easy: saFeedback({ ...b, diff: 'easy', acc: .1, err: .3 }), famE: saFeedback({ ...b, fam: true, acc: .1, err: .3 }), famL: saFeedback({ ...b, fam: true, acc: -.2, err: -1 }), famH: saFeedback({ ...b, fam: true, carry: 190 }), famS: saFeedback({ ...b, fam: true }), putt: saFeedback({ ...b, putt: true, club: 'Putter', intended: 12, carry: 11 }) }; });
    ok('Medium: Spot on shows club and carry vs intended', /^Spot on · 7 Iron · carry 148 of 150 yds$/.test(W.spot), W.spot);
    ok('Medium: early shot says A bit early and names the miss (pull)', /^A bit early · 7 Iron · pull · /.test(W.early), W.early);
    ok('Medium: a badly late swing says Too late and names the contact (fat)', /^Too late · .* · fat · /.test(W.late), W.late);
    ok('Medium: Too hard / Too soft from carry vs intended', /^Too hard/.test(W.hard) && /^Too soft/.test(W.soft), [W.hard, W.soft]);
    ok('Easy: timing and club shown but no miss type', /^A bit early · 7 Iron · carry/.test(W.easy) && !/pull|push|fat|thin/.test(W.easy), W.easy);
    ok('Family: encouraging wording ("A bit early, nice try!")', /^A bit early, nice try! · 7 Iron/.test(W.famE) && /^Spot on, lovely!/.test(W.famS), [W.famE, W.famS]);
    ok('Family: no fault words even on a wild swing or a strong one', ![W.famE, W.famL, W.famH].some(t => /\bToo\b|pull|push|fat|thin|miss|shank/i.test(t)), [W.famL, W.famH]);
    ok('Putts say roll', /roll 11 of 12 yds/.test(W.putt), W.putt);
    ok('no JS errors (wording)', errors.length === 0, errors); await ctx.close(); }

  // ---- a real shot: line appears, then goes; the off switch ----
  for (const [mode, diff] of [['chaos', 'normal'], ['family', 'easy']]) {
    const { ctx, page, errors } = await open(browser, mode, diff); await start(page);
    ok(`${mode}/${diff}: no feedback element is on screen before a shot`, await page.evaluate(() => !document.querySelector('.shotFb') && !document.getElementById('shotFb')), null);
    await page.evaluate(() => { G.club = 0; }); await shoot(page, .8, mode === 'family' ? .2 : -.2); // a shot that is off in timing
    const t = await fbText(page);
    ok(`${mode}/${diff}: line shows after the shot (${t})`, !!t && /carry \d+ of \d+ yds/.test(t) && /Driver/.test(t), t);
    if (mode === 'family') ok('Family: line is encouraging with no fault words', /nice try/.test(t) && !/\bToo\b|pull|push|fat|thin|miss|shank/i.test(t), t);
    else ok('Medium: line names the miss', /(pull|push|fat|thin)/.test(t), t);
    await page.waitForTimeout(2300); ok(`${mode}/${diff}: line is gone after about 2 s`, (await fbText(page)) === null, await fbText(page));
    await ctx.close();
    // off switch (a fresh page: the switch is flipped in Settings before the shot)
    const o = await open(browser, mode, diff); await start(o.page);
    await o.page.evaluate(() => { document.getElementById('settingsSheet').classList.remove('hidden'); document.getElementById('fbBtn').click(); document.getElementById('settingsSheet').classList.add('hidden'); });
    ok(`${mode}/${diff}: Settings switch is off and stored`, await o.page.evaluate(() => !SA.fb && localStorage.getItem('ccg-fb') === 'off' && document.getElementById('fbBtn').textContent === 'Off' && document.getElementById('fbBtn').getAttribute('aria-checked') === 'false'), null);
    await shoot(o.page, .8, .2); ok(`${mode}/${diff}: no line while the switch is off`, (await fbText(o.page)) === null, await fbText(o.page));
    errors.push(...o.errors); await o.ctx.close();
    ok(`${mode}/${diff}: no JS errors`, errors.length === 0, errors);
  }

  // ---- defaults per level ----
  for (const mode of ['chaos', 'family']) { const { ctx, page, errors } = await open(browser, mode, 'easy'); await page.waitForTimeout(500);
    const D = await page.evaluate(() => { const o = {}; for (const d of ['easy', 'normal', 'pro']) { setDiff(d); o[d] = { snap: snapOn(), one: oneTapOn(), avail: saAvail(), dis: document.getElementById('snapBtn').disabled }; } SA.snap = true; SA.one = true; saSync(); o.forced = ['normal', 'pro'].map(d => { setDiff(d); return [snapOn(), oneTapOn()]; }); return o; });
    if (mode === 'chaos') ok('Classic: Easy aim-snap on, one-tap off by default', D.easy.snap && !D.easy.one, D.easy); else ok('Family: aim-snap and one-tap both on by default', D.easy.snap && D.easy.one && D.normal.snap && D.normal.one, D);
    if (mode === 'chaos') ok('Classic: Medium and Pro have both aids off (and their switches disabled)', !D.normal.snap && !D.normal.one && !D.pro.snap && !D.pro.one && D.normal.dis, D);
    if (mode === 'chaos') ok('Classic: forcing the settings on does not change Medium/Pro', D.forced.every(([s, o]) => !s && !o), D.forced);
    ok(`${mode}: no JS errors (defaults)`, errors.length === 0, errors); await ctx.close(); }

  // ---- aim-snap ----
  { const { ctx, page, errors } = await open(browser, 'chaos', 'easy'); await start(page);
    const r = await page.evaluate(() => { const o = {}; G.strokes = 0; G.aimYaw = 0; enterAim(); o.on = Math.abs(G.aimYaw - smartAim()) < 1e-6 && Math.abs(G.aimYaw) > 1e-3;
      const keep = H.aim; SA.snap = false; G.aimYaw = 0; enterAim(); o.off = G.aimYaw === 0; SA.snap = null; G.aimYaw = 1; enterAim(); const y1 = G.aimYaw; G.aimYaw = y1 + .3; o.adjust = Math.abs(G.aimYaw - (y1 + .3)) < 1e-9; // still adjustable after the snap
      setDiff('normal'); G.aimYaw = 0; enterAim(); o.normal = G.aimYaw === 0; return o; });
    ok('Easy: each new shot starts aimed at the flag', r.on, r); ok('Easy: aim-snap switched off leaves the tee aim alone', r.off, r); ok('Easy: the player can still adjust the aim', r.adjust, r); ok('Medium: tee aim untouched', r.normal, r);
    ok('no JS errors (aim-snap)', errors.length === 0, errors); await ctx.close(); }

  // ---- one-tap swing ----
  for (const [mode, diff, expect] of [['chaos', 'easy', 'three'], ['family', 'easy', 'one'], ['chaos', 'normal', 'three']]) {
    const { ctx, page, errors } = await open(browser, mode, diff); await start(page);
    const press = async n => { for (let i = 0; i < n; i++) { await page.evaluate(() => __golf.swingPress()); await page.waitForTimeout(250); } };
    await press(2); const st = await page.evaluate(() => ({ s: G.state, ph: G.meter.phase }));
    ok(`${mode}/${diff}: default after two presses is ${expect === 'one' ? 'a shot' : 'still in the meter'}`, expect === 'one' ? st.s === 'flight' : (st.s === 'aim' && st.ph === 2), st);
    await wait(page, () => G.state !== 'flight', null, 120000).catch(() => {}); await page.waitForTimeout(100); await ctx.close();
  }
  { const { ctx, page } = await open(browser, 'chaos', 'easy', { 'ccg-onetap': 'on' }); await start(page);
    await page.evaluate(() => __golf.swingPress()); await page.waitForTimeout(300); await page.evaluate(() => __golf.swingPress()); await page.waitForTimeout(100);
    ok('Easy: one-tap switched on - second press hits with automatic (perfect) accuracy', await page.evaluate(() => G.state === 'flight' && G.sim.err === 0), await page.evaluate(() => G.state));
    await ctx.close(); }
  { const { ctx, page } = await open(browser, 'family', 'easy', { 'ccg-onetap': 'off' }); await start(page);
    await page.evaluate(() => __golf.swingPress()); await page.waitForTimeout(300); await page.evaluate(() => __golf.swingPress()); await page.waitForTimeout(100);
    ok('Family: one-tap switched off keeps the three-press meter', await page.evaluate(() => G.state === 'aim' && G.meter.phase === 2), null); await ctx.close(); }

  // ---- meter patterns, colour-blind palette ----
  { const { ctx, page, errors } = await open(browser, 'chaos', 'easy'); await start(page); await page.waitForTimeout(600);
    const M = await page.evaluate(() => { const cs = (id, ps) => getComputedStyle(document.getElementById(id), ps || null);
      return { med: cs('meter', '::before'), hard: cs('meter', '::after'), tick: cs('meterZone', '::before'), late: cs('meterHook', '::after'), zone: cs('meterZone'), hook: cs('meterHook') }; ; });
    const g = await page.evaluate(() => { const f = (id, p) => { const c = getComputedStyle(document.getElementById(id), p || null); return { content: c.content, bg: c.backgroundImage }; };
      return { med: f('meter', '::before'), hard: f('meter', '::after'), tick: f('meterZone', '::before'), late: f('meterHook', '::after'), zone: f('meterZone'), hook: f('meterHook'), help: document.getElementById('meterHelp').textContent }; });
    ok('meter: medium-power band has a dot pattern and a MED label', /radial-gradient/.test(g.med.bg) && /MED/.test(g.med.content), g.med);
    ok('meter: hard-power band has diagonal stripes and a HARD label', /repeating-linear-gradient/.test(g.hard.bg) && /HARD/.test(g.hard.content), g.hard);
    ok('meter: accuracy zone is ruled and ticked, late zone hatched and labelled', /repeating-linear-gradient/.test(g.zone.bg) && /✓/.test(g.tick.content) && /repeating-linear-gradient/.test(g.hook.bg) && /LATE/.test(g.late.content), g);
    await page.evaluate(() => __golf.swingPress()); await page.waitForTimeout(200); await page.evaluate(() => __golf.swingPress()); await page.waitForTimeout(150);
    ok('meter: help text names the zone with a tick, not just a colour', /WHITE ✓ zone/.test(await page.evaluate(() => document.getElementById('meterHelp').textContent)), null);
    // colour-blind palette
    const c = await page.evaluate(() => { const off = cbpTracerRGB(.5, 1); document.getElementById('cbpBtn').click(); const on = cbpTracerRGB(.5, 1), on0 = cbpTracerRGB(0, 1), on1 = cbpTracerRGB(1, 1);
      return { off, on, tail: on0, head: on1, body: document.body.classList.contains('cbp'), p: document.getElementById('pMark').textContent, ls: localStorage.getItem('ccg-cbp'), col: getComputedStyle(document.getElementById('ballMark')).color, btn: document.getElementById('cbpBtn').textContent }; });
    ok('colour-blind palette: off keeps the tracer ramp, on gives blue-to-yellow', c.off === null && c.tail[2] > c.tail[0] && c.head[0] > c.head[2] && c.body, c);
    ok('colour-blind palette: Paul gets a different marker shape, the ball marker turns yellow, the choice is stored', /◆/.test(c.p) && c.col === 'rgb(240, 228, 66)' && c.ls === 'on' && c.btn === 'On', c);
    ok('no JS errors (meter / palette)', errors.length === 0, errors); await ctx.close(); }

  // ---- touch layouts: the swing meter sits above the SWING button, fully on screen ----
  for (const [name, w, h] of [['phone-portrait 390x844', 390, 844], ['small-phone 375x667', 375, 667], ['phone-landscape 844x390', 844, 390], ['tablet-portrait 768x1024', 768, 1024], ['tablet-landscape 1024x768', 1024, 768]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }); const page = await ctx.newPage(); page.setDefaultTimeout(240000);
    const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e)));
    await page.addInitScript(() => { try { localStorage.setItem('ccg-mode', 'chaos'); localStorage.setItem('ccg-diff', 'easy'); } catch (e) {} });
    await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf); await start(page); await page.waitForTimeout(800);
    const R = await page.evaluate(() => { const r = id => { const b = document.getElementById(id).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }; return { meter: r('meter'), wrap: r('meterWrap'), swing: r('tSwing'), club: r('tClub'), aimL: r('tAimL'), aimR: r('tAimR'), vw: innerWidth, vh: innerHeight }; });
    const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    ok(`${name}: meter bottom edge is above the SWING button's top edge (${Math.round(R.wrap.b)} <= ${Math.round(R.swing.t)})`, R.wrap.b <= R.swing.t && R.meter.b <= R.swing.t, R);
    ok(`${name}: the meter overlaps no button`, !['swing', 'club', 'aimL', 'aimR'].some(k => hit(R.wrap, R[k])), R);
    ok(`${name}: the meter is fully on screen`, R.wrap.l >= 0 && R.wrap.r <= R.vw && R.wrap.t >= 0 && R.wrap.b <= R.vh, R);
    ok(`${name}: the meter sits over the SWING button horizontally`, R.meter.l <= R.swing.l + 1 && R.meter.r >= R.swing.r - 1, R);
    ok(`${name}: no JS errors`, errors.length === 0, errors); await ctx.close();
  }

  await browser.close();
  const bad = results.filter(x => !x).length; console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
