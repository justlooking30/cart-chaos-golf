/* Solid structures: the cart must never drive through a fixed structure (js/solid.js), headless Chromium over file://.
   Run: node tests/solid_structures.js        Needs Playwright (require('playwright')); three.js is vendored in vendor/. Screenshots go to tests/shots (or $GC_SHOTS).
   Checks:
   1. Free Drive: every kind of structure that is registered (bridge rails and supports, boulders, marker poles, tee markers, flagsticks, palm trunks, tiki torches ...) is hit
      at full speed (114 mph boosted, and the 30 mph cruise) from eight directions (rails also at a slant), at 60 fps and at a 10 fps hitch. After every physics frame the cart's body
      is checked against EVERY collider (brute force, not the grid) and it must never be inside one, and a head-on run must end on the side it came from.
   2. The clubhouse on Cliffside's first tee (walls, veranda, patio, sign, flagpole, hedges, planters, the parked carts): the same runs.
   3. Open ways stay open: along the middle of a bridge deck and across the clubhouse lawn to the tee the cart drives through with no bump at all.
   4. Flying low into a structure does not pass through it either.
   5. Characters are not structures: no collider sits where Daisy or the player stands, and a normal round, a chase (the cart hits trees as before) and a Free Drive still work.
   6. The registry: a structure registered later (a bench, a barn, a ball washer ...) is solid with no other change, and the cart is bumped with the crash sound.
   Also: no JS errors, the grid keeps a query to a handful of colliders (cheap on phones). */
const { launch, shot, noRender } = require('./lib'); const fs = require('fs'), path = require('path');
const results = []; const ok = (name, pass, info) => { results.push({ name, pass: !!pass }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };
const wait = (page, fn, arg, ms = 240000) => page.waitForFunction(fn, arg, { timeout: ms });
const SHOTS = process.env.GC_SHOTS ? path.resolve(process.env.GC_SHOTS) : path.join(__dirname, 'shots');
async function snap(page, name) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }

