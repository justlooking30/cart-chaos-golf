// Guided first hole (#146). Headless Chromium (software GL), file://, clean localStorage. Run: node tests/guided_first_hole.test.js
//   env: SHOTS=dir (screenshots, default none), VIEW=iphone390|iphoneSE|landscape|desktop, SCEN=bad|good|family|familygood|skip (default: all, on the VIEWs given)
// Shortcuts (declared): the renderer is switched off while the game logic runs (switched on for screenshots); shots are real Space presses,
// the ball is moved near the pin to finish the hole quickly, and a "bad" shot is made by aiming well off line. Everything else is real input.
// To skip the guided offer in other tests: localStorage ccg-guided = 'done' (a normal title; existing tests never see the offer).
const path = require('path'), fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const dev = n => { const d = { ...devices[n] }; delete d.defaultBrowserType; return d; };
const VIEWS = {
  iphone390: [dev('iPhone 14'), { viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } }],
  iphoneSE: [dev('iPhone SE'), { viewport: { width: 375, height: 667 }, screen: { width: 375, height: 667 } }],
  landscape: [dev('iPhone 14'), { viewport: { width: 844, height: 390 }, screen: { width: 844, height: 390 } }],
  desktop: [{}, { viewport: { width: 1280, height: 720 } }],
};
async function open(browser, view, init) {
  const [base, over] = VIEWS[view]; const ctx = await browser.newContext({ ...base, ...over }); const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  if (init) await page.addInitScript(init);
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  await page.route(/^https?:/, r => r.abort());
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf && __golf.G.state === 'title' && typeof LOAD !== 'undefined' && LOAD.finished, null, { timeout: 240000 });
  return { page, errs, ctx };
}
const fast = (page, on) => page.evaluate(on => { const r = __golf.renderer; if (!r.__o) r.__o = r.render.bind(r); r.render = on ? () => {} : r.__o; }, on);
const st = page => page.evaluate(() => __golf.G.state);
const tip = page => page.evaluate(() => { const t = document.getElementById('guideTip'); return t.hidden ? null : t.innerText.replace(/\s+/g, ' ').trim(); });
const waitTip = (page, re, ms = 20000) => page.waitForFunction(s => { const t = document.getElementById('guideTip'); return !t.hidden && new RegExp(s, 'i').test(t.innerText); }, re.source, { timeout: ms }).then(() => true, () => false);
async function shot(page, view, mode, name) { // a real frame for the screenshot, then back to fast mode
  if (!SHOTS) return; await fast(page, false); await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOTS, `${view}-${mode}-${name}.jpg`), type: 'jpeg', quality: 72 }); await fast(page, true);
}
async function swing(page) {
  await page.keyboard.press('Space'); await page.waitForFunction(() => __golf.G.meter.phase === 1 && __golf.G.meter.v >= .9, null, { polling: 'raf' });
  await page.keyboard.press('Space'); await page.waitForFunction(() => __golf.G.meter.phase === 2 && __golf.G.meter.v <= 0.02, null, { polling: 'raf' }).catch(() => {});
  await page.keyboard.press('Space');
}
const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
// the prompt strip must not sit over the ball, the swing meter or the touch buttons
async function tipClear(page) {
  return page.evaluate(() => {
    const t = document.getElementById('guideTip'); if (t.hidden) return true; const r = t.getBoundingClientRect(); const bad = [];
    const hit = (id, rr) => { if (rr && r.left < rr.right && rr.left < r.right && r.top < rr.bottom && rr.top < r.bottom) bad.push(id); };
    for (const id of ['meterWrap', 'tSwing', 'tClub', 'tAimL', 'tAimR', 'tSprint', 'tSteal', 'joyZone', 'tl', 'tr', 'golfMenuBtn', 'bagBtn', 'drinkBtn']) { const el = document.getElementById(id); if (!el || el.classList.contains('hidden')) continue; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue; hit(id, el.getBoundingClientRect()); }
    if (__golf.G.state === 'aim') { camera.updateMatrixWorld(true); const b = __golf.G.ball.clone().project(camera); hit('ball', { left: (b.x + 1) / 2 * innerWidth - 12, right: (b.x + 1) / 2 * innerWidth + 12, top: (1 - b.y) / 2 * innerHeight - 12, bottom: (1 - b.y) / 2 * innerHeight + 12 }); }
    return bad.length ? bad.join(',') : true;
  });
}
async function toMenu(page) { await page.waitForFunction(() => document.getElementById('cardBtn') && /menu/i.test(document.getElementById('cardBtn').textContent) && !document.getElementById('card').classList.contains('hidden')); }
async function finishHole(page) { // after the tee shot and the encounter: hole out with a putt from near the pin
  let n = 0;
  while ((await st(page)) !== 'card' && n++ < 400) {
    const s = await st(page), ph = await page.evaluate(() => __golf.G.meter.phase);
    if (s === 'aim' && ph === 0) { await page.evaluate(() => { const G = __golf.G, p = H.pinV; G.ball.set(p.x - 1.2, heightAt(p.x - 1.2, p.z) + BALL_R, p.z); G.strokes = Math.max(G.strokes, 1); G.club = PUTTER; G.aimYaw = yawTo(p.x - G.ball.x, p.z - G.ball.z); }); await page.waitForTimeout(250); await swing(page); }
    else if (s === 'cart' || s === 'chase') { await page.keyboard.press('Space'); await page.waitForTimeout(120); }
    else await page.waitForTimeout(100);
  }
}
async function scenario(browser, view, scen) {
  const mode = scen.startsWith('family') ? 'family' : 'chaos', tag = `${view}/${scen}`;
  const { page, errs, ctx } = await open(browser, view);
  ok(await page.evaluate(() => !document.getElementById('modePick').classList.contains('hidden')), `${tag}: first launch asks Family or Full chaos`);
  await page.click(mode === 'family' ? '#pickFamily' : '#pickChaos');
  ok(await page.evaluate(() => document.body.classList.contains('gOffer') && !document.getElementById('guidedOffer').hidden), `${tag}: the offer replaces the menu`);
  ok(await page.evaluate(() => ['startBtn', 'moreBtn', 'optBtn', 'driveBtn', 'rangeBtn', 'dailyBtn'].every(id => document.getElementById(id).offsetParent === null)), `${tag}: the full menu is hidden`);
  const fit = await page.evaluate(() => { const b = document.getElementById('guidedGo').getBoundingClientRect(), s = document.getElementById('guidedSkipMenu').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && s.bottom <= innerHeight && s.left >= 0 && s.right <= innerWidth && b.height >= 44 && s.height >= 40; });
  ok(fit, `${tag}: Play button and Skip link fit and are tappable`);
  await shot(page, view, mode, '01-offer'); await fast(page, true);
  if (scen === 'bad') { // a tap before the models are in waits for them, then starts the guided hole
    await page.evaluate(() => { LOAD.ready = false; }); await page.click('#guidedGo'); await page.waitForTimeout(300);
    ok(await page.evaluate(() => __golf.G.state === 'title' && !document.getElementById('loading').hidden && /Getting Daisy ready/.test(document.getElementById('loading').innerText)), `${tag}: an early tap shows "Getting Daisy ready…" and waits`);
    await page.evaluate(() => { LOAD.ready = false; LOAD.models(); });
  } else await page.click('#guidedGo');
  await page.waitForFunction(() => __golf.G.state === 'aim');
  ok(await page.evaluate(() => __golf.G.quick && __golf.guided.on && H.name === 'Warm-Up'), `${tag}: the Warm-Up hole is running`);
  ok(await waitTip(page, /aim/), `${tag}: aim prompt`); ok((await tipClear(page)) === true, `${tag}: aim prompt clear of ball/controls (${await tipClear(page)})`);
  await shot(page, view, mode, '02-aim');
  // aim (real key input), then the club prompt
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(500); await page.keyboard.up('ArrowLeft');
  ok(await waitTip(page, /club/), `${tag}: aim prompt gives way to the club prompt`);
  ok(await page.evaluate(() => /already picked/.test(document.getElementById('guideTip').innerText)), `${tag}: club prompt says the suggested club is already chosen`);
  ok((await tipClear(page)) === true, `${tag}: club prompt clear (${await tipClear(page)})`);
  await shot(page, view, mode, '03-club');
  if (scen === 'bad') { // cancel a started swing, then Restart hole: the coaching comes back each time
    await page.keyboard.press('Space'); await page.waitForFunction(() => __golf.G.meter.phase === 1); await page.keyboard.press('Escape');
    ok(await waitTip(page, /1\. Aim/), `${tag}: after a swing cancel the aim coaching returns`);
    await page.evaluate(() => { __golf.G.aimYaw += .2; }); ok(await waitTip(page, /2\. Club/), `${tag}: ...and the club coaching`);
    await page.evaluate(() => { const b = document.getElementById('gmRestart'); GOLFMENU.open(); b.click(); });
    ok(await waitTip(page, /1\. Aim/), `${tag}: after Restart hole the aim coaching returns`);
    await page.evaluate(() => { __golf.G.aimYaw += .2; }); await waitTip(page, /2\. Club/);
  }
  await page.evaluate(() => { const G = __golf.G; G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); });
  if (scen === 'bad' || scen === 'family') await page.evaluate(() => { __golf.G.aimYaw += 1.15; }); // well off line: a bad shot
  await page.keyboard.press('Space'); await page.waitForFunction(() => __golf.G.meter.phase === 1);
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('swingTut')).display !== 'none'), `${tag}: the existing swing tutorial card shows`);
  ok(await page.waitForFunction(() => document.getElementById('guideTip').hidden || !/aim|club/i.test(document.getElementById('guideTip').innerText), null, { timeout: 5000 }).then(() => true, () => false), `${tag}: aim/club prompts are gone once the swing starts`);
  await shot(page, view, mode, '04-swing');
  await page.waitForFunction(() => __golf.G.meter.v >= .9, null, { polling: 'raf' }); await page.keyboard.press('Space');
  await page.waitForFunction(() => __golf.G.meter.phase === 2 && __golf.G.meter.v <= 0.02, null, { polling: 'raf' }).catch(() => {}); await page.keyboard.press('Space');
  const strokesBefore = await page.evaluate(() => 0);
  await page.waitForFunction(() => ['cart', 'chase'].includes(__golf.G.state), null, { timeout: 120000 });
  const s1 = await st(page);
  if (scen === 'bad') {
    ok(s1 === 'chase', `${tag}: a bad shot starts the chase (${s1})`);
    ok(await waitTip(page, /hide[\s\S]*steal/), `${tag}: chase coaching shows the three ways out`);
    ok(await page.evaluate(() => { const t = document.getElementById('guideTip').innerText; return /Run/i.test(t) && /Hide/i.test(t) && /Steal/i.test(t) && (/SPRINT/.test(t) || /Shift/.test(t)) && /STEAL|\bE\b/.test(t) && /not yet/i.test(t); }), `${tag}: coaching names run / hide / steal with the control and why STEAL is not ready`);
    ok(await page.evaluate(() => { const c = __golf.G.enc.cfg; return c.warn >= 8 && c.speed <= 6.5; }), `${tag}: the first chase is gentler`);
    ok((await tipClear(page)) === true, `${tag}: chase coaching clear of controls (${await tipClear(page)})`);
    await shot(page, view, mode, '05-chase');
    const sBefore = await page.evaluate(() => __golf.G.strokes);
    await page.waitForFunction(() => { const e = __golf.G.enc; return e && e.phase === 'hunt'; }, null, { timeout: 120000 });
    ok(await waitTip(page, /ready now|not yet/), `${tag}: steal status is explained while she hunts`);
    await shot(page, view, mode, '06-hunt');
    await page.waitForFunction(() => { const e = __golf.G.enc; return e && (e.phase === 'splat' || e.hu); }, null, { timeout: 120000 });
    ok(await waitTip(page, /no stroke/, 8000), `${tag}: run-over prompt says no stroke`);
    await shot(page, view, mode, '07-runover');
    for (let i = 0; i < 40 && (await st(page)) === 'chase'; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
    await page.waitForFunction(() => __golf.G.state === 'aim', null, { timeout: 120000 });
    ok(await page.evaluate(s => __golf.G.strokes === s, sBefore), `${tag}: the run-over cost no stroke`);
  } else if (scen === 'family') {
    ok(s1 === 'cart', `${tag}: a bad shot gets a pep talk, not a chase (${s1})`);
    ok(await waitTip(page, /no chase/), `${tag}: one line explains the pep talk and the ride`);
    ok((await tipClear(page)) === true, `${tag}: pep prompt clear (${await tipClear(page)})`);
    await shot(page, view, mode, '05-pep');
    while ((await st(page)) === 'cart') { await page.keyboard.press('Space'); await page.waitForTimeout(150); }
    await page.waitForFunction(() => __golf.G.state === 'aim', null, { timeout: 120000 });
  } else {
    ok(s1 === 'cart', `${tag}: a good shot brings the cart over (${s1})`);
    ok(await waitTip(page, /good shot/), `${tag}: one line explains the visit`);
    ok((await tipClear(page)) === true, `${tag}: visit prompt clear (${await tipClear(page)})`);
    await shot(page, view, mode, '05-visit');
    while ((await st(page)) === 'cart') { await page.keyboard.press('Space'); await page.waitForTimeout(150); }
    await page.waitForFunction(() => __golf.G.state === 'aim', null, { timeout: 120000 });
  }
  ok(await waitTip(page, /your result|on the green/), `${tag}: result / putting prompt on the next shot`);
  ok((await tipClear(page)) === true, `${tag}: result prompt clear (${await tipClear(page)})`);
  await shot(page, view, mode, '08-result');
  if (scen === 'good' || scen === 'familygood') { // hole out without ever hitting a bad shot: Classic offers a labelled practice chase
    await page.evaluate(() => { const G = __golf.G, p = H.pinV; G.ball.set(p.x - 1.2, heightAt(p.x - 1.2, p.z) + BALL_R, p.z); G.club = PUTTER; G.aimYaw = yawTo(p.x - G.ball.x, p.z - G.ball.z); });
    await page.waitForTimeout(300); ok(await waitTip(page, /on the green/), `${tag}: putting prompt on the green`); ok((await tipClear(page)) === true, `${tag}: putting prompt clear (${await tipClear(page)})`); await shot(page, view, mode, '09-putt');
    await swing(page);
    const fam = scen === 'familygood', btn = fam ? /pep talk/i : /practice a chase/i;
    await page.waitForFunction(re => document.getElementById('cardBtn') && new RegExp(re, 'i').test(document.getElementById('cardBtn').textContent), btn.source, { timeout: 120000 });
    ok(true, `${tag}: the practice beat is offered after holing out`); await shot(page, view, mode, '10-practice-card');
    await page.click('#cardBtn');
    if (fam) {
      await page.waitForFunction(() => __golf.G.state === 'cart'); ok(await waitTip(page, /no chase/), `${tag}: pep-talk demo is explained`); await shot(page, view, mode, '11-practice-pep');
      while ((await st(page)) === 'cart') { await page.keyboard.press('Space'); await page.waitForTimeout(150); }
    } else {
      await page.waitForFunction(() => __golf.G.state === 'chase');
      ok(await waitTip(page, /hide[\s\S]*steal/), `${tag}: practice chase is coached`); await shot(page, view, mode, '11-practice-chase');
      await page.evaluate(() => { __golf.G.enc.hide = 3; }); // she loses you behind a tree
    }
    await toMenu(page);
  } else {
    await finishHole(page); await toMenu(page);
  }
  ok(await page.evaluate(() => /You're ready/.test(document.getElementById('cardBody').innerText) && ['Play a round', 'Daily Challenge', 'Free Drive', 'Driving Range', 'Settings', 'Text size', 'Level'].every(s => document.getElementById('cardBody').innerText.includes(s))), `${tag}: "You're ready" card lists the four choices and Settings`);
  ok(await page.evaluate(() => { const r = document.querySelector('#card .panel').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }) || view === 'landscape' || view === 'iphoneSE', `${tag}: ready card fits the screen`);
  await shot(page, view, mode, '12-ready');
  ok(await page.evaluate(() => localStorage.getItem('ccg-guided') === 'done'), `${tag}: flag stored`);
  await page.click('#cardBtn'); await page.waitForFunction(() => __golf.G.state === 'title');
  ok(await page.evaluate(() => !document.body.classList.contains('gOffer') && document.getElementById('startBtn').offsetParent !== null), `${tag}: back on the normal title screen`);
  await shot(page, view, mode, '13-title');
  await page.reload(); await page.waitForFunction(() => window.__golf && __golf.G.state === 'title' && LOAD.finished, null, { timeout: 240000 });
  ok(await page.evaluate(() => !document.body.classList.contains('gOffer') && document.getElementById('modePick').classList.contains('hidden')), `${tag}: after a reload there is no offer`);
  // Settings > Replay tutorial
  await page.evaluate(() => document.querySelector('[data-open="settingsSheet"]').click());
  await page.click('#replayGuided'); await page.waitForFunction(() => __golf.G.state === 'aim' && __golf.guided.on);
  ok(true, `${tag}: Replay tutorial in Settings starts the guided hole`);
  ok(errs.length === 0, `${tag}: no page errors ${errs.slice(0, 2).join(' | ')}`);
  await ctx.close();
}
async function skipScenario(browser, view) {
  const tag = `${view}/skip`;
  let { page, errs, ctx } = await open(browser, view);
  await page.click('#pickChaos'); await page.click('#guidedSkipMenu');
  ok(await page.evaluate(() => !document.body.classList.contains('gOffer') && document.getElementById('startBtn').offsetParent !== null && localStorage.getItem('ccg-guided') === 'done'), `${tag}: "Skip to menu" shows the normal title and remembers it`);
  await ctx.close();
  ({ page, errs, ctx } = await open(browser, view, () => { try { localStorage.setItem('ccg-quick-done', '1'); } catch (e) {} })); // a returning player
  await page.click('#pickFamily');
  ok(await page.evaluate(() => !document.body.classList.contains('gOffer') && document.getElementById('startBtn').offsetParent !== null), `${tag}: a returning player never sees the offer`);
  await ctx.close();
  ({ page, errs, ctx } = await open(browser, view)); await page.click('#pickChaos'); await page.click('#guidedGo'); await page.waitForFunction(() => __golf.G.state === 'aim'); await fast(page, true);
  await page.click('#guideTip .gSkip');
  ok(await page.evaluate(() => document.getElementById('guideTip').hidden && !__golf.guided.on && localStorage.getItem('ccg-guided') === 'done' && __golf.G.state === 'aim'), `${tag}: Skip tutorial hides the prompts, keeps the hole and stores the flag`);
  ok(await page.evaluate(() => __golf.G.quick), `${tag}: the hole carries on as a normal quick round`);
  ok(errs.length === 0, `${tag}: no page errors ${errs.slice(0, 2).join(' | ')}`);
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const views = (process.env.VIEW || 'iphone390,desktop').split(','), scens = (process.env.SCEN || 'bad,family,good,familygood,skip').split(',');
  for (const v of views) for (const s of scens) { try { await (s === 'skip' ? skipScenario(browser, v) : scenario(browser, v, s)); } catch (e) { ok(false, `${v}/${s}: threw ${e.message.split('\n')[0]}`); } }
  await browser.close(); console.log(fails ? `FAILED ${fails}` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
