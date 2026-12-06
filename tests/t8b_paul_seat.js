// Paul as passenger: pelvis height above the seat cushion top (GLB waits for PAUL.glb). TAG, MODELS=404 as in t8_seat.js
const { launch, shot } = require('./lib');
(async () => {
  const stand = process.env.MODELS === '404', tag = (process.env.TAG || 'x') + (stand ? '_standin' : '_glb');
  const { browser, page, log } = await launch(stand ? { block404: true } : {});
  await page.evaluate(() => { setPax('paul'); startDrive(); });
  await page.waitForFunction(() => G.state === 'drive');
  if (!stand) await page.waitForFunction(() => typeof CART_GLB === 'undefined' || CART_GLB.root, null, { timeout: 60000 }).catch(() => {});
  if (!stand) await page.waitForFunction(() => PAUL.glb, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const s = [];
  for (let i = 0; i < 5; i++) { s.push(await page.evaluate(() => { const u = paul.userData, top = cart.group.localToWorld(new V3(0, typeof CARTSEAT !== 'undefined' ? CARTSEAT.top : (typeof SEAT_TOP !== 'undefined' ? SEAT_TOP : .82), -.12)).y; const p = new V3(); (PAUL.glb && PAUL.glb.bones.pelvis ? PAUL.glb.bones.pelvis : u.pelvis).getWorldPosition(p); return { glb: !!PAUL.glb, inCart: paul.parent === cart.group, hip: +(p.y - top).toFixed(3) }; })); await page.waitForTimeout(300); }
  await shot(page, `09_${tag}_paul_seat`);
  const h = s.map(x => x.hip);
  console.log(JSON.stringify({ tag, glb: s[0].glb, inCart: s.every(x => x.inCart), min: Math.min(...h), max: Math.max(...h), errors: log.errors }));
  await browser.close();
})();
