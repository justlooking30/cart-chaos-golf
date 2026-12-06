const { open, shot } = require('./lib');
(async () => {
  const t0 = Date.now(); const s = await open(); const { page } = s;
  await page.goto('http://localhost:8123/', { waitUntil: 'load' });
  console.log('load ms', Date.now() - t0);
  await page.waitForFunction(() => window.__golf);
  await page.waitForTimeout(3000);
  await shot(page, '01_title');
  await page.evaluate(() => document.querySelector('#title .panel').scrollTo(0, 99999));
  await page.waitForTimeout(500); await shot(page, '01_title_scrolled');
  console.log(await page.evaluate(() => { const p = document.querySelector('#title .panel'); return { sh: p.scrollHeight, ch: p.clientHeight }; }));
  // fps
  const fps = await page.evaluate(() => new Promise(r => { let n = 0, t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 4000) r(n / 4); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log('title fps', fps); console.log(s.logs.slice(0, 20));
  await s.close();
})();
