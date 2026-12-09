// Cliffside Links holes 4-9 (#143): structure, a dry tee, the flag (or an aim marker) in view from the tee, and auto-play to the cup on Easy through the real ball physics
// (no rendering, no Daisy) for a player who takes the auto club and aim and for Paul's smartAim. Daisy's side is in cliffside_daisy.js.
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch();
  // ---- Cliffside Links holes 4-9 (#143) ----
  const nine = await page.evaluate(() => { G.course = 'coast'; G.len = 'full9'; return { n: COAST_HOLES.length, par: COAST_HOLES.reduce((a, h) => a + h.par, 0), names: COAST_HOLES.map(h => h.name), tags: COAST_HOLES.slice(3).map(h => !!h.tag) }; });
  ok(nine.n === 9, 'Cliffside has nine holes: ' + nine.names.join(', '));
  ok(nine.par >= 35 && nine.par <= 36, 'the nine is par 35-36 (par ' + nine.par + ')');
  ok(new Set(nine.names).size === 9 && nine.tags.every(Boolean), 'every new hole has its own name and a tag');
  for (let hi = 3; hi < 9; hi++) {
    const st = await page.evaluate(hi => {
      G.course = 'coast'; G.len = 'full9'; G.diff = 'easy'; loadHole(hi); holeEnv('coast', hi); const o = { name: H.name, par: H.par, len: H.length };
      o.teeSurf = surfAt(0, 0); o.teeDry = [[0, 0], [4, 0], [-4, 0], [0, 5], [0, -5]].every(([x, z]) => !['water', 'ob'].includes(surfAt(x, z)));
      o.pinSurf = surfAt(H.pin[0], H.pin[1]); const [gx, gz, gr] = H.green; o.greenDry = Array.from({ length: 16 }, (_, k) => surfAt(gx + Math.cos(k * .39) * gr * .9, gz + Math.sin(k * .39) * gr * .9)).every(v => v === 'green' || v === 'fringe');
      o.wind = H.wind.mph;
      // the tee camera: is the flag (or one of the aim markers) in frame with nothing of the ground in the way?
      G.ball.set(0, heightAt(0, 0) + BALL_R, 0); const a = (H.aim || H.fairway[0]); const c = aimCamFor(G.ball, yawTo(a[0], a[1]));
      camera.position.copy(c.pos); camera.rotation.set(c.pitch, c.yaw, 0); camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
      const seen = (x, y, z) => { const p = new V3(x, y, z).project(camera); if (p.z > 1 || Math.abs(p.x) > .95 || Math.abs(p.y) > .95) return false; for (let k = 1; k < 60; k++) { const t = k / 60, px = c.pos.x + (x - c.pos.x) * t, pz = c.pos.z + (z - c.pos.z) * t, py = c.pos.y + (y - c.pos.y) * t; if (heightAt(px, pz) > py + .05) return false; } return true; };
      o.flagSeen = seen(H.pin[0], H.pinV.y + 2.6, H.pin[1]); o.markers = (H.markers || []).map(([x, z, h]) => seen(x, heightAt(x, z) + h, z));
      return o;
    }, hi);
    ok(st.teeSurf === 'tee' && st.teeDry, `${st.name}: the tee is dry land`);
    ok(st.pinSurf === 'green' && st.greenDry, `${st.name}: the cup is on a green with no water on it`);
    ok(st.flagSeen || st.markers.some(Boolean), `${st.name}: the flag is in view from the tee, or an aim marker is (flag ${st.flagSeen}, markers ${JSON.stringify(st.markers)})`);
    ok(st.wind >= 6, `${st.name}: the wind is up (${st.wind} mph)`);
  }
  // auto-play: a player who takes the auto club and aim, and Paul (smartAim from the tee), hit through the real physics (no rendering, no Daisy) to the cup on Easy
  const play = (hi, policy, n) => page.evaluate(({ hi, policy, n }) => {
    const out = [], real = window.ballStop, par = COAST_HOLES[hi].par, r = rng(1000 + hi * 7 + n), gauss = () => (r() + r() + r() + r() - 2) * 1.7;
    G.course = 'coast'; G.len = 'full9'; G.diff = 'easy'; G.quick = false; G.range = false; G.vsPaul = false; G.pturn = false; G.hole = hi; loadHole(hi); holeEnv('coast', hi); // (one build per hole: the runs below only reset the ball)
    for (let run = 0; run < n; run++) {
      G.strokes = 0; G.holed = false; G.perks.steady = false; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); let gir = null, water = 0, ob = 0, last; const trace = [];
      window.ballStop = res => { G.sim.result = res; last = res; G.state = 'aim'; if (res === 'water') { G.strokes++; water++; dropFromWater(); } else if (res === 'ob') { G.strokes++; ob++; G.ball.copy(G.shotFrom); } else if (res === 'holed') G.holed = true; };
      let guard = 0;
      while (!G.holed && G.strokes < par + 9 && guard++ < 40) {
        G.club = autoClub(); const putt = G.club === PUTTER, lie = (SURF[surfAt(G.ball.x, G.ball.z)] || {}).lie || 1;
        G.aimYaw = putt ? yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z) : G.strokes === 0 && H.aim && policy !== 'paul' ? yawTo(H.aim[0], H.aim[1]) : smartAim();
        const dd = Math.max(20, d2(G.ball, H.pinV) - dropK()); let tgt = dd; if (!putt && G.strokes > 0 && policy !== 'paul') { const toPin = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); if (Math.abs(wrap(G.aimYaw - toPin)) > .02) for (const [x, z] of [...H.fairway, H.aim || [0, 0]]) if (Math.abs(wrap(yawTo(x - G.ball.x, z - G.ball.z) - G.aimYaw)) < .001) tgt = Math.max(dd * 0 + 20, Math.hypot(x - G.ball.x, z - G.ball.z)); } // aiming at a bend: swing for the bend, not the pin
        let power = putt ? Math.min(1, (d2(G.ball, H.pinV) + .35) / clubCarry(PUTTER)) : Math.min(1, Math.max(20, tgt * (policy === 'paul' ? 1 : .92) - (policy === 'paul' ? 0 : windDrift(G.club, Math.min(tgt, clubCarry(G.club)), G.aimYaw).along)) / (clubCarry(G.club) * lie));
        { const wf = !putt && H.carry && policy !== 'paul' ? waterAhead(G.ball, H.pin[0], H.pin[1], d2(G.ball, H.pinV) + 20) : 0; if (wf) power = Math.min(1, (Math.min(d2(G.ball, H.pinV) - 3, wf + 8) - windDrift(G.club, clubCarry(G.club), G.aimYaw).along) / (clubCarry(G.club) * lie)); } let acc = 0; // over water: just enough to clear it and reach the pin, as autoClub plans
        if (policy === 'paul') { power = Math.min(1, power * (1 + gauss() * .035)); acc = gauss() * .068; if (putt) acc = gauss() * .028; } else if (policy === 'player') acc = gauss() * .05; // Easy: no error inside +-.09
        const from = G.ball.clone(); hit(Math.max(.04, power), acc); let k = 0; while (G.state === 'flight' && k++ < 20000) stepBall(.0054);
        trace.push(`${CLUBS[G.club].name} p${power.toFixed(2)} (${from.x.toFixed(0)},${from.z.toFixed(0)}) -> ${last} (${G.ball.x.toFixed(0)},${G.ball.z.toFixed(0)}) ${surfAt(G.ball.x, G.ball.z)}`); if (G.state === 'flight') { last = 'stuck'; break; } if (gir == null && (['green', 'fringe'].includes(surfAt(G.ball.x, G.ball.z)) || (G.sim.land && Math.hypot(G.sim.land.x - H.green[0], G.sim.land.z - H.green[1]) < H.green[2] + 3))) gir = G.strokes; // the putting surface counts the collar too (the game switches to the putter there), and so does a shot that first touches down on it and runs off with the engine's usual wedge roll
      }
      window.ballStop = real; out.push({ strokes: G.strokes, holed: G.holed, gir, water, ob, last, trace });
    } return out;
  }, { hi, policy, n });
  for (let hi = 3; hi < 9; hi++) {
    if (process.env.ONLY && !process.env.ONLY.split(",").includes(String(hi + 1))) continue; // ONLY=7,9 plays just those holes
    const par = (await page.evaluate(hi => COAST_HOLES[hi].par, hi)), name = (await page.evaluate(hi => COAST_HOLES[hi].name, hi));
    const perfect = (await play(hi, 'perfect', 1))[0];
    ok(perfect.holed && perfect.gir != null && perfect.gir <= par - 2, `${name}: a clean swing with the auto club reaches the green in regulation (green after ${perfect.gir} of par ${par}, holed in ${perfect.strokes})`);
    if (!(perfect.holed && perfect.gir != null && perfect.gir <= par - 2)) console.log('  ' + perfect.trace.join('\n  '));
    for (const policy of ['player', 'paul']) {
      const runs = await play(hi, policy, 30), done = runs.filter(r => r.holed), within = runs.filter(r => r.holed && r.strokes <= par + 3), avg = done.reduce((a, r) => a + r.strokes, 0) / Math.max(1, done.length);
      ok(within.length >= runs.length * .9, `${name} (${policy}): ${within.length}/${runs.length} finish within par+3 (average ${avg.toFixed(1)}, water ${runs.reduce((a, r) => a + r.water, 0)}, ob ${runs.reduce((a, r) => a + r.ob, 0)})`);
      if (process.env.TRACE) for (const r of runs.filter(r => !(r.holed && r.strokes <= par + 3)).slice(0, 2)) console.log('  slow run: ' + r.trace.join(' ; '));
      if (policy === 'player') ok(avg <= par + 1.6, `${name}: the average ${avg.toFixed(1)} is at most par + 1.6`);
    }
  }
  ok(!log.errors.length, 'no JS errors'); await browser.close(); process.exit(fails ? 1 : 0);
})();
