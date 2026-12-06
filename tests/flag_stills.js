// Flag stills (#78): close-up, mid-range and tee view on a few holes. node tests/flag_stills.js <prefix>  -> docs/flag/<prefix>-<course>-<hole>-<view>.jpg
const { chromium } = require('playwright'); const path = require('path');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..'), OUT = path.resolve(__dirname, '..', 'docs/flag'), prefix = process.argv[2] || 'after';
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }); const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
  await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
  const HOLES_ = process.env.ONLY ? process.env.ONLY.split(',').map(x => { const [c, h] = x.split(':'); return [c, +h]; }) : [['coast', 0], ['coast', 1], ['parkland', 0]];
  for (const [course, hole] of HOLES_) {
    for (const [view, dist] of [['close', 9], ['mid', 70], ['approach', 150], ['tee', 0], ['side', -1]]) {
      await page.evaluate(([c, h, d]) => {
        G.course = c; G.hole = h; startHole(); G.state = 'aim'; G.meter.phase = 0;
        if (d !== 0) { const dx = d < 0 ? 4 : H.pin[0], dz = d < 0 ? .8 : H.pin[1]; const L = Math.hypot(dx, dz), bx = H.pin[0] - dx / L * Math.abs(d) * (d < 0 ? 1.8 : 1), bz = H.pin[1] - dz / L * Math.abs(d) * (d < 0 ? 1.8 : 1); G.ball.set(bx, heightAt(bx, bz) + BALL_R, bz); G.club = 8; G.aimYaw = yawTo(H.pin[0] - bx, H.pin[1] - bz); }
        Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); { const st = document.createElement('style'); st.textContent = '#hud > :not(#pinMark) { visibility: hidden !important; }'; document.head.appendChild(st); } // keep only the pin marker from the HUD document.getElementById('msg').style.opacity = 0; window.__still = 1;
        const hold = () => { if (window.__still) { Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); setTimeout(hold, 30); } }; hold();
      }, [course, hole, dist]);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(OUT, `${prefix}-${course}-${hole + 1}-${view}.jpg`), type: 'jpeg', quality: 82 });
      await page.evaluate(() => { window.__still = 0; });
    }
  }
  await browser.close();
})();
