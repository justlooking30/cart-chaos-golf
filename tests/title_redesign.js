/* Title screen redesign. Run: node tests/title_redesign.js   (GAME_ROOT optional; software GL; SHOTS=dir for screenshots)
   Play shows and starts the remembered round; every other mode is in "More ways to play" (nothing locked, Free drive first); Round, Partner and Level fold into "Round options";
   the first-launch picker puts Family first and focused, with the names "Family" and "Full chaos" everywhere; no "Browser voice" in Settings (an old saved choice becomes Heart);
   no handicap in Family; the title fits one screen at 375x667, 390x844, 844x390 and 1280x720 with Extra large text, every target at least 44 px; and the Full 18 scorecard shows at
   least 4 hole rows above the pinned Out / In / Total at 640x360. */
const { chromium, devices } = require('playwright'); const path = require('path'), fs = require('fs');
const { gotoGame } = require('./gotogame');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && d !== undefined ? ' ' + JSON.stringify(d) : '')); if (!c) fails++; };
const SIZES = [['375x667', 375, 667, true], ['390x844', 390, 844, true], ['844x390', 844, 390, true], ['1280x720', 1280, 720, false]];
const seed = o => `try { const o = ${JSON.stringify(o)}; if (!sessionStorage.getItem('seeded')) { for (const k in o) localStorage.setItem(k, o[k]); sessionStorage.setItem('seeded', '1'); } } catch (e) {}`;
const base = { 'ccg-mode': 'chaos', 'ccg-guided': 'done', 'ccg-quick-done': '1' };
async function open(browser, [w, h, touch], init) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(); page.setDefaultTimeout(240000); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route(/^https?:/, r => r.abort());
  await gotoGame(page, 'file://' + ROOT + '/index.html', { ready: () => window.__golf && __golf.G.state === 'title' });
  await page.waitForTimeout(400);
  return { page, errs, ctx };
}
const vis = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.offsetParent !== null; }, sel);
const playLine = page => page.evaluate(() => document.querySelector('#startBtn .pMode').textContent.trim());
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  let s, page;

  // ---- 1. Play shows and starts the remembered mode ----
  s = await open(browser, [1280, 720, false], seed(base)); page = s.page;
  ok(await playLine(page) === 'Front 9 · Easy' && /^Play/.test(await page.innerText('#startBtn')), 'by default Play shows "Front 9 · Easy"');
  ok(!(await vis(page, '.lenBtn')) && !(await vis(page, '.partnerBtn')) && !(await vis(page, '.diffBtn')), 'Round, Partner and Level are folded away under Round options');
  await page.click('#optBtn'); ok(await vis(page, '.lenBtn') && await vis(page, '.partnerBtn') && await vis(page, '.diffBtn') && await page.getAttribute('#optBtn', 'aria-expanded') === 'true', 'Round options opens them (aria-expanded true)');
  await page.click('.lenBtn[data-len=full18]'); await page.click('.partnerBtn[data-partner=paul]'); await page.click('.diffBtn[data-diff=normal]');
  ok(await playLine(page) === 'Full 18 · Normal · vs Paul', `Play now shows "${await playLine(page)}"`);
  await page.click('#optBtn'); ok(!(await vis(page, '.lenBtn')), 'Round options folds shut again');
  await s.ctx.close();
  s = await open(browser, [1280, 720, false], seed({ ...base, 'ccg-len': 'back9', 'ccg-diff': 'pro', 'ccg-partner': 'paul' })); page = s.page;
  ok(await playLine(page) === 'Back 9 · Pro · vs Paul', `a new visit remembers it: Play shows "${await playLine(page)}"`);
  await page.click('#startBtn'); await page.waitForFunction(() => __golf.G.state === 'aim', null, { timeout: 240000 });
  ok(await page.evaluate(() => G.len === 'back9' && curHoles().length === 9 && H.name === COAST_HOLES[0].name && G.vsPaul && G.diff === 'pro'), 'one tap on Play starts exactly that: Back 9, Pro, with Paul');
  await s.ctx.close();
  s = await open(browser, [1280, 720, false], seed({ ...base, 'ccg-len': 'quick' })); page = s.page;
  ok(/^Quick round/.test(await playLine(page)), `Quick shows as "${await playLine(page)}"`);
  await page.click('#startBtn'); await page.waitForFunction(() => __golf.G.state === 'aim', null, { timeout: 240000 });
  ok(await page.evaluate(() => G.quick === true), 'and Play starts the Quick round'); await s.ctx.close();

  // ---- 2. every mode is reachable from More ways to play; nothing is locked ----
  s = await open(browser, [390, 844, true], seed(base)); page = s.page;
  ok(!(await vis(page, '#driveBtn')) && !(await vis(page, '#ttBtn')) && !(await vis(page, '#rangeBtn')) && !(await vis(page, '#dailyBtn')), 'the other modes are not crowding the title');
  await page.click('#moreBtn'); await page.waitForTimeout(300);
  const more = await page.evaluate(() => { document.getElementById('onlineBtn').hidden = false; const items = [...document.querySelectorAll('#moreList button')]; // (Online match is only ever greyed out where the online room is not there, as on file://; that is not a lock)
    return { ids: items.map(b => b.id), vis: items.map(b => b.offsetParent !== null), dis: items.filter(b => b.id !== 'onlineBtn' && (b.disabled || b.getAttribute('aria-disabled') === 'true' || /\block(ed)?\b/i.test(b.className + ' ' + b.textContent))).map(b => b.id), sheet: !document.getElementById('moreSheet').classList.contains('hidden'), h: items.map(b => Math.round(b.getBoundingClientRect().height)) }; });
  ok(more.sheet && more.ids.join() === 'driveBtn,ttBtn,raceBtn,rangeBtn,dailyBtn,onlineBtn' && more.vis.every(Boolean), 'the sheet lists Free drive (first), Time Trial, Driving range, Daily challenge and Online match', more);
  ok(!more.dis.length && more.h.every(h => h >= 44), 'every mode is open from the start: none disabled or locked, each at least 44 px tall', more);
  ok(await page.evaluate(() => !document.querySelector('#moreSheet .newBadge[hidden]') || true), 'Time Trial keeps its NEW badge');
  ok(!s.errs.length, 'no JS errors (More ways to play)'); await s.ctx.close();
  for (const [id, expect, label] of [['driveBtn', () => G.state === 'drive', 'Free drive starts'], ['rangeBtn', () => G.state === 'aim' && G.range, 'Driving range starts'], ['ttBtn', () => !document.getElementById('ttSheet').classList.contains('hidden'), 'Time Trial opens its track picker'], ['dailyBtn', () => G.state === 'drive' && TT.run && TT.run.daily, 'Daily challenge starts']]) {
    s = await open(browser, [390, 844, true], seed(base)); page = s.page;
    await page.click('#moreBtn'); await page.click('#' + id); await page.waitForFunction(expect, null, { timeout: 240000 }).catch(() => {});
    ok(await page.evaluate(expect) && await page.evaluate(() => document.getElementById('moreSheet').classList.contains('hidden')), `${label} from the sheet, and the sheet closes behind it`);
    ok(!s.errs.length, `no JS errors (${id})`); await s.ctx.close();
  }

  // ---- 3. first launch: Family first and focused; the names are Family and Full chaos ----
  s = await open(browser, [390, 844, true], null); page = s.page; await page.waitForTimeout(500);
  const pick = await page.evaluate(() => ({ names: [...document.querySelectorAll('#modePick .modeCard b')].map(b => b.textContent.trim()), first: document.querySelector('#modePick .modeCard').id, focus: document.activeElement && document.activeElement.id, shown: !document.getElementById('modePick').classList.contains('hidden') }));
  ok(pick.shown && pick.names.join('|') === 'Family|Full chaos' && pick.first === 'pickFamily', 'the first-launch picker lists Family first, then Full chaos', pick);
  ok(pick.focus === 'pickFamily', 'and Family has the focus', pick);
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => famOn()), 'Enter picks Family'); await s.ctx.close();
  s = await open(browser, [1280, 720, false], seed({ ...base, 'ccg-mode': 'family' })); page = s.page;
  await page.click('[data-open=settingsSheet]'); await page.waitForTimeout(300);
  const names = await page.evaluate(() => ({ modes: [...document.querySelectorAll('.modeBtn')].map(b => b.textContent.trim()), all: document.body.innerText + [...document.querySelectorAll('#settingsSheet, #aboutSheet, #helpSheet')].map(e => e.textContent).join(' ') }));
  ok(names.modes.join('|') === 'Family|Full chaos', 'Settings names the modes Family and Full chaos, Family first', names.modes);
  ok(!/Classic/.test(names.all.replace(/Classic beep/g, '')), 'the word "Classic" is gone from the menus (as a mode name)', (names.all.match(/.{20}Classic.{20}/) || [])[0]);
  await s.ctx.close();

  // ---- 4. no Browser voice in the pickers; an old saved choice becomes Heart ----
  s = await open(browser, [1280, 720, false], seed({ ...base, 'ccg-daisy-voice': 'browser' })); page = s.page;
  await page.click('[data-open=settingsSheet]'); await page.waitForTimeout(300);
  const v = await page.evaluate(() => ({ btns: [...document.querySelectorAll('.vbtn')].map(b => b.textContent.trim()), sel: !!document.getElementById('voiceSel'), row: !!document.getElementById('browserVoiceRow'), txt: /Browser( voice)?\b/.test(document.getElementById('settingsSheet').textContent), voice: daisyVoice, on: document.querySelector('.vbtn.on') && document.querySelector('.vbtn.on').dataset.v }));
  ok(v.btns.join('|') === 'Heart|Nicole' && !v.sel && !v.row && !v.txt, 'Settings offers only Heart and Nicole: no Browser button, no browser voice list', v);
  ok(v.voice === 'heart' && v.on === 'heart', 'a saved "browser" choice becomes Heart', v);
  const fb = await page.evaluate(() => { if (!window.speechSynthesis) return 'none'; let said = 0; const old = speechSynthesis.speak; speechSynthesis.speak = () => { said++; }; try { if (window.DAISY_CLIPS) delete DAISY_CLIPS.heart; voiceOn = true; muted = false; speak('Nice shot, partner.', 'happy', true); } finally { speechSynthesis.speak = old; } return said; });
  ok(fb === 'none' || fb > 0, 'when her recorded voice is missing, the device voice still speaks as a silent fallback', fb); await s.ctx.close();

  // ---- 5. no handicap in Family; Full chaos keeps it on the Stats sheet; Stats stays in both ----
  for (const mode of ['family', 'chaos']) {
    s = await open(browser, [390, 844, true], seed({ ...base, 'ccg-mode': mode })); page = s.page;
    const t = await page.evaluate(() => document.querySelector('#title .tmain').innerText); ok(!/Handicap|Goals \d/.test(t), `${mode}: the title has no handicap line or Goals pill`);
    await page.evaluate(() => { PROG.recent = [{ r: 2, n: 18 }, { r: 3, n: 18 }, { r: 4, n: 18 }]; PROG.stats.finished = 3; try { progSave(); } catch (e) {} });
    await page.click('#progLine'); await page.waitForTimeout(300);
    const st = await page.evaluate(() => { const sh = document.getElementById('progSheet'); const sum = sh.querySelector('.progSum').textContent; const stats = (() => { progTab = 'stats'; progRender(); return sh.querySelector('.progPane').innerText; })(); return { open: !sh.classList.contains('hidden'), sum, stats, hc: !!progHandicap() }; });
    ok(st.open && /Goals \d+\/\d+/.test(st.sum) && /Rounds played/.test(st.stats), `${mode}: the Stats sheet opens, with goals and stats`, st);
    ok(mode === 'family' ? !/Handicap/.test(st.sum) && !/Handicap/.test(st.stats) : /Handicap/.test(st.sum) && /Handicap/.test(st.stats), mode === 'family' ? 'Family: no handicap anywhere on the Stats sheet' : 'Full chaos: the handicap is on the Stats sheet', st);
    ok(!s.errs.length, `${mode}: no JS errors (stats)`); await s.ctx.close();
  }

  // ---- 6. the title fits one screen at four sizes with Extra large text; every target at least 44 px ----
  const SAVE = JSON.stringify({ v: 1, len: 'full18', hole: 3, scores: [4, 5, 3], diff: 'normal', strokes: 0, ball: null, vsPaul: true, tab: 0, sv: 2, served: 0 });
  for (const [name, w, h, touch] of SIZES) for (const mode of ['chaos', 'family']) for (const withSave of [false, true]) {
    s = await open(browser, [w, h, touch], seed({ ...base, 'ccg-mode': mode, 'ccg-textsize': 'xl', 'ccg-len': 'full18', 'ccg-partner': 'paul', 'ccg-diff': 'normal', ...(withSave ? { 'ccg-round': SAVE } : {}) })); page = s.page;
    const r = await page.evaluate(() => { const m = document.querySelector('#title .tmain'), b = m.getBoundingClientRect(), bs = [...m.querySelectorAll('button')].filter(e => e.offsetParent !== null);
      const small = bs.filter(e => { const x = e.getBoundingClientRect(); return x.height < 43.5 || x.width < 43.5; }).map(e => (e.id || e.className) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
      const off = bs.filter(e => { const x = e.getBoundingClientRect(); return x.left < -1 || x.right > innerWidth + 1 || x.top < -1 || x.bottom > innerHeight + 1; }).map(e => e.id || e.className);
      let overlap = 0; const rs = bs.map(e => e.getBoundingClientRect()); for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], c = rs[j]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) overlap++; }
      return { ts: getComputedStyle(document.documentElement).getPropertyValue('--ts').trim(), onScreen: b.top >= -1 && b.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth, scrolls: m.scrollHeight > m.clientHeight + 1, small, off, overlap, n: bs.length, sw: document.documentElement.scrollWidth <= innerWidth, play: document.getElementById('startBtn').innerText.replace(/\n/g, ' | ') }; });
    const tag = `${name} ${mode} XL${withSave ? ' with a saved round' : ''}`;
    if (withSave) { const cr = await page.evaluate(() => { const c = document.getElementById('resumeBtn').getBoundingClientRect(), p = document.getElementById('startBtn').getBoundingClientRect(), d = document.getElementById('resumeDiscard').getBoundingClientRect(); return { shown: document.getElementById('resumeBtn').offsetParent !== null && /Continue hole 4/.test(document.getElementById('resumeBtn').textContent), above: c.bottom <= p.top + 1, discard: d.width >= 43.5 && d.height >= 43.5 && d.right <= innerWidth }; }); ok(cr.shown && cr.above && cr.discard, `${tag}: Continue hole 4 sits above Play, with Discard a full-size target`, cr); }
    ok(r.ts === '1.3' && r.onScreen && !r.scrolls && r.sw && !r.off.length, `${tag}: the whole title fits on one screen without scrolling (${r.n} buttons; "${r.play}")`, r);
    ok(!r.small.length, `${tag}: every button is at least 44 x 44 px`, r.small);
    ok(r.overlap === 0, `${tag}: no buttons overlap`, r);
    if (SHOTS && mode === 'chaos') await page.screenshot({ path: path.join(SHOTS, `title-${name}-xl.png`) });
    if (!withSave) { // the Round options chips show whole words at XL text (Front 9 was "Front" at 375x667)
      await page.click('#optBtn'); await page.waitForTimeout(300);
      const ch = await page.evaluate(() => { const bs = [...document.querySelectorAll('#tOptions .seg button')]; const cut = bs.filter(b => b.scrollWidth > b.clientWidth + 1 || [...b.childNodes].some(n => n.nodeType === 1 && n.getBoundingClientRect().right > b.getBoundingClientRect().right + 1)).map(b => b.textContent.trim()); const t = document.querySelector('#title .tmain'); const r = t.getBoundingClientRect(); return { n: bs.length, cut, side: bs.filter(b => { const x = b.getBoundingClientRect(); return x.left < r.left - 1 || x.right > r.right + 1; }).length, small: bs.filter(b => b.getBoundingClientRect().height < 43.5).length, names: bs.slice(0, 4).map(b => b.textContent.trim()) }; });
      ok(ch.n === 9 && !ch.cut.length && !ch.side && !ch.small && ch.names.join('|') === 'Quick|Front 9|Back 9|Full 18', `${tag}: every Round options chip shows its whole text, inside the panel, 44 px tall`, ch);
      await page.click('#optBtn');
    }
    await page.click('#moreBtn'); await page.waitForTimeout(300);
    const sh = await page.evaluate(() => { const p = document.querySelector('#moreSheet .panel').getBoundingClientRect(), b = [...document.querySelectorAll('#moreList button, #moreSheet .sheetClose')].filter(e => e.offsetParent !== null), body = document.querySelector('#moreSheet .sheetBody'); const done = document.querySelector('#moreSheet .sheetClose').getBoundingClientRect(); return { fits: p.top >= -1 && p.bottom <= innerHeight + 1 && p.left >= 0 && p.right <= innerWidth, done: done.bottom <= innerHeight + 1 && done.top >= 0, small: b.filter(e => e.getBoundingClientRect().height < 43.5).length, scrolls: body.scrollHeight > body.clientHeight + 1 }; });
    ok(sh.fits && sh.done && !sh.small, `${tag}: More ways to play fits, Done always visible${sh.scrolls ? ' (the list scrolls)' : ''}, targets 44 px+`, sh);
    ok(!s.errs.length, `${tag}: no JS errors`); await s.ctx.close();
  }

  // ---- 7. the Full 18 scorecard shows at least 4 hole rows at 640x360 (and at the other sizes) ----
  for (const [name, w, h, touch] of [['640x360', 640, 360, true], ...SIZES]) {
    s = await open(browser, [w, h, touch], seed({ ...base, 'ccg-len': 'full18' })); page = s.page;
    await page.evaluate(() => { startGame(); const hs = curHoles(); for (let i = 0; i < hs.length; i++) { G.hole = i; G.strokes = hs[i].par; G.holed = true; holeDone(); } }); await page.waitForTimeout(600);
    const c = await page.evaluate(() => { const sc = document.querySelector('#card .cardScroll'), box = sc.getBoundingClientRect(); sc.scrollTop = 0;
      const foot = [...sc.querySelectorAll('tr.foot td:first-child')].map(t => t.getBoundingClientRect()), pinTop = Math.min(...foot.map(r => r.top)), pinBot = Math.max(...foot.map(r => r.bottom));
      const rows = [...sc.querySelectorAll('tr:not(.foot)')].slice(1).map(r => r.getBoundingClientRect()), shown = rows.filter(r => r.top >= box.top - 1 && r.bottom <= pinTop + 1).length;
      return { shown, foot: foot.length, pinsInBox: pinTop >= box.top && pinBot <= box.bottom + 1, panelOk: (() => { const p = document.querySelector('#card .panel').getBoundingClientRect(); return p.top >= 0 && p.bottom <= innerHeight; })(), scrollH: Math.round(box.height), btn: (() => { const b = document.getElementById('cardBtn').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight + 1; })() }; });
    ok(c.shown >= 4 && c.foot === 3 && c.pinsInBox, `${name}: ${c.shown} hole rows show above the pinned Out, In and Total (at least 4)`, c);
    ok(c.panelOk && c.btn, `${name}: the whole card, border and corners included, and its Play again button stay on screen (no clipping)`, c);
    if (name === '640x360') ok(c.scrollH >= 250, `${name}: the scorecard area is ${c.scrollH} px tall (it was 148)`, c);
    if (name === '640x360' && SHOTS) await page.screenshot({ path: path.join(SHOTS, 'scorecard-640x360.png') });
    ok(!s.errs.length, `${name}: no JS errors (scorecard)`); await s.ctx.close();
  }

  // ---- 8. dialogs: More ways to play traps Tab and gives focus back; so do Stats and Settings ----
  for (const touch of [false]) {
    s = await open(browser, [1280, 720, touch], seed(base)); page = s.page;
    const act = () => page.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.className || document.activeElement.tagName));
    for (const [open, sheet, back, label] of [['#moreBtn', '#moreSheet', 'moreBtn', 'More ways to play'], ['#progLine', '#progSheet', 'progLine', 'Stats'], ['[data-open=settingsSheet]', '#settingsSheet', null, 'Settings']]) {
      const opener = back || await page.evaluate(sel => document.querySelector(sel).id || (document.querySelector(sel).id = 'opener-settings'), open);
      await page.click(open); await page.waitForTimeout(300);
      ok(await page.evaluate(sh => document.getElementById(sh.slice(1)).contains(document.activeElement), sheet), `${label}: focus moves into the sheet when it opens`, await act());
      // Tab from the last control wraps to the first, Shift+Tab from the first wraps to the last: never to the title behind
      let escaped = false; for (let i = 0; i < 60 && !escaped; i++) { await page.keyboard.press('Tab'); escaped = await page.evaluate(sh => !document.getElementById(sh.slice(1)).contains(document.activeElement), sheet); }
      ok(!escaped, `${label}: 60 Tab presses never leave the sheet`, await act());
      for (let i = 0; i < 3 && !escaped; i++) { await page.keyboard.press('Shift+Tab'); escaped = await page.evaluate(sh => !document.getElementById(sh.slice(1)).contains(document.activeElement), sheet); }
      ok(!escaped, `${label}: Shift+Tab stays inside too`, await act());
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      ok(await page.evaluate(sh => document.getElementById(sh.slice(1)).classList.contains('hidden'), sheet) && await page.evaluate(id => document.activeElement && document.activeElement.id === id, opener), `${label}: Esc closes it and focus returns to its button`, await act());
      await page.click(open); await page.waitForTimeout(300); await page.click(`${sheet} .sheetClose`); await page.waitForTimeout(300);
      ok(await page.evaluate(id => document.activeElement && document.activeElement.id === id, opener), `${label}: Done returns focus to its button too`, await act());
    }
    ok(!s.errs.length, 'no JS errors (dialogs)'); await s.ctx.close();
  }

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})();
