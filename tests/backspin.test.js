// Backspin (#179): irons spin. Run: node tests/backspin.test.js  (headless Playwright; exit 1 on failure)
// Flat test ground (surfAt / heightAt replaced) so a shot's lie and landing surface are exactly what each check names; zero wind; Normal difficulty.
const { launch } = require('./lib');
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : ' ' + JSON.stringify(i))); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch();
  const R = await page.evaluate(() => {
    startRange(); setDiff('normal'); H.wind = { mph: 0, yaw: 0, x: 0, z: 0 };
    const sO = surfAt, hO = heightAt;
    const run = (club, lie, land, pw, acc, spinOff) => {
      surfAt = (x, z) => (x * x + z * z < 9 ? lie : land); heightAt = () => 0;
      const sp = CLUBS[club].spin; if (spinOff) CLUBS[club].spin = 0;
      G.club = club; G.ball.set(0, BALL_R, 0); G.aimYaw = 0; G.range = false; G.pturn = false; G.strokes = 0;
      const saved = ballStop; let cap = null; ballStop = r => { cap = r; };
      hit(pw, acc); const s = G.sim; const spin0 = s.spin; let apex = 0; for (let i = 0; i < 100000 && !cap; i++) { stepBall(1 / 120); apex = Math.max(apex, G.ball.y); }
      ballStop = saved; CLUBS[club].spin = sp;
      const o = { carry: s.carry, total: Math.hypot(G.ball.x, G.ball.z), back: s.back, spin0, apex, res: cap, x: G.ball.x, z: G.ball.z }; surfAt = sO; heightAt = hO; return o;
    };
    const rows = [];
    for (let c = 0; c < PUTTER; c++) rows.push({ name: CLUBS[c].name, nominal: clubCarry(c), on: run(c, 'fairway', 'green', 1, 0), off: run(c, 'fairway', 'green', 1, 0, true), rough: run(c, 'rough', 'green', 1, 0), fwy: run(c, 'fairway', 'fairway', 1, 0), again: run(c, 'fairway', 'green', 1, 0) });
    const part = {}; for (const c of [8, 9, 10]) { part[c] = [.3, .5, .7, 1].map(pw => run(c, 'fairway', 'green', pw, 0)); part[c + 'mis'] = run(c, 'fairway', 'green', 1, .6); }
    // the putter on a green: distance is power x carry exactly as before (no spin)
    surfAt = () => 'green'; heightAt = () => 0; const putts = [.2, .5, 1].map(pw => { G.club = PUTTER; G.ball.set(0, BALL_R, 0); G.aimYaw = 0; G.strokes = 0; const saved = ballStop; let cap = null; ballStop = r => { cap = r; }; hit(pw, 0); const sp = G.sim.spin; for (let i = 0; i < 100000 && !cap; i++) stepBall(1 / 120); ballStop = saved; return { pw, d: Math.hypot(G.ball.x, G.ball.z), sp, want: clubCarry(PUTTER) * pw }; }); surfAt = sO; heightAt = hO;
    return { rows, part, putts, spins: CLUBS.map(c => c.spin) };
  });
  for (const r of R.rows) {
    const roll = r.on.total - r.on.carry, rollR = r.rough.total - r.rough.carry, rollOff = r.off.total - r.off.carry;
    console.log(`  ${r.name.padEnd(15)} carry ${r.on.carry.toFixed(1)} (no spin ${r.off.carry.toFixed(1)})  green from fairway: ${roll >= 0 ? 'rolls ' + roll.toFixed(1) : 'draws back ' + (-roll).toFixed(1)} (was ${rollOff.toFixed(1)})  from rough: ${rollR.toFixed(1)}  apex ${r.on.apex.toFixed(1)} (${r.off.apex.toFixed(1)})`);
    ok(Math.abs(r.on.carry / r.off.carry - 1) < .03 && Math.abs(r.on.carry / r.nominal - 1) < .03, `${r.name}: carry ${r.on.carry.toFixed(1)} within 3% of its no-spin carry ${r.off.carry.toFixed(1)} and nominal ${r.nominal}`);
    ok(r.on.apex >= r.off.apex - 1e-6, `${r.name}: spin flies a touch higher (${r.on.apex.toFixed(1)} vs ${r.off.apex.toFixed(1)})`);
    ok(JSON.stringify(r.on) === JSON.stringify(r.again), `${r.name}: the same inputs give the same result`);
    ok(r.on.back <= 4.5 + 1e-6, `${r.name}: never spins back more than the cap (${r.on.back.toFixed(2)})`);
  }
  const by = n => R.rows.find(r => r.name === n), rollOf = (r, k) => r[k].total - r[k].carry;
  for (const n of ['Pitching Wedge', 'Gap Wedge', 'Sand Wedge']) ok(rollOf(by(n), 'on') <= 3.5 && rollOf(by(n), 'on') >= -4.6, `${n} from the fairway onto a green stops within a few yards or draws back (${rollOf(by(n), 'on').toFixed(1)})`);
  ok(rollOf(by('Sand Wedge'), 'on') < -2 && by('Sand Wedge').on.back >= 2, `a full sand wedge from the fairway visibly draws back (${by('Sand Wedge').on.back.toFixed(1)} yd)`);
  for (const n of ['Pitching Wedge', 'Gap Wedge', 'Sand Wedge', '9 Iron', '8 Iron']) ok(rollOf(by(n), 'rough') > rollOf(by(n), 'on') + 6 && rollOf(by(n), 'rough') > 8 && by(n).rough.back < .5, `${n} from the rough rolls out (${rollOf(by(n), 'rough').toFixed(1)} yd vs ${rollOf(by(n), 'on').toFixed(1)} from the fairway) and does not draw back`);
  ok(rollOf(by('5 Iron'), 'on') > 15 && rollOf(by('Driver'), 'on') > 50, `a long iron still rolls (${rollOf(by('5 Iron'), 'on').toFixed(1)} yd), a driver a lot (${rollOf(by('Driver'), 'on').toFixed(1)})`);
  ok(rollOf(by('7 Iron'), 'on') < rollOf(by('5 Iron'), 'on') * .6 && rollOf(by('7 Iron'), 'on') < 14, `a mid iron stops quickly (7 iron rolls ${rollOf(by('7 Iron'), 'on').toFixed(1)}, 5 iron ${rollOf(by('5 Iron'), 'on').toFixed(1)})`);
  const rolls = R.rows.map(r => rollOf(r, 'on')); ok(rolls.every((v, i) => !i || v <= rolls[i - 1] + 1.5), 'rollout shrinks down the bag', rolls.map(v => +v.toFixed(1)));
  ok(R.spins.slice(0, -1).every((v, i, a) => !i || v >= a[i - 1]) && R.spins[0] <= .1 && R.spins[R.spins.length - 2] >= .9 && R.spins[R.spins.length - 1] === 0, 'club spin rises from woods to wedges; the putter has none', R.spins);
  for (const n of ['Pitching Wedge', 'Gap Wedge', 'Sand Wedge']) ok(by(n).fwy.total - by(n).fwy.carry < 12, `${n} on a fairway landing runs out less than on the old physics`);
  const sw = R.part[10]; ok(sw[0].back < .5 && sw[3].back > sw[1].back && sw[1].back >= sw[0].back, 'less power, less spin (sand wedge draw-back grows with power)', sw.map(o => +o.back.toFixed(1)));
  ok(R.part['10mis'].back < R.part[10][3].back - 1, `a poor-contact swing spins less (${R.part['10mis'].back.toFixed(1)} vs ${R.part[10][3].back.toFixed(1)})`);
  for (const p of R.putts) ok(p.sp === 0 && Math.abs(p.d - p.want) < .4, `putter unchanged: power ${p.pw} rolls ${p.d.toFixed(2)} (want ${p.want}) with no spin`, p);
  ok(!log.errors.length, 'no JS errors', log.errors);
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
