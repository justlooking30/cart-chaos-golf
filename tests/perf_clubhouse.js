// Frame-time cost of the clubhouse (#183): the same page renders the title and hole 1 at 390x844 with the clubhouse's meshes hidden and shown (A/B, alternating, several trials; same camera and trees).
// Software GL is rough: compare the two columns, not the absolute numbers. Usage: node perf_clubhouse.js [low|high]
process.env.VW = process.env.VW || '390'; process.env.VH = process.env.VH || '844';
const { launch, reloadKeepStorage } = require('./lib');
(async () => {
  const q = process.argv[2] || 'high', TR = +(process.env.TRIALS || 3), N = +(process.env.FRAMES || 40);
  const { browser, page, log } = await launch();
  if (q === 'low') { await page.evaluate(() => localStorage.setItem('ccg-quality', 'low')); await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf); }
  await page.waitForFunction(() => LOAD.ready || performance.now() > 8000); await page.waitForFunction(() => CLUB.glb, null, { timeout: 240000 }); await page.waitForTimeout(1500);
  const measure = () => page.evaluate(n => new Promise(res => { let k = 0, t0 = 0, last = 0, ds = []; const step = t => { if (last) ds.push(t - last); last = t; if (++k < n + 3) requestAnimationFrame(step); else { ds = ds.slice(3).sort((a, b) => a - b); res({ med: ds[ds.length >> 1], mean: ds.reduce((a, b) => a + b, 0) / ds.length, tris: __golf.renderer.info.render.triangles, calls: __golf.renderer.info.render.calls }); } }; requestAnimationFrame(step); }), N);
  const setClub = on => page.evaluate(on => { CLUB.group.visible = on; if (CLUB.glb) CLUB.glb.root.visible = on; }, on); // same camera, same trees: only the clubhouse's meshes are skipped (its colliders stay)
  const res = { title: { off: [], on: [] }, hole1: { off: [], on: [] } };
  const pass = async name => { for (let t = 0; t < TR; t++) for (const on of [false, true]) { await setClub(on); await page.waitForTimeout(300); res[name][on ? 'on' : 'off'].push(await measure()); } };
  await pass('title');
  await page.evaluate(() => { document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(800);
  await pass('hole1');
  const avg = a => a.reduce((s, x) => s + x.mean, 0) / a.length, med = a => { const m = a.map(x => x.med).sort((x, y) => x - y); return m[m.length >> 1]; };
  const out = {};
  for (const k of ['title', 'hole1']) out[k] = { off_ms: +avg(res[k].off).toFixed(1), on_ms: +avg(res[k].on).toFixed(1), off_med: +med(res[k].off).toFixed(1), on_med: +med(res[k].on).toFixed(1), tris_off: res[k].off[0].tris, tris_on: res[k].on[0].tris, calls_off: res[k].off[0].calls, calls_on: res[k].on[0].calls };
  console.log(JSON.stringify({ quality: q, viewport: process.env.VW + 'x' + process.env.VH, trials: TR, frames: N, lowq: await page.evaluate(() => LOWQ), ...out }, null, 1));
  console.log(log.errors.join('\n'), log.frame.join('\n'));
  await browser.close();
})();
