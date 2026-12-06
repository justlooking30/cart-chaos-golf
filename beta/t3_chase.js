const { open, shot, st, fast, snap, waitState, swing, startFromTitle, walkTo } = require('./lib');
const msg = p => p.evaluate(() => document.getElementById('msg').innerText.replace(/\n/g, ' | '));
const bub = p => p.evaluate(() => document.getElementById('bubble').classList.contains('hidden') ? '' : document.getElementById('bubbleText').innerText);
(async () => {
  const s = await open(); const { page } = s;
  await page.goto('http://localhost:8123/'); await page.waitForFunction(() => window.__golf);
  await page.locator('#startBtn').scrollIntoViewIfNeeded(); await page.locator('#startBtn').click();
  await fast(page);
  // drive to a bad shot
  await swing(page, 0.95, 0); await waitState(page, 'cart'); await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200 });
  await swing(page, 0.95, 0); await waitState(page, 'chase');
  console.log('chase begins', await msg(page));
  await snap(page, '03_chase_arrive');
  await page.waitForFunction(() => __golf.G.enc.phase === 'warn', null, { polling: 100 }); await snap(page, '03_chase_warn');
  await page.waitForFunction(() => __golf.G.enc.phase === 'hunt', null, { polling: 100 }); console.log('daisy:', await bub(page));
  // ---- Scenario 1: stand still, get run over, accept help
  await page.waitForFunction(() => __golf.G.enc.phase === 'splat', null, { polling: 100 });
  console.log('splat', await msg(page)); await snap(page, '03_splat');
  await page.waitForFunction(() => __golf.G.enc.phase === 'hu_reach' && __golf.G.enc.handOut, null, { polling: 100 }).catch(e => console.log('reach wait', e.message));
  await snap(page, '03_help_hand');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __golf.G.enc.phase === 'hu_ride', null, { polling: 100, timeout: 60000 }).catch(() => console.log('no ride', page.evaluate(() => __golf.G.enc && __golf.G.enc.phase)));
  await snap(page, '03_help_ride');
  await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200 });
  console.log('back to aim', await st(page)); await snap(page, '03_back_to_aim');
  console.log(s.logs.filter(l => !/GPU stall/.test(l)));
  await s.close();
})();
