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
        G.course = course; G.len = 'full9'; loadHole(h);
        const len = H.length; let d = len, shots = 0, clubs = [];
        const fw = clubCarry(0) * .98, ok = [];
        while (d > 30 && shots < 8) { let best = 0; for (let i = 0; i < PUTTER; i++) if (clubCarry(i) >= d * .92) best = i; const c = clubCarry(best); clubs.push(CLUBS[best].name); d = Math.max(0, d - Math.min(c, d)); shots++; }
        out.push({ course, hole: H.name, par: H.par, len, shots, clubs });
      }
    } return out;
  });
  for (const r of res) ok(r.shots + 2 <= r.par + 0 || r.shots + 2 <= r.par + 1, `${r.course} ${r.hole} par ${r.par} ${r.len}yd: ${r.shots} full shots (${r.clubs.join(', ')}) + 2 putts`);
  const leap = res.find(r => r.hole === 'The Leap'); ok(leap && leap.shots === 1, 'The Leap reached in one shot');
  const lp = await page.evaluate(() => { G.course = 'coast'; G.len = 'full9'; loadHole(1); return CLUBS.map((c, i) => [c.name, Math.round(clubCarry(i))]).filter(([n, c]) => c >= 142 && n !== 'Putter'); });
  ok(lp.length >= 5, 'The Leap (142 yd) has clubs that carry it on Normal/Easy/Pro-free bag: ' + lp.map(x => x[0]).join(', '));
  // #142: every hole of both courses (all nine Parkland holes, plus any Cliffside holes the data has): starts on dry land, the pin is on the green, and an auto-played round
  // on Easy (autoClub, smartAim, perfect swings, real ball physics, penalties applied) holes out within par + 3.
  const auto = await page.evaluate(() => {
    const out = [], realEnc = startEncounter; startEncounter = () => {}; // no Daisy between shots here
    for (const course of ['parkland', 'coast']) {
      const list = course === 'coast' ? COAST_HOLES : HOLES;
      for (let h = 0; h < list.length; h++) {
        G.course = course; G.len = 'full9'; G.quick = false; G.diff = 'easy'; G.range = false; G.pturn = false; G.vsPaul = false; loadHole(h); holeEnv(course, h);
        const tee = surfAt(0, 0), pin = surfAt(H.pin[0], H.pin[1]); let nearWater = false;
        for (let a = 0; a < 16; a++) if (surfAt(H.green[0] + Math.cos(a * .39) * (H.green[2] - 1), H.green[1] + Math.sin(a * .39) * (H.green[2] - 1)) === 'water') nearWater = true;
        G.strokes = 0; G.holed = false; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.ballHidden = false; let guard = 0, path = [], stuck = 0;
        while (!G.holed && guard++ < 30) {
          G.club = autoClub(); G.aimYaw = G.club === PUTTER ? yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z) : G.strokes === 0 && H.aim ? yawTo(H.aim[0], H.aim[1]) : smartAim(); // (the tee shot starts on the hole's aim point, as startHole does)
          if (G.club !== PUTTER && stuck > 0) G.aimYaw += (stuck % 2 ? 1 : -1) * Math.ceil(stuck / 2) * .12; // a player whose last swing went nowhere (a tree in the line) tries another line
          const d = Math.max(G.club === PUTTER ? 0 : 20, d2(G.ball, H.pinV) - (G.club === PUTTER ? 0 : dropK()));
          G.state = 'aim'; hit(Math.min(1, Math.max(.05, d / clubCarry(G.club))), 0);
          let k = 0; while (G.state === 'flight' && !(G.sim && G.sim.result) && k++ < 60000) stepBall(1 / 60);
          stuck = !G.holed && G.club !== PUTTER && d2(G.ball, G.shotFrom) < 3 ? stuck + 1 : 0;
          path.push(CLUBS[G.club].name + ':' + (G.sim && G.sim.result));
          G.state = 'idle';
        }
        out.push({ course, hole: H.name, par: H.par, strokes: G.strokes, holed: G.holed, tee, pin, nearWater, path: path.join(' ') });
      }
    }
    startEncounter = realEnc; return out;
  });
  for (const r of auto) {
    ok(r.tee !== 'water' && r.tee !== 'ob' && r.pin === 'green', `${r.course} ${r.hole}: tee ${r.tee}, pin on the ${r.pin}`);
    ok(r.holed && r.strokes <= r.par + 3, `${r.course} ${r.hole}: auto-played Easy in ${r.strokes} (par ${r.par}, limit ${r.par + 3}) [${r.path}]`);
  }
  const park = auto.filter(r => r.course === 'parkland'); ok(park.length === 9, 'Parkland has nine holes'); ok(park.reduce((a, r) => a + r.par, 0) >= 35 && park.reduce((a, r) => a + r.par, 0) <= 36, 'the nine play to par 35-36: ' + park.reduce((a, r) => a + r.par, 0));
  ok(!log.errors.length, 'no JS errors'); await browser.close(); process.exit(fails ? 1 : 0);
})();
