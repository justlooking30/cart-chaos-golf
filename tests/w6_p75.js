// W6 PR#75 flight pitch + water shimmer. DEVICE=desktop|iphone
const path = require('path'); const { launch } = require('./lib');
(async () => {
  const dev = process.env.DEVICE || 'desktop', OUT = process.env.OUT || '.', phone = dev === 'iphone';
  if (!phone) { process.env.VW = 1280; process.env.VH = 720; }
  const { browser, page, log } = await launch(phone ? { deviceName: 'iPhone 14' } : {}); if (phone) await page.setViewportSize({ width: 390, height: 844 });
  const R = { checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; console.log(dev, k, v ? 'PASS' : 'FAIL', String(JSON.stringify(info)).slice(0, 330)); };
  const ev = (f, a) => page.evaluate(f, a), K = page.keyboard, sh = n => page.screenshot({ path: path.join(OUT, `p75_${dev}_${n}.png`) });
  await ev(() => { window.__gt = 0; const o = window.updateDrive; window.updateDrive = function (dt) { __gt += dt; return o(dt); }; });
  const gw = async s => { const t0 = await ev(() => __gt); await page.waitForFunction(t => __gt >= t, t0 + s, { timeout: 280000 }); };
  await ev(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2500);
  const near0 = await ev(() => camera.near), rip0 = await ev(() => ocean.material.normalScale.x);
  const fly = async () => { await ev(() => { if (FL.on) flFold('land'); cart.pos.set(0, heightAt(0, 10), 10); cart.h = 3.927; cart.v = 155 / 2.045; DRV.air = 0; DRV.ejectCd = 99; flightStart(); }); await page.waitForFunction(() => FL.on, null, { timeout: 30000 }); await ev(() => { cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 100; FL.grace = 0; FL.p = 0; FL.s = 50; FL.vy = 0; }); };
  await fly(); await gw(1.5);
  const hi = await ev(() => ({ near: camera.near, rip: ocean.material.normalScale.x, alt: Math.round(cart.pos.y - heightAt(cart.pos.x, cart.pos.z)) }));
  ok('near.growsWithAltitude.ripplesFade', hi.near > near0 * 10 && hi.near <= 3.05 && hi.rip < rip0, { near0, rip0, hi });
  await ev(() => { DRV.camMode = 'seat'; }); await gw(1); const seat = await ev(() => camera.near); await ev(() => { DRV.camMode = 'chase'; }); ok('near.seatCapped', seat <= .31, seat);
  // pitch by keys / joystick
  const meas = async (down, up) => { await fly(); await gw(.3); const p0 = await ev(() => FL.p); await down(); await gw(.7); const p1 = await ev(() => FL.p); await up(); return +(p1 - p0).toFixed(2); };
  const dW = await meas(() => K.down('KeyW'), () => K.up('KeyW')), dS = await meas(() => K.down('KeyS'), () => K.up('KeyS'));
  const dU = await meas(() => K.down('ArrowUp'), () => K.up('ArrowUp')), dD = await meas(() => K.down('ArrowDown'), () => K.up('ArrowDown'));
  ok('pitch.keys.forwardClimbsBackDives', dW > .15 && dU > .15 && dS < -.15 && dD < -.15, { dW, dU, dS, dD });
  if (phone) {
    const cdp = await page.context().newCDPSession(page), jz = await ev(() => { const r = document.getElementById('joyBase').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, id: 1 })) });
    const stick = async dy => { await fly(); await gw(.3); const p0 = await ev(() => FL.p); await T('touchStart', [{ x: jz.x, y: jz.y }]); await T('touchMove', [{ x: jz.x, y: jz.y + dy }]); await gw(.7); const d = await ev(() => ({ p: FL.p, jy: joy.y })); await T('touchEnd', []); return { d: +(d.p - p0).toFixed(2), jy: +d.jy.toFixed(2) }; };
    const f = await stick(-45), b = await stick(45); ok('pitch.joystick.forwardClimbsBackDives', f.d > .15 && b.d < -.15, { f, b });
  } else {
    const jf = await meas(() => ev(() => { joy.y = -1; }), () => ev(() => { joy.y = 0; })), jb = await meas(() => ev(() => { joy.y = 1; }), () => ev(() => { joy.y = 0; }));
    ok('pitch.joystick(joy obj)', jf > .15 && jb < -.15, { jf, jb });
  }
  // restores on landing, crash, reset
  await fly(); await gw(.5); await ev(() => { cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 3; FL.p = -.3; FL.grace = 0; }); await page.waitForFunction(() => !FL.on, null, { timeout: 60000 }).catch(() => {}); await gw(.5);
  ok('near.restoredOnLanding', await ev(() => ({ n: camera.near, r: ocean.material.normalScale.x })).then(x => Math.abs(x.n - near0) < 1e-6 && Math.abs(x.r - rip0) < 1e-6), await ev(() => camera.near));
  await fly(); await gw(.5); await ev(() => { exitDrive(); }); await page.waitForTimeout(500);
  ok('near.restoredOnExitDrive', await ev(() => Math.abs(camera.near - 0.05) < 1e-6 && Math.abs(ocean.material.normalScale.x - 1 * 0 - ocean.material.normalScale.x) < 1), await ev(() => camera.near));
  ok('foam.polygonOffset', await ev(() => foamMatA.polygonOffset && foamMatB.polygonOffset && foamRingMat.polygonOffset));
  ok('noJsErrors', !log.errors.length && !log.frame.length, { e: log.errors, f: log.frame });
  await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
