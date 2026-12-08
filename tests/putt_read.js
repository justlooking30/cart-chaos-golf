// Putt-break read vs real putts (#107): from many spots on all 6 greens, the bag's read (puttRead) must agree with what the game's own roll physics does when you putt
// straight at the pin with just enough power to reach it: lateral break within ~0.5 ft and the right direction, long/short within ~1 ft. Run on every difficulty.
//   node tests/putt_read.js
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch();
  await page.evaluate(() => { window.ballStop = r => { G.sim.result = r; tracerEnd(); }; }); // sim only: skip the Daisy / Paul hand-offs
  for (const diff of ['easy', 'normal', 'pro']) {
    const R = await page.evaluate(diff => {
      setDiff(diff); const out = [];
      for (const course of ['coast', 'parkland']) for (let h = 0; h < 3; h++) {
        G.course = course; loadHole(h); holeEnv(course, h); G.strokes = 1;
        const gx = H.green[0], gz = H.green[1], rg = H.green[2];
        for (const r of [4, 8, 12]) for (let a = 0; a < 6.28; a += 1.05) {
          const x = H.pin[0] + Math.cos(a) * r, z = H.pin[1] + Math.sin(a) * r; if (surfAt(x, z) !== 'green') continue;
          G.ball.set(x, heightAt(x, z) + BALL_R, z); G.club = PUTTER; G.state = 'aim'; G.pturn = false; G.range = false;
          const yaw = yawTo(H.pin[0] - x, H.pin[1] - z), d = d2(G.ball, H.pinV), read = puttRead(); G.aimYaw = yaw;
          hit(Math.min(1, d / clubCarry(PUTTER)), 0); const s = G.sim; let n = 0; while (!s.result && n++ < 40000) stepBall(1 / 60);
          const f = fwdOf(yaw), rt = rightOf(yaw), dx = G.ball.x - x, dz = G.ball.z - z;
          out.push({ hole: course + ' ' + H.name, d, res: s.result, cross: dx * rt.x + dz * rt.z, along: dx * f.x + dz * f.z - d, readCross: (read.dir === 'left' ? -1 : read.dir === 'right' ? 1 : 0) * read.ft / 3, readText: read.text, ft: read.ft, slope: read.slope });
        }
      } return out;
    }, diff);
    const used = R.filter(p => p.res === 'rest'), holes = new Set(used.map(p => p.hole));
    const worstLat = Math.max(...used.map(p => Math.abs(p.cross * 3 - p.readCross * 3)));
    const wrongDir = used.filter(p => Math.abs(p.cross * 3) > .5 && Math.sign(p.cross) !== Math.sign(p.readCross));
    ok(used.length >= 12 && holes.size === 6, `${diff}: ${used.length} real putts compared (${R.length - used.length} holed out) across ${holes.size} greens`);
    ok(worstLat <= .5, `${diff}: read vs real break, worst gap ${worstLat.toFixed(2)} ft (limit 0.5)`);
    ok(!wrongDir.length, `${diff}: the read is never the wrong way for a break over 0.5 ft (${wrongDir.length} wrong)`);
    const slopeBad = used.filter(p => Math.abs(p.along * 3) > 1 && ((p.along > 0) !== (p.slope === 'downhill')) && p.slope !== 'level');
    ok(!slopeBad.length, `${diff}: uphill / downhill word agrees with whether the putt runs long or short (${slopeBad.length} off)`);
    const spread = Math.max(...used.map(p => Math.abs(p.cross * 3))); ok(spread > .8, `${diff}: greens really do break (max ${spread.toFixed(1)} ft)`);
  }
  ok(!log.errors.length, 'no JS errors ' + JSON.stringify(log.errors.slice(0, 2))); await browser.close(); process.exit(fails ? 1 : 0);
})();
