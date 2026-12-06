const { open, shot, st, fast, snap, swing, startFromTitle } = require('./lib');
const msg = p => p.evaluate(() => document.getElementById('msg').innerText.replace(/\n/g, ' | '));
(async () => {
  const s = await open({ port: 8131 }); const { page } = s;
  await page.goto('http://localhost:8131/'); await page.waitForFunction(() => window.__golf);
  await startFromTitle(page, { course: 'coast', diff: 'normal' });
  await page.locator('#startBtn').scrollIntoViewIfNeeded(); await page.locator('#startBtn').click(); await fast(page);
  await page.waitForTimeout(800);
  const place = d => page.evaluate(d => { const G = __golf.G; const x = H.pin[0] - 3, z = H.pin[1] - d; G.ball.set(x, heightAt(x, z) + BALL_R, z); G.club = PUTTER; G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); }, d);
  await place(7);
  for (let i = 0; i < 6; i++) {
    const d = await page.evaluate(() => d2(__golf.G.ball, H.pinV)); console.log('putt', i, 'dist', d.toFixed(1), await st(page));
    await swing(page, Math.min(1, Math.max(.06, d / 40 * 1.0)), 0);
    const t0 = Date.now(); let last = '';
    while (Date.now() - t0 < 60000) {
      const x = await st(page), pd = await page.evaluate(() => ({ pd: !!(window.PD && PD.on), holed: __golf.G.holed })); const key = JSON.stringify(x) + JSON.stringify(pd);
      if (key !== last) { console.log('  +' + ((Date.now() - t0) / 1000).toFixed(1) + 's', key, await msg(page)); last = key; }
      if (x.state === 'aim' && x.meter === 0 && Date.now() - t0 > 2000) break;
      if (x.state === 'chase') { await page.keyboard.press('Space'); }
      await page.waitForTimeout(300);
    }
    if (await page.evaluate(() => __golf.G.holed)) break;
    if ((await st(page)).state !== 'aim') { console.log('STUCK', await page.evaluate(() => ({ s: __golf.G.state, enc: __golf.G.enc, tw: !!__golf.G.tween, wt: __golf.G.waitT }))); break; }
  }
  await page.waitForTimeout(2500); await fast(page, false); await page.waitForTimeout(9000); await shot(page, '05_nova_dance_a'); await page.waitForTimeout(5000); await shot(page, '05_nova_dance_b'); await fast(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(1500); console.log('after skip', await st(page)); await snap(page, '05_scorecard');
  console.log(s.logs.filter(l => !/GPU stall/.test(l)));
  await s.close();
})();
