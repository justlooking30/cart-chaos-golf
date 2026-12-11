// #178: the guided first hole shows only the current tutorial step plus Skip; the hole banner fades in about 2 s; nothing overlaps the aim line, ball or controls.
// Run: node tests/first_swing_overlap.test.js   env: SHOTS=dir (after-shots), VIEWS=p375,p390,l844,d1280, SIZES=normal,large,xl
// Shortcut (declared): the renderer is switched off while the logic runs (on for screenshots). Input is the real tap on "Play your first hole".
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const VIEWS = { p375: [375, 667, 1], p390: [390, 844, 1], l844: [844, 390, 1], d1280: [1280, 720, 0] };
const sizes = (process.env.SIZES || 'normal,large,xl').split(','), views = (process.env.VIEWS || 'p375,p390,l844,d1280').split(',');
async function run(browser, v, size) {
  const [w, h, touch] = VIEWS[v], tag = `${v}/${size}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: SHOTS ? 2 : 1 }); const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  await page.addInitScript(s => { try { if (!sessionStorage.__i) { sessionStorage.__i = 1; localStorage.clear(); } localStorage.setItem('ccg-textsize', s); } catch (e) {} }, size);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf && __golf.G.state === 'title' && typeof LOAD !== 'undefined' && LOAD.finished, null, { timeout: 240000 });
  await page.click('#pickChaos'); await page.click('#guidedGo'); await page.waitForFunction(() => __golf.G.state === 'aim');
  const snap = () => page.evaluate(() => {
    const vis = id => { const e = document.getElementById(id); if (!e) return null; const cs = getComputedStyle(e); if (e.hidden || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .05) return null; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
    const body = document.querySelector('#guideTip .gBody'), bs = body && !body.hidden && body.textContent.trim() ? body.getBoundingClientRect() : null;
    const skip = document.querySelector('#guideTip .gSkip').getBoundingClientRect();
    camera.updateMatrixWorld(true); const G = __golf.G, P = v => { const q = v.clone().project(camera); return { x: (q.x + 1) / 2 * innerWidth, y: (1 - q.y) / 2 * innerHeight }; };
    const ball = P(G.ball), far = P(G.ball.clone().add(fwdOf(G.aimYaw).multiplyScalar(60))), pin = P(H.pinV);
    const pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push({ x: ball.x + (far.x - ball.x) * u, y: ball.y + (far.y - ball.y) * u }); }
    const hud = ['tl', 'tr', 'golfMenuBtn', 'bagBtn', 'drinkBtn', 'guideTip', 'swingTut', 'meterHelp', 'tSwing', 'tClub', 'tAimL', 'tAimR'].map(id => ({ id, r: vis(id) })).filter(o => o.r && o.r.t < innerHeight * .45); const sw = vis('tSwing'), mt = vis('meter');
    const ctl = ['tSwing', 'tClub', 'tAimL', 'tAimR', 'drinkBtn', 'bagBtn', 'golfMenuBtn', 'tl', 'tr'].map(id => ({ id, r: vis(id) })).filter(o => o.r);
    return { msg: vis('msg') && /^Hole/.test(document.getElementById('msg').textContent) ? vis('msg') : null, tut: vis('swingTut'), help: vis('meterHelp'), meter: vis('meter'), body: bs && { l: bs.left, t: bs.top, r: bs.right, b: bs.bottom }, skip: { l: skip.left, t: skip.top, r: skip.right, b: skip.bottom }, ball, pin, pts, ctl, hud, sw, mt, W: innerWidth, Hh: innerHeight };
  });
  const hit = (a, b) => a && b && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
  const onPts = (r, pts) => r && pts.some(p => p.x > r.l && p.x < r.r && p.y > r.t && p.y < r.b);
  const t0 = Date.now(); const early = await snap();
  ok(!early.body, `${tag}: while the hole banner is up the tutorial shows no step text (only Skip)`);
  const secs = await page.evaluate(() => __golf.G.msgT); ok(secs > 0 && secs <= 2.05, `${tag}: the hole banner is set to fade in about 2 s (${secs.toFixed(2)} s left at the first look)`);
  await page.evaluate(() => { const r = __golf.renderer; r.__o = r.render.bind(r); r.render = () => {}; });
  await page.waitForFunction(() => { const m = document.getElementById('msg'); return !/^Hole/.test(m.textContent) || +getComputedStyle(m).opacity < .05; }, null, { timeout: 60000, polling: 100 });
  ok(true, `${tag}: the hole banner has faded`);
  await page.waitForFunction(() => { const b = document.querySelector('#guideTip .gBody'); return !b.hidden && /aim/i.test(b.textContent); }, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  const s = await snap();
  ok(!!s.body, `${tag}: after the banner the "1. Aim" step shows`);
  ok(!s.tut && !s.help, `${tag}: meter hint line and "Your first swing" card are hidden while a step shows (${!!s.tut}/${!!s.help})`);
  ok(!s.msg, `${tag}: no hole banner on top of the step`);
  const tips = [['step', s.body], ['skip', s.skip]];
  for (const [n, r] of tips) {
    ok(!onPts(r, s.pts), `${tag}: ${n} text is clear of the aim line`);
    ok(!(r && s.ball.x > r.l - 14 && s.ball.x < r.r + 14 && s.ball.y > r.t - 14 && s.ball.y < r.b + 14), `${tag}: ${n} text is clear of the ball`);
    const bad = s.ctl.filter(c => hit({ l: r.l, t: r.t, r: r.r, b: r.b }, c.r)).map(c => c.id); ok(!bad.length, `${tag}: ${n} text is clear of controls and HUD (${bad.join(',')})`);
    ok(r.l >= 0 && r.r <= s.W && r.t >= 0 && r.b <= s.Hh, `${tag}: ${n} text is on screen`);
  }
  ok(s.mt && (v === 'd1280' || v.startsWith('l') ? true : s.sw && s.mt.t >= s.sw.b) && s.mt.b <= s.Hh, `${tag}: the swing meter is on screen${v === 'd1280' || v.startsWith('l') ? '' : ' and below the SWING button'}`);
  ok(s.mt && s.mt.b - s.mt.t >= 24, `${tag}: the meter bar is at least 24 px tall (${s.mt && Math.round(s.mt.b - s.mt.t)})`);
  if (v.startsWith('p')) ok(s.mt.t > s.Hh * .6, `${tag}: the meter is at the bottom of the portrait screen`);
  { const m = 14, cover = s.hud.filter(o => s.pin.x > o.r.l - m && s.pin.x < o.r.r + m && s.pin.y > o.r.t - m && s.pin.y < o.r.b + m).map(o => o.id); ok(!cover.length, `${tag}: nothing in the top 45% covers the pin area while aiming (${cover.join(',')})`); }
  ok(!hit(s.body, s.skip), `${tag}: step and Skip do not overlap`);
  if (SHOTS) { await page.evaluate(() => { __golf.renderer.render = __golf.renderer.__o; }); await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, `after-${v}-${size}.png`) }); await page.evaluate(() => { __golf.renderer.render = () => {}; }); }
  { // an online / Paul-match style HUD (class onlPlay, an extra match line in the hole card, a hole banner): no HUD box may overlap another, leave the screen, or cover the pin
    await page.evaluate(() => { document.body.classList.add('onlPlay'); const tl = document.getElementById('tl'), d = document.createElement('div'); d.className = 'sub'; d.id = '__onlTest'; d.textContent = 'Match: You 1 UP vs Kim'; tl.appendChild(d); showMsg('Hole 2: Test Hole', 'Par 3 · 140 yds', 5); });
    await page.waitForTimeout(500);
    const o = await page.evaluate(() => { const ids = ['tl', 'tr', 'golfMenuBtn', 'msg', 'meterWrap', 'tAimL', 'tAimR', 'tClub', 'tSwing', 'drinkBtn', 'bagBtn'], out = [], R = {};
      for (const id of ids) { const e = document.getElementById(id); if (!e) continue; const cs = getComputedStyle(e); if (e.hidden || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .05) continue; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; if (id === 'meterWrap') { const m = document.getElementById('meter').getBoundingClientRect(); R.meter = m; } R[id] = r; }
      delete R.meterWrap; const k = Object.keys(R);
      for (let i = 0; i < k.length; i++) { const a = R[k[i]]; if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) out.push(k[i] + ' off screen'); for (let j = i + 1; j < k.length; j++) { const b = R[k[j]]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(k[i] + ' overlaps ' + k[j]); } } return out; });
    ok(!o.length, `${tag}: online-style HUD (match line, banner): no overlaps (${o.join('; ')})`);
    await page.evaluate(() => { document.body.classList.remove('onlPlay'); document.getElementById('__onlTest').remove(); const m = document.getElementById('msg'); m.innerHTML = ''; m.style.opacity = 0; __golf.G.msgT = 0; });
  }
  // the swing starts: the meter's own step card takes over
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __golf.G.meter.phase === 1, null, { timeout: 20000 }).catch(() => {});
  await page.waitForFunction(() => !document.body.classList.contains('gStep'), null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(200);
  const s2 = await snap(); ok(!!s2.tut && !s2.body, `${tag}: once the needle runs, only the meter's "Your first swing" step shows`);
  ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 2).join('|')}`);
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const v of views) for (const z of sizes) { try { await run(browser, v, z); } catch (e) { ok(false, `${v}/${z}: threw ${e.message.split('\n')[0]}`); } }
  await browser.close(); console.log(fails ? `FAILED ${fails}` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
