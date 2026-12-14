// Shared clubhouse (#184): a still of the clubhouse from the green or tee of each hole that has one (club: 'tee' | 'green'), portrait and desktop.
//   node tools/clubhouse_views.js <outdir> [gameRoot]
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const OUT = path.resolve(process.argv[2] || '.'), ROOT = path.resolve(process.argv[3] || path.join(__dirname, '..'));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [vn, w, h] of [['portrait', 390, 844], ['desktop', 1280, 720]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); const page = await ctx.newPage(); page.setDefaultTimeout(180000);
    await ctx.addInitScript(() => { try { localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} });
    await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
    await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
    await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
    for (const [c, hole, name] of [['parkland', 0, 'hole01-tee'], ['parkland', 8, 'hole09-green'], ['coast', 0, 'hole10-tee'], ['coast', 8, 'hole18-green']]) {
      await page.evaluate(([c, hole]) => { G.course = c; G.hole = hole; G.len = 'full9'; startHole(); G.state = 'aim'; const st = document.createElement('style'); st.textContent = '#hud > :not(#pinMark) { visibility: hidden !important; }'; document.head.appendChild(st);
        G.paused = true; const p = clubLocal(0, 46), t = clubLocal(0, 6), y = heightAt(p.x, p.z) + 4.5; camera.position.set(p.x, y, p.z); camera.lookAt(t.x, CLUB.pad + 4, t.z); camera.updateMatrixWorld(); // (paused: the game stops steering the camera, the renderer keeps drawing)
      }, [c, hole]);
      await page.waitForTimeout(3500);
      await page.screenshot({ path: path.join(OUT, `clubhouse-${name}-${vn}.jpg`), type: 'jpeg', quality: 82 });
      await page.evaluate(() => { G.paused = false; });
    }
    await ctx.close();
  }
  await browser.close();
})();
