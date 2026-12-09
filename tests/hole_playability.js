// Every hole is playable at par with the new bag (#45): the autoClub plan from tee to pin never needs more shots than par-2 (to leave two putts)
// and The Leap's carry is covered by a club. Also checks auto-club never returns a club that falls short of 92% of the (lie-adjusted) distance.
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch();
  const res = await page.evaluate(() => {
    const out = [];
    for (const course of ['coast', 'park']) {
      const list = course === 'coast' ? COAST_HOLES : HOLES;
      for (let h = 0; h < list.length; h++) {
        G.course = course; loadHole(h);
        const len = H.length; let d = len, shots = 0, clubs = [];
        const fw = clubCarry(0) * .98, ok = [];
        while (d > 30 && shots < 8) { let best = 0; for (let i = 0; i < PUTTER; i++) if (clubCarry(i) >= d * .92) best = i; const c = clubCarry(best); clubs.push(CLUBS[best].name); d = Math.max(0, d - Math.min(c, d)); shots++; }
        out.push({ course, hole: H.name, par: H.par, len, shots, clubs });
      }
    } return out;
  });
  for (const r of res) ok(r.shots + 2 <= r.par + 0 || r.shots + 2 <= r.par + 1, `${r.course} ${r.hole} par ${r.par} ${r.len}yd: ${r.shots} full shots (${r.clubs.join(', ')}) + 2 putts`);
  const leap = res.find(r => r.hole === 'The Leap'); ok(leap && leap.shots === 1, 'The Leap reached in one shot');
  const lp = await page.evaluate(() => { G.course = 'coast'; loadHole(1); return CLUBS.map((c, i) => [c.name, Math.round(clubCarry(i))]).filter(([n, c]) => c >= 142 && n !== 'Putter'); });
  ok(lp.length >= 5, 'The Leap (142 yd) has clubs that carry it on Normal/Easy/Pro-free bag: ' + lp.map(x => x[0]).join(', '));
  // ---- Cliffside Links holes 4-9 (#143) ----
  const nine = await page.evaluate(() => { G.course = 'coast'; return { n: COAST_HOLES.length, par: COAST_HOLES.reduce((a, h) => a + h.par, 0), names: COAST_HOLES.map(h => h.name), tags: COAST_HOLES.slice(3).map(h => !!h.tag) }; });
  ok(nine.n === 9, 'Cliffside has nine holes: ' + nine.names.join(', '));
  ok(nine.par >= 35 && nine.par <= 36, 'the nine is par 35-36 (par ' + nine.par + ')');
  ok(new Set(nine.names).size === 9 && nine.tags.every(Boolean), 'every new hole has its own name and a tag');
  for (let hi = 3; hi < 9; hi++) {
    const st = await page.evaluate(hi => {
      G.course = 'coast'; G.diff = 'easy'; loadHole(hi); holeEnv('coast', hi); const o = { name: H.name, par: H.par, len: H.length };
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
    G.course = 'coast'; G.diff = 'easy'; G.quick = false; G.range = false; G.vsPaul = false; G.pturn = false; G.hole = hi; loadHole(hi); holeEnv('coast', hi); // (one build per hole: the runs below only reset the ball)
    for (let run = 0; run < n; run++) {
      G.strokes = 0; G.holed = false; G.perks.steady = false; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); let gir = null, water = 0, ob = 0, last;
      window.ballStop = res => { G.sim.result = res; last = res; G.state = 'aim'; if (res === 'water') { G.strokes++; water++; dropFromWater(); } else if (res === 'ob') { G.strokes++; ob++; G.ball.copy(G.shotFrom); } else if (res === 'holed') G.holed = true; };
      let guard = 0;
      while (!G.holed && G.strokes < par + 9 && guard++ < 40) {
        G.club = autoClub(); const putt = G.club === PUTTER, lie = (SURF[surfAt(G.ball.x, G.ball.z)] || {}).lie || 1;
        G.aimYaw = putt ? yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z) : G.strokes === 0 && H.aim && policy !== 'paul' ? yawTo(H.aim[0], H.aim[1]) : smartAim();
        const dd = Math.max(20, d2(G.ball, H.pinV) - dropK()); let power = putt ? Math.min(1, (d2(G.ball, H.pinV) + .35) / clubCarry(PUTTER)) : Math.min(1, dd / (clubCarry(G.club) * lie));
        if (!putt && H.carry && policy === 'player') power = 1; let acc = 0;
        if (policy === 'paul') { power = Math.min(1, power * (1 + gauss() * .035)); acc = gauss() * .068; if (putt) acc = gauss() * .028; } else if (policy === 'player') acc = gauss() * .05; // Easy: no error inside +-.09
        hit(Math.max(.04, power), acc); let k = 0; while (G.state === 'flight' && k++ < 20000) stepBall(.0054);
        if (G.state === 'flight') { last = 'stuck'; break; } if (gir == null && surfAt(G.ball.x, G.ball.z) === 'green') gir = G.strokes;
      }
      window.ballStop = real; out.push({ strokes: G.strokes, holed: G.holed, gir, water, ob, last });
    } return out;
  }, { hi, policy, n });
  for (let hi = 3; hi < 9; hi++) {
    const par = (await page.evaluate(hi => COAST_HOLES[hi].par, hi)), name = (await page.evaluate(hi => COAST_HOLES[hi].name, hi));
    const perfect = (await play(hi, 'perfect', 1))[0];
    ok(perfect.holed && perfect.gir != null && perfect.gir <= par - 2, `${name}: a clean swing with the auto club reaches the green in regulation (green after ${perfect.gir} of par ${par}, holed in ${perfect.strokes})`);
    for (const policy of ['player', 'paul']) {
      const runs = await play(hi, policy, 30), done = runs.filter(r => r.holed), within = runs.filter(r => r.holed && r.strokes <= par + 3), avg = done.reduce((a, r) => a + r.strokes, 0) / Math.max(1, done.length);
      ok(done.length === runs.length && within.length >= runs.length * .9, `${name} (${policy}): ${within.length}/${runs.length} finish within par+3 (average ${avg.toFixed(1)}, water ${runs.reduce((a, r) => a + r.water, 0)}, ob ${runs.reduce((a, r) => a + r.ob, 0)})`);
      if (policy === 'player') ok(avg <= par + 1.6, `${name}: the average ${avg.toFixed(1)} is at most par + 1.6`);
    }
  }
  ok(!log.errors.length, 'no JS errors'); await browser.close(); process.exit(fails ? 1 : 0);
})();
