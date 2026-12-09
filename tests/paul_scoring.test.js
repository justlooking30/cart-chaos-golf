/* Paul's simulated scoring (#142 follow-up): he is meant to play around par to bogey on every hole of both courses (README). This simulates his whole hole with the real planner
   (paulPlan), ball physics, hazards and penalties, 60 times per hole, on Easy and Normal, and checks his average on every hole. Run: node tests/paul_scoring.test.js [runs]
   (it prints a table; PAUL_TABLE=1 shows every hole even when all pass) */
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch(); const runs = +process.argv[2] || 60;
  const TRACE = !!process.env.PAUL_TRACE;
  const res = await page.evaluate(([runs, seed0]) => {
    let seed = seed0; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; // seeded: the same shots every run, so the test is not flaky
    const out = [], realEnc = startEncounter; startEncounter = () => {}; // no Daisy in the simulation
    for (const diff of ['easy', 'normal']) for (const course of ['parkland', 'coast']) {
      const list = course === 'coast' ? COAST_HOLES : HOLES;
      for (let h = 0; h < list.length; h++) {
        G.course = course; G.len = 'full9'; G.quick = false; G.diff = diff; G.range = false; G.vsPaul = true; G.pturn = false; loadHole(h); holeEnv(course, h);
        let sum = 0, caps = 0, worst = 0; const traces = [];
        for (let r = 0; r < runs; r++) {
          G.strokes = 0; G.holed = false; G.ballHidden = false; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); let guard = 0, tr = [];
          while (!G.holed && G.strokes < H.par + 6 && guard++ < 40) {
            const p = paulPlan(); G.club = p.club; G.aimYaw = p.aim; G.state = 'aim'; hit(p.power, p.acc);
            let k = 0; while (G.state === 'flight' && !(G.sim && G.sim.result) && k++ < 60000) stepBall(1 / 60); G.state = 'idle'; tr.push(CLUBS[p.club].name.slice(0, 4) + ' ' + Math.round(d2(G.ball, H.pinV)) + ':' + G.sim.result + '@' + (G.sim.land ? G.sim.land.x.toFixed(0) + ',' + G.sim.land.z.toFixed(0) : '-') + ' ->' + G.ball.x.toFixed(0) + ',' + G.ball.z.toFixed(0) + ' aim' + p.aim.toFixed(2) + ' pw' + p.power.toFixed(2));
          }
          const sc = Math.min(G.strokes, H.par + 6); sum += sc; worst = Math.max(worst, sc); if (sc >= H.par + 6) { caps++; traces.push(tr.join(' | ')); }
        }
        out.push({ diff, course, hole: h + 1, name: H.name, par: H.par, avg: sum / runs, caps, worst, traces });
      }
    }
    startEncounter = realEnc; return out;
  }, [runs, +process.env.PAUL_SEED || 20261209]);
  for (const r of res) { if (TRACE) r.traces.forEach(t => console.log(`CAP ${r.diff} ${r.hole} ${r.name}: ${t}`)); if (process.env.PAUL_TABLE || r.avg > r.par + 2) console.log(`${r.diff} ${r.course} ${r.hole} ${r.name} par ${r.par}: avg ${r.avg.toFixed(2)}, capped ${r.caps}/${runs}, worst ${r.worst}`); ok(r.avg <= r.par + 2, `${r.diff} ${r.course} hole ${r.hole} ${r.name}: Paul averages ${r.avg.toFixed(1)} (par ${r.par}, limit ${r.par + 2})`); ok(r.caps <= Math.max(1, Math.floor(runs * .034)), `${r.diff} ${r.course} hole ${r.hole} ${r.name}: Paul hits the par+6 cap ${r.caps}/${runs} times (a hole shows at most 2 in 60)`); }
  { const caps = res.reduce((a, r) => a + r.caps, 0), n = res.length * runs; ok(caps / n < .01, `overall Paul hits the par+6 cap ${caps}/${n} times (${(caps / n * 100).toFixed(2)}%, under 1%)`); }
  for (const diff of ['easy', 'normal']) for (const course of ['parkland', 'coast']) { const rows = res.filter(r => r.diff === diff && r.course === course), rel = rows.reduce((a, r) => a + r.avg - r.par, 0) / rows.length; ok(rel >= -.5 && rel <= 1.6, `${diff} ${course}: on average ${rel.toFixed(2)} over par per hole (par to bogey)`); }
  ok(!log.errors.length, 'no JS errors ' + log.errors.join('|')); await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
