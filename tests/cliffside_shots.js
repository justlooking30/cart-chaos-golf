// Screenshots of Cliffside Links holes 4-9 (#143): the tee view and a high camera looking down the hole. Writes docs/shots/cliffside-nine/holeN-tee.png and holeN-high.png.
//   node tests/cliffside_shots.js [first] [last]    (hole numbers, default 4 9)
const { launch } = require('./lib'); const fs = require('fs'), path = require('path');
(async () => {
  const [, , a, b] = process.argv, from = +(a || 4), to = +(b || 9), out = path.join(__dirname, '..', 'docs', 'shots', 'cliffside-nine'); fs.mkdirSync(out, { recursive: true });
  const phone = !!process.env.PHONE, { browser, page, log } = await launch(phone ? { device: 'iphone' } : {}); // PHONE=1: iPhone 14 portrait, files get a -phone suffix
  if (!phone) await page.setViewportSize({ width: 960, height: 540 });
  for (let n = from; n <= to; n++) {
    await page.evaluate(n => { G.course = 'coast'; G.len = 'full9'; G.quick = false; G.hole = n - 1; G.scores = []; startHole(); $('title').classList.add('hidden'); }, n);
    for (let i = 0; i < 8; i++) await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(out, `hole${n}-tee${phone ? '-phone' : ''}.png`) });
    await page.evaluate(() => { // a high camera: up behind the tee, looking down the line of the hole (the first fairway bend or the pin, whichever is nearer)
      const c = __golf.cam, f = H.fairway[Math.min(2, H.fairway.length - 1)], tx = H.par === 3 ? H.pin[0] : f[0], tz = H.par === 3 ? H.pin[1] : f[1];
      c.pos.set(-10, 55, -42); const dx = tx - c.pos.x, dz = tz - c.pos.z; c.yaw = yawTo(dx, dz); c.pitch = -.32; c.roll = 0; G.state = 'idle';
    });
    for (let i = 0; i < 6; i++) await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(out, `hole${n}-high${phone ? '-phone' : ''}.png`) });
    if (phone) continue; // (the plan view does not depend on the screen)
    const plan = await page.evaluate(() => { const T = H.texData, c = document.createElement('canvas'); c.width = T.w; c.height = T.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(T.data), T.w, T.h), 0, 0);
      const o = document.createElement('canvas'); o.width = T.w; o.height = T.h; const g = o.getContext('2d'); g.translate(0, T.h); g.scale(1, -1); g.drawImage(c, 0, 0); // tee at the bottom, the ocean on the right
      return o.toDataURL('image/png'); });
    fs.writeFileSync(path.join(out, `hole${n}-plan.png`), Buffer.from(plan.split(',')[1], 'base64'));
  }
  console.log(log.errors.length ? 'ERRORS ' + log.errors.join('\n') : 'ok'); await browser.close();
})();
