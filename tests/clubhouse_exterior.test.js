// The Kittiwake Links clubhouse exterior (#183). Run: node tests/clubhouse_exterior.test.js   (GAME_ROOT optional; software GL)
// It stands behind Cliffside's first tee as scenery (not in Free Drive). Checks: it exists on hole 1 in Classic and Family and is light (triangles, meshes, shadows,
// a cheaper LOWQ build); it is not on Parkland, the range or other holes; it never hides the ball or the pin from the tee-shot camera and is not even in view of it; a tee
// shot flies clear of it; a cart driven at it in Free Drive stops or slides round without ever entering it; Daisy's chase cart started behind it does not get stuck;
// the title camera frames it; nothing logs "stuck in" (stateWatchdog) or throws.
const { launch, reloadKeepStorage, noRender } = require('./lib'); const fs = require('fs'), path = require('path');
let fails = 0; const ok = (c, m, info) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!c) fails++; };
const bad = log => [...log.errors, ...log.frame, ...log.console.filter(c => /stuck in/.test(c))]; // ("non-finite cart state - reset" also shows up in the chase's arrive phase on the unmodified game, with the clubhouse switched off: not counted here);
const startGolf = async page => { await page.evaluate(() => { try { localStorage.setItem('ccg-guided', 'done'); } catch (e) {} document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 }); };

// does the segment a -> b (world points) pass through the clubhouse's meshes?
const SEG = `(a, b) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize(); const rc = new THREE.Raycaster(new THREE.Vector3(...a), d, 0, L); return rc.intersectObject(CLUB.glb ? CLUB.glb.root : CLUB.group, true).length; }`;
const LOADED = page => page.waitForFunction(() => CLUB.on && CLUB.glb, null, { timeout: 240000 }); // the modelled clubhouse loads in the background after the cart and Daisy

