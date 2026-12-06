// Run-over frame strips. usage: node runover.js <tag> [mobile] [damage] [port]
const { open, shot, st, fast, swing, manual, step } = require('./lib');
const fs = require('fs'), path = require('path');
const tag = process.argv[2] || 'before', mobile = process.argv[3] === 'mobile', dmg = process.argv[4] === 'damage', port = +(process.argv[5] || 8140);
(async () => {
  const s = await open({ mobile, port }); const { page } = s;
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf);
  if (dmg) { const b = page.locator('button:has-text("Damage")').first(); await b.scrollIntoViewIfNeeded(); await b.click(); }
  const go = page.locator('#startBtn'); await go.scrollIntoViewIfNeeded(); await (mobile ? go.tap() : go.click()); await fast(page);
  // bad shot -> chase
  for (let i = 0; i < 12; i++) {
    const x = await st(page); if (x.state === 'chase') break;
    if (x.state === 'aim' && x.meter === 0) { await page.evaluate(() => { __golf.G.meter.phase = 0; }); await swing(page, 0.97, -0.24); }
    await page.waitForFunction(() => ['aim', 'chase'].includes(__golf.G.state) || __golf.G.state === 'card', null, { polling: 200, timeout: 200000 });
    if ((await st(page)).state === 'cart') await page.waitForFunction(() => __golf.G.state === 'aim' || __golf.G.state === 'chase', null, { polling: 200 });
  }
  console.log('chase', await st(page));
  await fast(page, false); await manual(page); await step(page, 1);
  const out = path.join(__dirname, 'shots'); const names = []; let n = 0;
  const snapF = async lab => { await step(page, 1, true); const f = `runover_${tag}_${String(n++).padStart(3, '0')}_${lab}.png`; await page.screenshot({ path: path.join(out, f) }); names.push(f); };
  const info = () => page.evaluate(() => ({ ph: __golf.G.enc && __golf.G.enc.phase, d: +d2(__golf.cart.pos, __golf.player.pos).toFixed(1), v: +__golf.cart.v.toFixed(1) }));
  // approach: step until the cart is within ~9 m, then capture densely
  let near = false, t = 0, ev = 0, grabbed = false;
  for (let i = 0; i < 2000; i++) {
    const f = await info();
    if (!f.ph || f.ph === 'done') break;
    if (!near && f.ph === 'hunt' && f.d < 12) near = true;
    const dense = near && f.ph === 'hunt' || f.ph === 'splat';
    if (dense) { if (i % 2 === 0) await snapF(f.ph + '_d' + f.d); await step(page, 3 - 1 + 1, false); await step(page, 1, false); }
    else if (['hu_out', 'hu_walk', 'hu_reach', 'hu_pull', 'hu_hop', 'hu_back', 'hu_board', 'hu_ride'].includes(f.ph)) { if (i % 5 === 0) await snapF(f.ph); await step(page, 6, false);  }
    else await step(page, 4, false);
    if (f.ph === 'hu_ride') { await snapF('ride'); await step(page, 60, false); await snapF('ride2'); break; }
    if (f.ph === 'hu_reach' && (await page.evaluate(() => __golf.G.enc.handOut))) { if (!grabbed) { grabbed = true; await snapF('reach_hand'); await page.keyboard.press('Space'); } }
  }
  console.log('frames', names.length, s.logs.filter(l => !/GPU stall/.test(l)));
  fs.writeFileSync(path.join(out, `runover_${tag}_frames.json`), JSON.stringify(names));
  await s.close();
})();
