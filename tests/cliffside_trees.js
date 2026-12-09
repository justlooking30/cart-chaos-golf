// The cover clumps (cliffside.js) must not cost anybody shots: over a fixed grid of real shots (every hole, many starts, the clubs the auto club picks plus a few more, aimed at the pin and at
// the game's own smart aim, each also 0.06 rad to either side), the ball may hit no more trees with the clumps in place than with them taken out. The ball flies through the real physics (stepBall: crowns and trunks), no rendering.
//   node tests/cliffside_trees.js [first last]      TRACE=1 lists the clumps that cost a shot
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const [, , a, b] = process.argv, from = +(a || 1), to = +(b || 9), { browser, page, log } = await launch();
  for (let n = from; n <= to; n++) {
    const r = await page.evaluate(n => {
      G.course = 'coast'; G.len = 'full9'; G.quick = false; G.diff = 'easy'; G.hole = n - 1; G.scores = []; startHole();
      const real = window.ballStop, all = trees.slice(), bare = all.filter(t => !t.cover), clumps = H.cover || [];
      let hits = null; window.ballStop = res => { G.sim.result = res; G.state = 'aim'; hits = G.sim.hitTrees; };
      const f = H.fairway, starts = [[0, 0]];
      for (let i = 0; i < f.length; i++) { starts.push(f[i]); if (i) for (let u = .2; u < 1; u += .2) starts.push([f[i - 1][0] + (f[i][0] - f[i - 1][0]) * u, f[i - 1][1] + (f[i][1] - f[i - 1][1]) * u]); }
      const spots = []; for (const [x, z] of starts) { spots.push([x, z]); for (const o of [-14, 14]) { const q = [x + o, z]; if (!['water', 'ob', 'bunker'].includes(surfAt(q[0], q[1]))) spots.push(q); } }
      const shoot = (x, z, club, yaw, power) => { G.ball.set(x, heightAt(x, z) + BALL_R, z); G.strokes = 0; G.club = club; G.aimYaw = yaw; hit(power, 0); let k = 0; while (G.state === 'flight' && k++ < 20000) stepBall(.0054); return { hit: G.sim.tree, hitTrees: [...G.sim.hitTrees], end: G.ball.clone() }; };
      let shots = 0, extra = 0, base = 0, withC = 0; const bad = {};
      for (const [x, z] of spots) {
        if (['water', 'ob'].includes(surfAt(x, z))) continue; const d = Math.hypot(H.pin[0] - x, H.pin[1] - z); if (d < 30) continue;
        G.ball.set(x, heightAt(x, z) + BALL_R, z); G.strokes = 1; const aims = [yawTo(H.pin[0] - x, H.pin[1] - z), smartAim()]; if (!x && !z && H.aim) aims.push(yawTo(H.aim[0], H.aim[1]));
        const auto = autoClub(); const clubs = [...new Set([auto, 0, 2, 5, 8].filter(c => c < PUTTER && clubCarry(c) < d * 1.15 + 20))];
        for (const yaw0 of [...new Set(aims)]) for (const off of [0, -.06, .06]) for (const club of clubs) for (const pw of [1, .8]) { const yaw = yaw0 + off;
          trees = all; const A = shoot(x, z, club, yaw, pw); trees = bare; const B = shoot(x, z, club, yaw, pw); trees = all; shots++; if (A.hit) withC++; if (B.hit) base++;
          if (A.hit && !B.hit) { extra++; for (const t of A.hitTrees) if (t.cover) bad[t.cover.join(',')] = (bad[t.cover.join(',')] || 0) + 1; } }
      }
      window.ballStop = real; trees = all; return { shots, extra, base, withC, bad, clumps: clumps.length };
    }, n);
    ok(r.extra === 0, `hole ${n}: ${r.shots} shots, ${r.withC} tree hits with the clumps, ${r.base} without; ${r.extra} shots lost to a clump${r.extra && process.env.TRACE ? ' ' + JSON.stringify(r.bad) : ''}`);
  }
  ok(!log.errors.length, 'no JS errors ' + log.errors.slice(0, 1)); await browser.close(); process.exit(fails ? 1 : 0);
})();
