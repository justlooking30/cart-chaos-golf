// W6 PR#87 drinks only when stopped on phones; desktop unchanged. DEVICE=iphone|desktop
const { launch } = require('./lib');
(async () => {
  const dev = process.env.DEVICE || 'iphone', phone = dev === 'iphone'; if (!phone) { process.env.VW = 1280; process.env.VH = 720; }
  const { browser, page, log } = await launch(phone ? { device: 'iphone' } : {}); const ev = (f, a) => page.evaluate(f, a);
  const ok = (k, v, i) => console.log(dev, k, v ? 'PASS' : 'FAIL', String(JSON.stringify(i)).slice(0, 250));
  await ev(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2500);
  const tap = async () => { const r = await ev(() => { const b = document.getElementById('drinkBtn').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); if (phone) await page.touchscreen.tap(r[0], r[1]); else await page.mouse.click(r[0], r[1]); await page.waitForTimeout(600); };
  await ev(() => { cart.v = 5; DRV.air = 0; });
  const keep = setInterval(() => page.evaluate(() => { if (!window.__stop) { cart.v = 5; } }).catch(() => {}), 100);
  await page.waitForTimeout(400); await tap();
  const mv = await ev(() => ({ menu: !!G.drinksMenu, msg: (document.getElementById('hcNote') || {}).textContent || '', dim: document.getElementById('drinkBtn').classList.contains('moving') }));
  if (phone) ok('moving: menu stays closed, "Stop the cart first", button dimmed', !mv.menu && /Stop the cart first/.test(mv.msg) && mv.dim, mv); else ok('desktop moving: menu opens (unchanged)', mv.menu && !mv.dim, mv);
  await ev(() => { window.__stop = 1; if (G.drinksMenu) hideDrinkMenu(); cart.v = 0; }); await page.waitForTimeout(1500); clearInterval(keep);
  await ev(() => { cart.v = 0; }); await tap();
  const st = await ev(() => ({ menu: !!G.drinksMenu, dim: document.getElementById('drinkBtn').classList.contains('moving') }));
  ok('stopped: menu opens', st.menu && !st.dim, st);
  ok('noJsErrors', !log.errors.length && !log.frame.length, { e: log.errors, f: log.frame }); await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
