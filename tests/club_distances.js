// Club distance calibration (#45): full-power carries per club and difficulty, measured by stepping the real ball sim on the driving range.
//   node tests/club_distances.js     (exit 1 on failure)
const { launch } = require('./lib');
const WANT = { Driver: 225, '3 Wood': 205, Hybrid: 190, '5 Iron': 175, '6 Iron': 165, '7 Iron': 155, '8 Iron': 145, '9 Iron': 135, 'Pitching Wedge': 120, 'Gap Wedge': 105, 'Sand Wedge': 85 };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  for (const vp of [{ w: 390, h: 844 }, { w: 1280, h: 720 }]) {
    process.env.VW = vp.w; process.env.VH = vp.h;
    const { browser, page, log } = await launch(vp.w < 500 ? { device: 'iphone' } : {});
    await page.evaluate(() => startRange());
    for (const diff of ['easy', 'normal', 'pro']) {
      const r = await page.evaluate(d => {
        setDiff(d); const out = {};
        for (let i = 0; i < PUTTER; i++) {
          G.club = i; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.aimYaw = Math.PI; G.state = 'aim'; G.range = true; G.rng.shots.length = 0;
          hit(1, 0); let n = 0; while (G.state === 'flight' && !G.sim.result && n++ < 20000) stepBall(1 / 60);
          out[CLUBS[i].name] = G.rng.shots[G.rng.shots.length - 1].carry;
        } return out;
      }, diff);
      console.log(diff, JSON.stringify(r));
      const k = { easy: [1.04, 1.1], normal: [.97, 1.03], pro: [.9, .98] }[diff];
      for (const [n, w] of Object.entries(WANT)) ok(r[n] >= w * k[0] - 1 && r[n] <= w * k[1] + 1, `${vp.w}px ${diff} ${n} carries ${r[n]} (Normal target ${w})`);
      const v = Object.values(r); ok(v.every((c, i) => !i || c < v[i - 1]), `${diff}: carries strictly decrease down the bag`);
    }
    ok(!log.errors.length, 'no JS errors ' + JSON.stringify(log.errors)); await browser.close();
  }
  process.exit(fails ? 1 : 0);
})();
