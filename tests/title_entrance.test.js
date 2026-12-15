// Daisy's title entrance (#105). Run: node tests/title_entrance.test.js   (GAME_ROOT, VW/VH optional; software GL)
// Checks: she arrives once the models are loaded; the Play button (set to Quick) is tappable while she drives in and starts the game at once; a tap skips to the parked pose;
// it plays once per visit (not again after Back to title); reduced motion = a static parked pose with no drive-in; Family mode uses the Family line;
// Mute stops the voice. Only recorded lines are used (tests/voice_coverage.test.js checks ENT_LINE through tools/dump_voice_tables.js).
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const state = p => p.evaluate(() => ENT.state);
const arrive = (p, to = 120000) => p.waitForFunction(() => ENT.state === 'drive' || ENT.state === 'park', null, { timeout: to, polling: 100 });
async function fresh(opts = {}) {
  const s = await launch({ device: opts.device });
  await s.page.addInitScript(([mode, muted]) => { try { localStorage.setItem('ccg-mode', mode); localStorage.setItem('ccg-quick-done', '1'); localStorage.setItem('ccg-len', 'quick'); if (muted) localStorage.setItem('ccg-muted', '1'); } catch (e) {} }, [opts.mode || 'chaos', !!opts.muted]);
  if (opts.vw) await s.page.setViewportSize({ width: opts.vw, height: opts.vh });
  if (opts.reduced) await s.page.emulateMedia({ reducedMotion: 'reduce' });
  await s.page.reload(); await s.page.waitForFunction(() => window.__golf); return s;
}
(async () => {
  // 1. arrives, Quick round usable at once, starts the game, cart hidden afterwards
  let s = await fresh(); let { page } = s;
  await page.evaluate(() => { window.__said = []; const o = speak; speak = (t, ...r) => { __said.push(t); return o(t, ...r); }; });
  await arrive(page); ok((await state(page)) === 'drive', 'Daisy drives in once the title is idle');
  ok(await page.evaluate(() => cart.group.visible), 'her cart is visible during the entrance');
  const btn = await page.evaluate(() => { const b = document.getElementById('startBtn').getBoundingClientRect(); const el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return el && el.closest('#startBtn') ? 'hit' : 'blocked'; });
  ok(btn === 'hit', 'the Play button (set to Quick) is tappable while she drives in (nothing covers it)');
  await page.locator('#startBtn').click();
  await page.waitForFunction(() => __golf.G.state !== 'title', null, { timeout: 60000 });
  ok(await page.evaluate(() => __golf.G.quick === true), 'the tap started the quick round immediately');
  ok(await page.evaluate(() => ENT.state === 'done' || ENT.state === 'park'), 'the entrance stopped');
  await page.waitForTimeout(600);
  ok(!(await page.evaluate(() => document.getElementById('entCaption') && !document.getElementById('entCaption').classList.contains('hidden'))), 'caption gone');
  ok(!s.log.errors.length, 'no JS errors (quick start)'); await s.browser.close();

  // 2. any tap skips to the parked pose; says the chaos line once; once per visit
  s = await fresh(); page = s.page;
  await page.evaluate(() => { window.__said = []; const o = speak; speak = (t, ...r) => { __said.push(t); return o(t, ...r); }; });
  await arrive(page); await page.mouse.click(5, 5);
  ok((await state(page)) === 'park', 'a tap skips straight to the parked pose');
  await page.waitForTimeout(500); ok(await page.evaluate(() => cart.group.visible), 'she stays parked, visible, after a skip');
  await page.evaluate(() => { G.state = 'title'; }); // already title; simulate leaving and returning: start Quick, then Back to title
  await page.evaluate(() => { document.getElementById('startBtn').click(); });
  await page.waitForFunction(() => __golf.G.state !== 'title', null, { timeout: 60000 });
  await page.evaluate(() => backToTitle()); await page.waitForTimeout(4000);
  ok((await state(page)) === 'done' && !(await page.evaluate(() => cart.group.visible)), 'it does not play again after Back to title (once per visit)');
  ok(!s.log.errors.length, 'no JS errors (skip / revisit)'); await s.browser.close();

  // 3. the line: Full chaos says the chaos line, Family says the Family line
  for (const [mode, want] of [['chaos', 'Cart girl at your service! What are we having?'], ['family', 'Cart coming through!']]) {
    s = await fresh({ mode }); page = s.page;
    await page.evaluate(() => { window.__said = []; const o = speak; speak = (t, ...r) => { __said.push(t); return o(t, ...r); }; });
    await page.waitForFunction(() => ENT.said, null, { timeout: 120000, polling: 100 });
    const said = await page.evaluate(() => __said.slice());
    ok(said.length === 1 && said[0] === want, `${mode}: she says "${want}"`);
    ok(await page.evaluate(() => document.body.classList.contains('family')) === (mode === 'family'), `${mode}: body.family matches`);
    ok(!s.log.errors.length, `no JS errors (${mode})`); await s.browser.close();
  }

  // 4. reduced motion: parked at once, never drives
  s = await fresh({ reduced: true }); page = s.page;
  await page.waitForFunction(() => ENT.state !== 'wait', null, { timeout: 120000, polling: 50 });
  ok((await state(page)) === 'park', 'reduced motion: a static parked pose, no drive-in');
  ok(!s.log.errors.length, 'no JS errors (reduced motion)'); await s.browser.close();

  // 5. Mute: the entrance still plays but no clip or speech starts
  s = await fresh(); page = s.page;
  await page.evaluate(() => { muted = true; window.__clips = 0; const pc = playClip; playClip = (...a) => { __clips++; return pc(...a); }; });
  await page.waitForFunction(() => ENT.said, null, { timeout: 120000, polling: 100 }); await page.waitForTimeout(500);
  ok((await page.evaluate(() => __clips)) === 0, 'muted: no voice clip is played');
  ok(!s.log.errors.length, 'no JS errors (muted)'); await s.browser.close();
  // 6. where there is room she parks fully on screen and clear of the menu panel (projected box of what is drawn); where the panel leaves no room (ENT.leave) she drives
  //    through and off without ever sitting parked, so a parked cart is never over or behind the panel. At phone portrait, SE, phone landscape and desktop.
  for (const [vw, vh, dev] of [[390, 844, 'iphone'], [375, 667, 'iphone'], [844, 390, 'iphone'], [1280, 720, undefined]]) {
    s = await fresh({ vw, vh, device: dev }); page = s.page;
    await page.evaluate(() => { window.__parked = false; setInterval(() => { if (ENT.state === 'park') window.__parked = true; }, 16); });
    await page.waitForFunction(() => ENT.state === 'park' || ENT.state === 'leave' || ENT.state === 'done', null, { timeout: 120000, polling: 50 });
    if (await page.evaluate(() => ENT.leave)) {
      await page.waitForFunction(() => ENT.state === 'done', null, { timeout: 120000, polling: 100 });
      ok(await page.evaluate(() => !window.__parked), `${vw}x${vh}: no room beside the panel: she drives through and never sits parked`);
      ok(await page.evaluate(() => !cart.group.visible && cart.group.scale.x === 1), `${vw}x${vh}: and she is gone again with the cart back at full size`);
      ok(!s.log.errors.length, `no JS errors (${vw}x${vh})`); await s.browser.close(); continue;
    }
    const r = await page.evaluate(() => {
      const bx = new THREE.Box3(); cart.group.traverseVisible(o => { if (o.isMesh) bx.expandByObject(o); }); camera.updateMatrixWorld(true);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) { const p = project(new THREE.Vector3(x, y, z)); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      const pn = document.querySelector('#title .tmain').getBoundingClientRect(), ox = Math.max(0, Math.min(x1, pn.right) - Math.max(x0, pn.left)), oy = Math.max(0, Math.min(y1, pn.bottom) - Math.max(y0, pn.top));
      return { box: [x0, y0, x1, y1].map(Math.round), vw: innerWidth, vh: innerHeight, inView: x0 >= 0 && x1 <= innerWidth && y0 >= 0 && y1 <= innerHeight, overlap: Math.round(ox * oy), vis: cart.group.visible, scale: cart.group.scale.x };
    });
    ok(r.vis && r.inView, `${vw}x${vh}: the parked cart is fully on screen ${JSON.stringify(r.box)} in ${r.vw}x${r.vh}`);
    ok(r.overlap <= 4, `${vw}x${vh}: the parked cart is clear of the menu panel (overlap ${r.overlap} px^2)`);
    ok(!s.log.errors.length, `no JS errors (${vw}x${vh})`); await s.browser.close();
  }
  process.exit(fails ? 1 : 0);
})();
