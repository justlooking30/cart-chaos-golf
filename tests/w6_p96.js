// W6 PR#96 ocean. VP=phone|desktop  Q=high|low. Checks shader compile, no http, near plane, shoreline bake, still screenshots (course holes + flight altitudes).
const path = require('path'); const { launch } = require('./lib');
(async () => {
  const vp = process.env.VP || 'desktop', q = process.env.Q || 'high', OUT = process.env.OUT || '.', phone = vp === 'phone', tag = `${vp}_${q}`;
  if (!phone) { process.env.VW = 1280; process.env.VH = 720; }
  const { browser, page, log } = await launch(phone ? { deviceName: 'iPhone 14' } : {}); if (phone) await page.setViewportSize({ width: 390, height: 844 });
  const gl = []; page.on('console', m => { const t = m.text(); if (/WebGL|THREE\.WebGL|shader|GLSL|program/i.test(t) && (m.type() === 'error' || m.type() === 'warning')) gl.push(t.slice(0, 300)); });
  const ev = (f, a) => page.evaluate(f, a), K = page.keyboard, sh = n => page.screenshot({ path: path.join(OUT, `p96_${tag}_${n}.png`) });
  const ok = (k, v, i) => console.log(tag, k, v ? 'PASS' : 'FAIL', i === undefined ? '' : String(JSON.stringify(i)).slice(0, 280));
  await ev(q => { localStorage.setItem('ccg-quality', q); }, q); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => LOAD.finished, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(1500);
  await ev(() => { window.__gt = 0; const o = window.updateDrive; window.updateDrive = function (dt) { __gt += dt; return o(dt); }; });
  const gw = async s => { const t0 = await ev(() => __gt); await page.waitForFunction(t => __gt >= t, t0 + s, { timeout: 280000 }); };
  // 1. coastal golf holes (The Leap = hole index 1) : ocean plane + bake
  await ev(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(2500); await sh('hole0_tee');
  const o1 = await ev(() => ({ cls: ocean.material.type, vis: ocean.visible, depthOn: oceanU.uDepthOn.value, rect: oceanU.uRect.value.toArray().map(x => Math.round(x)), near: camera.near, lowq: LOWQ, prog: renderer.info.programs.length }));
  ok('hole0: ocean is a ShaderMaterial, shoreline depth baked', o1.cls === 'ShaderMaterial' && o1.vis && o1.depthOn === 1 && Math.abs(o1.near - .2) < .01 && o1.lowq === (q === 'low'), o1);
  await ev(() => { loadHole(1, {}); }); await page.waitForTimeout(3000); await sh('leap_tee'); ok('leap: depth baked', await ev(() => oceanU.uDepthOn.value === 1));
  // 2. Free Drive beach + flight views
  await ev(() => { exitDrive && 0; }); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => LOAD.finished, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(1000);
  await ev(() => { window.__gt = 0; const o = window.updateDrive; window.updateDrive = function (dt) { __gt += dt; return o(dt); }; });
  await ev(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(3000); await sh('drive_start');
  // face the sea: find coast x at current z
  const coast = await ev(() => { let best = null; for (let x = -300; x <= 600; x += 10) { const lv = waterLevelAt(x, 10); if (lv !== null && heightAt(x, 10) < lv - 1) { best = x; break; } } return best; });
  await ev(c => { DRV.ejectCd = 99; cart.pos.set(c - 40, heightAt(c - 40, 10), 10); cart.h = Math.PI / 2; cart.v = 0; }, coast); await page.waitForTimeout(1500); await sh('beach');
  for (const alt of [60, 120]) {
    await ev(c => { if (FL.on) flFold('land'); cart.pos.set(c - 60, heightAt(c - 60, 10), 10); cart.h = Math.PI / 2; cart.v = 160 / 2.045; DRV.air = 0; DRV.ejectCd = 99; flightStart(); }, coast);
    await page.waitForFunction(() => FL.on, null, { timeout: 30000 }); await ev(a => { cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + a; FL.grace = 0; FL.p = 0; FL.s = 40; FL.vy = 0; }, alt); await gw(1.2); await sh('fly' + alt);
    const f = await ev(() => ({ near: camera.near, rip: oceanU.uRip.value, on: FL.on, alt: Math.round(cart.pos.y - heightAt(cart.pos.x, cart.pos.z)) })); ok('flight ' + alt + ' m: still flying, near plane grew, ripples faded', f.on && f.near > .2 && f.rip < 1, f);
  }
  await ev(() => { cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 3; FL.p = -.3; FL.grace = 0; }); await page.waitForFunction(() => !FL.on, null, { timeout: 60000 }).catch(() => {}); await gw(.5);
  ok('after landing: near plane and ripples restored', await ev(() => Math.abs(camera.near - .2) < 1e-6 && oceanU.uRip.value === 1), await ev(() => ({ n: camera.near, r: oceanU.uRip.value })));
  const fe = await ev(() => { const g = renderer.getContext(); return g.getError(); }); ok('no GL error', fe === 0, fe);
  ok('no shader/program warnings or errors', !gl.length, gl);
  ok('0 http requests (blocked count)', !log.aborted.length && !log.failed.length, { a: log.aborted, f: log.failed });
  ok('noJsErrors', !log.errors.length && !log.frame.length, { e: log.errors, f: log.frame }); await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