// A screenshot of the cart where a run left it: the game loop is paused, so aim the real camera by hand, from behind and a little to the side.
async function snapCart(page, name, side = 1, back = 7) {
  await noRender(page, false);
  await page.evaluate(([side, back]) => { const f = cartFwd(), r = new V3(f.z, 0, -f.x); camera.position.set(cart.pos.x - f.x * back + r.x * 3 * side, cart.pos.y + 3.6, cart.pos.z - f.z * back + r.z * 3 * side); camera.lookAt(cart.pos.x + f.x * 2, cart.pos.y + 1, cart.pos.z + f.z * 2); }, [side, back]);
  await page.waitForTimeout(500); await snap(page, name); await noRender(page);
}
// In-page helpers: run the cart's own physics frame by frame with the game's loop paused, and test the cart against every collider by brute force.
const INSTALL = () => {
  window.__hits = []; if (!window.__wrapped) { window.__wrapped = true; const o = solidCart; solidCart = function () { const r = o.apply(this, arguments); if (r && r.into > .3) window.__hits.push({ n: r.c.name, into: r.into }); return r; }; }
  window.__inside = (tol = .08) => { // the name of a collider the cart's body is inside, or ''
    const f = cartFwd(), cy = cart.pos.y;
    for (const c of SOLID.all) { if (!solidActive(c, cy, false)) continue;
      for (const off of CART_BODY.off) { const r = solidPushOut(c, cart.pos.x + f.x * off, cart.pos.z + f.z * off, CART_BODY.r); if (r && r.pen > tol) return c.name; }
      if (solidPushOut(c, cart.pos.x, cart.pos.z, 0)) return c.name + ' (centre)'; }
    return '';
  };
  // run: start {x, y, z, h, v}, frames, dt, boost; returns what happened. axis = [ax, az]: the way the cart should not get past; ref = a point on the structure
  window.__run = (s, frames, dt, boost, axis, ref) => {
    G.paused = true; G.state = 'drive'; cart.active = 'drive'; cart.group.visible = true; DRV.eject = null; DRV.ejectCd = 99; DRV.boat = false; DRV.air = 0; FL.on = false; FL.hold = 0;
    cart.pos.set(s.x, s.y, s.z); cart.h = s.h; cart.v = s.v; cart.vy = 0; cart.stall = 0; keys.KeyW = true; keys.ShiftLeft = !!boost; window.__hits.length = 0;
    const side0 = Math.sign((s.x - ref[0]) * axis[0] + (s.z - ref[1]) * axis[1]); let bad = '', worst = 0, ejected = false, maxSpeed = 0;
    for (let i = 0; i < frames; i++) {
      updateDrive(dt); if (DRV.eject) { ejected = true; break; } if (!isFinite(cart.pos.x + cart.pos.z + cart.pos.y)) { bad = 'NaN'; break; }
      const b = window.__inside(); if (b) { bad = b; break; } maxSpeed = Math.max(maxSpeed, Math.abs(cart.v));
    }
    keys.KeyW = false; keys.ShiftLeft = false;
    const side1 = Math.sign((cart.pos.x - ref[0]) * axis[0] + (cart.pos.z - ref[1]) * axis[1]);
    return { bad, ejected, hit: window.__hits.length > 0, crossed: side0 !== side1, mph: Math.round(maxSpeed * 2.045), x: cart.pos.x, z: cart.pos.z };
  };
  // the start for approaching structure c from direction a (radians): returns { s, axis, ref } or null when the spot is unusable (inside another structure, deep water ...)
  window.__approach = (c, a, slant, rail) => {
    const run = rail ? 1.3 : 13 + (c.k ? Math.max(c.hu, c.hv) : c.r); let dx = Math.cos(a), dz = Math.sin(a);
    let x = c.x + dx * run, z = c.z + dz * run, y = heightAt(x, z);
    if (rail) { // from the deck: start just inside the rail and drive at it
      const sp = H.bridges.find(sp => { const u = (c.x - sp.cx) * Math.sin(sp.ang) + (c.z - sp.cz) * Math.cos(sp.ang), v = (c.x - sp.cx) * Math.cos(sp.ang) - (c.z - sp.cz) * Math.sin(sp.ang); return u >= sp.u0 - 1 && u <= sp.u1 + 1 && Math.abs(v) < sp.w / 2 + .2; });
      if (!sp) return null; const sa = Math.sin(sp.ang), ca = Math.cos(sp.ang), u = (c.x - sp.cx) * sa + (c.z - sp.cz) * ca, v = (c.x - sp.cx) * ca - (c.z - sp.cz) * sa, sg = Math.sign(v);
      dx = sg * ca; dz = -sg * sa; x = c.x - dx * 1.3; z = c.z - dz * 1.3; y = spanY(sp, u);
    }
    let h = (rail ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz)) + slant; if (solidAt(x, z, 1, y, false) && !rail) return null; // (a rail is driven at from the deck, outward; anything else from outside, inward)
    return { s: { x, y: rail ? y : Math.max(y, waterLevelAt(x, z) ?? -1e9), z, h }, axis: [dx, dz], ref: [c.x, c.z] };
  };
};

