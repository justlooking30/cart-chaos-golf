// Look-at-Daisy frame strips: good-shot congratulation and drink handover. node lookat.js <tag> [mobile] [port]
const { open, st, fast, swing, manual, step } = require('./lib');
const path = require('path');
const tag = process.argv[2], mobile = process.argv[3] === 'mobile', port = +(process.argv[4] || 8170);
(async () => {
  const s = await open({ mobile, port }); const { page } = s; await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf);
  const go = page.locator('#startBtn'); await go.scrollIntoViewIfNeeded(); await (mobile ? go.tap() : go.click()); await fast(page);
  let n = 0; const strip = async (name, cond, every, max) => { // capture while cond() is true
    let i = 0; for (; i < max; i++) { const c = await page.evaluate(cond); if (!c) break; if (i % every === 0) { await step(page, 1, true); await page.screenshot({ path: path.join(__dirname, 'shots', `lookat_${tag}_${String(n++).padStart(3, '0')}_${name}.png`) }); } await step(page, 3, false); } };
  // 1) good shot
  await swing(page, 0.8, 0.0);
  await page.waitForFunction(() => __golf.G.state === 'cart', null, { polling: 100, timeout: 200000 });
  await manual(page); await step(page, 1, false);
  await strip('good', () => __golf.G.state === 'cart', 4, 400);
  await page.waitForFunction(() => { return true; });
  // back to aim (stepping)
  for (let i = 0; i < 600 && (await page.evaluate(() => __golf.G.state)) !== 'aim'; i++) await step(page, 5, false);
  console.log('state', await st(page));
  // 2) drink handover: order iced tea (3)
  await page.keyboard.press('KeyO'); for (let i = 0; i < 400 && !(await page.evaluate(() => __golf.G.drinksMenu)); i++) await step(page, 5, false);
  await page.keyboard.press('Digit3'); await step(page, 2, false);
  for (let i = 0; i < 2000 && (await page.evaluate(() => !(__golf.G.enc && __golf.G.enc.phase === 'serve'))); i++) await step(page, 5, false);
  await strip('serve', () => !!(__golf.G.enc && (__golf.G.enc.phase === 'serve')), 3, 300);
  console.log('errors', s.logs.filter(l => !/GPU stall/.test(l))); await s.close();
})();
