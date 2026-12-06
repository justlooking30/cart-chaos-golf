// Daisy's swimsuit: outfit swaps while the cart is a boat and back on land; shoes/socks hide, bare feet show; GLB load time; seating; no errors.
const { launch, shot } = require('./lib'); const fs = require('fs'), path = require('path');
(async () => {
  const { browser, page, log } = await launch(), R = { checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const t0 = Date.now();
  await page.waitForFunction(() => window.__golf); const tLoaded = Date.now() - t0;
  await page.evaluate(() => { ensureDaisyModel(); });
  const t1 = Date.now(); await page.waitForFunction(() => DAISY.glb, null, { timeout: 90000 }).catch(() => {}); R.glbLoadMs = Date.now() - t0;
  ok('glb.loads', await page.evaluate(() => !!DAISY.glb), { ms: R.glbLoadMs });
  const sets = await page.evaluate(() => { const o = DAISY.glb.outfits; return o ? { golf: o.golf.map(m => m.name), swim: o.swim.map(m => m.name) } : null; });
  ok('outfits.defined', sets && sets.golf.length && sets.swim.length, sets);
  const vis = () => page.evaluate(() => { const o = DAISY.glb.outfits; return { outfit: _outfit, golf: o.golf.map(m => m.visible), swim: o.swim.map(m => m.visible), boat: DRV.boat, flash: _flash ? +_flash.style.opacity : null }; });
  const save = async name => { const d = await page.evaluate(() => { const { renderer, scene } = __golf; const c = new THREE.PerspectiveCamera(35, renderer.domElement.width / renderer.domElement.height, .1, 200); const g = cart.group; c.position.copy(g.localToWorld(new V3(2.6, 1.15, -.1))); c.lookAt(g.localToWorld(new V3(0, .95, -.1))); renderer.render(scene, c); return renderer.domElement.toDataURL('image/png'); });
    fs.writeFileSync(path.join(__dirname, 'shots', `16_swim_${name}.png`), Buffer.from(d.split(',')[1], 'base64')); };
  const hipSeat = () => page.evaluate(() => { const u = cart.girl.userData, top = cart.group.localToWorld(new V3(0, CARTSEAT.top, -.12)).y, p = new V3(); (DAISY.glb && DAISY.glb.bones.pelvis ? DAISY.glb.bones.pelvis : u.pelvis).getWorldPosition(p); return +(p.y - top).toFixed(3); });
  // on the golf course: golf outfit
  await page.evaluate(() => startGame()); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(800);
  const g0 = await vis(); ok('golf.land.golfOutfit', g0.outfit === 'golf' && g0.golf.every(v => v) && g0.swim.every(v => !v), g0);
  await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => DAISY.glb, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2000);
  const d0 = await vis(); ok('drive.land.golfOutfit', d0.outfit === 'golf' && d0.golf.every(v => v) && d0.swim.every(v => !v) && !d0.boat, d0);
  const hipLand = await hipSeat(); await save('land_before');
  // find deep water and drop the cart in
  const water = await page.evaluate(() => { let best = null; for (let x = -400; x <= 400; x += 20) for (let z = -400; z <= 400; z += 20) { const lv = waterLevelAt(x, z); if (lv === null) continue; const h = heightAt(x, z); if (h < lv - 1.2 && (!best || h < best.h)) best = { x, z, lv, h }; } window.__water = best; return best; });
  ok('water.found', !!water, water);
  const cycles = [];
  for (let c = 0; c < 2; c++) {
    await page.evaluate(() => { const w = __water; cart.pos.set(w.x, w.lv + 1.5, w.z); cart.v = 0; cart.vy = -3; DRV.air = .05; });
    await page.waitForFunction(() => DRV.boat, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1200); const sw = await vis(); const hipBoat = await hipSeat();
    if (c === 0) await save('boat');
    // on land again: put the cart on dry ground
    const land = await page.evaluate(() => { for (let r = 10; r < 600; r += 10) for (let a = 0; a < 6.28; a += .4) { const x = __water.x + Math.cos(a) * r, z = __water.z + Math.sin(a) * r, lv = waterLevelAt(x, z); if (lv === null && surfAt(x, z) !== 'water' && heightAt(x, z) > __water.lv + .6) { cart.pos.set(x, heightAt(x, z) + 1, z); cart.v = 0; cart.vy = 0; DRV.air = .05; return { x, z }; } } return null; });
    await page.waitForFunction(() => !DRV.boat, null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(1200);
    const back = await vis(); if (c === 0) await save('land_after');
    cycles.push({ swim: sw, hipBoat, landFound: !!land, back });
  }
  const sw0 = cycles[0].swim, golfNames = sets ? sets.golf : [], swimNames = sets ? sets.swim : [];
  ok('boat.swimsuitOn.golfPartsHidden', cycles.every(c => c.swim.boat && c.swim.outfit === 'swim' && c.swim.swim.every(v => v) && c.swim.golf.every(v => !v)), cycles.map(c => ({ outfit: c.swim.outfit, golf: c.swim.golf, swim: c.swim.swim })));
  ok('boat.shoesSocksHidden.feetShown', cycles.every(c => golfNames.every((n, i) => !c.swim.golf[i]) && swimNames.some((n, i) => /feet/i.test(n) && c.swim.swim[i])), { golfNames, swimNames });
  ok('land.golfOutfitBack', cycles.every(c => c.landFound && !c.back.boat && c.back.outfit === 'golf' && c.back.golf.every(v => v) && c.back.swim.every(v => !v)), cycles.map(c => c.back));
  ok('seating.holdsInBoat', cycles.every(c => c.hipBoat > .04 && c.hipBoat < .25) && hipLand > .04 && hipLand < .25, { hipLand, hipBoat: cycles.map(c => c.hipBoat) });
  R.cycles = cycles; R.errors = log.errors; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.frameErrors = log.frame;
  console.log(JSON.stringify(R)); await browser.close();
})();
