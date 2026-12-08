/* Issue #115: Daisy must read as a normal adult when she serves a drink. While she walks the drink to you on the course, in Classic and Family:
   her standing height is 1.55-1.8 m, the camera is at eye level (1.55-1.85 m above the ground, not looking down from the mix camera), and the field of view is the plain 62 or
   an ease toward it, never the chase zoom (#102: 46 / 52) or a stuck override. Headless Chromium over file://, 640x360.
   Run: node tests/serve_scale.test.js   Needs Playwright (require('playwright')); three.js is vendored in vendor/. */
const { chromium } = require('playwright'); const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..') + '/index.html';
let fails = 0;
const ok = (name, pass, info) => { if (!pass) fails++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const mode of ['chaos', 'family']) {
    const ctx = await b.newContext({ viewport: { width: 640, height: 360 } }), p = await ctx.newPage(); p.setDefaultTimeout(300000); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode);
    await p.goto(URL); await p.waitForFunction(() => window.__golf && G.state === 'title');
    await p.waitForFunction(() => !!DAISY.glb || !!DAISY_FAM.glb, null, { timeout: 60000 }).catch(() => {});
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForFunction(() => G.state === 'aim');
    await p.evaluate(() => openDrinks()); await p.waitForFunction(() => G.enc && G.enc.phase === 'menu');
    await p.evaluate(() => { const d = (typeof DRINK_POOL !== 'undefined' ? DRINK_POOL : DRINKS).find(d => d.mix && (!ADULT.alcohol ? !d.alc : true)) || DRINKS[2]; chooseDrink(d); });
    const samples = [];
    await p.waitForFunction(() => G.enc && G.enc.phase === 'serve' && SERVE.on && SERVE.ph === 'give', null, { timeout: 280000 });
    for (let i = 0; i < 3; i++) { samples.push(await p.evaluate(() => { const g = cart.girl, box = new THREE.Box3().setFromObject(g), sz = box.getSize(new THREE.Vector3());
      return { h: +sz.y.toFixed(2), camH: +(cam.pos.y - heightAt(cam.pos.x, cam.pos.z)).toFixed(2), fov: +camera.fov.toFixed(1), ov: G.fovOverride, standing: !!g.userData.standing }; })); await p.waitForTimeout(500); }
    const s = samples[samples.length - 1]; const tag = mode === 'family' ? 'Family' : 'Classic';
    ok(`${tag}: Daisy stands about 1.55-1.8 m tall (was 1.52)`, s.h >= 1.55 && s.h <= 1.8, samples);
    ok(`${tag}: the camera is at eye level while she hands over the drink`, samples.every(x => x.camH >= 1.55 && x.camH <= 1.85), samples);
    ok(`${tag}: no chase zoom or stuck FOV override`, samples.every(x => x.ov === 0 && Math.abs(x.fov - 46) > 1.5 && Math.abs(x.fov - 52) > 1.5), samples);
    ok(`${tag}: no JS errors`, !errs.length, errs);
    await ctx.close();
  }
  await b.close(); console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
})();
