// Cart shadow (#?): close-up stills of the cart's shadow and a frame-time measure. node tests/cart_shadow.js <label>   (writes docs/shots/cart-shadow/<label>-<w>x<h>.png and prints ms per frame)
const { launch } = require('./lib'); const fs = require('fs'), path = require('path');
const LABEL = process.argv[2] || 'after', OUT = path.resolve(__dirname, '..', 'docs', 'shots', 'cart-shadow');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
// The shadow box must not pop when the cart comes into view: scenery shadows (the long tree shadow by the tee) are compared before and after the cart moves, with the cart itself behind the camera (not in the frame).
async function popCheck(w, h, phone) {
  process.env.VW = w; process.env.VH = h;
  const { browser, page, log } = await launch(phone ? { device: 'iphone' } : {});
  await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
  await page.evaluate(() => { clock.getDelta = function () { return 1 / 60; }; /* (elapsedTime stays put: flags, grass and trees are frozen, so only the shadow can change a pixel) */ window.requestAnimationFrame = () => 0; G.paused = false; for (let i = 0; i < 30; i++) frameStep();
    window.__cartAt = d => { const f = fwdOf(cam.yaw); cart.group.visible = true; cart.active = false; cart.v = 0; cart.pos.set(cam.pos.x - f.x * d, 0, cam.pos.z - f.z * d); cart.pos.y = heightAt(cart.pos.x, cart.pos.z); cart.group.position.copy(cart.pos); };
    window.__grab = () => { const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); frameStep(); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    window.__diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n / (a.length / 4); }; });
  const r = await page.evaluate(() => { const out = {}; const settle = (d, n = 150) => { __cartAt(d); for (let i = 0; i < n; i++) frameStep(); };
    settle(47); const A = __grab(); out.box47 = sun.shadow.camera.right;
    { const C = (settle(47, 90), __grab()); out.ctrl90 = __diff(A, C); let pv = C, wc = 0; for (let i = 0; i < 120; i++) { const g = __grab(); wc = Math.max(wc, __diff(pv, g)); pv = g; } out.ctrlWorstFrame = wc; } // control: the same time passing with the cart staying put (flags, grass and trees animate: that is main's own change)
    settle(43, 90); const B = __grab(); out.d47to43 = __diff(A, B); out.box43 = sun.shadow.camera.right;
    // and the crossing itself: tighten (under 40 yd), sampling every frame for the biggest single-frame change while it eases
    settle(47); let prev = __grab(), worst = 0, tot = 0; __cartAt(35); for (let i = 0; i < 120; i++) { const g = __grab(); worst = Math.max(worst, __diff(prev, g)); prev = g; } out.tightenWorstFrame = worst; out.tightenTotal = __diff(A, prev); out.box35 = sun.shadow.camera.right;
    __cartAt(55); for (let i = 0; i < 150; i++) frameStep(); out.widen = sun.shadow.camera.right; return out; });
  console.log(`${w}x${h}`, JSON.stringify(r), log.errors.length ? log.errors : '');
  ok(r.d47to43 < r.ctrl90 + .003, `${w}x${h}: the cart moving 47 to 43 yd from the camera changes ${(r.d47to43 * 100).toFixed(2)}% of the frame; the same time passing with no cart move changes ${(r.ctrl90 * 100).toFixed(2)}% (must stay within 0.3% of that)`);
  ok(r.tightenWorstFrame < r.ctrlWorstFrame + .008, `${w}x${h}: while the box tightens (cart at 35 yd) no single frame changes more than ${(r.tightenWorstFrame * 100).toFixed(2)}% (ordinary frame-to-frame change ${(r.ctrlWorstFrame * 100).toFixed(2)}%; must stay within 0.8% of that: a gradual morph over about 0.8 s, where the old sudden swap changed about 2% in one frame)`);
  ok(r.box43 === 65 && r.box35 === 30 && r.widen === 65, `${w}x${h}: the box is wide at 43 yd (hysteresis), tight at 35 yd, wide again at 55 yd`);
  await browser.close();
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  if (process.argv[3] === 'pop') { await popCheck(1280, 720, false); await popCheck(390, 844, true); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0); }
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
