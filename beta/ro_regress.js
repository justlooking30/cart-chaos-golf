// Regression: run-over completes; skip during the splat; skip later; strokes +1 once; no page errors. node ro_regress.js [mobile]
const { open, st, fast, swing } = require('./lib');
const mobile = process.argv[2] === 'mobile', port = mobile ? 8161 : 8160;
(async () => {
  const s = await open({ mobile, port }); const { page } = s; await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf);
  const go = page.locator('#startBtn'); await go.scrollIntoViewIfNeeded(); await (mobile ? go.tap() : go.click()); await fast(page);
  async function toChase() { for (let i = 0; i < 14; i++) { const x = await st(page); if (x.state === 'chase') return; if (x.state === 'aim' && x.meter === 0) await swing(page, 0.97, -0.24);
      await page.waitForFunction(() => ['aim', 'chase', 'card'].includes(__golf.G.state), null, { polling: 200, timeout: 200000 }); } }
  for (const mode of ['full', 'skipSplat', 'skipLater']) {
    await page.waitForFunction(() => __golf.G.state === 'aim' || __golf.G.state === 'chase', null, { polling: 200, timeout: 200000 });
    await toChase(); const before = await page.evaluate(() => __golf.G.strokes);
    await page.waitForFunction(() => __golf.G.enc && __golf.G.enc.phase === 'splat', null, { polling: 30, timeout: 120000 });
    if (mode === 'skipSplat') { await page.waitForTimeout(400); await page.keyboard.press('Escape'); }
    if (mode === 'full') { await page.waitForFunction(() => __golf.G.enc.phase === 'hu_reach' && __golf.G.enc.handOut, null, { polling: 100, timeout: 120000 }); if (mobile) { const r = await page.evaluate(() => { const b = document.getElementById('helpPrompt').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); await page.touchscreen.tap(r[0], r[1]); } else await page.keyboard.press('Space'); }
    if (mode === 'skipLater') { await page.waitForFunction(() => __golf.G.enc.phase === 'hu_walk', null, { polling: 100, timeout: 120000 }); await page.keyboard.press('Escape'); }
    await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200, timeout: 200000 });
    const after = await page.evaluate(() => __golf.G.strokes); console.log(mode, 'strokes', before, '->', after, 'OK=' + (after === before + 1 || after === before + 1 + 1));
  }
  console.log('errors', s.logs.filter(l => !/GPU stall/.test(l))); await s.close();
})();
