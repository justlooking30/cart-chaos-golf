// GLB checks. MODE=load: DAISY.glb/PAUL.glb set within ~10s, time to appear. MODE=404: models/*.glb.js return 404 -> stand-ins, no page errors.
const { launch, shot } = require('./lib');
(async () => {
  const mode = process.env.MODE || 'load';
  const { browser, page, log } = await launch(mode === '404' ? { block404: true } : {});
  const t0 = Date.now();
  await page.evaluate(() => { document.querySelector('.paxBtn[data-pax=paul]').click(); startGame(); }); // Paul loads via pax or vs; also ask directly
  await page.evaluate(() => { ensureDaisyModel(); ensurePaulModel(); });
  const times = {};
  for (let i = 0; i < 80; i++) {
    const r = await page.evaluate(() => ({ d: !!DAISY.glb, p: !!PAUL.glb }));
    if (r.d && times.daisy == null) times.daisy = Date.now() - t0;
    if (r.p && times.paul == null) times.paul = Date.now() - t0;
    if (times.daisy != null && times.paul != null) break;
    await page.waitForTimeout(250);
  }
  const fin = await page.evaluate(() => ({ daisyGlb: !!DAISY.glb, paulGlb: !!PAUL.glb, daisyStandIn: cart.girl.visible, state: G.state }));
  await page.waitForTimeout(1500); await shot(page, '06_glb_' + mode);
  console.log(JSON.stringify({ mode, times_ms: times, fin, errors: log.errors, consoleErr: log.console.filter(c => c.startsWith('error')), failedReq: log.failed }, null, 1));
  await browser.close();
})();
