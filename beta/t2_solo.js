const { open, shot, st, fast, snap, waitState, swing, startFromTitle } = require('./lib');
(async () => {
  const course = process.argv[2] || 'parkland', diff = process.argv[3] || 'easy', tag = `${course}_${diff}`;
  const s = await open(); const { page } = s;
  await page.goto('http://localhost:8123/'); await page.waitForFunction(() => window.__golf);
  await startFromTitle(page, { course, diff });
  await page.locator('#startBtn').scrollIntoViewIfNeeded(); await page.locator('#startBtn').click();
  await page.waitForTimeout(500); await fast(page);
  await snap(page, `02_${tag}_aim1`);
  console.log('after start', await st(page));
  // shot 1: strong, centred swing
  for (let i = 0; i < 6; i++) {
    await swing(page, 0.95, 0.0);
    await page.waitForFunction(() => ['cart', 'chase', 'card', 'aim'].includes(__golf.G.state), null, { polling: 100 });
    const e = await st(page); console.log('shot', i, e, await page.evaluate(() => document.getElementById('msg').innerText.replace(/\n/g, ' | ')));
    await snap(page, `02_${tag}_after${i}`);
    if (e.state === 'chase') break;
    // wait until back to aim
    await page.waitForFunction(() => ['aim', 'card', 'chase'].includes(__golf.G.state), null, { polling: 200, timeout: 200000 });
    if ((await st(page)).state !== 'aim') break;
  }
  console.log(await st(page), s.logs.filter(l => !/GPU stall/.test(l)));
  await s.close();
})();
