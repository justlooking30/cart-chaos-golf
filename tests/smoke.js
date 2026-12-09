// CI smoke suite: a fast subset (aim for < 10 minutes on 4 cores). Each check opens its own headless Chromium; 3 run at a time.
// Usage: node smoke.js [name ...]   (no names = all). Exit code 1 if any check fails. Logs in tests/logs/, screenshots in tests/shots/.
const { launch, shot, noRender } = require('./lib'); const fs = require('fs'), path = require('path');
process.env.VW = process.env.VW || '480'; process.env.VH = process.env.VH || '270';
const LOGS = path.join(__dirname, 'logs'); fs.mkdirSync(LOGS, { recursive: true });
// SCALE multiplies every wait: GitHub's runners render in software, several times slower than a dev machine (CI sets SCALE=4)
const SCALE = +(process.env.SCALE || 1);
const wait = (page, fn, arg, ms = 240000) => page.waitForFunction(fn, arg, { timeout: ms * SCALE });
const fontsOnly = c => /ERR_FAILED/.test(c) || /fonts\.g/.test(c);
const bad = log => [...log.errors, ...log.frame, ...log.console.filter(c => c.startsWith('error') && !fontsOnly(c) && !/404/.test(c)), ...log.console.filter(c => /stuck in/.test(c))];
const startGolf = async page => { await page.evaluate(() => document.getElementById('startBtn').click()); await wait(page, () => G.state === 'aim'); };

