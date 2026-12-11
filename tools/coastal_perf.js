// Frame cost on a phone at Low quality (#184): median and p90 frame time at the tee of every hole, both courses (headless software GL, so compare runs, not absolute numbers).
//   node tools/coastal_perf.js [gameRoot] [frames]   (run it on an otherwise idle machine, once per build, and compare)
const { chromium, devices } = require('playwright'); const path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..')), FRAMES = +(process.argv[3] || 90);
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const { defaultBrowserType, ...ip } = devices['iPhone 14']; const ctx = await browser.newContext({ ...ip, deviceScaleFactor: 1 }); const page = await ctx.newPage(); page.setDefaultTimeout(180000);
  await ctx.addInitScript(() => { try { localStorage.setItem('ccg-mode', 'chaos'); localStorage.setItem('ccg-quality', 'low'); } catch (e) {} });
  await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
  await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
  console.log('LOWQ', await page.evaluate(() => LOWQ));
  const out = [];
  for (const course of ['parkland', 'coast']) {
    const n = await page.evaluate(c => (c === 'coast' ? COAST_HOLES : HOLES).length, course);
    for (let h = 0; h < n; h++) {
      await page.evaluate(([c, h]) => { G.course = c; G.hole = h; G.len = 'full9'; startHole(); G.state = 'aim'; G.meter.phase = 0; G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); window.__still = 1; const hold = () => { if (window.__still) { Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); setTimeout(hold, 30); } }; hold(); }, [course, h]);
      await page.waitForTimeout(1500);
      const r = await page.evaluate(frames => new Promise(res => { const ts = []; let last = performance.now(); const f = now => { ts.push(now - last); last = now; if (ts.length < frames) requestAnimationFrame(f); else { ts.sort((a, b) => a - b); res({ name: H.name, coastal: !!H.coastal, med: ts[ts.length >> 1], p90: ts[Math.floor(ts.length * .9)], calls: renderer.info.render.calls, tris: renderer.info.render.triangles }); } }; requestAnimationFrame(f); }), FRAMES);
      await page.evaluate(() => { window.__still = 0; });
      out.push({ course, hole: h + 1, ...r }); console.log(course, h + 1, r.name.padEnd(18), 'coastal', r.coastal, 'median', r.med.toFixed(1) + ' ms', 'p90', r.p90.toFixed(1) + ' ms', 'calls', r.calls, 'tris', r.tris);
    }
  }
  const avg = c => { const a = out.filter(o => o.course === c); return (a.reduce((s, o) => s + o.med, 0) / a.length).toFixed(1); };
  console.log('MEAN median frame ms: parkland', avg('parkland'), 'coast', avg('coast')); await browser.close();
})();
