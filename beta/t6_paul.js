const { open, shot, st, fast, snap, waitState, swing, startFromTitle } = require('./lib');
const msg = p => p.evaluate(() => document.getElementById('msg').innerText.replace(/\n/g, ' | '));
(async () => {
  const s = await open({ port: 8126 }); const { page } = s;
  await page.goto('http://localhost:8126/'); await page.waitForFunction(() => window.__golf);
  await startFromTitle(page, { course: 'parkland', diff: 'easy', extra: ['.partnerBtn[data-partner=paul]'] });
  await page.locator('#startBtn').scrollIntoViewIfNeeded(); await page.locator('#startBtn').click(); await fast(page);
  const t0 = Date.now(); let paulSeen = false, shots = 0;
  while (Date.now() - t0 < 420000) {
    const x = await st(page);
    if (x.state === 'aim' && x.meter === 0) { await swing(page, 0.85, 0); shots++; }
    else if (x.state === 'chase') { await page.keyboard.press('Space'); }
    else if (x.state === 'cart') { await page.keyboard.press('Space'); }
    else if (x.state === 'card') { await snap(page, `06_card_h${x.hole + 1}`); await page.keyboard.press('Space'); await page.waitForTimeout(500); if (x.hole === 2) break; }
    else if (x.state === 'paul' && !paulSeen) { paulSeen = true; await page.waitForTimeout(1500); await snap(page, '06_paul_turn'); await fast(page); }
    await page.waitForTimeout(250);
  }
  console.log('shots', shots, await st(page), s.logs.filter(l => !/GPU stall/.test(l)));
  await s.close();
})();
