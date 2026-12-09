// Takes the tee view and a high view of each new Parkland hole (4-9) into docs/shots/parkland-nine/. Run: node tools/parkland_shots.js
const { launch } = require('../tests/lib'); const path = require('path'); const fs = require('fs');
const out = path.join(__dirname, '..', 'docs', 'shots', 'parkland-nine'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const { browser, page } = await launch(); await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => { document.querySelector('.courseBtn[data-course=parkland]').click(); setLen('full9'); });
  const only = +process.argv[2] || 0; // optional: just one hole (4-9)
  for (let i = 3; i < 9; i++) { if (only && i !== only - 1) continue;
    await page.evaluate(i => { document.getElementById('title').classList.add('hidden'); document.getElementById('hud').classList.remove('hidden'); G.course = 'parkland'; G.len = 'full9'; G.vsPaul = false; G.hole = i; startHole(); }, i);
    await page.waitForFunction(() => __golf.G.state === 'aim'); await page.evaluate(() => { document.getElementById('msg').style.opacity = 0; }); await page.waitForTimeout(1500); // (the hole banner is hidden so the view is clear)
    const n = `hole${i + 1}`; await page.screenshot({ path: path.join(out, n + '-tee.jpg') });
    await page.evaluate(() => { document.getElementById('hud').classList.add('hidden'); const my = Math.max(...H.fairway.map(q => q[1]), H.pin[1]), cx = H.pin[0] / 2, cz = my / 2, y = my * .8 + 40; // a high camera over the middle of the hole, looking down the line of play
      const r = __golf.renderer, orig = r.__o || (r.__o = r.render.bind(r)); r.render = (sc, cam) => { cam.position.set(cx, y, cz - y * .55); cam.rotation.order = 'YXZ'; cam.rotation.set(-1.05, Math.PI, 0); orig(sc, cam); }; });
    await page.waitForTimeout(2500); await page.screenshot({ path: path.join(out, n + '-high.jpg') });
    await page.evaluate(() => { __golf.renderer.render = __golf.renderer.__o; });
  }
  await browser.close();
})();
