/* Cart Race clubhouse (js/racedata.js club:'spot', js/clubhouse.js): the same exterior building as on the golf holes stands in the race world, solid, with no door,
   clear of the racing line (15 m or more), and it is built and disposed cleanly across golf <-> race trips.  node tests/race_clubhouse.js   (GAME_ROOT optional; software GL, about a minute) */
const { chromium } = require('playwright'); const path = require('path');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..'); let fails = 0;
const ok = (c, m, i) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : ' ' + JSON.stringify(i))); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), ctx = await b.newContext({ viewport: { width: 640, height: 360 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('ccg-mode', 'chaos'); localStorage.setItem('ccg-guided', 'done'); } catch (e) {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(240000); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await p.goto('file://' + ROOT + '/index.html'); await p.waitForFunction(() => window.__golf && G.state === 'title'); await p.evaluate(() => { renderer.render = () => {}; });
  const snap = () => p.evaluate(() => { let n = 0; scene.traverse(o => { if (o === CLUB.group || (CLUB.glb && o === CLUB.glb.root)) n++; }); return { on: CLUB.on, meshes: CLUB.meshes, tris: Math.round(CLUB.tris), x: +CLUB.cx.toFixed(1), z: +CLUB.cz.toFixed(1), rot: +CLUB.rot.toFixed(2), glb: !!CLUB.glb, nodes: n, door: !!window.CCG_CLUBHOUSE_DOOR, st: G.state }; });
  const glb = () => p.waitForFunction(() => CLUB.on && CLUB.glb, null, { timeout: 90000 }).catch(() => {});
  await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForFunction(() => G.state === 'aim'); await glb(); const golf = await snap();
  ok(golf.on && golf.door && golf.glb, 'golf hole: clubhouse built, model attached, door registered', golf);
  await p.evaluate(() => golfQuit()); await p.waitForFunction(() => G.state === 'title');
  const race = async () => { await p.evaluate(() => { document.getElementById('moreBtn').click(); document.getElementById('raceBtn').click(); }); await p.waitForFunction(() => G.state === 'race'); await glb(); return snap(); };
  const r1 = await race();
  const at = await p.evaluate(() => ({ x: RACE_HOLE.clubAt.x, z: RACE_HOLE.clubAt.z, rot: RACE_HOLE.clubAt.rot, club: RACE_HOLE.club }));
  ok(at.club === 'spot' && r1.on && Math.abs(r1.x - at.x) < .1 && Math.abs(r1.z - at.z) < .1 && Math.abs(r1.rot - at.rot) < .01, `race: the clubhouse is built where RACE_HOLE.clubAt puts it (${at.x}, ${at.z}, rot ${at.rot})`, { r1, at });
  ok(r1.meshes === golf.meshes && r1.tris === golf.tris && r1.glb && r1.nodes === golf.nodes, 'race: the same building as on the golf holes (same meshes and triangles, the same model attached once)', { golf, r1 });
  ok(!r1.door, 'race: no door is registered, and the golf hole\'s door does not carry over', r1);
  await p.keyboard.press('KeyE'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  ok((await p.evaluate(() => G.state)) === 'race', 'race: E / Enter next to the gate does nothing');
  const line = await p.evaluate(() => { const P = __race.path; let m = 1e9; for (let i = 0; i < P.n; i++) m = Math.min(m, Math.hypot(P.x[i] - CLUB.cx, P.z[i] - CLUB.cz)); return +(m - Math.hypot(CLUB.W / 2, CLUB.D / 2)).toFixed(1); });
  ok(line >= 15, `race: the building is clear of the racing line (${line} m, need 15)`, line);
  const solid = await p.evaluate(() => { const R = __race, cx = CLUB.cx, cz = CLUB.cz; R.phase = 'go'; R.carts.forEach(c => { if (!c.isMe) c.cart.body.collisionFilterMask = 1; });
    const out = []; for (const a of [0, 3.14]) { const sx = cx + Math.sin(a) * 26, sz = cz + Math.cos(a) * 26; rpPlace(R.me.cart, sx, heightAt(sx, sz), sz, Math.atan2(cx - sx, cz - sz)); const f = R.me.cart.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); R.me.cart.body.velocity.set(f.x * 13, 0, f.z * 13);
      R.inputOverride = () => ({ thr: 1, steer: 0, brake: 0, boost: false }); let minD = 1e9; R.fast(4, () => { const q = R.me.cart.body.position; minD = Math.min(minD, Math.hypot(q.x - cx, q.z - cz)); }); out.push({ a, minD: +minD.toFixed(1), v: +R.me.cart.sp.toFixed(1) }); } R.inputOverride = null; return out; });
  ok(solid.every(s => s.minD > 9 && s.v < 2), 'race: a cart driven at the building at 13 m/s is stopped by it (front and back)', solid);
  await p.evaluate(() => __race.stop(true)); await p.waitForFunction(() => G.state === 'title'); const r2 = await race();
  ok(r2.nodes === r1.nodes && r2.tris === r1.tris && r2.on, 'race again: still one building and one model (no duplicate)', { r1, r2 });
  await p.evaluate(() => __race.stop(true)); await p.waitForFunction(() => G.state === 'title');
  await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForFunction(() => G.state === 'aim'); await glb(); const g2 = await snap();
  ok(g2.on && g2.door && g2.x === golf.x && g2.z === golf.z && g2.nodes === golf.nodes && g2.tris === golf.tris, 'back to golf: the clubhouse is where it was, its door works, one building and one model', { golf, g2 });
  ok(errs.length === 0, 'no page errors', errs.slice(0, 2));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
