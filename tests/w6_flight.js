// W6 PR#13 cart-flight. SCEN=cap|fly|land|edge|joy  DEVICE=desktop|iphone  PAX
const path = require('path'); const { launch } = require('./lib');
const sh = (page, n) => page.screenshot({ path: path.join(__dirname, 'shots_w6', n + '.png') });
(async () => {
  const dev = process.env.DEVICE || 'desktop', scen = process.env.SCEN || 'fly', pax = process.env.PAX || 'daisy';
  const { browser, page, log } = await launch({ device: dev }), R = { dev, scen, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  await page.evaluate(p => { setPax(p); startDrive(); }, pax); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2500);
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { window.__gt = 0; const o = window.updateDrive; window.updateDrive = function (dt) { __gt += dt; return o(dt); }; }); // game clock: software GL runs slow, so wait in game seconds
  const gw = async sec => { const t0 = await ev(() => __gt); await page.waitForFunction(t => __gt >= t, t0 + sec, { timeout: 280000 }); };
  const wt = ms => gw(ms / 1000);
  const K = { down: k => page.keyboard.down(k), up: k => page.keyboard.up(k) };
  // find a long clear lane heading: sample ground ahead for trees/water/steepness
  const lane = () => ev(() => { const res = []; for (let h = 0; h < 6.28; h += .3927) { let bad = 0, maxS = 0, prev = heightAt(0, 10); const dx = Math.sin(h), dz = Math.cos(h); for (let d = 5; d < 700; d += 5) { const x = dx * d, z = 10 + dz * d; if (surfAt(x, z) === 'water') bad++; for (const t of trees) if (Math.hypot(x - t.x, z - t.z) < t.tr + 3) bad += 3; const y = heightAt(x, z); maxS = Math.max(maxS, Math.abs(y - prev)); prev = y; } res.push({ h, bad, maxS }); } res.sort((a, b) => a.bad - b.bad || a.maxS - b.maxS); return res[0]; });
  const place = (x, z, h, mph) => ev(([x, z, h, mph]) => { cart.pos.set(x, heightAt(x, z), z); cart.h = h; cart.v = mph / 2.045; cart.vy = 0; DRV.air = 0; DRV.pitch = DRV.roll = 0; DRV.ejectCd = 99; if (FL.on) flFold('land'); }, [x, z, h, mph]);
  const peakMon = () => ev(() => { window.__pk = 0; clearInterval(window.__pki); window.__pki = setInterval(() => { window.__pk = Math.max(window.__pk, Math.abs(cart.v) * 2.045); }, 30); });
  const L = await lane(); R.lane = L; await ev(() => { DRV.ejectCd = 99; });
  if (scen === 'cap') {
    await place(0, 10, L.h, 0); await peakMon(); await K.down('KeyW'); await gw(25); const flat = await ev(() => ({ pk: __pk, v: cart.v * 2.045, fl: FL.on })); await K.up('KeyW');
    ok('cap.flat.noBoost.~30mph', flat.pk >= 25 && flat.pk <= 33 && !flat.fl, flat);
    // downhill: steepest slope near origin, point heading downhill
    const sl = await ev(() => { let best = null; for (let x = -300; x <= 300; x += 10) for (let z = -300; z <= 300; z += 10) { if (surfAt(x, z) === 'water') continue; const g = [(heightAt(x + 4, z) - heightAt(x - 4, z)) / 8, (heightAt(x, z + 4) - heightAt(x, z - 4)) / 8], m = Math.hypot(...g); if (!best || m > best.m) { let ok2 = true; for (const t of trees) if (Math.hypot(x - t.x, z - t.z) < t.tr + 8) ok2 = false; if (ok2) best = { x, z, m, h: Math.atan2(-g[0], -g[1]) }; } } return best; });
    R.slope = sl; await place(sl.x, sl.z, sl.h, 20); await peakMon(); await K.down('KeyW'); await gw(12); const dh = await ev(() => ({ pk: __pk, v: cart.v * 2.045 })); await K.up('KeyW');
    ok('cap.downhill.noBoost.<=~33mph', dh.pk <= 34, dh); await sh(page, `flight_cap_${dev}`);
    // speed bar sanity: ramp / jump launch kept (not capped in air)? skip
  }
  const startFlight = async (mph = 155) => { await ev(() => { DRV.ejectCd = 99; }); await page.waitForFunction(() => !DRV.eject, null, { timeout: 200000 }); await place(0, 10, L.h, mph); await ev(() => flightStart()); await page.waitForFunction(() => FL.on, null, { timeout: 30000 }); }; // shortcut: deployment by boost is proven in SCEN=fly
  const ensure = async () => { if (!(await ev(() => FL.on))) { await K.up('KeyW'); await K.up('ShiftLeft'); await startFlight(); await K.up('KeyW'); await K.up('ShiftLeft'); } await ev(() => { if (DRV.eject) return; cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 80; FL.p = 0; FL.r = 0; FL.s = Math.max(FL.s, 45); FL.grace = 0; }); };
  if (scen === 'fly') {
    // natural boost run from rest to 150 mph
    await place(0, 10, L.h, 0); await peakMon(); await K.down('KeyW'); await K.down('ShiftLeft');
    const t0 = Date.now(); const dep = await page.waitForFunction(() => FL.on, null, { timeout: 150000 }).then(() => true).catch(() => false); R.secToFly = (Date.now() - t0) / 1000;
    const pk = await ev(() => __pk); ok('boost.reaches150.wingsDeploy', dep && pk >= 148, { dep, pk, sec: R.secToFly });
    await page.waitForFunction(() => FL.k > .99, null, { timeout: 120000 }).catch(() => {}); const w = await ev(() => ({ k: FL.k, vis: flWings.visible, alt: Math.round(cart.pos.y - heightAt(cart.pos.x, cart.pos.z)), mph: FL.s * 2.045 })); ok('wings.visible.unfolded', w.vis && w.k > .9, w); await sh(page, `flight_wings_${dev}_${pax}`);
    // pitch / bank by keys
    await K.up('KeyW'); await K.up('ShiftLeft'); await ev(() => { cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 80; FL.grace = 0; }); await gw(.5);
    const p0 = await ev(() => ({ p: FL.p, r: FL.r, h: cart.h }));
    await ensure(); await K.down('ArrowUp'); await gw(.8); const pd = await ev(() => FL.p); await K.up('ArrowUp'); await K.down('ArrowDown'); await gw(1.2); const pu = await ev(() => FL.p); await K.up('ArrowDown');
    ok('pitch.keys', pd < p0.p - .1 && pu > pd + .1, { p0: p0.p, up: pu, down: pd });
    await ensure(); await K.down('ArrowLeft'); await gw(1.2); const bl = await ev(() => ({ r: FL.r, h: cart.h })); await K.up('ArrowLeft'); await ensure(); await K.down('ArrowRight'); await gw(2); const br = await ev(() => ({ r: FL.r, h: cart.h })); await K.up('ArrowRight'); await sh(page, `flight_bank_${dev}`);
    ok('bank.keys', bl.r < -.2 && br.r > .2, { bl, br });
    R.pk = pk;
  }
  if (scen === 'joy') {
    await startFlight(); ok('joy.flightOn', await ev(() => FL.on)); await K.up('KeyW'); await K.up('ShiftLeft');
    let T;
    if (dev === 'iphone') { const cdp = await page.context().newCDPSession(page); const jz = await ev(() => { const r = document.getElementById('joyBase').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, id: 1 })) }); R.jz = jz;
      const stick = async (dx, dy, ms) => { await ensure(); await T('touchStart', [{ x: jz.x, y: jz.y }]); await T('touchMove', [{ x: jz.x + dx, y: jz.y + dy }]); await wt(ms); const s = await ev(() => ({ p: FL.p, r: FL.r, jx: joy.x, jy: joy.y })); await T('touchEnd', []); await wt(300); return s; };
      const base = await ev(() => FL.p); const back = await stick(0, 45, 500); const fwd = await stick(0, -45, 600); const rt = await stick(45, 0, 1200); const lf = await stick(-45, 0, 1200);
      ok('joy.pitchBank', back.p > base + .1 && fwd.p < back.p - .05 && rt.r > .2 && lf.r < -.2, { base, back, fwd, rt, lf });
    } else {
      const set = async (x, y, ms) => { await ensure(); await ev(([x, y]) => { joy.x = x; joy.y = y; }, [x, y]); await wt(ms); const s = await ev(() => ({ p: FL.p, r: FL.r })); await ev(() => { joy.x = 0; joy.y = 0; }); await wt(300); return s; };
      const base = await ev(() => FL.p); const back = await set(0, 1, 500); const fwd = await set(0, -1, 600); const rt = await set(1, 0, 1200); const lf = await set(-1, 0, 1200);
      ok('joy.pitchBank(joy obj)', back.p > base + .1 && fwd.p < back.p - .05 && rt.r > .2 && lf.r < -.2, { base, back, fwd, rt, lf });
    }
    await sh(page, `flight_joy_${dev}`);
  }
  if (scen === 'land') {
    // gentle landing: glide, no boost -> wings fold
    await startFlight(); await K.up('KeyW'); await K.up('ShiftLeft'); await ev(() => { cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 25; FL.p = -.14; });
    const fold = await page.waitForFunction(() => !FL.on && DRV.air === 0 && !DRV.eject, null, { timeout: 90000 }).then(() => true).catch(() => false); await wt(1200);
    const g = await ev(() => ({ on: FL.on, k: FL.k, vis: flWings.visible, eject: !!DRV.eject, boat: DRV.boat, state: G.state, msg: $('msg').textContent })); ok('land.gentle.foldsWings', fold && !g.on && g.k < .1 && !g.vis && !g.eject && !g.boat, g); await sh(page, `flight_land_${dev}_${pax}`);
    // drive on afterwards
    await place(0, 10, L.h, 0); await K.down('KeyW'); await wt(2500); ok('land.driveOn', await ev(() => cart.v > 3 && G.state === 'drive'), await ev(() => cart.v)); await K.up('KeyW');
    // water landing
    const wtr = await ev(() => { let best = null; for (let x = -400; x <= 400; x += 20) for (let z = -400; z <= 400; z += 20) { const lv = waterLevelAt(x, z); if (lv === null) continue; const h = heightAt(x, z); if (h < lv - 1.5) { let nt = 1e9; for (const t of trees) nt = Math.min(nt, Math.hypot(x - t.x, z - t.z)); const dd = Math.hypot(x, z); if (nt > 15 && (!best || dd < best.dd)) best = { x, z, lv, h, dd }; } } return best; }); R.water = wtr;
    await startFlight(); await K.up('KeyW'); await K.up('ShiftLeft'); await ev(w => { cart.pos.set(w.x, w.lv + 4.5, w.z); FL.p = -.14; FL.grace = 0; FL.s = 22; FL.vy = -2; }, wtr);
    const bt = await page.waitForFunction(() => DRV.boat && !FL.on, null, { timeout: 60000 }).then(() => true).catch(() => false); await wt(1500);
    const wg = await ev(() => ({ boat: DRV.boat, fl: FL.on, vis: flWings.visible, eject: !!DRV.eject, msg: $('msg').textContent })); ok('land.water.makesBoat', bt && !wg.eject && !wg.vis, wg); await sh(page, `flight_boat_${dev}`);
    // nose dive ejects
    await place(0, 10, L.h, 0); await ev(() => { DRV.boat = false; leaveBoat && 0; }); await place(0, 10, L.h, 140); await ev(() => { DRV.ejectCd = 0; });
    await startFlight();
    await ev(() => { cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 40; FL.grace = 0; DRV.ejectCd = 0; }); await K.down('ArrowUp'); // push forward = nose down
    const ej = await page.waitForFunction(() => DRV.eject, null, { timeout: 60000 }).then(() => true).catch(() => false); await K.up('ArrowUp');
    ok('land.noseDive.ejects', ej, await ev(() => ({ eject: !!DRV.eject, kind: DRV.eject && DRV.eject.kind, on: FL.on, vis: flWings.visible, k: FL.k }))); await wt(800); await sh(page, `flight_nosedive_${dev}`);
    await page.waitForFunction(() => !DRV.eject, null, { timeout: 150000 }).catch(() => {}); ok('land.noseDive.recoversSeated', await ev(() => !DRV.eject && G.state === 'drive' && !flWings.visible && cart.girl.parent === cart.group));
  }
  if (scen === 'edge') {
    await startFlight(); await K.up('ShiftLeft'); await K.up('KeyW');
    const e = await ev(() => { const [cx, cz] = FL.center; const a = 0; cart.pos.set(cx + Math.sin(a) * FL.radius * .8, heightAt(cx, cz) + 60, cz + Math.cos(a) * FL.radius * .8); cart.h = a; FL.s = 60; FL.p = 0; FL.grace = 0; return [cx, cz]; });
    await K.down('ShiftLeft'); const trace = []; for (let i = 0; i < 24; i++) { await wt(1500); trace.push(await ev(() => { const d = Math.hypot(cart.pos.x - FL.center[0], cart.pos.z - FL.center[1]); return { d: Math.round(d), msg: $('msg').textContent.slice(0, 20), on: FL.on, alt: Math.round(cart.pos.y - heightAt(cart.pos.x, cart.pos.z)) }; })); if (!trace[trace.length - 1].on) break; }
    await K.up('ShiftLeft'); const maxd = Math.max(...trace.map(t => t.d)); R.trace = trace;
    ok('edge.turnsBack', maxd < 960 && trace[trace.length - 1].d < maxd - 20 && trace.some(t => /Edge/.test(t.msg)), { maxd, last: trace[trace.length - 1] }); await sh(page, `flight_edge_${dev}`);
  }
  R.pageErrors = log.errors; R.frame = log.frame;
  const bad = Object.entries(R.checks).filter(([, c]) => !c.pass).map(([k]) => k);
  console.log(JSON.stringify(R)); console.log(`flight_${scen}_${dev}_${pax}`, bad.length || log.errors.length || log.frame.length ? 'FAIL ' + bad : 'PASS');
  await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
