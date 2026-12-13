/* Title round choices and Settings sections (#177). Run: node tests/title_choices.test.js   (GAME_ROOT optional; software GL; SHOTS=dir for screenshots)
   1. fresh first-time flow: mode pick, then "Play your first hole" only; after Skip to menu the big button is still the simple Quick round
   2. the big button follows the last choice ("Play: Full 9 · Parkland · vs Paul"), Quick round stays one tap away, the choices are visible chips (nothing to unfold)
   3. the picked course is really used: backdrop, Full 9, Front 3 and Quick all start on it; it is remembered across a reload; Back to title gives it back after a Time Trial borrowed it
   4. Settings is grouped (Sound / Look / Game / Accessibility), keeps every control, hints scale with Text size, a "more below" fade shows while rows are below, and nothing overlaps or clips
      at 375x667, 390x844, 844x390 and 1280x720 at Normal, Large and XL. */
const { chromium, devices } = require('playwright'); const path = require('path'), fs = require('fs');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const VPS = [['375x667', 375, 667, true], ['390x844', 390, 844, true], ['844x390', 844, 390, true], ['1280x720', 1280, 720, false]];
async function open(browser, [w, h, touch], init) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(); page.setDefaultTimeout(240000); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf && __golf.G.state === 'title', null, { timeout: 240000 });
  return { page, errs, ctx };
}
const seed = (o) => `try { const o = ${JSON.stringify(o)}; if (!sessionStorage.getItem('seeded')) { for (const k in o) localStorage.setItem(k, o[k]); sessionStorage.setItem('seeded', '1'); } } catch (e) {}`;
const base = { 'ccg-mode': 'chaos', 'ccg-guided': 'done', 'ccg-quick-done': '1' };
const txt = (page, id) => page.evaluate(id => document.getElementById(id).firstChild.textContent.trim(), id);
const vis = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.offsetParent !== null; }, sel);
const startState = (page, to = 'aim') => page.waitForFunction(s => __golf.G.state === s, to, { timeout: 240000 });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

  // ---- 1. a fresh first-time player keeps the simple start ----
  let s = await open(browser, [390, 844, true]); let page = s.page;
  ok(await vis(page, '#pickChaos') && await vis(page, '#pickFamily'), 'first launch: the mode pick comes first');
  await page.click('#pickChaos'); await page.waitForTimeout(400);
  ok(await vis(page, '#guidedGo') && /Play your first hole/.test(await page.innerText('#guidedGo')), 'then one button: "Play your first hole"');
  ok(!(await vis(page, '#startBtn')) && !(await vis(page, '#tChips')) && !(await vis(page, '#quickBtn')), 'the round choices and the other modes are not shown yet');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'after-first-run-390x844.png') });
  await page.click('#guidedGo'); await startState(page);
  ok(await page.evaluate(() => __golf.G.quick === true), 'Play your first hole starts the quick warm-up hole');
  ok(await page.evaluate(() => localStorage.getItem('ccg-course') === null && localStorage.getItem('ccg-len') === null), 'a first-time player has saved no course or length choice');
  ok(!s.errs.length, 'no JS errors (first-time flow)'); await s.ctx.close();
  s = await open(browser, [390, 844, true], seed({ 'ccg-mode': 'chaos', 'ccg-guided': 'pending' })); page = s.page;
  await page.click('#guidedSkipMenu'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.querySelector('#title .tmain').dataset.primary === 'quick') && /Quick round/.test(await page.innerText('#quickBtn')), 'Skip to menu: with no choice yet the big button is still "Quick round"');
  ok(await vis(page, '#tChips .courseBtn') && await vis(page, '#tChips .partnerBtn') && await vis(page, '#tChips .lenBtn'), 'Round, Course and Partner are visible without opening anything');
  await s.ctx.close();

  // ---- 2. the big button follows the last choice ----
  for (const [name, w, h, touch] of VPS) {
    s = await open(browser, [w, h, touch], seed(base)); page = s.page; await page.waitForTimeout(500);
    const prim = () => page.evaluate(() => { const q = document.getElementById('quickBtn').getBoundingClientRect(), p = document.getElementById('startBtn').getBoundingClientRect(); return { mode: document.querySelector('#title .tmain').dataset.primary, qh: q.height, ph: p.height, qw: q.width, pw: p.width, panel: document.querySelector('#title .tmain').getBoundingClientRect().toJSON(), vh: innerHeight, vw: innerWidth }; });
    await page.click('.lenBtn[data-len=full9]'); await page.click('.courseBtn[data-course=parkland]'); await page.click('.partnerBtn[data-partner=paul]');
    ok(await txt(page, 'startBtn') === 'Play: Full 9 · Parkland · vs Paul', `${name}: the main button says "${await txt(page, 'startBtn')}" after picking Full 9, Parkland, Vs Paul`);
    let p = await prim(); ok(p.mode === 'play' && p.ph > p.qh && p.pw >= p.qw - 2, `${name}: it is the big button (${Math.round(p.ph)} px) and Quick round is the smaller one under it (${Math.round(p.qh)} px)`);
    ok(p.panel.top >= -1 && p.panel.bottom <= p.vh + 1 && p.panel.left >= 0 && p.panel.right <= p.vw, `${name}: the whole title panel fits the screen (${Math.round(p.panel.top)}..${Math.round(p.panel.bottom)} of ${p.vh})`);
    await page.click('.lenBtn[data-len=front3]'); await page.click('.partnerBtn[data-partner=solo]'); await page.click('.courseBtn[data-course=coast]');
    ok(await txt(page, 'startBtn') === 'Play: Front 3 · Cliffside', `${name}: it follows Front 3, Cliffside, Solo`);
    await page.click('.lenBtn[data-len=quick]'); p = await prim();
    ok(p.mode === 'quick' && !(await vis(page, '#startBtn')), `${name}: choosing Quick leaves the one big Quick round button`);
    if (SHOTS && name !== '390x844') { await page.click('.lenBtn[data-len=full9]'); await page.click('.courseBtn[data-course=parkland]'); await page.click('.partnerBtn[data-partner=paul]'); await page.waitForTimeout(1200); await page.screenshot({ path: path.join(SHOTS, `after-title-${name}.png`) }); }
    ok(!s.errs.length, `${name}: no JS errors (title)`); await s.ctx.close();
  }

  // ---- 3. the chosen course is really used ----
  s = await open(browser, [1280, 720, false], seed(base)); page = s.page;
  const holeName = () => page.evaluate(() => H.name);
  await page.click('.courseBtn[data-course=parkland]');
  ok(await page.evaluate(() => !!H.shore && __golf.G.course === 'parkland'), 'picking Parkland changes the title backdrop to the Parkland hole at once');
  const parkName = await holeName(); await page.click('.courseBtn[data-course=coast]');
  ok(await page.evaluate(() => H.coastal && !H.shore), 'picking Cliffside puts the clifftop hole behind the menu'); await page.click('.courseBtn[data-course=parkland]');
  ok((await holeName()) === parkName, 'and back to Parkland again');
  await page.click('.lenBtn[data-len=full9]'); await page.click('#startBtn'); await startState(page);
  ok(await page.evaluate(() => __golf.G.course === 'parkland' && curHoles().length === 9 && H.name === HOLES[0].name && !!H.shore && __golf.G.len === 'full9'), 'Full 9 on Parkland starts hole 1 of Parkland with nine holes in the round');
  await page.evaluate(() => backToTitle()); await page.waitForTimeout(300);
  await page.click('.lenBtn[data-len=quick]'); await page.click('#quickBtn'); await startState(page);
  ok(await page.evaluate(() => __golf.G.quick && __golf.G.course === 'parkland' && !!H.shore && H.name === QUICK_HOLES.parkland.name), 'Quick round on Parkland plays the Parkland quick hole');
  await page.evaluate(() => backToTitle()); await page.waitForTimeout(300);
  await page.click('.lenBtn[data-len=front3]'); await page.click('.courseBtn[data-course=coast]'); await page.click('#startBtn'); await startState(page);
  ok(await page.evaluate(() => __golf.G.course === 'coast' && curHoles().length === 3 && H.name === COAST_HOLES[0].name && H.coastal && !H.shore), 'Front 3 on Cliffside starts Cliffside hole 1');
  await page.evaluate(() => backToTitle()); await page.waitForTimeout(300);
  await page.click('.courseBtn[data-course=parkland]'); await page.click('.lenBtn[data-len=quick]'); await page.click('#quickBtn'); await startState(page);
  await page.evaluate(() => backToTitle()); await page.waitForTimeout(300);
  ok(await page.evaluate(() => __golf.G.course === 'parkland' && document.querySelector('.courseBtn.on').dataset.course === 'parkland' && !!H.shore), 'after a round and Back to title the picked course (and its backdrop) is still the one on the chips');
  // Time Trial / Daily borrow the course: Back to title gives the pick back
  await page.evaluate(() => { G.course = 'coast'; document.querySelectorAll('.courseBtn').forEach(o => o.classList.toggle('on', o.dataset.course === 'coast')); backToTitle(); });
  ok(await page.evaluate(() => __golf.G.course === 'parkland' && document.querySelector('.courseBtn.on').dataset.course === 'parkland'), 'a course borrowed by another mode is restored to the pick on Back to title');
  const saved = await page.evaluate(() => [localStorage.getItem('ccg-course'), localStorage.getItem('ccg-len'), localStorage.getItem('ccg-partner')]);
  ok(saved[0] === 'parkland', 'the picked course is saved (ccg-course)'); await s.ctx.close();
  s = await open(browser, [1280, 720, false], seed({ ...base, 'ccg-course': 'parkland', 'ccg-len': 'full9', 'ccg-partner': 'paul' })); page = s.page;
  ok(await page.evaluate(() => __golf.G.course === 'parkland' && __golf.G.len === 'full9' && __golf.G.vsPaul === true && !!H.shore), 'a new visit starts on the saved course, length and partner, with that course behind the menu');
  ok(await txt(page, 'startBtn') === 'Play: Full 9 · Parkland · vs Paul', 'and the big button already reads "Play: Full 9 · Parkland · vs Paul"');
  await page.click('#startBtn'); await startState(page);
  ok(await page.evaluate(() => __golf.G.vsPaul && curHoles().length === 9 && !!H.shore && H.name === HOLES[0].name), 'one tap starts that round: Parkland, nine holes, Paul as partner');
  ok(!s.errs.length, 'no JS errors (course checks)'); await s.ctx.close();

  // ---- 3b. the title panel fits short screens at every text size, or scrolls with every control reachable (#177) ----
  for (const [name, w, h, touch] of [['375x667', 375, 667, true], ['844x390', 844, 390, true]]) for (const ts of ['normal', 'large', 'xl']) for (const picked of [false, true]) {
    s = await open(browser, [w, h, touch], seed({ ...base, 'ccg-textsize': ts, ...(picked ? { 'ccg-len': 'full9', 'ccg-course': 'parkland', 'ccg-partner': 'paul' } : {}) })); page = s.page; await page.waitForTimeout(500);
    const tag = `${name} ${ts}${picked ? ' with a saved choice' : ''}`;
    const r = await page.evaluate(async () => {
      const m = document.querySelector('#title .tmain'), over = m.scrollHeight - m.clientHeight, ctl = [...m.querySelectorAll('button:not([hidden]), summary')].filter(e => e.offsetParent !== null);
      const inView = e => { const b = e.getBoundingClientRect(), p = m.getBoundingClientRect(); return b.top >= p.top - 1 && b.bottom <= p.bottom + 1 && b.left >= -1 && b.right <= innerWidth + 1; };
      const rect = m.getBoundingClientRect(), head = m.querySelector('h1').getBoundingClientRect();
      m.scrollTop = 0; await new Promise(r => setTimeout(r, 50)); const topOk = inView(ctl[0]) && head.top >= -1;
      m.scrollTop = m.scrollHeight; await new Promise(r => setTimeout(r, 50)); const botOk = inView(ctl[ctl.length - 1]);
      return { over, onScreen: rect.top >= -1 && rect.bottom <= innerHeight + 1 && rect.left >= 0 && rect.right <= innerWidth, topOk, botOk, n: ctl.length, scrolls: getComputedStyle(m).overflowY === 'auto' };
    });
    ok(r.onScreen, `${tag}: the title panel stays on screen`);
    ok(r.scrolls && r.topOk && r.botOk, `${tag}: the heading and first button show at the top and the last icon button at the end (${r.n} controls reachable${r.over > 0 ? ', the panel scrolls ' + r.over + ' px' : ', nothing to scroll'})`);
    ok(r.over <= 0, `${tag}: it fits without scrolling`);
    ok(!s.errs.length, `${tag}: no JS errors`); await s.ctx.close();
  }

  if (process.env.NO_SETTINGS) { await browser.close(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0); } // (quick re-run of sections 1-3)
  // ---- 4. Settings: sections, hints scale, scroll cue, no overlap or clipping ----
  const tsScale = { normal: 1, large: 1.15, xl: 1.3 };
  for (const [name, w, h, touch] of VPS) for (const ts of ['normal', 'large', 'xl']) {
    s = await open(browser, [w, h, touch], seed({ ...base, 'ccg-textsize': ts })); page = s.page; const tag = `${name} ${ts}`;
    await page.click('[data-open=settingsSheet]'); await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const sh = document.getElementById('settingsSheet'), pan = sh.querySelector('.panel'), body = sh.querySelector('.sheetBody'), pr = pan.getBoundingClientRect(), br = body.getBoundingClientRect();
      const secs = [...body.querySelectorAll('.setSec > h3')].map(e => e.textContent.trim());
      const ctl = [...body.querySelectorAll('button, select')].filter(e => e.getClientRects().length), rects = ctl.map(e => ({ id: e.id || e.className, r: e.getBoundingClientRect() }));
      let overlap = 0; for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i].r, b = rects[j].r; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap++; }
      const sideClip = [...body.querySelectorAll('*')].filter(e => e.getClientRects().length && !e.closest('[hidden]')).filter(e => { const x = e.getBoundingClientRect(); return x.width && (x.right > br.right + 1 || x.left < br.left - 1); }).length;
      const hint = body.querySelector('.setDesc'), done = sh.querySelector('.sheetClose').getBoundingClientRect();
      const ids = ['muteBtn', 'voiceTest', 'tracerBtn', 'caddyBtn', 'alcBtn', 'crashBtn', 'replayGuided', 'quietBtn', 'parentHold'], inSec = ids.every(i => document.getElementById(i) && document.getElementById(i).closest('.setSec'));
      const groups = { Sound: ['muteBtn', 'quietBtn', '.volBtn', '.vbtn'], Look: ['.qBtn', 'tracerBtn'], Game: ['.modeBtn', 'caddyBtn', '.paxBtn', 'alcBtn', 'crashBtn', 'replayGuided'], Accessibility: ['.tsBtn'] };
      const grouped = Object.entries(groups).every(([g, xs]) => { const sec = [...body.querySelectorAll('.setSec')].find(s => s.querySelector('h3').textContent.trim() === g); return sec && xs.every(x => sec.querySelector(x[0] === '.' ? x : '#' + x)); });
      return { secs, overlap, sideClip, hintPx: parseFloat(getComputedStyle(hint).fontSize), subPx: parseFloat(getComputedStyle(body.querySelector('p.sub')).fontSize), more: pan.classList.contains('moreBelow'), scrolls: body.scrollHeight > body.clientHeight + 4, doneOk: done.top >= 0 && done.bottom <= innerHeight, panelOk: pr.top >= 0 && pr.bottom <= innerHeight && pr.left >= 0 && pr.right <= innerWidth, inSec, grouped, hScroll: body.scrollWidth > body.clientWidth + 1, count: body.querySelectorAll('button').length, bodyHidden: ctl.length };
    });
    ok(r.secs.join('|') === 'Sound|Look|Game|Accessibility', `${tag}: Settings has the sections ${r.secs.join(', ')}`);
    ok(r.grouped && r.inSec, `${tag}: every setting is in its section (voice, volumes, quality, tracer, mode, caddy, passenger, adult toggles, tutorial, text size, quiet Daisy)`);
    ok(r.overlap === 0 && r.sideClip === 0 && !r.hScroll, `${tag}: no overlapping controls (${r.overlap}), nothing clipped at the sides (${r.sideClip}), no sideways scroll`);
    ok(Math.abs(r.hintPx - 13 * tsScale[ts]) < .6 && r.subPx >= 12.9 * tsScale[ts] - .5, `${tag}: grey hints are ${r.hintPx.toFixed(1)} px (scale with Text size: ${(13 * tsScale[ts]).toFixed(1)})`);
    ok(r.doneOk && r.panelOk, `${tag}: panel and Done are on screen`);
    ok(r.scrolls ? r.more : !r.more, `${tag}: the "more below" fade ${r.scrolls ? 'shows while rows are below' : 'is off because everything fits'}`);
    if (r.scrolls) {
      const t = await page.evaluate(async () => { const b = document.querySelector('#settingsSheet .sheetBody'), p = document.querySelector('#settingsSheet .panel'); const res = [];
        const step = () => new Promise(r => setTimeout(r, 80)); b.scrollTop = 0; b.dispatchEvent(new Event('scroll')); await step(); res.push(p.classList.contains('moreBelow'));
        b.scrollTop = b.scrollHeight; await step(); res.push(p.classList.contains('moreBelow'));
        const last = [...b.querySelectorAll('button')].filter(e => e.getClientRects().length).pop().getBoundingClientRect(), br = b.getBoundingClientRect(); res.push(last.bottom <= br.bottom + 1);
        const done = document.querySelector('#settingsSheet .sheetClose').getBoundingClientRect(); res.push(done.bottom <= innerHeight); return res; });
      ok(t[0] && !t[1] && t[2] && t[3], `${tag}: fade on at the top, off at the end, the last row is fully visible above Done`);
    }
    if (SHOTS && ts !== 'large') await page.screenshot({ path: path.join(SHOTS, `after-settings-${name}-${ts}.png`) });
    ok(!s.errs.length, `${tag}: no JS errors`); await s.ctx.close();
  }
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
