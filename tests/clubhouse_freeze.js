/* Measures the main-thread freeze while the clubhouse interior loads (long tasks over 50 ms) and the load time. node tests/clubhouse_freeze.js [width height] */
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const c = await b.newContext({ viewport: { width: +process.argv[2] || 1280, height: +process.argv[3] || 720 } });
  await c.addInitScript(() => { localStorage.setItem('ccg-mode', 'chaos'); localStorage.setItem('ccg-guided', '1'); });
  const p = await c.newPage(); await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await p.goto('file://' + path.resolve(__dirname, '..') + '/index.html'); await p.waitForFunction(() => window.__golf); await p.waitForFunction(() => LOAD.ready, null, { timeout: 240000 }).catch(() => {}); await p.waitForTimeout(3000); if (process.env.NORENDER) await p.evaluate(() => { __golf.renderer.render = () => {}; }); /* NORENDER=1: software GL frames are 1.7 s each here and would show up as long tasks; this isolates the load work */
  const r = await p.evaluate(async () => { const tasks = []; new PerformanceObserver(l => l.getEntries().forEach(e => tasks.push(e.duration))).observe({ entryTypes: ['longtask'] }); const t0 = performance.now(); document.getElementById('ciBtn').click();
    await new Promise(res => { const t = setInterval(() => { if (__ci.CLUBI.mode === 'lobby' && document.getElementById('ciLoad').hidden) { clearInterval(t); res(); } }, 50); }); await new Promise(r => setTimeout(r, 800));
    return { totalMs: Math.round(performance.now() - t0), loadMs: __ci.CLUBI.loadMs, longTasks: tasks.map(Math.round), maxFreezeMs: Math.round(Math.max(0, ...tasks)) }; });
  console.log(JSON.stringify(r)); await b.close();
})();
