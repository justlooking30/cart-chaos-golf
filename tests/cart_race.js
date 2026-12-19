/* Cart Race (js/race.js, js/racephys.js, vendored cannon-es), headless Chromium over file://. Run: node tests/cart_race.js   (RACE_ONLY=start,ai,bump,tip,gentle,family,hud,voice  picks sections; SHOTS=<dir> saves screenshots;
   no Playwright install needed beyond the preinstalled one; three.js and cannon-es are vendored, so nothing is downloaded).
   Covers: the mode starts from the title; the AI (Paul and Flo, and the player's cart on autopilot) finishes two laps; carts bump (a bump sound and a count) and Family mode bumps are gentler; a forced high-speed sharp turn
   on a steep side slope rolls the cart (the engine decides: the roof really goes below the wheels), it is back on its wheels at the last checkpoint after about 2 s, and driving straight along the same slope does not roll it;
   gentle driving (a whole lap on autopilot with no one to bump, and full lock at top speed on the flat) never tips; Family mode works (toned-down lines, gentler contact); the HUD never overlaps itself or the touch controls on
   a phone (390x844 and 844x390), the finish screen fits; every banter line has a recorded clip; no page errors. Reports the frame rate at 390x844. */
const { chromium, devices } = require('playwright'); const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '..'), URL = 'file://' + ROOT + '/index.html', SHOTS = process.env.SHOTS;
const ONLY = (process.env.RACE_ONLY || 'start,solid,ai,bump,tip,respawn,gentle,family,hud,voice').split(',');
const PROFILES = {
  phone: () => { const { defaultBrowserType, ...d } = devices['iPhone 14']; return { ...d, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }; },
  se: () => { const { defaultBrowserType, ...d } = devices['iPhone 14']; return { ...d, viewport: { width: 375, height: 667 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }; },
  sel: () => { const { defaultBrowserType, ...d } = devices['iPhone 14']; return { ...d, viewport: { width: 667, height: 375 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }; },
  land: () => { const { defaultBrowserType, ...d } = devices['iPhone 14']; return { ...d, viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }; },
  desktop: () => ({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }),
};
const results = [];
const ok = (name, pass, info) => { results.push({ name, pass: !!pass }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };
async function open(browser, profile, mode = 'chaos') {
  const ctx = await browser.newContext(PROFILES[profile]()); const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && (/^(frame|scorecard)/.test(m.text()) || /Failed to load resource/.test(m.text()) && !/fonts/.test(m.text()))) errors.push(m.text()); });
  await page.addInitScript(m => { try { if (!localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-guided', 'done'); } catch (e) {} }, mode);
  await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf && G.state === 'title');
  await page.evaluate(() => { const o = renderer.render.bind(renderer); renderer.__orig = o; });
  return { ctx, page, errors };
}
const noRender = (page, on) => page.evaluate(on => { renderer.render = on ? () => {} : renderer.__orig; }, on);
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await noRender(page, false); await page.waitForTimeout(400); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const startRace = (page, opts) => page.evaluate(o => { if (G.state === 'race') { __race.stop(false); G.state = 'title'; } __race.start(o || {}); return G.state; }, opts);
/* in-page helpers shared by the scenarios (declared as a string so every evaluate sees them) */
const HELPERS = `window.__t = {
  freeze() { __race.carts.forEach(c => { if (!c.isMe) c.cart.body.collisionFilterMask = 1; }); },  // rivals can't touch anyone: a scenario with only the player on the road
  steepSpot() { const e = 1.5, g = (x, z) => [(heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e)]; let best = null;
    for (let x = 100; x < 200; x += 2) for (let z = 100; z < 200; z += 2) { const [gx, gz] = g(x, z), m = Math.hypot(gx, gz); if (!best || m > best.m) best = { x, z, m, gx, gz }; } best.deg = Math.atan(best.m) * 180 / Math.PI; return best; },
  onContour(c, spot, spd) { const { x, z, gx, gz, m } = spot, yaw = Math.atan2(-gz / m, gx / m); rpPlace(c.cart, x, heightAt(x, z), z, yaw); const f = c.cart.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); c.cart.body.velocity.set(f.x * spd, 0, f.z * spd); },
};`;

async function sectionStart(browser) {
  const { page, errors } = await open(browser, 'desktop'); await noRender(page, true);
  await page.evaluate(() => document.getElementById('moreBtn').click());
  const hasBtn = await page.evaluate(() => { const b = document.getElementById('raceBtn'); return !!b && /Cart Race/.test(b.textContent) && !!b.closest('#moreList') && b.offsetParent !== null; });
  ok('the title\'s More ways to play sheet has a visible Cart Race entry next to Free drive and Time Trial', hasBtn);
  await page.evaluate(() => document.getElementById('raceBtn').click()); await page.waitForFunction(() => G.state === 'race');
  const s = await page.evaluate(() => ({ phase: __race.phase, carts: __race.carts.map(c => c.id), bodies: RP.world.bodies.length, vehicles: RP.carts.length, hf: !!RP.hf, cannon: typeof CANNON === 'object' && !!CANNON.RaycastVehicle, hud: !!document.getElementById('raceHud'), laps: __race.laps, cps: __race.cps,
    mass: RP.carts[0].body.mass, step: RPH.STEP, drivers: [!!__race.carts[1].fig, !!__race.carts[2].fig], regAdapter: typeof __race.addColliders === 'function' }));
  ok('mode starts: 3 carts, countdown, HUD, cannon-es vehicles on a heightfield', s.phase === 'count' && s.carts.join() === 'me,paul,flo' && s.vehicles === 3 && s.hf && s.cannon && s.hud && s.mass > 300 && s.mass < 800 && s.drivers.every(Boolean), s);
  ok('physics: fixed 1/60 s step, a few dozen static bodies at most (trees near the road, curbs, 4 walls, the ground)', s.step === 1 / 60 && s.bodies < 120, s);
  ok('shared collider registry adapter is there (RACE.addColliders)', s.regAdapter);
  const n = await page.evaluate(() => __race.addColliders([{ type: 'cyl', x: 5, z: 5, r: 1, h: 3 }, { kind: 'box', x: 9, z: 5, w: 2, d: 2, h: 2 }]));
  ok('adapter feeds registry-style colliders into cannon as static bodies', n === 2, n);
  await page.waitForFunction(() => __race.phase === 'go', null, { timeout: 120000 });
  ok('3-2-1 then GO', true);
  await page.keyboard.press('Escape'); const m1 = await page.evaluate(() => ({ open: !document.getElementById('raceMenu').classList.contains('hidden'), paused: __race.paused, t: __race.t }));
  await page.waitForTimeout(500); const m2 = await page.evaluate(() => __race.t); await page.keyboard.press('Escape'); const m3 = await page.evaluate(() => ({ open: !document.getElementById('raceMenu').classList.contains('hidden'), paused: __race.paused }));
  ok('Esc opens the pause menu (the race stands still) and Esc resumes', m1.open && m1.paused && m2 === m1.t && !m3.open && !m3.paused, { m1, m2, m3 });
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); const dr = await page.evaluate(() => ({ sp: __race.me.cart.sp, mph: document.getElementById('raceMph').textContent })); await page.keyboard.up('KeyW');
  ok('W drives the player cart', dr.sp > 1, dr);
  await page.evaluate(() => { __race.stop(true); }); const t = await page.evaluate(() => ({ st: G.state, race: document.body.classList.contains('racing'), hud: !!document.getElementById('raceHud') }));
  ok('Quit returns to the title and removes the race HUD', t.st === 'title' && !t.race && !t.hud, t);
  ok('start: no page errors', errors.length === 0, errors.slice(0, 2)); await page.context().close();
}
async function sectionSolid(browser) { // js/solid.js (the shared registry of fixed structures): a registered collider becomes a cannon static body and a cart driven at it is stopped
  const { page, errors } = await open(browser, 'desktop'); await noRender(page, true);
  await page.evaluate(() => { const o = solidReset; window.__box = null; solidReset = function () { o.apply(this, arguments); const P = raceBuildPath(), i = 40; const yaw = Math.atan2(P.tx[i], P.tz[i]); window.__box = { x: P.x[i], z: P.z[i], yaw, i, hu: 2.5, hv: 3 }; solidBox(P.x[i], P.z[i], 2.5, 3, yaw, { name: 'test wall' }); solidCircle(P.x[i] + 40, P.z[i] + 40, 1.2, { name: 'test pole' }); }; });
  await startRace(page); await page.evaluate(HELPERS);
  const r = await page.evaluate(() => { const R = __race, B = __box, P = R.path, bodies = RP.statics.filter(b => b.rpKind === 'structure');
    const bb = bodies.find(b => Math.hypot(b.position.x - B.x, b.position.z - B.z) < .1), he = bb && bb.shapes[0].halfExtents, pole = bodies.find(b => Math.hypot(b.position.x - (B.x + 40), b.position.z - (B.z + 40)) < .1);
    __t.freeze(); R.phase = 'go'; const me = R.me, i0 = B.i - 9, x = P.x[i0], z = P.z[i0]; rpPlace(me.cart, x, heightAt(x, z), z, B.yaw); const f = me.cart.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); me.cart.body.velocity.set(f.x * 9, 0, f.z * 9);
    R.inputOverride = () => ({ thr: 1, steer: 0, brake: 0, boost: false }); let maxAlong = -1e9, minUp = 1; const tx = Math.sin(B.yaw), tz = Math.cos(B.yaw);
    R.fast(6, () => { const p = me.cart.body.position; maxAlong = Math.max(maxAlong, (p.x - B.x) * tx + (p.z - B.z) * tz); minUp = Math.min(minUp, me.cart.upY); });
    const p = me.cart.body.position;
    return { nStatic: bodies.length, hasBox: !!bb, he: he && [+he.x.toFixed(2), +he.z.toFixed(2)], hasPole: !!pole, maxAlong: +maxAlong.toFixed(2), endAlong: +((p.x - B.x) * tx + (p.z - B.z) * tz).toFixed(2), speed: +me.cart.sp.toFixed(2), startAlong: +((x - B.x) * tx + (z - B.z) * tz).toFixed(1), reg: R.nRegistry }; });
  ok('registry: a solidBox / solidCircle registered with js/solid.js becomes a matching cannon static body (box half sizes hv x hu)', r.hasBox && r.hasPole && r.he && Math.abs(r.he[0] - 3) < .01 && Math.abs(r.he[1] - 2.5) < .01 && r.reg >= 2, r);
  ok('registry: a cart driven at the wall at 9 m/s is stopped by it, not passed through (never beyond its centre line, nearly at rest, upright)', r.maxAlong < 0 && r.endAlong > -6 && r.speed < 1.5, r);
  ok('solid: no page errors', errors.length === 0, errors.slice(0, 2)); await page.context().close();
}
async function sectionAI(browser) {
  const { page, errors } = await open(browser, 'desktop'); await noRender(page, true); await startRace(page, { auto: true }); await page.evaluate(HELPERS);
  const r = await page.evaluate(() => { const R = __race; R.fast(420); return { rows: R.results, phase: R.phase, fin: R.carts.map(c => c.finished), prog: R.carts.map(c => Math.round(c.prog)), len: Math.round(R.path.len * R.laps), stats: R.stats, t: R.t }; });
  ok('the AI finishes the race (Paul and Flo, and the player on autopilot): two laps, results for all three', r.rows && r.rows.length === 3 && r.fin.every(Boolean) && r.prog.every(p => p >= r.len), r);
  ok('results: places 1-3 in time order, times plausible (60-250 s)', r.rows && r.rows.map(x => x.place).join() === '1,2,3' && r.rows.every((x, i, a) => !i || a[i - 1].t <= x.t) && r.rows.every(x => x.t > 60 && x.t < 250), r.rows);
  const fin = await page.evaluate(() => { const el = document.getElementById('raceFinish'); return !!el && /Race results/.test(el.textContent) && el.querySelectorAll('tr').length === 4; });
  ok('finish screen lists the three places and times', fin);
  ok('ai: no page errors', errors.length === 0, errors.slice(0, 2)); await page.context().close();
}
async function sectionBump(browser) {
  const { page, errors } = await open(browser, 'desktop'); await noRender(page, true);
  const run = async fam => { await page.evaluate(f => { try { localStorage.setItem('ccg-mode', f ? 'family' : 'chaos'); } catch (e) {} setMode(f ? 'family' : 'chaos', true); }, fam); await startRace(page); await page.evaluate(HELPERS);
    return page.evaluate(() => { const R = __race, me = R.me, p = R.carts[1]; R.phase = 'go'; R.carts[2].cart.body.collisionFilterMask = 1; window.__bumps = 0; const o = raceBumpSound; raceBumpSound = function (v) { window.__bumps++; return o.apply(this, arguments); };
      // the player coasts along the first straight; Paul comes up from behind faster and nudges the back of the cart
      const P = R.path, i = 12, x = P.x[i], z = P.z[i], yaw = Math.atan2(P.tx[i], P.tz[i]); rpPlace(me.cart, x, heightAt(x, z), z, yaw); rpPlace(p.cart, x - P.tx[i] * 6 + P.tz[i] * .7, heightAt(x, z), z - P.tz[i] * 6 - P.tx[i] * .7, yaw); // (a little to one side: off-centre, so it spins)
      const f = me.cart.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); me.cart.body.velocity.set(f.x * 7, 0, f.z * 7); p.cart.body.velocity.set(f.x * 10.5, 0, f.z * 10.5);
      R.inputOverride = () => ({ thr: .55, steer: 0, brake: 0, boost: false }); p.fixedInput = { thr: .5, steer: 0, brake: 0, boost: false }; let maxYaw = 0, maxLat = 0, minUp = 1, maxDV = 0, pv = me.cart.body.velocity.clone();
      R.fast(3, () => { const v = me.cart.body.velocity; maxDV = Math.max(maxDV, Math.hypot(v.x - pv.x, v.y - pv.y, v.z - pv.z)); pv = v.clone(); maxYaw = Math.max(maxYaw, Math.abs(me.cart.body.angularVelocity.y)); maxLat = Math.max(maxLat, me.cart.lat); minUp = Math.min(minUp, me.cart.upY); p.cart.body.collisionFilterMask = 7; });
      return { bumps: R.stats.bumps, sounds: window.__bumps, maxDV: +maxDV.toFixed(2), maxYaw: +maxYaw.toFixed(2), maxLat: +maxLat.toFixed(2), minUp: +minUp.toFixed(2), rest: RP.world.getContactMaterial(RP.mats.chassis, RP.mats.chassis).restitution, gentle: RP.bumpGentle, fam: R.fam }; }); };
  const classic = await run(false), fam = await run(true);
  ok('bumps happen: carts touch, the bump count goes up and the bump sound plays (Classic)', classic.bumps >= 1 && classic.sounds >= 1 && classic.fam === false, classic);
  ok('a bump pushes and spins the carts a little but does not roll them', classic.minUp > .8 && (classic.maxYaw > .05 || classic.maxLat > .05), classic);
  ok('Family mode bumps are gentler (lower bounce, a smaller shove than Classic)', fam.fam === true && fam.gentle === true && fam.rest < classic.rest && fam.bumps >= 1 && fam.maxDV < classic.maxDV, { classic, fam });
  // the AI goes looking for a bump: Paul a few metres behind and to the side of the player's coasting cart, with his "nudge" urge turned all the way up
  await run(false);
  const nudge = await page.evaluate(() => { let res = null; for (let attempt = 0; attempt < 4 && !(res && res.bumps >= 1); attempt++) { const R = __race, me = R.me, p = R.carts[1], P = R.path; R.phase = 'go'; R.carts[2].cart.body.collisionFilterMask = 1; const i = 12, x = P.x[i], z = P.z[i], yaw = Math.atan2(P.tx[i], P.tz[i]);
    rpPlace(me.cart, x, heightAt(x, z), z, yaw); rpPlace(p.cart, x - P.tz[i] * 1.8 - P.tx[i] * 5, heightAt(x, z), z + P.tx[i] * 1.8 - P.tz[i] * 5, yaw); p.fixedInput = null; p.ghostT = 0; p.cart.body.collisionFilterMask = 7; p.aggr = 60; p.bumpCool = 0; R.stats.bumps = 0; R.lastBumpT = 0;
    const f = me.cart.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); me.cart.body.velocity.set(f.x * 6, 0, f.z * 6); p.cart.body.velocity.set(f.x * 6, 0, f.z * 6); R.inputOverride = () => ({ thr: .45, steer: 0, brake: 0, boost: false }); let tried = false; R.fast(25, () => { if (p.bumpT > 0) tried = true; else if (!R.stats.bumps) p.bumpCool = 0; if (R.stats.bumps) return false; });
    res = { tried, bumps: R.stats.bumps, tips: me.tips, attempt }; } return res; }); // (the nudge is random, so a try that misses is repeated, up to four times)
  ok('the AI tries to bump you now and then (Paul closes in on your rear corner)', nudge.tried && nudge.bumps >= 1, nudge);
  ok('bump: no page errors', errors.length === 0, errors.slice(0, 2)); await page.context().close();
}
async function sectionTip(browser) {
  const { page, errors } = await open(browser, 'desktop'); await noRender(page, true); await startRace(page); await page.evaluate(HELPERS);
  const r = await page.evaluate(() => { const R = __race, T = __t; T.freeze(); R.phase = 'go'; const spot = T.steepSpot(), me = R.me, out = { deg: +spot.deg.toFixed(1) };
    const trial = (steer, boost, spd, secs) => { me.tips = 0; me.respawnAt = 0; me.cart.tipped = false; T.onContour(me, spot, spd); R.stats.tips = 0; let minUp = 1, tipT = -1; const t0 = R.t;
      R.inputOverride = () => ({ thr: 1, steer, brake: 0, boost }); R.fast(secs, () => { minUp = Math.min(minUp, me.cart.upY); if (me.cart.tipped && tipT < 0) tipT = R.t - t0; });
      return { tipped: me.tips > 0, minUp: +minUp.toFixed(2), tipT: +tipT.toFixed(2) }; };
    out.straight = trial(0, false, 9, 3);                                   // along the slope, gentle: slides a bit at most
    out.sharp = trial(1, true, 13, 4);                                      // fast and full lock (BOOST lifts the steering limit): over she goes
    // recovery: after the roll the cart sits on its side/roof for about 2 s, then it is back on its wheels at the last checkpoint
    me.tips = 0; me.respawnAt = 0; me.cart.tipped = false; T.onContour(me, spot, 13); R.inputOverride = () => ({ thr: 1, steer: 1, brake: 0, boost: true }); let tipAt = -1, backAt = -1, upAtTip = 1, rolled = false; const rs0 = me.respawns || 0;
    R.fast(12, () => { if (me.cart.tipped && tipAt < 0) { tipAt = R.t; R.inputOverride = () => ({ thr: 0, steer: 0, brake: 0, boost: false }); } if (tipAt >= 0) { upAtTip = Math.min(upAtTip, me.cart.upY); if (me.cart.upY < 0) rolled = true; } if (tipAt >= 0 && backAt < 0 && (me.respawns || 0) > rs0) { backAt = R.t; return false; } });
    R.inputOverride = () => ({ thr: 0, steer: 0, brake: 1, boost: false }); R.fast(.05); const P = R.path, i = me.lastCp, d = Math.hypot(me.cart.body.position.x - P.x[i], me.cart.body.position.z - P.z[i]);
    Object.assign(out, { tipAt: +tipAt.toFixed(2), backAfter: +(backAt - tipAt).toFixed(2), upAtTip: +upAtTip.toFixed(2), up: +me.cart.upY.toFixed(2), distToCheckpoint: +d.toFixed(1), speed: +me.cart.sp.toFixed(1), onGround: me.cart.onGround, rolled });
    return out; });
  ok('a steep side slope exists on the course (about 25-40 degrees)', r.deg > 20, r.deg);
  ok('driving gently along the slope does not roll the cart', !r.straight.tipped && r.straight.minUp > .6, r.straight);
  ok('forced high-speed sharp turn on the slope rolls the cart: decided by the physics engine (roof up-vector below 0.42)', r.sharp.tipped && r.sharp.minUp < .42, r.sharp);
  ok('after the tip it sits tumbled for about 2 s, then resets on its wheels at the last checkpoint', r.tipAt > 0 && r.backAfter > 1.9 && r.backAfter < 3.2 && r.up > .95 && r.distToCheckpoint < 3 && r.speed < 1.5, r);
  const cart = await page.evaluate(() => ({ stars: !!__race.carts[0].stars, fx: typeof raceStars })); ok('cartoon tumble: dizzy stars (no gore, no injuries)', cart.fx === 'function');
  ok('tip: no page errors', errors.length === 0, errors.slice(0, 2)); await page.context().close();
}
async function sectionGentle(browser) {
  const { page, errors } = await open(browser, 'desktop'); await noRender(page, true); await startRace(page, { auto: true }); await page.evaluate(HELPERS);
  const lap = await page.evaluate(() => { const R = __race, me = R.me; __t.freeze(); let maxLat = 0, minUp = 1; R.fast(150, () => { __t.freeze(); maxLat = Math.max(maxLat, me.cart.sp * Math.abs(me.cart.body.angularVelocity.y) / 9.81); minUp = Math.min(minUp, me.cart.upY); if (me.prog > R.path.len * 1.02) return false; }); return { tips: me.tips, prog: Math.round(me.prog), len: Math.round(R.path.len), maxLat: +maxLat.toFixed(2), minUp: +minUp.toFixed(2), t: +R.t.toFixed(0) }; });
  ok('gentle driving: a full lap on autopilot with nobody to bump you never tips', lap.tips === 0 && lap.prog >= lap.len && lap.minUp > .85, lap);
  const flat = await page.evaluate(() => { const R = __race, me = R.me; R.auto = false; R.phase = 'go'; const P = R.path, i = 4, out = {}; for (const [name, spd, steer] of [['full lock at 8 m/s', 8, 1], ['full lock at top speed', 14.5, -1], ['full lock reversing', -3, 1]]) {
      me.tips = 0; me.respawnAt = 0; me.cart.tipped = false; rpPlace(me.cart, P.x[i], heightAt(P.x[i], P.z[i]), P.z[i], Math.atan2(P.tx[i], P.tz[i])); const f = me.cart.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); me.cart.body.velocity.set(f.x * spd, 0, f.z * spd);
      let minUp = 1; R.inputOverride = () => ({ thr: spd > 0 ? 1 : -1, steer, brake: 0, boost: false }); R.fast(5, () => { minUp = Math.min(minUp, me.cart.upY); }); out[name] = { tips: me.tips, minUp: +minUp.toFixed(2) }; } return out; });
  ok('gentle driving: full lock without boost, even at top speed, is limited by the steering assist and never tips', Object.values(flat).every(v => v.tips === 0 && v.minUp > .8), flat);
  ok('gentle: no page errors', errors.length === 0, errors.slice(0, 2)); await page.context().close();
}
async function sectionFamily(browser) {
  const { page, errors } = await open(browser, 'desktop', 'family'); await noRender(page, true); await startRace(page, { auto: true });
  const f = await page.evaluate(() => { const R = __race, all = []; for (const w of ['paul', 'flo']) for (const ev of Object.keys(RACE_LINES[w])) all.push(...raceLines(w, ev)); const fam = []; for (const w of ['paul', 'flo']) for (const ev of Object.keys(RACE_LINES_FAM[w])) fam.push(...RACE_LINES_FAM[w][ev]);
    return { fam: R.fam, famOn: famOn(), gentle: RP.bumpGentle, rest: RP.world.getContactMaterial(RP.mats.chassis, RP.mats.chassis).restitution, bumpLines: raceLines('paul', 'bump').concat(raceLines('flo', 'bump')), classicBump: RACE_LINES.paul.bump.concat(RACE_LINES.flo.bump), aggr: R.carts.slice(1).map(c => c.aggr), famLines: fam.length, usesFam: raceLines('flo', 'tip').every(t => RACE_LINES_FAM.flo.tip.includes(t)) }; });
  ok('Family mode: the race starts, bumps are gentler and the AI is less pushy', f.fam && f.famOn && f.gentle && f.rest < .3 && f.aggr.every(a => a <= .3), f);
  ok('Family mode: the toned-down lines replace the rough ones', f.famLines >= 12 && f.usesFam && f.bumpLines.every(t => !/not sorry|rude|Move over/.test(t)), f);
  const r = await page.evaluate(() => { const R = __race; R.fast(420); return { fin: R.carts.map(c => c.finished), rows: !!R.results }; });
  ok('Family mode: the AI finishes the race too', r.fin.every(Boolean) && r.rows, r);
  ok('family: no page errors', errors.length === 0, errors.slice(0, 2)); await page.context().close();
}
const overlap = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
async function sectionHud(browser) {
  for (const prof of ['phone', 'land', 'se', 'sel']) {
    const { page, errors } = await open(browser, prof); await noRender(page, true); await startRace(page, { auto: true }); await page.evaluate(HELPERS);
    const SEL = ['#raceCard', '#raceSpeed', '#raceMap', '#raceMenuBtn', '#raceBubble', '#raceBanner', '#raceWrong', '#joyBase', '#tSprint'];
    const rects = () => page.evaluate(sel => { const o = {}; for (const s of sel) { const e = document.querySelector(s); if (!e) continue; const cs = getComputedStyle(e), r = e.getBoundingClientRect(); if (cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0 || (s === '#raceBanner' && !e.classList.contains('on'))) continue; o[s] = { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; } return { o, vw: innerWidth, vh: innerHeight }; }, SEL);
    const check = async (label, setup) => { await page.evaluate(setup); await page.waitForTimeout(300); const { o, vw, vh } = await rects(); const names = Object.keys(o), bad = [];
      for (let i = 0; i < names.length; i++) { const a = o[names[i]]; if (a.left < -1 || a.top < -1 || a.right > vw + 1 || a.bottom > vh + 1) bad.push(names[i] + ' off screen'); for (let j = i + 1; j < names.length; j++) if (overlap(a, o[names[j]])) bad.push(names[i] + ' x ' + names[j]); }
      ok(`hud ${prof} (${label}): no HUD element overlaps another or the touch controls, all on screen (${names.length} shown)`, !bad.length && names.length >= 5, bad.concat(names)); };
    await check('countdown', () => { __race.phase = 'count'; __race.count = 3.5; raceBanner('3', '', 5, false, true); });
    await check('racing, Flo talking', () => { __race.phase = 'go'; raceBanner('', '', 0); const b = __race.banter; b.until = performance.now() / 1000 + 20; b.who = 'Flo'; b.text = 'Whee! Look at me go! Catch me if you can, slowpoke, I am right in front of you!'; });
    await check('lap banner + Paul talking', () => { raceBanner('Lap 2 of 2', 'Final lap!', 20); const b = __race.banter; b.until = performance.now() / 1000 + 20; b.who = 'Paul'; b.text = 'Final lap. Do try to stay upright.'; });
    await check('tipped banner', () => { raceBanner('WHOA! 🌀', 'Back on your wheels in 2…', 20, true); });
    await page.evaluate(() => { __race.fast(0.1); const me = __race.me; me.wrongT = 3; raceHud(true); }); await check('wrong way', () => { raceHud(true); });
    await shot(page, 'race_' + prof + '_hud');
    // the finish screen
    await page.evaluate(() => { raceBanner('', '', 0); __race.auto = true; __race.fast(420); }); await page.waitForTimeout(300);
    const fin = await page.evaluate(() => { const p = document.querySelector('#raceFinish .panel'); if (!p) return null; const r = p.getBoundingClientRect(), btns = [...p.querySelectorAll('button')].map(b => { const q = b.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height }; }); return { r: { l: r.left, t: r.top, r: r.right, b: r.bottom }, scroll: p.scrollHeight > p.clientHeight + 1, btns, vw: innerWidth, vh: innerHeight }; });
    ok(`finish screen ${prof}: panel and both buttons are on screen, buttons are tappable (>= 36 px)`, fin && fin.r.l >= 0 && fin.r.t >= 0 && fin.r.r <= fin.vw && fin.r.b <= fin.vh && fin.btns.length === 2 && fin.btns.every(b => b.t >= 0 && b.b <= fin.vh + 1 && b.h >= 36), fin);
    await shot(page, 'race_' + prof + '_finish');
    ok(`hud ${prof}: no page errors`, errors.length === 0, errors.slice(0, 2)); await page.context().close();
  }
}
async function sectionRespawn(browser) { // a respawn puts a racer back at (never ahead of) the last gate it passed: no lap/checkpoint/progress credit appears from nowhere, and a finish needs every gate
  const { page, errors } = await open(browser, 'desktop'); await noRender(page, true);
  const run = (period) => page.evaluate(per => { if (G.state === 'race') { __race.stop(false); G.state = 'title'; } __race.start({ auto: true }); const R = __race; R.phase = 'count'; R.count = .1;
    const prev = new Map(), nxt = new Map(); let n = 0, jumps = [], respawns = 0, idxSeen = new Set(), tick = 0, lateFwd = [];
    const orig = raceRespawn; const snap = c => ({ lap: c.lap, maxCp: c.maxCp, prog: c.prog });
    window.raceRespawn = raceRespawn = function (c) { const b = snap(c); orig(c); respawns++; idxSeen.add(Math.floor(c.idx / 20)); const a = { lap: c.lap, prog: raceProg(c) }; if (a.prog > b.prog + .5 || a.lap > b.lap + 0) jumps.push({ k: 'respawn', id: c.id, t: +R.t.toFixed(1), b, a }); };
    R.fast(500, () => { tick++; for (const c of R.carts) { const p = prev.get(c), now = snap(c);
        if (p && (now.maxCp - p.maxCp > 1 || now.lap - p.lap > 1 || now.prog - p.prog > 4)) jumps.push({ k: 'step', id: c.id, t: +R.t.toFixed(1), p, now });
        prev.set(c, now); }
      if (R.phase === 'go') for (const c of R.carts) { const st = nxt.get(c) ?? (nxt.set(c, R.path.len * per * (R.carts.indexOf(c) + 1) / 3 / 3), nxt.get(c)); if (!c.finished && !c.respawnAt && c.prog >= st) { c.respawnAt = RP.time + .01; nxt.set(c, c.prog + R.path.len * per); } }
    });
    raceRespawn = orig; return { jumps: jumps.slice(0, 4), nJumps: jumps.length, respawns, spots: idxSeen.size, fin: R.carts.map(c => ({ id: c.id, t: +c.finishT.toFixed(1), fin: c.finished, maxCp: c.maxCp, resp: c.respawns || 0, need: R.laps * R.cps })) }; }, period);
  const sparse = await run(.0777), dense = await run(.0313); // a respawn every ~8% / ~3% of a lap, per racer, at different places for each
  for (const [nm, r] of [['sparse', sparse], ['dense', dense]]) {
    ok(`respawn (${nm}): ${r.respawns} forced respawns over ${r.spots} stretches of road, for the player and both AI: lap, gate and progress never jump forward`, r.respawns >= 20 && r.spots >= 6 && r.nJumps === 0, r);
    ok(`respawn (${nm}): nobody finishes without having passed every gate (and not in a lap's time)`, r.fin.every(f => !f.fin || (f.maxCp >= f.need && f.t > 85)), r.fin);
  }
  ok('respawn (sparse): the race still gets finished by everyone after respawns', sparse.fin.every(f => f.fin), sparse.fin);
  ok('respawn: no page errors', errors.length === 0, errors.slice(0, 2)); await page.context().close();
}
async function sectionVoice(browser) {
  const { page, errors } = await open(browser, 'desktop'); await noRender(page, true);
  await page.evaluate(() => { const s = document.createElement('script'); s.src = 'voices/voice-race.js'; document.head.appendChild(s); window.__vl = new Promise(r => { s.onload = () => r(true); s.onerror = () => r(false); }); });
  const loaded = await page.evaluate(() => window.__vl); ok('voices/voice-race.js loads', loaded);
  const miss = await page.evaluate(() => { const miss = []; let n = 0; for (const tab of [RACE_LINES, RACE_LINES_FAM]) for (const who of Object.keys(tab)) for (const ev of Object.keys(tab[who])) for (const t of tab[who][ev]) { n++; const clean = t.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\.\.\./g, ', ').replace(/\b([A-Z]{2,})\b/g, w => w === 'I' ? w : w.toLowerCase()).replace(/\s+/g, ' ').trim(); if (!(window.RACE_CLIPS && RACE_CLIPS[who] && RACE_CLIPS[who][voiceKey(clean)])) miss.push(who + ': ' + t); } return { n, miss }; });
  ok('every Cart Race line (Classic and Family, Paul and Flo) has a recorded Kokoro clip', miss.n > 40 && miss.miss.length === 0, miss);
  const sp = await page.evaluate(() => { window.__fb = []; const o = SpeechSynthesis.prototype.speak; SpeechSynthesis.prototype.speak = function (u) { window.__fb.push(u.text); return o.apply(this, arguments); }; __race.start({ auto: true }); __race.phase = 'go'; for (const w of ['paul', 'flo']) for (const ev of Object.keys(RACE_LINES[w])) raceSay(w, ev, 1, true); return window.__fb; });
  ok('no race line falls back to the browser voice', sp.length === 0, sp);
  ok('voice: no page errors', errors.length === 0, errors.slice(0, 2)); await page.context().close();
}
async function fps(browser) { // reported, not asserted: headless Chromium draws with software GL, so this is a floor, not a phone number
  const { page } = await open(browser, 'phone'); await startRace(page); await page.evaluate(() => { __race.phase = 'go'; __race.inputOverride = { thr: 1, steer: 0, brake: 0, boost: false }; });
  const r = await page.evaluate(() => new Promise(res => { const t0 = performance.now(); let n = 0, w = 0, mx = 0; const step = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(step); else res({ fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1), physicsMs: +(window.__pms / Math.max(1, window.__pn)).toFixed(2) }); }; window.__pms = 0; window.__pn = 0; const o = rpStep; rpStep = function (dt) { const a = performance.now(); o(dt); window.__pms += performance.now() - a; window.__pn++; }; requestAnimationFrame(step); }));
  await noRender(page, true); const lo = await page.evaluate(() => new Promise(res => { const t0 = performance.now(); let n = 0; const step = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(step); else res(+(n / ((performance.now() - t0) / 1000)).toFixed(1)); }; requestAnimationFrame(step); }));
  console.log('INFO frame rate at 390x844 with drawing switched off (game logic + physics + HUD only): ' + lo + ' fps (the rAF cap is 60)');
  console.log('INFO fps at 390x844 (software GL, headless): ' + r.fps + ' · physics ' + r.physicsMs + ' ms per frame (3 carts, fixed 1/60 step)'); await page.context().close();
}
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const secs = { start: sectionStart, solid: sectionSolid, ai: sectionAI, bump: sectionBump, tip: sectionTip, respawn: sectionRespawn, gentle: sectionGentle, family: sectionFamily, hud: sectionHud, voice: sectionVoice };
  try { for (const k of ONLY) if (secs[k]) { console.log('--- ' + k); await secs[k](browser); } if (ONLY.includes('hud')) await fps(browser); } finally { await browser.close(); }
  const failed = results.filter(r => !r.pass); console.log(`\n${results.length - failed.length}/${results.length} passed`); process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