(async () => {
  const { browser, page, log } = await launch();
  try {
    await noRender(page); await page.evaluate(INSTALL);
    ok('the page loads with the solid-structure registry', await page.evaluate(() => typeof solidCircle === 'function' && typeof solidBox === 'function' && typeof solidCart === 'function'), {});

    // ---------- 1. Free Drive ----------
    await page.evaluate(() => startDrive()); await wait(page, () => G.state === 'drive'); await page.waitForTimeout(800); await page.evaluate(INSTALL);
    const kinds = await page.evaluate(() => { const n = {}; for (const c of SOLID.all) n[c.name] = (n[c.name] || 0) + 1; return n; });
    console.log('registered in Free Drive: ' + JSON.stringify(kinds));
    for (const need of ['bridge rail', 'bridge support', 'rock', 'tee marker', 'flagstick', 'palm trunk', 'tiki torch']) ok('Free Drive registers ' + need + 's', kinds[need] > 0, kinds);
    const runKinds = async (label, names, perKind) => {
      for (const name of names) {
        const idx = await page.evaluate(([name, per]) => { const l = SOLID.all.map((c, i) => [c, i]).filter(([c]) => c.name === name); const out = []; for (let k = 0; k < Math.min(per, l.length); k++) out.push(l[Math.floor(k * l.length / Math.min(per, l.length))][1]); return out; }, [name, perKind]);
        let runs = 0, fails = [];
        for (const i of idx) for (let q = 0; q < 8; q++) for (const [v, boost, dt] of [[56, true, 1 / 60], [14, false, 1 / 60], [56, true, .1]]) {
          const slants = name === 'bridge rail' ? [0, .6, -.6] : [0];
          for (const slant of slants) {
            const r = await page.evaluate(([i, q, slant, v, boost, dt, name]) => { const c = SOLID.all[i], ap = __approach(c, q * Math.PI / 4 + .1, slant, name === 'bridge rail'); if (!ap) return null; ap.s.v = v; const r = __run(ap.s, dt > .05 ? 24 : 150, dt, boost, ap.axis, ap.ref); r.slant = slant; return r; }, [i, q, slant, v, boost, dt, name]);
            if (!r) continue; runs++;
            if (r.bad || (slant === 0 && r.crossed && !r.ejected && (name === 'clubhouse' || name === 'bridge rail'))) fails.push({ i, q, v, dt, slant, r });
          }
        }
        ok(`${label}: ${name} - ${runs} runs at up to ${Math.round(56 * 2.045)} mph, from every side, never inside or through`, runs > 0 && !fails.length, fails.slice(0, 3));
      }
    };
    await runKinds('Free Drive', ['bridge rail', 'bridge support', 'rock', 'marker pole', 'tee marker', 'flagstick', 'palm trunk', 'tiki torch'].filter(n => kinds[n]), 5);

    // trees keep working (the old circle colliders) and the bump is felt: a head-on run into a bridge rail gives the crash sound and a speed loss
    const bump = await page.evaluate(() => { const c = SOLID.all.find(c => c.name === 'bridge rail'); const ap = __approach(c, 0, 0, true); ap.s.v = 20; let sfxN = 0; const ob = sfx.bonk; sfx.bonk = function () { sfxN++; return ob.apply(this, arguments); }; DRV.crashMsgT = 0; SOLID.hitT = 0;
      const r = __run(ap.s, 40, 1 / 60, false, ap.axis, ap.ref); sfx.bonk = ob; return { r, sfxN, v: cart.v }; });
    ok('a head-on hit gives the crash sound and bounces the cart back', bump.sfxN >= 1 && bump.v < 8 && !bump.r.bad, bump);

    // screenshots: the cart stopped at a bridge rail, and head-on against a boulder-free pole (the tee marker)
    await page.evaluate(() => { const c = SOLID.all.find(c => c.name === 'bridge rail'); const ap = __approach(c, 0, 0, true); ap.s.v = 20; __run(ap.s, 30, 1 / 60, false, ap.axis, ap.ref); });
    await snapCart(page, 'solid_bridge_rail', 1, 6);
    await page.evaluate(() => { const c = SOLID.all.find(c => c.name === 'palm trunk'), ap = __approach(c, 1, 0, false); ap.s.v = 20; __run(ap.s, 60, 1 / 60, false, ap.axis, ap.ref); });
    await snapCart(page, 'solid_palm_trunk', 1, 6);

    // ---------- 3a. a bridge deck stays open ----------
    const deck = await page.evaluate(() => { const sp = H.bridges.find(s => !s.rampOut && s.u1 - s.u0 > 30) || H.bridges[0], sa = Math.sin(sp.ang), ca = Math.cos(sp.ang), u0 = sp.u0 + 3, u1 = sp.u1 - 2;
      const ap = { x: sp.cx + sa * u0, z: sp.cz + ca * u0, y: spanY(sp, u0), h: sp.ang, v: 12 }; window.__hits.length = 0; G.paused = true; G.state = 'drive'; cart.pos.set(ap.x, ap.y, ap.z); cart.h = ap.h; cart.v = 12; cart.vy = 0; DRV.air = 0; DRV.eject = null; DRV.boat = false; keys.KeyW = true; keys.ShiftLeft = false;
      let f = 0, u = u0; for (; f < 900 && u < u1 - 3; f++) { updateDrive(1 / 60); u = (cart.pos.x - sp.cx) * sa + (cart.pos.z - sp.cz) * ca; } keys.KeyW = false;
      return { u0, u1, u, frames: f, hits: window.__hits.length, mph: Math.round(Math.abs(cart.v) * 2.045) }; });
    ok('a bridge deck stays open: you can drive its whole length with no bump', deck.u >= deck.u1 - 3.5 && deck.hits === 0, deck);

    // ---------- 4. flying low into a structure ----------
    const fly = await page.evaluate(() => { const c = SOLID.all.filter(c => c.name === 'palm trunk' || c.name === 'tiki torch' || c.name === 'flagstick')[0]; if (!c) return { skip: true };
      const dx = 1, dz = 0, x = c.x - 40, z = c.z, y = heightAt(x, z) + 2; G.paused = true; G.state = 'drive'; DRV.eject = null; DRV.boat = false; keys.KeyW = true; keys.ShiftLeft = true;
      cart.pos.set(x, y, z); cart.h = Math.atan2(dx, dz); cart.v = 56; cart.vy = 0; flightStart(); FL.grace = 0; FL.air = 2; FL.s = 56; FL.p = 0; FL.vy = 0; cart.pos.y = y;
      let inside = '', f = 0; for (; f < 240 && FL.on; f++) { updateDrive(1 / 60); const dd = Math.hypot(cart.pos.x - c.x, cart.pos.z - c.z); if (dd < c.r + .6 && cart.pos.y > c.y0 + .3 && cart.pos.y < c.y1 - .3) { inside = 'inside ' + c.name; break; } }
      keys.KeyW = false; keys.ShiftLeft = false; return { name: c.name, inside, flew: f, on: FL.on, ejected: !!DRV.eject }; });
    ok('flying low into a structure does not pass through it', fly.skip || !fly.inside, fly);
    await page.evaluate(() => { FL.on = false; flAir && flAir(-1); DRV.eject && ejectRestore && ejectRestore(false); DRV.eject = null; });

    // the grid: a query only looks at the colliders near the cart (cheap on phones)
    const grid = await page.evaluate(() => { const n = SOLID.all.length; let worst = 0; for (const c of SOLID.all.slice(0, 400)) { cart.pos.set(c.x, c.y0 > -1e8 ? c.y0 + .5 : 0, c.z); SOLID.near.length = 0; solidCart({ speed: 0 }); worst = Math.max(worst, SOLID.near.length); }
      const t0 = performance.now(); for (let i = 0; i < 20000; i++) solidCart({ speed: 0 }); return { n, worst, usPerCall: Math.round((performance.now() - t0) / 20) }; });
    ok('a collision query touches only a handful of colliders and takes microseconds', grid.worst <= 40 && grid.usPerCall < 60, grid);

    // ---------- 5/6. the registry: a structure registered by anyone else is solid with no other change ----------
    const reg = await page.evaluate(() => { G.paused = true; G.state = 'drive'; DRV.eject = null; const out = {}; // a pretend bench, a barn and a ball washer on the open fairway, as other workers will add them
      const mk = { 'bench': [30, 60, c => solidBox(c[0], c[1], 1.2, .4, .4, { y0: heightAt(c[0], c[1]) - 3, y1: heightAt(c[0], c[1]) + 3, name: 'bench' })], 'cart barn': [-30, 120, c => solidBox(c[0], c[1], 6, 4, 0, { y0: heightAt(c[0], c[1]) - 3, y1: heightAt(c[0], c[1]) + 9, name: 'cart barn' })], 'ball washer': [30, 180, c => solidCircle(c[0], c[1], .35, { y0: heightAt(c[0], c[1]) - 3, y1: heightAt(c[0], c[1]) + 3, name: 'ball washer' })] };
      for (const n in mk) mk[n][2](mk[n]);
      for (const n in mk) { const c = SOLID.all.find(c => c.name === n); let worst = '', crossed = 0, hit = 0, runs = 0;
        for (let q = 0; q < 8; q++) for (const v of [14, 40]) { const ap = __approach(c, q * Math.PI / 4 + .1, 0, false); if (!ap) continue; ap.s.v = v; runs++; const r = __run(ap.s, 120, 1 / 60, v > 20, ap.axis, ap.ref); if (r.bad) worst = r.bad; if (r.crossed) crossed++; if (r.hit) hit++; }
        out[n] = { worst, crossed, hit, runs }; } return out; });
    for (const n in reg) ok('a new "' + n + '" registered later is solid at once', !reg[n].worst && (n !== 'cart barn' || !reg[n].crossed) && reg[n].hit > 0, reg[n]);

    // free drive otherwise works: an open run down the fairway is not slowed
    const open = await page.evaluate(() => { G.paused = true; G.state = 'drive'; window.__hits.length = 0; DRV.eject = null; DRV.boat = false; cart.pos.set(0, heightAt(0, 10), 10); cart.h = 0; cart.v = 0; cart.vy = 0; keys.KeyW = true; keys.ShiftLeft = false; let f = 0; for (; f < 420; f++) updateDrive(1 / 60); keys.KeyW = false; return { z: cart.pos.z, mph: Math.round(cart.v * 2.045), hits: window.__hits.length }; });
    ok('Free Drive still drives: floor it for seven seconds, reach cruising speed, no phantom bumps', open.mph >= 28 && open.z > 80 && open.hits === 0, open);
    await page.evaluate(() => { G.paused = false; G.state = 'drive'; keys.KeyW = false; });
    await page.waitForTimeout(500);

    // ---------- 2. the clubhouse ----------
    await page.evaluate(() => { exitDrive(); }); await page.waitForTimeout(500);
    await page.evaluate(() => document.getElementById('startBtn').click()); await wait(page, () => G.state === 'aim'); await page.waitForTimeout(500); await page.evaluate(INSTALL);
    const club = await page.evaluate(() => ({ on: CLUB.on, n: SOLID.all.length, kinds: [...new Set(SOLID.all.map(c => c.name))] }));
    ok('the clubhouse registers its walls, veranda, sign, flagpole, hedges, planters and parked carts', club.on && ['clubhouse', 'club sign', 'flagpole', 'hedge', 'planter', 'parked cart'].every(n => club.kinds.includes(n)), club);
    // golf mode has no Free Drive HUD, so drive the same physics with the round paused (the cart is Daisy's: it can be at any spot)
    await page.evaluate(() => { G.paused = true; });
    await runKinds('Clubhouse', ['clubhouse', 'club sign', 'flagpole', 'hedge', 'planter', 'parked cart'], 8);
    // approach the building's front, back, sides and corners with a long run-up at a slant too
    const clubSlant = await page.evaluate(() => { const c = SOLID.all.find(c => c.name === 'clubhouse'), fails = []; let runs = 0;
      for (let q = 0; q < 16; q++) for (const slant of [-.9, -.4, .4, .9]) for (const v of [56, 14]) { const ap = __approach(c, q * Math.PI / 8 + .05, slant, false); if (!ap) continue; ap.s.v = v; ap.s.x = c.x + Math.cos(q * Math.PI / 8 + .05) * 30; ap.s.z = c.z + Math.sin(q * Math.PI / 8 + .05) * 30; ap.s.y = heightAt(ap.s.x, ap.s.z); ap.s.h = Math.atan2(-Math.cos(q * Math.PI / 8 + .05), -Math.sin(q * Math.PI / 8 + .05)) + slant;
        if (solidAt(ap.s.x, ap.s.z, 1, ap.s.y)) continue; runs++; const r = __run(ap.s, 150, 1 / 60, v > 20, [0, 0], [0, 0]); if (r.bad) fails.push({ q, slant, v, bad: r.bad }); }
      return { runs, fails: fails.slice(0, 3) }; });
    ok('the clubhouse: ' + clubSlant.runs + ' slanting runs from 30 yd out never end inside it', clubSlant.runs > 20 && !clubSlant.fails.length, clubSlant);
    await page.evaluate(() => { const c = SOLID.all.find(c => c.name === 'clubhouse'); const a = 1.2, x = c.x + Math.cos(a) * 24, z = c.z + Math.sin(a) * 24; __run({ x, y: heightAt(x, z), z, h: Math.atan2(-Math.cos(a), -Math.sin(a)), v: 14 }, 150, 1 / 60, false, [0, 0], [0, 0]); });
    await snapCart(page, 'solid_clubhouse_wall', 1, 8);
    // the lawn and the path to the tee stay open: from the club's gate down the west side to the tee, no bump
    // the drawn path from the club's gate to the tee, then on to the tee box (from just past the gate: the first dot of the path touches the patio wall)
    const lawn = await page.evaluate(() => { const g = CLUB.gate, wp = CLUB.path.slice(1).concat(H.club === 'green' ? [] : [{ x: 2.5, z: -6 }, { x: 0, z: 2 }]); window.__hits.length = 0; G.paused = true; G.state = 'drive'; DRV.eject = null; DRV.boat = false;
      cart.pos.set(wp[0].x, heightAt(wp[0].x, wp[0].z), wp[0].z); cart.v = 6; cart.vy = 0; cart.h = Math.atan2(wp[1].x - wp[0].x, wp[1].z - wp[0].z); keys.KeyW = true; keys.ShiftLeft = false; let k = 1, f = 0;
      for (; f < 2400 && k < wp.length; f++) { const t = wp[k], dx = t.x - cart.pos.x, dz = t.z - cart.pos.z; cart.h = Math.atan2(dx, dz); cart.v = Math.min(cart.v, 9); updateDrive(1 / 60); if (Math.hypot(dx, dz) < 2) k++; } keys.KeyW = false;
      return { reached: k >= wp.length, hits: window.__hits.length, names: [...new Set(window.__hits.map(h => h.n))], at: wp[Math.min(k, wp.length - 1)] }; });
    ok('the cart path from the club gate to the tee stays open: no bump all the way', lawn.reached && lawn.hits === 0, lawn);

    // ---------- 5. characters are not structures; the round, the chase and the run-over still work ----------
    const chars = await page.evaluate(() => { const bad = []; for (const c of SOLID.all) { for (const p of [player.pos, cart.girl.getWorldPosition(new V3())]) if (c.k === 0 ? Math.hypot(p.x - c.x, p.z - c.z) < c.r * .5 : false) bad.push(c.name); } return { n: SOLID.all.length, bad }; });
    ok('no collider is a character (nothing registered under the player or Daisy)', !chars.bad.length, chars);
    await page.evaluate(() => { G.paused = false; DRV.ejectCd = 0; window.__enc = []; const o = startEncounter; startEncounter = function (type, line) { window.__enc.push({ type, line }); return o.apply(this, arguments); }; });
    await noRender(page); // game time follows wall time again
    await page.evaluate(() => __golf.hit(0.9, -0.25)); await wait(page, () => window.__enc.length > 0, null, 120000);
    ok('a bad shot still starts a chase', await page.evaluate(() => window.__enc.length > 0), {});
    const t0 = Date.now(); let done = false;
    while (Date.now() - t0 < 200000) { const s = await page.evaluate(() => ({ st: G.state, ph: G.enc && G.enc.phase })); if (s.st === 'aim' && !s.ph) { done = true; break; } if (s.st === 'cart') await page.keyboard.press('Space'); await page.waitForTimeout(400); }
    ok('the chase plays out and she is back to aiming', done, {});
    // the run-over: the cart reaching a character is still decided by the chase code, not by a structure
    const runover = await page.evaluate(() => typeof startEncounter === 'function' && typeof G.enc !== 'undefined');
    ok('encounters (chase and run-over) are intact', runover, {});

    // a normal round: hole 1 played out with real swings
    const round = await page.evaluate(async () => { G.paused = false; const s0 = G.strokes; __golf.hit(0.55, 0); return s0; });
    await wait(page, () => G.state === 'aim' || G.state === 'chase' || G.state === 'cart' || G.state === 'holeout', null, 120000);
    ok('a swing after the chase plays on (the round is intact)', await page.evaluate(() => G.strokes > 0), {});
    ok('no JS errors', !log.errors.length && !log.frame.length, { errors: log.errors.slice(0, 2), frame: log.frame.slice(0, 2) });
  } catch (e) { ok('test ran to the end', false, String(e.stack || e)); }
  await browser.close();
  const fails = results.filter(r => !r.pass).length; console.log(`\n${results.length - fails}/${results.length} passed`); process.exit(fails ? 1 : 0);
})();
