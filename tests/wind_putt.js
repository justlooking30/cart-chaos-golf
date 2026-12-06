// Wind + putting break (#44): seeded per-hole wind, ball-flight effect, Easy is lighter, HUD fits phone/desktop, putts break, Paul compensates.
//   node tests/wind_putt.js
const { launch, shot } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  for (const vp of [{ w: 390, h: 844, phone: true }, { w: 1280, h: 720 }]) {
    const tag = vp.phone ? 'phone' : 'desktop'; process.env.VW = vp.w; process.env.VH = vp.h;
    const { browser, page, log } = await launch(vp.phone ? { device: 'iphone' } : {});
    // seeded per hole, 0-12 mph, same on a second visit
    const w = await page.evaluate(() => { const o = []; for (const c of ['coast', 'parkland']) for (let h = 0; h < 3; h++) { G.course = c; loadHole(h); holeEnv(c, h); const a = H.wind.mph; loadHole(h); holeEnv(c, h); o.push([c, h, a, H.wind.mph, +H.tilt.g.toFixed(3)]); } return o; });
    ok(w.every(r => r[2] >= 0 && r[2] <= 12 && r[2] === r[3] && r[4] >= .012 && r[4] <= .042), `${tag}: wind 0-12 mph and tilt seeded per hole ${JSON.stringify(w.map(r => r[2]))}`);
    ok(new Set(w.map(r => r[2])).size >= 3, `${tag}: holes differ in wind`);
    // ball flight: fixed 12 mph wind, 7 iron full swing aimed +z (yaw PI), from the tee
    await page.evaluate(() => { window.ballStop = r => { G.sim.result = r; tracerEnd(); }; }); // sim-only: skip Daisy / Paul hand-offs
    const fl = await page.evaluate(() => {
      G.course = 'parkland'; loadHole(0); holeEnv('parkland', 0); G.range = false;
      const res = {};
      for (const diff of ['normal', 'easy']) for (const [name, wx, wz] of [['calm', 0, 0], ['tail', 0, 1], ['head', 0, -1], ['crossL', 1, 0], ['crossR', -1, 0]]) {
        setDiff(diff); H.wind = { mph: wx || wz ? 12 : 0, yaw: 0, x: wx, z: wz };
        G.club = 5; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.aimYaw = Math.PI; G.state = 'aim'; G.sim = null;
        hit(1, 0); let n = 0; const s = G.sim; while (G.state === 'flight' && !s.result && n++ < 20000) stepBall(1 / 60);
        res[diff + name] = [Math.round(G.ball.x * 10) / 10, Math.round(G.ball.z * 10) / 10];
      } return res;
    });
    const dz = k => fl[k][1] - fl.normalcalm[1], dx = k => fl[k][0] - fl.normalcalm[0];
    ok(dz('normaltail') > 3 && dz('normaltail') < 13 && dz('normalhead') < -3 && dz('normalhead') > -13, `${tag}: 12 mph tail/head wind moves a 7i ${dz('normaltail').toFixed(1)} / ${dz('normalhead').toFixed(1)} yd`);
    ok(Math.abs(dx('normalcrossL') + dx('normalcrossR')) < 2 && Math.abs(dx('normalcrossL')) > 3 && Math.abs(dx('normalcrossL')) < 13 && Math.sign(dx('normalcrossL')) !== Math.sign(dx('normalcrossR')), `${tag}: crosswind drifts the ball ${dx('normalcrossL').toFixed(1)} / ${dx('normalcrossR').toFixed(1)} yd`);
    ok(Math.abs(fl.easytail[1] - fl.easycalm[1]) < Math.abs(dz('normaltail')) * .7, `${tag}: Easy wind is lighter (${(fl.easytail[1] - fl.easycalm[1]).toFixed(1)} vs ${dz('normaltail').toFixed(1)})`);
    // putting break: 10 yd putt across a 2% tilt pointing at +x
    const pb = await page.evaluate(() => {
      const o = {}; G.course = 'parkland'; loadHole(0); holeEnv('parkland', 0); G.range = false;
      for (const diff of ['normal', 'easy']) for (const g of [0, .02]) {
        setDiff(diff); H.tilt = { x: 1, z: 0, g }; H.wind = { mph: 0, yaw: 0, x: 0, z: 0 };
        const gx = H.green[0], gz = H.green[1]; const sx = gx, sz = gz - 6; G.club = PUTTER; G.ball.set(sx, heightAt(sx, sz) + BALL_R, sz); G.aimYaw = Math.PI; G.state = 'aim'; G.sim = null;
        hit(10 / 40, 0); let n = 0; const s = G.sim; while (G.state === 'flight' && !s.result && n++ < 40000) stepBall(1 / 60);
        o[diff + g] = [+(G.ball.x - sx).toFixed(2), +(G.ball.z - sz).toFixed(2)];
      } return o;
    });
    const br = k => pb[k][0] - pb[k.replace('0.02', '0')][0];
    ok(br('normal0.02') > .15 && br('normal0.02') < 1.2, `${tag}: a 2% tilt bends a 10 yd putt ${br('normal0.02').toFixed(2)} yd downhill (x)`);
    ok(br('easy0.02') > .05 && br('easy0.02') < br('normal0.02'), `${tag}: Easy break is lighter (${br('easy0.02').toFixed(2)})`);
    // Paul allows for the wind: aim offset averaged over many plans leans into a right-hand crosswind (aims left = higher yaw)
    const pa = await page.evaluate(() => {
      G.course = 'parkland'; loadHole(0); holeEnv('parkland', 0); setDiff('normal'); G.range = false; const keep = { ball: G.ball.clone(), club: G.club, aim: G.aimYaw };
      G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.strokes = 1; const out = {};
      for (const [n, wx] of [['none', 0], ['fromLeft', 1], ['fromRight', -1]]) { H.wind = { mph: n === 'none' ? 0 : 12, yaw: 0, x: wx, z: 0 }; let sum = 0, N = 300, base = 0; for (let i = 0; i < N; i++) { const p = paulPlan(); sum += p.aim - smartAim(); } out[n] = sum / N; }
      G.ball.copy(keep.ball); G.club = keep.club; G.aimYaw = keep.aim; return out;
    });
    ok(pa.fromLeft !== undefined && Math.sign(pa.fromLeft - pa.none) !== Math.sign(pa.fromRight - pa.none) && Math.abs(pa.fromLeft - pa.none) > .004, `${tag}: Paul leans into a crosswind (mean aim shift ${(pa.fromLeft - pa.none).toFixed(3)} / ${(pa.fromRight - pa.none).toFixed(3)} rad)`);
    // HUD: wind row inside the card and the viewport, with an arrow and mph
    await page.evaluate(() => { document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(600);
    const hud = await page.evaluate(() => { const r = document.getElementById('windRow').getBoundingClientRect(), t = document.getElementById('tr').getBoundingClientRect(); return { txt: document.getElementById('windRow').textContent, r: [r.left, r.right, r.top, r.bottom].map(Math.round), t: [t.left, t.right, t.top, t.bottom].map(Math.round), vw: innerWidth, vh: innerHeight, wind: H.wind.mph, vis: getComputedStyle(document.getElementById('windRow')).display }; });
    ok(hud.vis !== 'none' && hud.r[0] >= 0 && hud.r[1] <= hud.vw && hud.r[3] <= hud.vh && hud.r[1] <= hud.t[1] + 1 && hud.txt.includes(String(hud.wind)), `${tag}: HUD wind row fits ${JSON.stringify(hud)}`);
    await shot(page, 'wind-' + tag);
    ok(!log.errors.length, `${tag}: no JS errors ${log.errors.slice(0, 2)}`); await browser.close();
  }
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
