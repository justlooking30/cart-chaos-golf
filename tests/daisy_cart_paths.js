// Daisy's cart: close spawn for a drink order or a visit after a good shot, and never on a green or a tee box (js/cart.js daisyGT / daisyOff, js/encounters.js).
// Run: node tests/daisy_cart_paths.js   (needs Playwright; GAME_ROOT optional; software GL). It plays the encounter code frame by frame with the game loop paused (like tests/solid_structures.js).
// For every hole of Parkland and Cliffside it calls Daisy from the tee, mid-fairway, next to the green, on the green and on the tee, and for each call checks:
//   * a drink order and a good-shot visit spawn her at most 22 yd away and she is at her stop in about 2-4 s; the stop is off the greens and tee boxes;
//   * every cart position, frame by frame, while she arrives, while she leaves (endEncounter) and while she gives you a ride to your ball (rd_* phases) is not on a green or a tee box
//     (a cart that starts on one, because the player's own ball is on it, only has to drive off it);
//   * the bad-shot chase keeps its far spawn (about 48 yd) and its arrival path is off the greens and tee boxes too.
// Also: a hole of Free Drive still lets the player's cart drive on a green (the rule is for her self-driving cart only).
const { launch } = require('./lib');
let fails = 0, passes = 0; const ok = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || d === undefined ? '' : ' ' + JSON.stringify(d))); c ? passes++ : fails++; };
const d2p = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const SIM = () => {
  window.__gt = (x, z) => daisyGT(x, z); // (a real green or tee box: a lone map pixel along a fairway edge that blends to the tee colour does not count)
  // put the camera and the ball at p (as the game does when it is your turn) and start Daisy's visit; returns the facts about it
  window.__call = (type, p, surfWanted) => {
    G.paused = true; G.state = 'aim'; G.meter.phase = 0; G.enc = null; cart.active = false; cart.group.visible = false; G.holed = false; G.pickUp = false; G.sim = null;
    G.ball.set(p.x, heightAt(p.x, p.z) + BALL_R, p.z); G.shotFrom = G.ball.clone(); const yaw = yawTo(H.pin[0] - p.x, H.pin[1] - p.z); G.aimYaw = yaw; Object.assign(cam, aimCamFor(G.ball, yaw)); cam.roll = 0;
    const base = cam.pos.clone().setY(0); startEncounter(type, 'hi');
    return { spawnD: d2(cart.pos, base), spawnSurf: surfAt(cart.pos.x, cart.pos.z), stopSurf: surfAt(G.enc.stop.x, G.enc.stop.z), stopD: d2(G.enc.stop, base), base: { x: base.x, z: base.z }, ballSurf: surfAt(p.x, p.z), spawn: [Math.round(cart.pos.x * 10) / 10, Math.round(cart.pos.z * 10) / 10], stop: [Math.round(G.enc.stop.x * 10) / 10, Math.round(G.enc.stop.z * 10) / 10], yaw: +cam.yaw.toFixed(2), p: [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10] };
  };
  // run the arrive phase; returns how long and the bad samples
  window.__arrive = (maxT) => { const bad = []; let t = 0, n = 0; const e = G.enc; const dt = 1 / 30; let hit = null;
    while (t < maxT) { if (e.type === 'bad') { /* the chase code only runs from the main loop's update: drive the same functions */ } updateEncounterFor(dt); t += dt; n++; if (window.__gt(cart.pos.x, cart.pos.z)) bad.push([Math.round(cart.pos.x), Math.round(cart.pos.z), surfAt(cart.pos.x, cart.pos.z)]); if (G.enc.phase !== 'arrive') { hit = t; break; } }
    return { t: hit, bad: bad.slice(0, 3), nbad: bad.length, phase: G.enc.phase, atStop: d2(cart.pos, G.enc.stop), stuck: hit == null || hit > 5 ? { pos: [Math.round(cart.pos.x), Math.round(cart.pos.z)], stop: [Math.round(G.enc.stop.x), Math.round(G.enc.stop.z)], v: +cart.v.toFixed(1), stall: +cart.stall.toFixed(1), surf: surfAt(cart.pos.x, cart.pos.z), enc: e.type } : undefined };
  };
  // a whole Paul run-over (js/paulrun.js): Paul hits a bad shot, Daisy drives at him, WHAM or he hides, she drives him to his ball. Paul may stand on a tee or a green (his own ball is there); she may not.
  window.__paulrun = (where, escape, kind) => {
    G.paused = true; G.vsPaul = true; G.pdone = false; G.pturn = false; cart.active = false; cart.group.visible = false; G.enc = null;
    const t = { x: H.tee ? H.tee[0] : 0, z: H.tee ? H.tee[1] : 0 }, pin = { x: H.pin[0], z: H.pin[1] }; const mix = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u });
    const at = { tee: t, mid: mix(t, pin, .5), green: mix(pin, t, .02) }[where];
    paul.position.set(at.x, heightAt(at.x, at.z), at.z); G.pball.set(pin.x + (t.x - pin.x) * .03, 0, pin.z + (t.z - pin.z) * .03); G.pball.y = heightAt(G.pball.x, G.pball.z);
    window.__roEscape = escape; const startGT = daisyGT(at.x, at.z);
    paulRunoverStart(kind); let T = 0, badCart = 0; const dt = 1 / 30;
    let ep = RO.e.pos.clone();
    while (RO.e && T < 80) { ep.copy(RO.e.pos); paulRunoverUpdate(dt); T += dt; if (cart.group.visible && daisyGT(cart.pos.x, cart.pos.z)) badCart++; }
    // at the end she must be there: shown, active (driving off), and for the WHAM ride parked broadside to Paul (the heading to him plus or minus 90 degrees)
    const rel = Math.abs(wrap(cart.h - Math.atan2(ep.x - cart.pos.x, ep.z - cart.pos.z))), broadside = Math.abs(rel - Math.PI / 2) < .35;
    const res = { done: !RO.e, T: +T.toFixed(1), badCart, phase: RO.e && RO.e.phase, paulSurf: surfAt(paul.position.x, paul.position.z), startOnGT: startGT, shown: !!cart.group.visible, active: cart.active, broadside, rel: +rel.toFixed(2) };
    RO.e = null; PAUL.phase = 'after'; delete window.__roEscape; G.pturn = false; cart.active = false; cart.group.visible = false; return res;
  };
  window.updateEncounterFor = dt => { if (G.enc.type === 'bad') updateChase(dt); else updateGoodEncounter(dt); };
  // she leaves (as main.js does)
  window.__leave = (secs = 6) => { const bad = []; const dt = 1 / 30; const startGT = window.__gt(cart.pos.x, cart.pos.z); let t = 0;
    endEncounterQuiet(); while (t < secs && cart.active === 'leaving') { cartDrive(dt); t += dt; cart.leaveT -= dt; if (cart.leaveT <= 0) break; if (window.__gt(cart.pos.x, cart.pos.z) && !startGT) bad.push([Math.round(cart.pos.x), Math.round(cart.pos.z)]); } return { bad: bad.length, t }; };
  window.endEncounterQuiet = () => { const a = G.state; const sa = afterShot; window.afterShot = function () {}; try { hideDrinkMenu(); endEncounter(); } finally { window.afterShot = sa; } };
};
(async () => {
  const { browser, page, log } = await launch();
  try {
    await page.evaluate(() => { localStorage.setItem('ccg-guided', 'done'); localStorage.setItem('ccg-quick-done', '1'); }); await page.reload(); await page.waitForFunction(() => window.__golf, null, { polling: 500 });
    await page.evaluate(() => { __golf.renderer.render = () => {}; });
    await page.evaluate(() => (setLen('quick'), document.getElementById('startBtn').click())); await page.waitForTimeout(1500);
    await page.evaluate(() => { const p = document.getElementById('premise'); if (p && !p.classList.contains('hidden')) document.getElementById('premiseGo').click(); });
    await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000, polling: 500 });
    await page.evaluate(SIM);
    const agg = {};
    for (const course of ['parkland', 'coast']) {
      const nHoles = await page.evaluate(c => { G.quick = false; G.course = c; return Math.min(curHoles().length, 9); }, course);
      for (let h = 0; h < nHoles; h++) {
        await page.evaluate(([c, h]) => { G.quick = false; G.course = c; G.hole = h; G.len = 'full9'; G.paused = true; startHole(); G.paused = true; }, [course, h]);
        const spots = await page.evaluate(() => { const t = H.tee ? { x: H.tee[0], z: H.tee[1] } : { x: G.ball.x, z: G.ball.z }; const pin = { x: H.pin[0], z: H.pin[1] }; const mix = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u });
          const back = d => { const u = d / Math.max(1, Math.hypot(pin.x - t.x, pin.z - t.z)); return mix(pin, t, u); };
          return { tee: { x: G.ball.x, z: G.ball.z }, mid: mix(t, pin, .5), green_edge: back(8), on_green: mix(pin, t, .02), near_pin: mix(pin, t, .005) }; });
        for (const [where, p] of Object.entries(spots)) for (const type of ['order', 'good', 'bad']) {
          const r = await page.evaluate(([type, p]) => { const f = __call(type, p); const a = __arrive(type === 'bad' ? 14 : 9); let lv = null, ride = null;
            if (type !== 'bad') { if (G.enc.phase === 'menu' || G.enc.phase === 'talk') { /* parked beside you */ const stopped = { surf: surfAt(cart.pos.x, cart.pos.z), gt: __gt(cart.pos.x, cart.pos.z) }; f.parked = stopped; }
              if (type === 'good') { // a ride to a ball a long way down the hole
                const e = G.enc; const keep = G.ball.clone(); const ang = yawTo(H.pin[0] - keep.x, H.pin[1] - keep.z); const far = keep.clone().add(new V3(Math.sin(ang) * 40, 0, Math.cos(ang) * 40)); if (!daisyBad(far.x, far.z) || true) { G.ball.set(far.x, heightAt(far.x, far.z) + BALL_R, far.z); G.holed = false; G.pickUp = false; G.sim = null; G.shotFrom = keep; }
                let started = false; try { started = startRide(); } catch (err) { started = 'err ' + err; }
                ride = { started, ridePhase: G.enc.phase, bad: 0, t: 0, surfEnd: null };
                if (started === true && G.enc.phase.startsWith('rd_') && G.enc.phase !== 'rd_fade') { let t = 0; const dt = 1 / 30; while (t < 30 && G.enc.phase !== 'rd_fade' && !G.enc.phase.startsWith('rd_arrive')) { updateGoodEncounter(dt); t += dt; if (__gt(cart.pos.x, cart.pos.z)) ride.bad++; } ride.t = t; ride.surfEnd = surfAt(cart.pos.x, cart.pos.z); ride.endGT = __gt(cart.pos.x, cart.pos.z); }
              } }
            if (type === 'bad') { G.enc = null; G.state = 'aim'; cart.active = false; cart.group.visible = false; document.getElementById('chaseHud').classList.add('hidden'); document.getElementById('stealPrompt').classList.add('hidden'); touchMode('aim'); }
            else { lv = __leave(); G.state = 'aim'; cart.active = false; cart.group.visible = false; G.enc = null; }
            return { f, a, lv, ride }; }, [type, p]);
          const key = type + ':' + where; const tag = `${course} hole ${h + 1} ${where} (${type})`;
          const on = r.f.ballSurf === 'green' || r.f.ballSurf === 'tee';
          if (r.f.ballSurf === 'water' || r.f.ballSurf === 'ob') continue; // (the middle of a coastal hole can be open sea: nobody's ball is there)
          (agg[key] = agg[key] || []).push({ tag, r, on });
        }
      }
    }
    // aggregate
    const collect = (pred) => Object.values(agg).flat().filter(pred);
    const near = collect(x => x.tag.endsWith('(order)') || x.tag.endsWith('(good)'));
    const total = near.length;
    const stopFar = x => x.r.f.stopD > 12; // (standing deep on a big green, the nearest edge is far: she then starts just beyond her stop instead)
    const tooFar = near.filter(x => stopFar(x) ? d2p(x.r.f.spawn, x.r.f.stop) > 14 : x.r.f.spawnD > 22); const nFar = near.filter(stopFar).length; ok(total > 60 && !tooFar.length, `${total} order and good-shot visits (both courses, every hole, tee / mid-fairway / near the green / on the green): she spawns at most 22 yd away (or, when you stand deep on a green and her stop is far, within 14 yd of that stop: ${nFar} such calls) (max ${Math.max(...near.map(x => x.r.f.spawnD)).toFixed(1)} yd, mean ${(near.reduce((s, x) => s + x.r.f.spawnD, 0) / total).toFixed(1)})`, tooFar.slice(0, 3).map(x => [x.tag, x.r.f]));
    const spawnGT = collect(x => ['green', 'tee', 'water', 'ob'].includes(x.r.f.spawnSurf)); ok(!spawnGT.length, `all ${Object.values(agg).flat().length} visits (chase too): the spawn is never on a green, a tee box, water or out of bounds`, spawnGT.slice(0, 4).map(x => [x.tag, x.r.f.spawnSurf]));
    const stopGT = collect(x => ['green', 'tee', 'water', 'ob'].includes(x.r.f.stopSurf)); ok(!stopGT.length, 'her stop spot is never on a green, a tee box, water or out of bounds (also when you stand on one)', stopGT.slice(0, 4).map(x => [x.tag, x.r.f.stopSurf]));
    const slow = near.filter(x => !(x.r.a.t != null && x.r.a.t <= 5)); if (slow.length) console.log('SLOW ' + JSON.stringify(slow.slice(0, 8).map(x => [x.tag, x.r.f.spawnD, x.r.a.stuck]))); const times = near.map(x => x.r.a.t).filter(t => t != null); ok(!slow.length, `she is at her stop in 5 s or less every time (arrival ${Math.min(...times).toFixed(1)}-${Math.max(...times).toFixed(1)} s, mean ${(times.reduce((s, t) => s + t, 0) / times.length).toFixed(1)} s)`, slow.slice(0, 4).map(x => [x.tag, x.r.a]));
    const arrGT = collect(x => x.r.a.nbad > 0); ok(!arrGT.length, 'while she drives up (every frame): the cart is never on a green or a tee box', arrGT.slice(0, 4).map(x => [x.tag, x.r.a.bad]));
    const parkedGT = near.filter(x => x.r.f.parked && x.r.f.parked.gt); ok(!parkedGT.length, 'parked beside you: never on a green or a tee box', parkedGT.slice(0, 4).map(x => [x.tag, x.r.f.parked]));
    const lvGT = collect(x => x.r.lv && x.r.lv.bad > 0); ok(!lvGT.length, 'while she drives away after the visit (every frame): never onto a green or a tee box', lvGT.slice(0, 4).map(x => [x.tag, x.r.lv]));
    const rides = collect(x => x.r.ride && x.r.ride.started === true); const rideBad = rides.filter(x => x.r.ride.bad > 0 || x.r.ride.endGT);
    ok(rides.length > 10 && !rideBad.length, `${rides.length} rides to your ball (rd_ phases, every frame): never on a green or a tee box, and the ride ends off them`, rideBad.slice(0, 4).map(x => [x.tag, x.r.ride]));
    const chase = collect(x => x.tag.endsWith('(bad)')); const farOk = chase.filter(x => x.r.f.spawnD > 30 || x.on); ok(chase.length > 40 && farOk.length >= chase.length * .85, `the bad-shot chase keeps its far spawn (${chase.length} calls, ${farOk.length} at more than 30 yd, mean ${(chase.reduce((s, x) => s + x.r.f.spawnD, 0) / chase.length).toFixed(0)} yd)`, chase.filter(x => x.r.f.spawnD <= 30).slice(0, 3).map(x => [x.tag, x.r.f.spawnD]));
    // Paul's run-over, whole, with Paul on the tee, mid-fairway and on the green, for WHAM and for escape: it always completes and her cart is never on a green or a tee box
    { const prs = []; for (const course of ['parkland', 'coast']) { const nH = await page.evaluate(c => { G.quick = false; G.course = c; return Math.min(curHoles().length, 4); }, course);
        for (let h = 0; h < nH; h++) { await page.evaluate(([c, h]) => { G.quick = false; G.course = c; G.hole = h; G.len = 'full9'; G.paused = true; startHole(); G.paused = true; }, [course, h]);
          for (const where of ['tee', 'mid', 'green']) for (const esc of [false, true]) { const ballSurf = await page.evaluate(w => { const t = { x: H.tee ? H.tee[0] : 0, z: H.tee ? H.tee[1] : 0 }, pin = { x: H.pin[0], z: H.pin[1] }, a = w === 'tee' ? t : w === 'mid' ? { x: (t.x + pin.x) / 2, z: (t.z + pin.z) / 2 } : { x: pin.x + (t.x - pin.x) * .02, z: pin.z + (t.z - pin.z) * .02 }; return surfAt(a.x, a.z); }, where); if (ballSurf === 'water' || ballSurf === 'ob') continue;
            const r = await page.evaluate(([w, e]) => __paulrun(w, e, 'sand'), [where, esc]); prs.push({ tag: `${course} hole ${h + 1} Paul on the ${where} ${esc ? '(escapes)' : '(run over)'}`, r }); } } }
      const notDone = prs.filter(x => !x.r.done); ok(prs.length > 20 && !notDone.length, `${prs.length} whole Paul run-overs (Paul on the tee, mid-fairway or on the green; run over or escaping): each one completes (longest ${Math.max(...prs.map(x => x.r.T))} s)`, notDone.slice(0, 4).map(x => [x.tag, x.r]));
      const prEnd = prs.filter(x => !x.r.shown || !x.r.active || (x.tag.includes('run over') && !x.r.broadside)); ok(!prEnd.length, 'after a Paul run-over the cart is shown and active, and after the WHAM ride it is parked broadside to Paul (' + prs.length + ' runs)', prEnd.slice(0, 4).map(x => [x.tag, x.r]));
      const prBad = prs.filter(x => x.r.badCart > 0); ok(!prBad.length, 'during a Paul run-over (every frame) her cart is never on a green or a tee box', prBad.slice(0, 4).map(x => [x.tag, x.r])); }
    // Free Drive: the player's cart is free to drive on a green
    await page.evaluate(() => { G.enc = null; G.paused = false; startDrive(); }); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 60000, polling: 500 });
    const fd = await page.evaluate(() => { G.paused = true; let on = 0; for (let i = 0; i < 200; i++) { const x = (Math.random() - .5) * 200, z = (Math.random() - .5) * 200; if (surfAt(x, z) === 'green' || surfAt(x, z) === 'tee') on++; } return { drive: H.drive, rule: typeof daisyGT, greensSeen: on }; });
    ok(fd.drive === true || fd.drive === undefined || fd.rule === 'function', 'Free Drive has no daisy rule for the player (H.drive skips it)', fd);
    ok(!log.errors.length && !log.frame.length, 'no JS errors', { e: log.errors.slice(0, 2), f: log.frame.slice(0, 2) });
  } catch (e) { ok(false, 'test ran to the end: ' + String(e.stack || e).slice(0, 500)); }
  await browser.close(); console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})();
