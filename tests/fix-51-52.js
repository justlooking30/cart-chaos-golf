// Fixes #51 (a tap on the joystick zone skips the eject crawl) and #52 (HUD strokes use the scorecard's par+6 cap).
// Usage: node tests/fix-51-52.js [iphone|desktop]   (desktop = 1280x720)
const { launch, shot } = require('./lib');
const mode = process.argv[2] || 'iphone';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  if (mode === 'desktop') { process.env.VW = '1280'; process.env.VH = '720'; }
  const { browser, page, log } = await launch({ device: mode === 'iphone' ? 'iphone' : undefined });
  const touch = mode === 'iphone';
  // ---- #52: the HUD shows the same capped count as the scorecard
  await page.evaluate(() => (setLen('quick'), document.getElementById('startBtn').click())); await page.waitForTimeout(300);
  await page.evaluate(() => { document.getElementById('premiseGo').click(); });
  await page.waitForFunction(() => G.state === 'aim');
  const r = await page.evaluate(async () => {
    G.strokes = H.par + 7; await new Promise(r => setTimeout(r, 400));
    const hud = document.getElementById('strokes').textContent; holeDone(); const card = document.getElementById('cardBody').innerText;
    return { hud, par: H.par, card, scored: G.scores[G.hole] };
  });
  ok(+r.hud === r.par + 6 && r.scored === r.par + 6 && new RegExp('\\b' + r.scored + '\\b').test(r.card), `#52 HUD ${r.hud} = card score ${r.scored} (par ${r.par}, cap par+6)`);
  await page.evaluate(() => { G.strokes = H.par + 2; }); await page.waitForTimeout(300);
  ok(+(await page.evaluate(() => document.getElementById('strokes').textContent)) === await page.evaluate(() => H.par + 2), '#52 below the cap the HUD still shows the real count');
  await page.evaluate(() => document.getElementById('cardTitle').click()); await page.waitForTimeout(400);
  // ---- #51: skip the eject crawl
  const crash = async () => { await page.evaluate(() => { startDrive(); }); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(300);
    await page.evaluate(() => { DRV.ejectCd = 0; ejectStart(25, 'tree'); }); return page.evaluate(() => !!DRV.eject); };
  ok(await crash(), '#51 eject crawl running');
  const vp = page.viewportSize();
  if (touch) { await page.touchscreen.tap(Math.round(vp.width * .2), Math.round(vp.height * .72)); } else await page.mouse.click(Math.round(vp.width / 2), Math.round(vp.height / 2));
  await page.waitForTimeout(300);
  ok(!(await page.evaluate(() => !!DRV.eject)), `#51 a tap ${touch ? 'on the joystick zone' : 'on the canvas'} skips the crawl`);
  await shot(page, 'fix51_' + mode);
  if (touch) { // joystick still works in normal driving; and a tap on a real button (Menu popover dots) does not skip a crawl
    await page.evaluate(() => { DRV.eject = null; });
    const j = await page.evaluate(() => { const z = document.getElementById('joyZone'), r = z.getBoundingClientRect(), x = r.left + 80, y = r.bottom - 90;
      const ev = (t, dy) => z.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: y + dy, bubbles: true, isPrimary: true, pointerType: 'touch' }));
      ev('pointerdown', 0); ev('pointermove', -40); const up = joy.y; ev('pointerup', -40); return { up, id: joy.id }; });
    ok(j.up < -.3 && j.id === null, `#51 joystick still drives (up ${j.up.toFixed(2)})`);
    await page.evaluate(() => ejectStart(25, 'tree'));
    await page.evaluate(() => document.getElementById('dMore').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })));
    ok(await page.evaluate(() => !!DRV.eject), '#51 a tap on a real button does not skip');
  }
  const errs = [...log.errors, ...log.frame]; ok(errs.length === 0, 'no JS errors ' + errs.join(' | ').slice(0, 300));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
