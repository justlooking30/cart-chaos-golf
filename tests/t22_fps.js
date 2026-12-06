// Relative frame rate: frames over a fixed window per scene, plus renderer.info. COURSE/HOLE env. Run base and PR builds at the same time under the same load.
const { launch } = require('./lib');
(async () => {
  const { browser, page, log } = await launch(); const out = { root: process.env.GAME_ROOT.split('/').pop(), scenes: [] };
  for (const [course, hole] of [['coast', 0], ['coast', 1], ['parkland', 0]]) {
    await page.reload(); await page.waitForFunction(() => window.__golf);
    await page.evaluate(c => { document.querySelector(`.courseBtn[data-course=${c}]`).click(); document.getElementById('startBtn').click(); }, course); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 240000 });
    if (hole) { await page.evaluate(h => { G.hole = h; startHole(); }, hole); await page.waitForFunction(() => G.state === 'aim'); }
    await page.waitForTimeout(4000);
    const r = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(), f = () => { n++; if (performance.now() - t0 < 15000) requestAnimationFrame(f); else { const i = __golf.renderer.info; res({ frames: n, secs: +((performance.now() - t0) / 1000).toFixed(1), fps: +(n / ((performance.now() - t0) / 1000)).toFixed(2), calls: i.render.calls, tris: i.render.triangles, geoms: i.memory.geometries, tex: i.memory.textures, hole: H.name }); } }; requestAnimationFrame(f); }));
    out.scenes.push({ course, hole, ...r });
  }
  out.errors = log.errors; out.frame = log.frame; console.log(JSON.stringify(out)); await browser.close();
})();
