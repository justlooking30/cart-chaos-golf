// Time-trial navigation test. node trialnav.js <tag> <fairway|beach> [mobile|land] [port] [drive]
const { open, fast } = require('./lib');
const tag = process.argv[2], track = process.argv[3] || 'fairway', mode = process.argv[4] || 'desk', port = +(process.argv[5] || 8300), full = process.argv[6] === 'drive';
const mobile = mode === 'mobile' || mode === 'land';
(async () => {
  const s = await open({ mobile, landscape: mode === 'land', port }); const { page } = s;
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf);
  const snap = async n => { await fast(page, false); await page.waitForTimeout(1800); await page.screenshot({ path: `shots/trialnav_${tag}_${n}.png` }); await fast(page, true); };
  const clickT = async sel => { const e = page.locator(sel); await e.scrollIntoViewIfNeeded(); await (mobile ? e.tap() : e.click()); };
  if (track === 'beach') await clickT('.courseBtn[data-course=coast]');
  await clickT('#driveBtn'); await fast(page); await page.waitForTimeout(1200);
  // perf probe: time spent in chNav per frame
  await page.evaluate(() => { window.__nav = { n: 0, ms: 0 }; const o = chNav; chNav = function (dt, t) { const a = performance.now(); o(dt, t); __nav.ms += performance.now() - a; __nav.n++; }; });
  // open Goals and start the trial with real input
  if (mobile) { await page.locator('#chBtnGoals').tap(); } else await page.keyboard.press('KeyG');
  await page.waitForTimeout(500); await page.locator(`[data-tt=${track}]`).scrollIntoViewIfNeeded(); await (mobile ? page.locator(`[data-tt=${track}]`).tap() : page.locator(`[data-tt=${track}]`).click());
  await page.waitForTimeout(300);
  console.log('hold', await page.evaluate(() => CH.hold));
  await fast(page, false); await page.waitForTimeout(1500); await page.screenshot({ path: `shots/trialnav_${tag}_fly1.png` });
  await page.waitForTimeout(2500); await page.screenshot({ path: `shots/trialnav_${tag}_fly2.png` }); await fast(page, true);
  await page.waitForFunction(() => !CH.hold, null, { polling: 200, timeout: 120000 });
  console.log('flyover done; count', await page.evaluate(() => TT.run.count));
  await page.waitForTimeout(300); await snap('countdown');
  await page.waitForFunction(() => TT.run.count <= 0, null, { polling: 100 });
  await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await snap('driving_start');
  // follow only the guide arrow: steer so the arrow points straight ahead
  const t0 = Date.now(); let shotAt = { turn: false, edge: false }, steer = null, last = -1, snaps = 0; const gates = await page.evaluate(() => TT.gates.length);
  while (Date.now() - t0 < 360000 && (full || snaps < 3)) {
    const r = await page.evaluate(() => TT.run ? { rel: wrap(NAV.yaw - cart.h), next: TT.run.next, v: cart.v } : null);
    if (!r) break; if (r.next !== last) { last = r.next; console.log('gate', r.next, 'of', gates, 'at', ((Date.now() - t0) / 1000).toFixed(0) + 's'); if (r.next === 2 && snaps < 3) { snaps++; await snap('midrun_gate' + r.next); } if (!full && r.next >= 2) break; }
    const want = r.rel > .09 ? 'KeyA' : r.rel < -.09 ? 'KeyD' : null; if (want !== steer) { if (steer) await page.keyboard.up(steer); if (want) await page.keyboard.down(want); steer = want; }
    await page.waitForTimeout(40);
  }
  if (steer) await page.keyboard.up(steer);
  if (full) { console.log('finish?', await page.evaluate(() => !TT.run), 'finish panel', await page.evaluate(() => chEl('chFinish').classList.contains('open'))); }
  else {
    // turn the cart around: edge arrow + turn-around hint (shortcut: set heading)
    await page.evaluate(() => { cart.h = wrap(cart.h + Math.PI); }); await page.waitForTimeout(800); await snap('behind_edge_arrow');
    await page.waitForTimeout(3500); await snap('turn_around_hint');
  }
  await page.keyboard.up('KeyW');
  console.log('chNav ms/frame', await page.evaluate(() => (__nav.ms / Math.max(1, __nav.n)).toFixed(3)), 'frames', await page.evaluate(() => __nav.n));
  console.log('errors', s.logs.filter(l => !/GPU stall/.test(l))); await s.close();
})();
