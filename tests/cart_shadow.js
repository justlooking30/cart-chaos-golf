// Cart shadow (#?): close-up stills of the cart's shadow and a frame-time measure. node tests/cart_shadow.js <label>   (writes docs/shots/cart-shadow/<label>-<w>x<h>.png and prints ms per frame)
const { launch } = require('./lib'); const fs = require('fs'), path = require('path');
const LABEL = process.argv[2] || 'after', OUT = path.resolve(__dirname, '..', 'docs', 'shots', 'cart-shadow');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [w, h, phone] of [[390, 844, true], [1280, 720, false]]) {
    process.env.VW = w; process.env.VH = h;
    const { browser, page, log } = await launch(phone ? { device: 'iphone' } : {});
    await page.locator('#driveBtn').click(); await page.waitForFunction(() => G.state === 'drive');
    await page.evaluate(() => { clock.getDelta = function () { this.elapsedTime += 1 / 60; return 1 / 60; }; window.requestAnimationFrame = () => 0; // the test steps frames itself
      cart.v = 0; for (let i = 0; i < 60; i++) frameStep(); });
    const info = await page.evaluate(() => ({ lowq: LOWQ, type: renderer.shadowMap.type, map: sun.shadow.mapSize.x, half: sun.shadow.camera.right, pos: [cart.pos.x, cart.pos.z], dpr: renderer.getPixelRatio() }));
    // a close look at the cart and its shadow: the camera a few yards off the cart, looking down at it
    await page.evaluate(() => { window.__look = () => { const p = cart.pos, f = fwdOf(cart.h), r = rightOf(cart.h); cam.pos.set(p.x + r.x * 5 - f.x * 2, p.y + 4.2, p.z + r.z * 5 - f.z * 2); const dx = p.x - cam.pos.x, dz = p.z - cam.pos.z, dy = p.y + .5 - cam.pos.y; cam.yaw = Math.atan2(-dx, -dz); cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); cam.roll = 0; camera.position.copy(cam.pos); camera.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ'); }; });
    await page.evaluate(() => { __look(); renderer.render(scene, camera); });
    await page.screenshot({ path: path.join(OUT, `${LABEL}-${w}x${h}.png`) });
    // frame time: the whole frame step + render with the camera on the cart, 240 frames after a 30-frame warm-up
    const runs = []; for (let k = 0; k < 5; k++) runs.push(await page.evaluate(() => { for (let i = 0; i < 20; i++) frameStep(); const gl = renderer.getContext(), t0 = performance.now(); for (let i = 0; i < 120; i++) frameStep(); gl.finish(); return (performance.now() - t0) / 120; })); // five runs of 120 frames, the median
    const ms = runs.sort((x, y) => x - y)[2];
    console.log(`${LABEL} ${w}x${h}`, JSON.stringify(info), 'ms/frame (median of 5)', ms.toFixed(2), 'fps', (1000 / ms).toFixed(0), log.errors.length ? log.errors : '');
    await browser.close();
  }
})();