const CHECKS = {
  async load({ page, log }) {
    const n = await page.evaluate(() => [...document.scripts].filter(s => /js\//.test(s.src)).length);
    const defs = await page.evaluate(() => ['startGame', 'startDrive', 'startRange', 'hit', 'PAUL', 'DAISY', 'HELP_LINES'].filter(k => { try { return typeof eval(k) === 'undefined'; } catch (e) { return true; } }));
    return { pass: n >= 18 && !defs.length && !bad(log).length, info: { scripts: n, missing: defs, bad: bad(log) } };
  },
  async aimSwing({ page, log }) {
    await startGolf(page); const y0 = await page.evaluate(() => G.aimYaw); await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(500); await page.keyboard.up('ArrowLeft');
    const ph = []; for (let i = 0; i < 3; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(500); ph.push(await page.evaluate(() => ({ phase: G.meter.phase, st: G.state }))); }
    const y1 = await page.evaluate(() => G.aimYaw); return { pass: y1 !== y0 && ph[0].phase === 1 && ph[1].phase === 2 && ph[2].st === 'flight' && !bad(log).length, info: { y0, y1, ph, bad: bad(log) } };
  },
  async helpUp({ page, log }) {
    await startGolf(page); const before = await page.evaluate(() => G.strokes); await page.evaluate(() => __golf.hit(0.9, -0.25)); await wait(page, () => G.state === 'chase');
    await page.evaluate(() => { window.__ph = []; setInterval(() => { const e = G.enc, p = e ? e.phase : (G.state === 'aim' ? 'AIM' : '-'); if (__ph[__ph.length - 1] !== p) __ph.push(p); }, 30); });
    await wait(page, () => G.enc && G.enc.phase === 'hunt');
    await page.evaluate(() => { const { cart, player } = __golf; window.__park = setInterval(() => { const e = G.enc; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); });
    await wait(page, () => __ph.includes('AIM') && G.state === 'aim' && !G.enc, null, 360000);
    const r = await page.evaluate(() => ({ seq: __ph, strokes: G.strokes })), want = ['splat', 'hu_out', 'hu_walk', 'hu_reach', 'hu_pull', 'hu_hop', 'hu_back', 'hu_board'], idx = want.map(p => r.seq.indexOf(p));
    return { pass: idx.every((v, i) => v >= 0 && (i === 0 || v > idx[i - 1])) && r.strokes - before === 2 && !bad(log).length, info: { seq: r.seq, delta: r.strokes - before, bad: bad(log) } };
  },
  async vsPaul({ page, log }) {
    await page.evaluate(() => { document.querySelector('.partnerBtn[data-partner=paul]').click(); document.getElementById('startBtn').click(); }); await wait(page, () => G.state === 'aim');
    await page.evaluate(() => { window.__ts = []; setInterval(() => { const t = G.pturn ? 'paul' : 'you'; if (['aim', 'flight', 'paul'].includes(G.state) && __ts[__ts.length - 1] !== t) __ts.push(t); }, 30); });
    for (let turn = 0; turn < 1; turn++) { // one full round (you, Paul, you again) is the turn-order check
      await wait(page, () => G.state === 'aim' && !G.pturn); await page.evaluate(() => { const c = CLUBS[G.club], d = d2(G.ball, H.pinV); G.aimYaw = smartAim(); hit(Math.min(1, d / c.carry), 0); });
      const t0 = Date.now(); while (Date.now() - t0 < 200000 * SCALE) { const s = await page.evaluate(() => ({ st: G.state, ph: G.enc && G.enc.phase })); if (s.st === 'cart' && /^rd_/.test(s.ph || '')) await page.keyboard.press('Space'); if (s.st === 'chase') { await page.evaluate(() => { if (!window.__pk) window.__pk = setInterval(() => { const e = G.enc, { cart, player } = __golf; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); }); } if (await page.evaluate(() => __ts.filter(x => x === 'paul').length > 0 && G.state === 'aim' && !G.pturn)) break; await page.waitForTimeout(200); }
    }
    const ts = await page.evaluate(() => __ts); return { pass: ts.length >= 3 && ts[0] === 'you' && ts[1] === 'paul' && ts[2] === 'you' && !bad(log).length, info: { turns: ts, bad: bad(log) } };
  },
  async driveEject({ page, log }) {
    await page.evaluate(() => startDrive()); await wait(page, () => G.state === 'drive'); await page.keyboard.down('KeyW'); await wait(page, () => cart.v > 2, null, 60000).catch(() => {}); const v = await page.evaluate(() => cart.v); await page.keyboard.up('KeyW'); // wait on game progress, not wall time: runners render slowly
    let tree = null; for (let i = 0; i < 60 && !tree; i++) { tree = await page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, tr, th] of ck.trees) if (th > 4 && tr > .3 && surfAt(tx, tz) !== 'water') return { tx, tz }; return null; }); if (!tree) await page.waitForTimeout(1000); }
    await page.evaluate(t => { cart.pos.set(t.tx, heightAt(t.tx, t.tz - 9), t.tz - 9); cart.h = 0; cart.v = 53.8; cart.vy = 0; DRV.air = 0; DRV.ejectCd = 0; window.__ph = []; setInterval(() => { const E = DRV.eject, p = E ? E.phase : 'none'; if (__ph[__ph.length - 1] !== p) __ph.push(p); }, 25); }, tree);
    await wait(page, () => __ph.includes('fly')); const kind = await page.evaluate(() => DRV.eject ? DRV.eject.kind : null); await wait(page, () => DRV.eject == null && __ph.includes('down'), null, 400000); // recovery: getup or the crawl back to the cart (up to 20 s of game time), then the fade
    const r = await page.evaluate(() => ({ phases: __ph, inCart: cart.girl.parent === cart.group || paul.parent === cart.group, st: G.state }));
    return { pass: v > 2 && kind === 'tree' && ['fly', 'down'].every(p => r.phases.includes(p)) && (r.phases.includes('crawl') || r.phases.includes('getup')) && r.inCart && r.st === 'drive' && !bad(log).length, info: { drivingSpeed: v, kind, ...r, bad: bad(log) } };
  },
  async drinks({ page, log }) {
    await page.evaluate(() => startDrive()); await wait(page, () => G.state === 'drive'); await page.waitForTimeout(1500);
    await page.evaluate(() => { cart.v = 0; openDrinks(); }); await wait(page, () => G.drinksMenu); const items = await page.evaluate(() => document.querySelectorAll('#drinkList button').length);
    await page.evaluate(() => chooseDrink(DRINKS[2])); await wait(page, () => MIX.active || MIX.holding, null, 60000); await wait(page, () => !MIX.active && !MIX.holding && !SERVE.on && !SERVE.pre, null, 240000);
    const r = await page.evaluate(() => ({ menu: G.drinksMenu, inCart: cart.girl.parent === cart.group, st: G.state })); return { pass: items >= 5 /* the drinks menu is a menu of the day: 5 items */ && !r.menu && r.inCart && r.st === 'drive' && !bad(log).length, info: { items, ...r, bad: bad(log) } };
  },
  async leapHunt({ page, log }) { // #83: after a real splash on The Leap, Daisy sat across the inlet and the hunt never ended
    await page.evaluate(() => { const r = __golf.renderer, o = r.render.bind(r); r.render = () => {}; window.__rr = o; }); // logic only: game time follows wall time, so skip the slow software rendering
    await wait(page, () => LOAD.ready); // since the fast start (#141) a mode tapped before the models are in is held and replayed later, which restarted at hole 1 over this test's jump to hole 2
    await page.evaluate(() => { G.course = 'coast'; document.getElementById('startBtn').click(); G.hole = 1; startHole(); }); await wait(page, () => G.state === 'aim' && H.name === 'The Leap');
    await page.evaluate(() => { G.club = 5; G.aimYaw = yawTo(24 - G.ball.x, 90 - G.ball.z); hit(.35, 0); }); // a short shot into the inlet
    await wait(page, () => G.enc && G.enc.phase === 'hunt', null, 240000);
    const start = await page.evaluate(() => ({ player: surfAt(player.pos.x, player.pos.z), cart: surfAt(cart.pos.x, cart.pos.z), d: d2(cart.pos, player.pos), res: G.sim && G.sim.result }));
    await wait(page, () => !G.enc || G.enc.phase !== 'hunt' || G.enc.t > 10.5, null, 240000);
    const r = await page.evaluate(() => ({ phase: G.enc ? G.enc.phase : 'ended', t: G.enc ? G.enc.t : 0 }));
    const dry = x => x !== 'water' && x !== 'ob';
    return { pass: r.phase !== 'hunt' && dry(start.player) && dry(start.cart) && !bad(log).length, info: { ...r, start, bad: bad(log) } }; // the player and Daisy start on dry land, and the hunt ends within ~10 s
  },
  async glb404({ page, log }) {
    await page.waitForTimeout(6000); const r = await page.evaluate(() => ({ daisyGlb: !!DAISY.glb, paulGlb: !!PAUL.glb, standIn: cart.girl.visible })); await startGolf(page);
    return { pass: !r.daisyGlb && !r.paulGlb && r.standIn && !bad(log).length, info: { ...r, bad: bad(log) } };
  },
  async titleIphone14({ page, log }) { return titleCheck(page, log); },
  async titlePixel7({ page, log }) { return titleCheck(page, log); },
};
async function titleCheck(page, log) {
  const r = await page.evaluate(() => { const fit = document.scrollingElement.scrollHeight <= innerHeight + 1 && document.scrollingElement.scrollWidth <= innerWidth + 1; const tap = id => { const e = document.querySelector(id), b = e.getBoundingClientRect(), top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!top && (e === top || e.contains(top)); }; return { fit, w: innerWidth, h: innerHeight, touch: matchMedia('(pointer: coarse)').matches, btns: ['#startBtn', '#driveBtn', '#rangeBtn'].map(tap) }; });
  return { pass: r.fit && r.touch && r.btns.every(Boolean) && !bad(log).length, info: { ...r, bad: bad(log) } };
}
const OPTS = { glb404: { blockRe: /\/models\/[^/]*\.glb(\.js)?$/ }, titleIphone14: { deviceName: 'iPhone 14' }, titlePixel7: { deviceName: 'Pixel 7' } };

