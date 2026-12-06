// Finish-panel flow: Other track, Retry, Main menu (finish triggered by evaluate: shortcut)
const { open, fast } = require('./lib');
(async () => { const s = await open({ port: 8330 }); const { page } = s; await page.goto('http://localhost:8330/'); await page.waitForFunction(() => window.__golf);
  await page.locator('#ttBtn').click(); await page.locator('.ttCard .st').first().click(); await fast(page); await page.waitForTimeout(800);
  const st = () => page.evaluate(() => ({ state: __golf.G.state, track: TT.run && TT.run.track, hold: CH.hold, course: __golf.G.course, title: !document.getElementById('title').classList.contains('hidden') }));
  console.log('started', await st());
  const finish = async () => { await page.keyboard.press('Space').catch(() => {}); await page.evaluate(() => { CH.hold = null; TT.run.count = 0; TT.run.t = 61.2; TT.run.splits = TT.gates.map((g, i) => 5 + i); ttFinish(); }); await page.waitForTimeout(400); };
  await page.waitForFunction(() => !CH.hold, null, { polling: 100, timeout: 60000 }).catch(() => page.keyboard.press('Space'));
  await finish(); await fast(page, false); await page.waitForTimeout(1500); await page.screenshot({ path: 'shots/trialnav_finish_panel.png' }); await fast(page);
  await page.evaluate(() => { const n = document.getElementById('chName'); if (n) n.value = 'Tester'; const b = document.getElementById('chSaveBtn'); if (b) b.click(); });
  await page.locator('#chOther').click(); await page.waitForTimeout(1500); console.log('after Other track', await st());
  await page.waitForFunction(() => !CH.hold, null, { polling: 100, timeout: 60000 }).catch(() => page.keyboard.press('Space')); await finish();
  await page.evaluate(() => { const n = document.getElementById('chName'); if (n) n.value = 'Tester'; const b = document.getElementById('chSaveBtn'); if (b) b.click(); });
  await page.locator('#chMenu').click(); await page.waitForTimeout(800); console.log('after Main menu', await st());
  console.log('errors', s.logs.filter(l => !/GPU stall/.test(l))); await s.close(); })();
