/* Red team for backspin (#179 / PR #189). Offline physics and the online checks.
   1. every club x lie x landing surface x power x contact: all values finite, the shot ends, draw-back never above the cap, no Math.random in the spin path
   2. an honest shot with spin always passes the online plausibility check (a rejected honest shot means a resync, or a deadlock)
   3. a ball that draws back into the cup is holed exactly once; one that draws back into water is a water ball, not a stuck one
   4. real holes: wedges and irons into real greens from real distances: how often "Spin! Checks up" shows, how far balls draw back, rollouts, nothing stuck or non-finite
   Run: node tests/redteam_backspin.test.js   (Playwright, swiftshader) */
const { launch } = require('./lib');
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : ' ' + JSON.stringify(i).slice(0, 400))); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch();
  await page.evaluate(() => { startRange(); setDiff('normal'); H.wind = { mph: 0, yaw: 0, x: 0, z: 0 }; });

  // 1 + 2: the sweep (flat ground, the lie and the landing surface named by each case)
  const S = await page.evaluate(() => {
    const sO = surfAt, hO = heightAt, rO = Math.random, bO = ballStop, o = { cases: 0, bad: [], rand: 0, rejected: [], maxBack: 0, maxSteps: 0, maxTime: 0, finishFail: 0 };
    const lies = ['tee', 'fairway', 'green', 'fringe', 'rough', 'bunker'], lands = ['green', 'fairway', 'fringe', 'rough', 'bunker', 'water', 'ob'], pws = [0, .02, .3, .6, 1, 1.5, NaN, Infinity, -1], accs = [0, -1, -.6, .3, 1, NaN];
    const mset = { course: 'parkland', len: 'front3', diff: 'normal' }, M = onlNewM(mset, 1, { h: 'a', g: 'b' });
    const finite = v => Number.isFinite(v);
    for (let c = 0; c < PUTTER; c++) for (const lie of lies) for (const land of lands) for (const pw of pws) for (const acc of accs) {
      if (Math.random === rO && 0) continue;
      if ((c % 3) && pw !== 1 && pw !== .3 && acc !== 0) continue; // (a thinner sweep for some clubs: the grid is large)
      surfAt = (x, z) => (x * x + z * z < 9 ? lie : land); heightAt = () => 0;
      G.club = c; G.ball.set(0, BALL_R, 0); G.aimYaw = 0; G.range = false; G.pturn = false; G.strokes = 0; G.state = 'aim';
      let cap = null, n = 0; ballStop = r => { cap = r; };
      try { hit(pw, acc); } catch (e) { o.bad.push(['hit threw', c, lie, land, pw, acc, String(e)]); ballStop = bO; continue; }
      const s = G.sim; let calls = 0; Math.random = () => { calls++; return .5; };
      for (; n < 200000 && !cap; n++) { try { stepBall(1 / 120); } catch (e) { o.bad.push(['step threw', c, lie, land, pw, acc, String(e)]); break; } if (!finite(G.ball.x + G.ball.y + G.ball.z + s.vel.x + s.vel.y + s.vel.z + (s.spin || 0))) { o.bad.push(['non-finite', c, lie, land, pw, acc, n]); break; } }
      Math.random = rO; ballStop = bO; o.cases++; o.rand += calls; { const snap1 = [G.ball.x, G.ball.z, s.back, n].join(); let cap2 = null; ballStop = r => { cap2 = r; }; surfAt = (x, z) => (x * x + z * z < 9 ? lie : land); G.ball.set(0, BALL_R, 0); G.aimYaw = 0; G.strokes = 0; Math.random = () => .93; try { hit(pw, acc); const s2 = G.sim; let n2 = 0; for (; n2 < 200000 && !cap2; n2++) stepBall(1 / 120); const snap2 = [G.ball.x, G.ball.z, s2.back, n2].join(); if (snap1 !== snap2 && cap !== 'holed') o.detDiff = (o.detDiff || []).concat([[c, lie, land, pw, acc, snap1, snap2]]).slice(0, 5); } catch (e) {} Math.random = rO; ballStop = bO; } o.maxSteps = Math.max(o.maxSteps, n);
      if (!cap) { o.finishFail++; if (o.finishFail < 5) o.bad.push(['never stopped', c, lie, land, pw, acc, n]); continue; }
      o.maxBack = Math.max(o.maxBack, s.back || 0); o.maxTime = Math.max(o.maxTime, n / 120);
      if ((s.back || 0) > 4.5 + 1e-6) o.bad.push(['back above cap', c, lie, land, pw, acc, s.back]);
      // the online check: the shot an honest client would report (res 'rest', to = end = where the ball stopped)
      if (cap === 'rest' && true) { const to = [+G.ball.x.toFixed(2), +G.ball.z.toFixed(2)], P = Number.isFinite(pw) ? Math.min(1, Math.max(0, pw)) : 0;
        const shot = { hole: 0, n: 0, club: c, res: 'rest', st: 1, yaw: G.aimYaw, pw: P, ac: 0, from: [0, 0], to, end: to, land: s.land ? [+s.land.x.toFixed(2), +s.land.z.toFixed(2)] : null };
        M.ball.h = [0, 0]; M.st.h = 0; M.done.h = false; M.hole = 0; M.turn = 'h'; let pass; try { pass = onlShotOk(M, 'h', shot); } catch (e) { pass = 'threw ' + e.message; }
        if (pass !== true && pw <= 1 && pw >= 0 && Number.isFinite(pw)) { o.rejected.push([CLUBS[c].name, lie, land, pw, acc, to, pass]); } }
    }
    surfAt = sO; heightAt = hO; Math.random = rO; ballStop = bO; return o;
  });
  console.log(`  sweep: ${S.cases} shots, longest ${S.maxTime.toFixed(1)} s of rolling, deepest draw-back ${S.maxBack.toFixed(2)} yd, ${S.rejected.length} honest shots refused by the online check`);
  ok(S.cases > 3000 && !S.bad.length, 'every club, lie, landing surface, power and contact: finite values, no throw, draw-back within the cap', S.bad.slice(0, 5));
  ok(S.finishFail === 0 && S.maxTime < 31, 'every shot comes to rest within the 30 s roll limit (no ball that spins forever)', { finishFail: S.finishFail, maxTime: S.maxTime });
  ok(!S.detDiff, 'the same shot gives the same result whatever Math.random returns (host and guest simulate identically; Math.random is only used for effects)', S.detDiff);
  console.log('  (Math.random is called ' + S.rand + ' times across the sweep: effects such as splashes and sounds)');
  ok(S.rejected.length === 0, 'an honest shot with spin always passes the online plausibility check', S.rejected.slice(0, 6));

  // 3: the cup and the water
  const C = await page.evaluate(() => {
    const sO = surfAt, hO = heightAt, bO = ballStop, o = {}; heightAt = () => 0;
    const run = (pinZ, greenFromZ, club, pw) => { surfAt = (x, z) => (x * x + z * z < 9 ? 'fairway' : z >= greenFromZ ? 'green' : 'water'); G.club = club; G.ball.set(0, BALL_R, 0); G.aimYaw = Math.PI; G.range = false; G.pturn = false; G.strokes = 0; G.state = 'aim'; G.holed = false;
      const save = H.pinV.clone(); H.pinV.set(0, 0, pinZ); const results = []; ballStop = r => { results.push(r); }; hit(pw, 0); for (let i = 0; i < 200000 && !results.length; i++) stepBall(1 / 120); const end = { x: G.ball.x, z: G.ball.z, spin: G.sim.spin, back: G.sim.back };
      H.pinV.copy(save); return { results, end }; };
    const sw = CLUBS.findIndex(c => c.name === 'Sand Wedge'), carry = clubCarry(sw);
    // a pin 3 yd short of where the ball lands, so a ball that draws back passes over the cup (or not)
    o.cup = [3, 4, 5].map(back => run(carry - back, 0, sw, 1));
    // the front edge of the green 1 yd before the landing spot: a spinning ball backs up into the water
    o.water = run(carry + 20, carry - 1, sw, 1);
    surfAt = sO; heightAt = hO; ballStop = bO; return o;
  });
  console.log('  cup runs:', JSON.stringify(C.cup.map(r => [r.results.join('+'), +r.end.z.toFixed(1), +(r.end.back || 0).toFixed(1)])), ' water run:', JSON.stringify([C.water.results, +C.water.end.z.toFixed(1)]));
  ok(C.cup.every(r => r.results.length === 1), 'a ball that draws back over the cup ends the shot once (no double result)', C.cup.map(r => r.results));
  ok(C.water.results.length === 1 && C.water.results[0] === 'water', 'a ball that backs up off the green into water is a water ball (one result, penalty path)', C.water.results);

  // 4: real holes
  const R = await page.evaluate(() => {
    const rO = Math.random, bO = ballStop, o = { shots: 0, onGreen: 0, spinBanner: 0, backs: [], rolls: {}, bad: [], stuck: 0, byClub: {} };
    for (const course of ['parkland', 'coast']) {
      G.course = course; G.range = false; G.quick = false; G.pturn = false; const hs = curHoles();
      for (let h = 0; h < hs.length; h++) {
        G.hole = h; startHole(); H.wind = { mph: 0, yaw: 0, x: 0, z: 0 };
        for (const dist of [55, 75, 95, 115, 135, 155]) for (const side of [0, 14, -14]) {
          const dir = Math.atan2(H.pin[0] - 0, H.pin[1] - 0), bx = H.pin[0] - Math.sin(dir) * dist + Math.cos(dir) * side, bz = H.pin[1] - Math.cos(dir) * dist - Math.sin(dir) * side, sf = surfAt(bx, bz);
          if (sf === 'water' || sf === 'ob' || sf === 'green') continue;
          G.ball.set(bx, heightAt(bx, bz) + BALL_R, bz); G.state = 'aim'; G.strokes = 0; G.holed = false; G.pickUp = false;
          G.aimYaw = yawTo(H.pin[0] - bx, H.pin[1] - bz); G.club = autoClub(); if (G.club === PUTTER) continue;
          const c = G.club, lie = (SURF[sf] || {}).lie || 1, d = d2(G.ball, H.pinV), pw = Math.min(1, Math.max(.05, (d - dropK()) / (clubCarry(c) * lie)));
          let cap = null; ballStop = r => { cap = r; }; hit(pw, 0); const s = G.sim; let n = 0;
          for (; n < 200000 && !cap; n++) { stepBall(1 / 120); if (!Number.isFinite(G.ball.x + G.ball.z + G.ball.y)) { o.bad.push(['nonfinite', course, h, dist]); break; } }
          ballStop = bO; o.shots++; if (!cap) { o.stuck++; continue; }
          const stop = surfAt(G.ball.x, G.ball.z), nm = CLUBS[c].name; (o.byClub[nm] = o.byClub[nm] || { n: 0, green: 0, banner: 0, back: 0 }).n++;
          if (cap === 'rest' && stop === 'green') { o.onGreen++; o.byClub[nm].green++; if ((s.back || 0) >= 3) { o.spinBanner++; o.byClub[nm].banner++; } if (s.back > 0.5) o.backs.push(+s.back.toFixed(1)); o.byClub[nm].back += s.back || 0; }
        }
      }
    }
    Math.random = rO; ballStop = bO; return o;
  });
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  const maxBack = Math.max(0, ...R.backs); console.log(`  deepest draw-back on a real green: ${maxBack} yd`); console.log(`  real holes: ${R.shots} approach shots, ${R.onGreen} came to rest on a green (${pct(R.onGreen, R.shots)}%), "Spin! Checks up" on ${R.spinBanner} of them (${pct(R.spinBanner, R.onGreen)}%), draw-backs over half a yard: ${R.backs.length}`);
  for (const [k, v] of Object.entries(R.byClub)) console.log(`    ${k.padEnd(15)} ${String(v.n).padStart(3)} shots, ${String(v.green).padStart(3)} on a green, banner ${String(v.banner).padStart(3)}, mean draw-back ${(v.back / Math.max(1, v.green)).toFixed(2)} yd`);
  ok(R.shots > 80 && !R.bad.length && R.stuck === 0, 'approach shots on all real holes: nothing non-finite, nothing stuck', { bad: R.bad.slice(0, 3), stuck: R.stuck, shots: R.shots });
  ok(R.spinBanner <= R.onGreen * .35, `the banner shows on a minority of green-landing approach shots (${R.spinBanner} of ${R.onGreen})`, { banner: R.spinBanner, onGreen: R.onGreen });
  ok(!log.errors.length, 'no JS errors', log.errors);
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