(async () => {
  // 1. Classic: on the title, on hole 1, light, shadows only on the main mass
  let s = await launch({ mode: 'chaos' }); let { page, log } = s;
  await page.waitForTimeout(1500);
  let t = await page.evaluate(() => ({ course: G.course, hole: H.name, solids: CLUB.solids.length, standIn: CLUB.on && !CLUB.glb, tris0: CLUB.tris, lowq: LOWQ }));
  ok(t.course === 'coast' && t.hole === "Gull's Rest", 'the default course is Cliffside and the title shows its hole 1', t);
  ok(t.solids > 20, 'the clubhouse is built on the title (Cliffside hole 1) with solid colliders; a procedural stand-in shows until the model loads', t);
  await LOADED(page);
  t = await page.evaluate(() => { const r = CLUB.glb.root, m = []; r.traverse(o => { if (o.isMesh) m.push(o); }); const vis = m.filter(o => o.visible), mats = new Set(vis.map(o => o.material.uuid)); const names = n => m.filter(o => o.name.startsWith(n));
    const tri = a => a.reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0);
    return { on: CLUB.on, tris: CLUB.tris, near: tri(names('near_')), hi: tri(names('hi_')), far: tri(names('far_')), drawn: vis.length, mats: mats.size, cast: m.filter(o => o.castShadow).map(o => o.name), scale: r.scale.x, standInHidden: CLUB.group.children.filter((c, i) => i !== 3).every(c => !c.visible),
      door: window.CCG_CLUBHOUSE_DOOR, rot: CLUB.rot, cx: CLUB.cx, cz: CLUB.cz, coast: coastX(CLUB.cz), lowq: LOWQ, lod: CLUB.lod }; });
  const size = fs.statSync(path.join(__dirname, '..', 'models', 'clubhouse.glb')).size, jsSize = fs.statSync(path.join(__dirname, '..', 'models', 'clubhouse.glb.js')).size;
  ok(t.on && t.near > 12000 && t.near < 40000, 'the Blender model is rendered at full detail: ' + Math.round(t.near) + ' triangles near (+' + Math.round(t.hi) + ' small detail), ' + Math.round(t.far) + ' far', t);
  ok(size > 1.0e6 && size < 2.6e6, 'models/clubhouse.glb is in the cart\'s size range (' + (size / 1e6).toFixed(2) + ' MB, ' + (jsSize / 1e6).toFixed(2) + ' MB as .glb.js)', { size, jsSize });
  ok(t.mats <= 20 && t.drawn <= 36, 'few draw calls: ' + t.drawn + ' meshes with ' + t.mats + ' materials in view', t);
  ok(t.far < 4000 && t.far < t.near / 4, 'a far version is very simple (' + Math.round(t.far) + ' triangles)', t);
  ok(t.cast.length >= 3 && t.cast.every(n => /^near_(wall|roof|stone|wood)$/.test(n)), 'only the main mass casts a shadow (' + t.cast.join(', ') + ')', t);
  ok(t.standInHidden, 'the stand-in is hidden once the model is in (only its path stays)', t);
  ok(Math.abs(Math.sin(t.rot)) > .8 && t.coast - t.cx > 25 && t.coast - t.cx < 45, 'its front (veranda and patio) faces the sea: front vector x ' + Math.sin(t.rot).toFixed(2) + ', cliff edge ' + (t.coast - t.cx).toFixed(0) + ' yd beyond its middle', t);
  ok(t.door && Math.abs(t.door.yaw - Math.atan2(-Math.sin(t.rot), -Math.cos(t.rot))) < 1e-6 && t.door.r >= 10 && Math.hypot(t.door.x - t.cx, t.door.z - t.cz) < 8, 'the front door hook window.CCG_CLUBHOUSE_DOOR is set to the door (' + (t.door ? [t.door.x, t.door.z, t.door.yaw].map(v => v.toFixed(1)).join(', ') : 'missing') + ')', t.door);
  const frame = await page.evaluate(() => { // the title camera shows it: its middle projects onto the screen, in front of the lens
    camera.updateMatrixWorld(true); const v = new V3(CLUB.cx, CLUB.pad + 4, CLUB.cz).project(camera), f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let any = false; CLUB.glb.root.traverse(o => { if (o.isMesh && o.visible && f.intersectsSphere(new THREE.Sphere().copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld))) any = true; });
    return { x: v.x, y: v.y, z: v.z, inView: any };
  });
  ok(frame.inView && Math.abs(frame.x) < 1 && Math.abs(frame.y) < 1 && frame.z < 1, 'the title camera frames the clubhouse', frame);
  const zone = await page.evaluate(() => trees.filter(x => !x.solid && clubClear(x.x, x.z, 0)).length);
  ok(zone === 0, 'no tree grows on the clubhouse lawn', zone);

  // 2. hole 1 tee: the aim camera never sees it, and it never hides the ball or the pin
  await startGolf(page); await LOADED(page);
  const aim = await page.evaluate(`(() => { (CLUB.glb ? CLUB.glb.root : CLUB.group).updateMatrixWorld(true); const seg = ${SEG}, out = { rays: 0, blocked: 0, visible: 0, bad: [] }, pin = H.pinV, top = [pin.x, pin.y + 3, pin.z];
    for (let dy = -1.2; dy <= 1.201; dy += .2) { const yaw = G.aimYaw + dy, c = aimCamFor(G.ball, yaw), p = [c.pos.x, c.pos.y, c.pos.z];
      for (const tg of [[G.ball.x, G.ball.y, G.ball.z], [pin.x, pin.y, pin.z], top]) { out.rays++; if (seg(p, tg)) { out.blocked++; out.bad.push([+dy.toFixed(1), tg.map(Math.round)]); } }
      const cam3 = new THREE.PerspectiveCamera(62, 16 / 9, .2, 3000); cam3.position.copy(c.pos); cam3.rotation.set(c.pitch, yaw, 0, 'YXZ'); cam3.updateMatrixWorld(true);
      const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam3.projectionMatrix, cam3.matrixWorldInverse));
      if (Math.abs(dy) <= .6) { let any = false; const v = new THREE.Vector3(); const ms = []; CLUB.glb.root.traverse(o => { if (o.isMesh && !o.name.startsWith('far_')) ms.push(o); }); for (const m of ms) { m.updateWorldMatrix(true, false); const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count && !any; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); if (fr.containsPoint(v)) any = true; } } if (any) out.visible++; } }
    out.on = CLUB.on; out.yaw = G.aimYaw; return out; })()`);
  ok(aim.on, 'the clubhouse is on hole 1 when the round starts', aim);
  ok(aim.blocked === 0 && aim.rays > 30, 'nothing of it sits between the tee-shot camera and the ball, the pin or the flag (' + aim.rays + ' sight lines, aim yaw +-1.2)', aim);
  ok(aim.visible === 0, 'it is not in view of the tee-shot camera (it is behind the tee), for aim up to 0.6 rad either side', aim);

  // 3. a tee shot flies clear of it (and nothing is hit-tested into it)
  await page.evaluate(() => { window.__hit = false; window.__min = 1e9; setInterval(() => { if (G.sim && [...G.sim.hitTrees].some(x => x.solid)) __hit = true; for (const c of CLUB.solids) { if (G.ball.y - c.y < c.h) __min = Math.min(__min, Math.hypot(G.ball.x - c.x, G.ball.z - c.z) - c.tr); } }, 16); });
  await page.evaluate(() => { const d = d2(G.ball, H.pinV), c = CLUBS[G.club]; __golf.hit(Math.min(1, d / c.carry), 0); });
  await page.waitForFunction(() => G.state !== 'flight', null, { timeout: 180000 });
  const fl = await page.evaluate(() => ({ hit: __hit, min: __min, st: G.state }));
  ok(!fl.hit && fl.min > 5, 'a tee shot flies clear of the clubhouse (closest it came: ' + Math.round(fl.min) + ' yd from a collider)', fl);

  // 4. a chase: Daisy's cart starts behind the clubhouse, the player stands in front; she must not enter it and must not get stuck
  await page.evaluate(() => { backToTitle(); }); await page.waitForTimeout(300); await startGolf(page);
  await page.evaluate(() => __golf.hit(0.9, -0.25)); await page.waitForFunction(() => G.state === 'chase', null, { timeout: 180000 });
  await page.waitForFunction(() => G.enc && G.enc.phase === 'hunt', null, { timeout: 180000 });
  await noRender(page, true);
  await page.evaluate(() => { const w = clubLocal(0, -12), p = clubLocal(0, 24); cart.pos.set(w.x, heightAt(w.x, w.z), w.z); cart.v = 0; cart.stall = 0; cart.h = Math.PI;
    player.pos.set(p.x, heightAt(p.x, p.z), p.z); G.enc.noSlow = true; window.__ch = { min: 1e9, clr: 1e9, best: 1e9, t: 0 };
    window.__chi = setInterval(() => { if (!G.enc || G.state !== 'chase') return; const c = __ch; c.t++; c.best = Math.min(c.best, d2(cart.pos, player.pos)); for (const s of CLUB.solids) c.clr = Math.min(c.clr, Math.hypot(cart.pos.x - s.x, cart.pos.z - s.z) - s.tr); }, 50); });
  await page.waitForFunction(() => __ch.best < 6 || G.state !== 'chase' || __ch.t > 900, null, { timeout: 120000, polling: 200 });
  const ch = await page.evaluate(() => ({ best: __ch.best, clr: __ch.clr, ticks: __ch.t, st: G.state }));
  ok(ch.clr > .3, 'Daisy\'s chase cart never drives into the clubhouse (closest to a collider edge: ' + ch.clr.toFixed(2) + ' yd)', ch);
  ok(ch.best < 6 || ch.st !== 'chase', 'she gets round it to the player instead of sticking (closest ' + ch.best.toFixed(1) + ' yd, ' + ch.st + ')', ch);
  await noRender(page, false);
  ok(!bad(log).length, 'no errors or "stuck in" warnings after a tee shot and a chase', bad(log));
  await s.browser.close();

  // 5. Driving: the cart you steal in a chase (movePlayer, driving) and Daisy's own cart (cartDrive) stop at it or slide round, never enter it, never go NaN, and can back away.
  //    (Free Drive has no clubhouse: its runway must stay clear, tests/flight_regression.js drives 120 mph straight back from the start.)
  s = await launch({ mode: 'chaos' }); ({ page, log } = s);
  await page.waitForTimeout(800); await startGolf(page); await noRender(page, true);
  const stats = `(lx, lz, hd) => { const w = clubLocal(lx, lz); cart.pos.set(w.x, heightAt(w.x, w.z), w.z); cart.h = Math.PI + CLUB.rot + hd; cart.v = 0; cart.vy = 0; cart.stall = 0; cart.active = 'drive'; return { clr: 1e9, nan: false, vmax: 0 }; }`;
  const steer = async (lx, lz, hd, keyNames, secs) => page.evaluate(`(() => { const r = (${stats})(${lx}, ${lz}, ${hd}); const w0 = clubLocal(0, 0);
    for (const k of ${JSON.stringify(keyNames)}) keys[k] = true;
    for (let i = 0; i < ${secs} * 60; i++) { movePlayer(1 / 60, true); if (!isFinite(cart.pos.x + cart.pos.z + cart.v + cart.h)) r.nan = true; r.vmax = Math.max(r.vmax, Math.abs(cart.v)); for (const c of CLUB.solids) r.clr = Math.min(r.clr, Math.hypot(cart.pos.x - c.x, cart.pos.z - c.z) - c.tr); }
    for (const k of ${JSON.stringify(keyNames)}) keys[k] = false; r.d = Math.hypot(cart.pos.x - w0.x, cart.pos.z - w0.z); r.x = cart.pos.x; r.z = cart.pos.z; r.v = cart.v; return r; })()`);
  let r = await steer(0, 26, 0, ['KeyW'], 8);
  ok(!r.nan && r.clr > .6, 'a stolen cart driven straight at the clubhouse never enters it (closest to a collider edge ' + r.clr.toFixed(2) + ' yd, top speed ' + r.vmax.toFixed(0) + ')', r);
  ok(r.d > 6 && Math.abs(r.v) < 8, 'it stops short of the wall (' + r.d.toFixed(1) + ' yd from the middle, speed ' + r.v.toFixed(1) + ')', r);
  const back = await page.evaluate(`(() => { keys.KeyS = true; const x = cart.pos.x, z = cart.pos.z; for (let i = 0; i < 150; i++) movePlayer(1 / 60, true); keys.KeyS = false; return { moved: Math.hypot(cart.pos.x - x, cart.pos.z - z) }; })()`);
  ok(back.moved > 3, 'it can reverse away from the wall: not stuck on it (' + back.moved.toFixed(1) + ' yd)', back);
  r = await steer(-4, 26, .6, ['KeyW', 'KeyA'], 6); ok(!r.nan && r.clr > .6, 'driven at the front corner at an angle it slides round, never inside (' + r.clr.toFixed(2) + ' yd)', r);
  r = await steer(14, 22, -1.3, ['KeyW'], 6); ok(!r.nan && r.clr > .6, 'driven along the side towards the flagpole and the sign it is never inside (' + r.clr.toFixed(2) + ' yd)', r);
  r = await steer(11, -22, Math.PI, ['KeyW'], 6); ok(!r.nan && r.clr > .6, 'driven at the parked carts it bounces off them, never inside (' + r.clr.toFixed(2) + ' yd)', r);
  r = await steer(0, -16, Math.PI, ['KeyW'], 6); ok(!r.nan && r.clr > .6, 'driven at the back of it is stopped too (' + r.clr.toFixed(2) + ' yd)', r);
  // Daisy's own cart, sent through the building to a point behind it: she steers and bounces but never enters, and her state stays finite
  const dz = await page.evaluate(`(() => { const r = (${stats})(0, 26, 0), t = clubLocal(0, -16); cart.target.set(t.x, 0, t.z); cart.vmax = 12; let best = 1e9;
    for (let i = 0; i < 20 * 60; i++) { cartDrive(1 / 60); if (!isFinite(cart.pos.x + cart.pos.z + cart.v + cart.h)) r.nan = true; best = Math.min(best, Math.hypot(cart.pos.x - t.x, cart.pos.z - t.z)); for (const c of CLUB.solids) r.clr = Math.min(r.clr, Math.hypot(cart.pos.x - c.x, cart.pos.z - c.z) - c.tr); }
    r.best = best; return r; })()`);
  ok(!dz.nan && dz.clr > .3, 'Daisy\'s cart sent through the clubhouse never enters it (closest ' + dz.clr.toFixed(2) + ' yd; it ended ' + dz.best.toFixed(0) + ' yd from the spot behind it, and the chase\'s unstick covers the rest)', dz);
  await page.waitForTimeout(500);
  ok(!bad(log).length, 'driving: no errors, no "stuck in" warnings', bad(log));
  await noRender(page, false);
  // Free Drive has none
  await page.evaluate(() => { backToTitle(); startDrive(); }); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 60000 });
  const dv = await page.evaluate(() => ({ on: CLUB.on, solids: trees.filter(t => t.solid).length })); ok(!dv.on && !dv.solids, 'Free Drive has no clubhouse (its runway stays clear)', dv);
  await s.browser.close();

  // 6. LOWQ (phones): cheaper build, no shadows at all
  s = await launch({ mode: 'chaos' }); ({ page, log } = s);
  await page.evaluate(() => localStorage.setItem('ccg-quality', 'low')); await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
  await LOADED(page); await page.waitForTimeout(500);
  const lo = await page.evaluate(() => { const m = []; CLUB.glb.root.traverse(o => { if (o.isMesh) m.push(o); }); const hiVis = m.filter(o => o.name.startsWith('hi_') && o.visible).length; return { lowq: LOWQ, on: CLUB.on, tris: CLUB.tris, drawn: m.filter(o => o.visible).length, hiVis, cast: m.some(o => o.castShadow || o.receiveShadow), solids: CLUB.solids.length }; });
  ok(lo.lowq && lo.on && lo.tris > 15000 && !lo.cast && lo.hiVis === 0, 'LOWQ: the small detail (chairs, balusters, lanterns, hedges) is left out and nothing casts or receives shadows (' + Math.round(lo.tris) + ' triangles, ' + lo.drawn + ' meshes)', lo);
  ok(lo.tris < t.near + t.hi - 8000 && lo.drawn < t.drawn, 'LOWQ has clearly fewer triangles and meshes than the full build (' + Math.round(lo.tris) + ' vs ' + Math.round(t.near + t.hi) + ', ' + lo.drawn + ' vs ' + t.drawn + ')');
  ok(!bad(log).length, 'LOWQ: no errors', bad(log)); await s.browser.close();

  // 7. Family mode: the same scenery; and it is only at the first tee and last green of each nine (not hole 2, not the range)
  s = await launch({ mode: 'family' }); ({ page, log } = s);
  await page.waitForTimeout(1200); await startGolf(page);
  await LOADED(page); const fm = await page.evaluate(() => ({ on: CLUB.on, tris: CLUB.tris, solids: CLUB.solids.length }));
  ok(fm.on && fm.tris > 15000 && fm.solids > 20, 'Family mode: the clubhouse is on hole 1 too', fm);
  const where = await page.evaluate(() => { const o = {}; G.len = 'full9'; loadHole(1); o.hole2 = CLUB.on; G.course = 'parkland'; loadHole(1); o.parkHole2 = CLUB.on; loadHole(0); o.parkland = CLUB.on; const t = trees.some(x => x.solid); o.parkTrees = t; loadHole(8); o.parkGreen = CLUB.on; G.course = 'coast'; loadHole(8); o.coastGreen = CLUB.on; loadHole(0, { range: true }); o.range = CLUB.on; loadHole(0); o.back = CLUB.on; return o; });
  // #184: one shared clubhouse: behind the first tee of each nine (Parkland hole 1 = hole 1, Cliffside hole 1 = hole 10) and beside the last green of each nine (Parkland 9, Cliffside 9 = hole 18)
  ok(!where.hole2 && !where.parkHole2 && where.parkland && where.parkTrees && where.parkGreen && where.coastGreen && !where.range && where.back, 'on the first tee and last green of each nine (Parkland 1 and 9, Cliffside 1 and 9), not on hole 2 or the range; back on hole 1 afterwards', where);
  ok(!bad(log).length, 'Family mode: no errors', bad(log)); await s.browser.close();

  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