// Checks that only read game state run without rendering (see lib.noRender): game time then follows wall time, so they finish in about a
// minute on a slow software-rendering runner instead of timing out. Screenshots of a failure turn rendering back on first.
const NORENDER = new Set(['helpUp', 'vsPaul', 'driveEject', 'drinks']);
const failShot = async (h, name) => { if (NORENDER.has(name)) { await noRender(h.page, false); await h.page.waitForTimeout(2500); } await shot(h.page, `ci_FAIL_${name}`); };
async function runOne(name) {
  const t0 = Date.now(); let h; try { h = await launch(OPTS[name] || {}); if (NORENDER.has(name)) await noRender(h.page, true); const res = await CHECKS[name](h); if (!res.pass) await failShot(h, name); await h.browser.close(); return { name, ...res, sec: Math.round((Date.now() - t0) / 1000) }; }
  catch (e) { try { if (h) await failShot(h, name); if (h) await h.browser.close(); } catch (x) {} return { name, pass: false, info: { exception: String(e).slice(0, 400) }, sec: Math.round((Date.now() - t0) / 1000) }; }
}
(async () => {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CHECKS), results = [], queue = [...names], CONC = +(process.env.CONC || 3);
  await Promise.all(Array.from({ length: CONC }, async () => { while (queue.length) { const n = queue.shift(), r = await runOne(n); results.push(r); fs.writeFileSync(path.join(LOGS, `${n}.json`), JSON.stringify(r, null, 1)); console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${n}  (${r.sec}s)${r.pass ? '' : '  ' + JSON.stringify(r.info).slice(0, 400)}`); } }));
  const failed = results.filter(r => !r.pass); console.log(`\n${results.length - failed.length}/${results.length} passed`); process.exit(failed.length ? 1 : 0);
})();
